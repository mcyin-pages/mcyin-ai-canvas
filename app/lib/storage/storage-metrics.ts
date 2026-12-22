import type { CanvasAssetRecord } from "../types";
import {
  fingerprintMediaInWorker,
  type MediaMeasurement,
} from "./media-fingerprint-worker";

export type AssetMeasurement = MediaMeasurement;

/** Large base64 payloads are hashed in a worker to keep storage scans responsive. */
const FINGERPRINT_WORKER_MIN_LENGTH = 64 * 1024;

type CachedAssetMeasurement = {
  cacheKey: string;
  measurement: AssetMeasurement;
};

const assetMeasurementCache = new Map<string, CachedAssetMeasurement>();

/** Drops cached asset measurements when records are added, renamed, removed or cleared. */
export function invalidateAssetMetricsCache(ids?: string[]): void {
  if (!ids) {
    assetMeasurementCache.clear();
    return;
  }
  for (const id of ids) assetMeasurementCache.delete(id);
}

export function serializedBytes(value: unknown): number {
  try {
    const text = typeof value === "string" ? value : JSON.stringify(value);
    if (!text) return 0;
    return utf8Bytes(text);
  } catch {
    return 0;
  }
}

function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function isMediaString(value: string): boolean {
  return (
    value.length > 16 &&
    (value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("http"))
  );
}

/** Hashes a media string and estimates its UTF-8 byte size in one pass. */
function mediaFingerprintAndBytes(url: string): AssetMeasurement {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  let bytes = 0;
  for (let index = 0; index < url.length; index += 1) {
    const code = url.charCodeAt(index);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && index + 1 < url.length) {
      const next = url.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return {
    fingerprint: `${url.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`,
    bytes,
  };
}

async function measureMediaStrings(
  urls: string[],
): Promise<AssetMeasurement[]> {
  const measurements: Array<AssetMeasurement | undefined> = new Array(
    urls.length,
  );
  const workerIndexes: number[] = [];
  const workerUrls: string[] = [];
  urls.forEach((url, index) => {
    if (url.length >= FINGERPRINT_WORKER_MIN_LENGTH) {
      workerIndexes.push(index);
      workerUrls.push(url);
    } else {
      measurements[index] = mediaFingerprintAndBytes(url);
    }
  });
  if (workerUrls.length > 0) {
    const workerResults = await fingerprintMediaInWorker(workerUrls);
    workerIndexes.forEach((originalIndex, workerIndex) => {
      measurements[originalIndex] =
        workerResults?.[workerIndex] ??
        mediaFingerprintAndBytes(workerUrls[workerIndex]);
    });
  }
  return measurements as AssetMeasurement[];
}

/**
 * Measures an asset record without JSON-stringifying its bulky dataUrl.
 * Results are cached per asset identity so repeated storage scans skip hashing
 * unchanged base64 payloads; large payloads are hashed in a worker.
 */
export async function measureAssetRecord(
  asset: CanvasAssetRecord,
): Promise<AssetMeasurement> {
  const cacheKey = `${asset.id}\u0000${asset.name}\u0000${asset.createdAt}\u0000${asset.dataUrl.length}\u0000${asset.blob?.size ?? asset.byteSize ?? 0}\u0000${asset.previewUrl?.length ?? 0}\u0000${asset.naturalWidth ?? ""}x${asset.naturalHeight ?? ""}`;
  const cached = assetMeasurementCache.get(asset.id);
  if (cached?.cacheKey === cacheKey) return cached.measurement;
  const { dataUrl, blob, ...metadata } = asset;
  let measurement: AssetMeasurement;
  if (blob || (!dataUrl && typeof asset.byteSize === "number")) {
    // Size is only a candidate bucket; destructive dedupe always compares full bytes.
    measurement = {
      fingerprint: blob ? `blob:${blob.size}` : `asset:${asset.id}`,
      bytes: (blob?.size ?? asset.byteSize ?? 0) + serializedBytes(metadata),
    };
  } else {
    const [media] = await measureMediaStrings([dataUrl]);
    measurement = {
      fingerprint: media.fingerprint,
      bytes: media.bytes + serializedBytes(metadata),
    };
  }
  assetMeasurementCache.set(asset.id, { cacheKey, measurement });
  return measurement;
}

function collectMediaAndBytes(
  value: unknown,
  urls: string[],
  depth: number,
  references: Set<string> | null,
): number {
  if (depth > 24) return 0;
  if (value == null) return 4;
  if (typeof value === "string") {
    if (value.startsWith("asset:")) {
      references?.add(value);
      return value.length + 2;
    }
    if (isMediaString(value)) {
      urls.push(value);
      return 2;
    }
    return utf8Bytes(value) + 2;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).length;
  }
  if (Array.isArray(value)) {
    let bytes = 2;
    for (const item of value) {
      bytes += collectMediaAndBytes(item, urls, depth + 1, references) + 1;
    }
    return bytes;
  }
  if (typeof value === "object") {
    let bytes = 2;
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      // JSON keys in project/chunk records are short ASCII field names.
      bytes +=
        key.length +
        3 +
        collectMediaAndBytes(item, urls, depth + 1, references);
    }
    return bytes;
  }
  return 0;
}

/**
 * Measures a JSON-like value and collects media fingerprints in one traversal,
 * avoiding a second scan (or a full JSON.stringify copy) for large chunks.
 * Large media strings are fingerprinted off the main thread.
 */
export async function measureAndCollectMedia(
  value: unknown,
  references: Set<string> | null,
): Promise<number> {
  const urls: string[] = [];
  const baseBytes = collectMediaAndBytes(value, urls, 0, references);
  if (urls.length === 0) return baseBytes;
  const measurements = await measureMediaStrings(urls);
  let mediaBytes = 0;
  for (const media of measurements) {
    references?.add(media.fingerprint);
    mediaBytes += media.bytes;
  }
  return baseBytes + mediaBytes;
}
