import type { CanvasAssetRecord } from "../types";
import { iterateStoreSequential } from "./cursor-batch";
import { ASSET_STORE_NAME } from "./db";
import { measureAssetRecord } from "./storage-metrics";
import type { AssetScanResult } from "./storage-scan-types";

type UniqueAssetStat = {
  id: string;
  createdAt: number;
  bytes: number;
  fingerprint: string;
  dataUrl: string;
  blob?: Blob;
};

type AssetScanAccumulator = {
  /** Fingerprint buckets are only candidates; full content equality decides duplicates. */
  seen: Map<string, UniqueAssetStat[]>;
  bytesById: Map<string, number>;
  duplicateIds: string[];
  assetCount: number;
  assetBytes: number;
  duplicateAssetCount: number;
  duplicateAssetBytes: number;
};

function createAssetAccumulator(): AssetScanAccumulator {
  return {
    seen: new Map(),
    bytesById: new Map(),
    duplicateIds: [],
    assetCount: 0,
    assetBytes: 0,
    duplicateAssetCount: 0,
    duplicateAssetBytes: 0,
  };
}

async function blobsEqual(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const chunkSize = 1024 * 1024;
  for (let offset = 0; offset < a.size; offset += chunkSize) {
    const [left, right] = await Promise.all([
      a.slice(offset, offset + chunkSize).arrayBuffer(),
      b.slice(offset, offset + chunkSize).arrayBuffer(),
    ]);
    const leftBytes = new Uint8Array(left);
    const rightBytes = new Uint8Array(right);
    if (leftBytes.length !== rightBytes.length) return false;
    for (let index = 0; index < leftBytes.length; index += 1) {
      if (leftBytes[index] !== rightBytes[index]) return false;
    }
  }
  return true;
}

async function sameAssetContent(
  a: UniqueAssetStat,
  b: UniqueAssetStat,
): Promise<boolean> {
  if (a.blob || b.blob)
    return Boolean(a.blob && b.blob && (await blobsEqual(a.blob, b.blob)));
  if (!a.dataUrl || !b.dataUrl) return false;
  return a.dataUrl === b.dataUrl;
}

async function addAssetToAccumulator(
  acc: AssetScanAccumulator,
  asset: Omit<UniqueAssetStat, "createdAt"> & { createdAt: number },
): Promise<void> {
  acc.assetCount += 1;
  acc.assetBytes += asset.bytes;
  acc.bytesById.set(asset.id, asset.bytes);
  const bucket = acc.seen.get(asset.fingerprint) ?? [];
  let existingIndex = -1;
  for (let index = 0; index < bucket.length; index += 1) {
    if (await sameAssetContent(bucket[index], asset)) {
      existingIndex = index;
      break;
    }
  }
  if (existingIndex < 0) {
    bucket.push({ ...asset });
    acc.seen.set(asset.fingerprint, bucket);
    return;
  }
  const existing = bucket[existingIndex];
  acc.duplicateAssetCount += 1;
  if (asset.createdAt > existing.createdAt) {
    acc.duplicateAssetBytes += existing.bytes;
    acc.duplicateIds.push(existing.id);
    bucket[existingIndex] = { ...asset };
  } else {
    acc.duplicateAssetBytes += asset.bytes;
    acc.duplicateIds.push(asset.id);
  }
}

function finalizeAssetScan(
  acc: AssetScanAccumulator,
  references: Set<string>,
  complete: boolean,
): AssetScanResult {
  if (!complete) {
    return {
      assetCount: acc.assetCount,
      assetBytes: acc.assetBytes,
      unusedAssetCount: 0,
      unusedAssetBytes: 0,
      duplicateAssetCount: 0,
      duplicateAssetBytes: 0,
      cleanableAssetIds: [],
      cleanableAssetBytes: 0,
      assetScanComplete: false,
    };
  }
  // Asset-id references are not interchangeable with another equal-content record.
  const cleanableIds = new Set(
    acc.duplicateIds.filter((id) => !references.has(`asset:${id}`)),
  );
  let unusedAssetCount = 0;
  let unusedAssetBytes = 0;
  for (const bucket of acc.seen.values()) {
    for (const stat of bucket) {
      if (
        references.has(stat.fingerprint) ||
        references.has(`asset:${stat.id}`)
      )
        continue;
      unusedAssetCount += 1;
      unusedAssetBytes += stat.bytes;
      cleanableIds.add(stat.id);
    }
  }
  let cleanableAssetBytes = 0;
  for (const id of cleanableIds)
    cleanableAssetBytes += acc.bytesById.get(id) ?? 0;
  return {
    assetCount: acc.assetCount,
    assetBytes: acc.assetBytes,
    unusedAssetCount,
    unusedAssetBytes,
    duplicateAssetCount: acc.duplicateAssetCount,
    duplicateAssetBytes: acc.duplicateAssetBytes,
    cleanableAssetIds: [...cleanableIds],
    cleanableAssetBytes,
    assetScanComplete: true,
  };
}

export async function analyzeAssetList(
  assets: CanvasAssetRecord[],
  references: Set<string>,
): Promise<AssetScanResult> {
  const acc = createAssetAccumulator();
  for (const asset of assets) {
    const measured = await measureAssetRecord(asset);
    await addAssetToAccumulator(acc, {
      id: asset.id,
      createdAt: asset.createdAt,
      dataUrl: asset.dataUrl,
      blob: asset.blob,
      ...measured,
    });
  }
  return finalizeAssetScan(acc, references, true);
}

export async function scanAssetsStore(
  db: IDBDatabase,
  references: Set<string>,
  referencesComplete: boolean,
): Promise<AssetScanResult> {
  const acc = createAssetAccumulator();
  let cursorComplete = true;
  try {
    await iterateStoreSequential<CanvasAssetRecord>(
      db,
      ASSET_STORE_NAME,
      async (asset) => {
        const hasBytes =
          typeof Blob !== "undefined" && asset?.blob instanceof Blob;
        if (
          !asset ||
          typeof asset.id !== "string" ||
          (typeof asset.dataUrl !== "string" && !hasBytes)
        )
          return;
        const normalizedAsset = {
          ...asset,
          dataUrl: typeof asset.dataUrl === "string" ? asset.dataUrl : "",
        };
        const measured = await measureAssetRecord(normalizedAsset);
        await addAssetToAccumulator(acc, {
          id: asset.id,
          createdAt: typeof asset.createdAt === "number" ? asset.createdAt : 0,
          dataUrl: normalizedAsset.dataUrl,
          blob: asset.blob,
          ...measured,
        });
      },
    );
  } catch {
    cursorComplete = false;
  }
  return finalizeAssetScan(
    acc,
    references,
    referencesComplete && cursorComplete,
  );
}
