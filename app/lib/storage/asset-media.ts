import type { CanvasAssetRecord } from "../types";

type SharedObjectUrl = {
  url: string;
  blob: Blob;
  owners: Set<string>;
  lastUsed: number;
};

const MAX_IDLE_OBJECT_URLS = 24;
const objectUrls = new Map<string, SharedObjectUrl>();

function evictIdleObjectUrls(): void {
  if (objectUrls.size <= MAX_IDLE_OBJECT_URLS) return;
  const idle = [...objectUrls.entries()]
    .filter(([, entry]) => entry.owners.size === 0)
    .sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  while (objectUrls.size > MAX_IDLE_OBJECT_URLS && idle.length > 0) {
    const [assetId, entry] = idle.shift()!;
    URL.revokeObjectURL(entry.url);
    objectUrls.delete(assetId);
  }
}

/** Reference-counted object URLs with idle-only LRU eviction; active consumers are never revoked. */
export function acquireAssetObjectUrl(
  assetId: string,
  blob: Blob,
  owner: string,
): string {
  let entry = objectUrls.get(assetId);
  if (!entry) {
    evictIdleObjectUrls();
    entry = {
      url: URL.createObjectURL(blob),
      blob,
      owners: new Set(),
      lastUsed: Date.now(),
    };
    objectUrls.set(assetId, entry);
  }
  entry.owners.add(owner);
  entry.lastUsed = Date.now();
  evictIdleObjectUrls();
  return entry.url;
}

/** Finds the Blob behind a runtime object URL so it can be converted back to a submittable Data URI. */
export function getBlobForAssetObjectUrl(url: string): Blob | null {
  if (!url.startsWith("blob:")) return null;
  for (const entry of objectUrls.values()) {
    if (entry.url === url) return entry.blob;
  }
  return null;
}

export function releaseAssetObjectUrlOwner(owner: string): void {
  for (const entry of objectUrls.values()) entry.owners.delete(owner);
  evictIdleObjectUrls();
}

export function revokeAssetObjectUrls(ids: string[]): void {
  for (const id of ids) {
    const entry = objectUrls.get(id);
    if (!entry) continue;
    URL.revokeObjectURL(entry.url);
    objectUrls.delete(id);
  }
}

export function revokeAllAssetObjectUrls(): void {
  for (const entry of objectUrls.values()) URL.revokeObjectURL(entry.url);
  objectUrls.clear();
}

export async function createContentAssetId(blob: Blob): Promise<string> {
  try {
    if (globalThis.crypto?.subtle) {
      const digest = await globalThis.crypto.subtle.digest(
        "SHA-256",
        await blob.arrayBuffer(),
      );
      const hex = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      return `asset-${hex}`;
    }
  } catch {
    // Random IDs remain safe when WebCrypto is unavailable; cleanup still uses full byte comparison.
  }
  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const match = /^data:([^,]*),([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error("无效的本地 Data URL。");
  const metadata = match[1];
  const payload = match[2];
  const type = metadata.split(";", 1)[0] || "text/plain";
  if (!/(?:^|;)base64(?:;|$)/i.test(metadata)) {
    return new Blob([decodeURIComponent(payload)], { type });
  }
  const binary = atob(payload.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("无法转换本地图片字节。"));
    reader.readAsDataURL(blob);
  });
}

/** IndexedDB stores bytes and metadata, never the large dataUrl string. */
export async function toStoredAssetRecord(
  asset: CanvasAssetRecord,
): Promise<CanvasAssetRecord> {
  const blob =
    asset.blob ??
    (asset.dataUrl.startsWith("data:")
      ? await dataUrlToBlob(asset.dataUrl)
      : null);
  if (!blob) throw new Error(`素材“${asset.name}”缺少可保存的本地媒体字节。`);
  return {
    id: asset.id,
    name: asset.name,
    dataUrl: "",
    kind: asset.kind ?? "image",
    byteSize: blob.size,
    blob,
    previewUrl: asset.previewUrl,
    naturalWidth: asset.naturalWidth,
    naturalHeight: asset.naturalHeight,
    createdAt: asset.createdAt,
    remoteUrl: asset.remoteUrl,
  };
}

/** localStorage cannot persist Blob, so the degraded path explicitly creates base64. */
export async function toFallbackAssetRecord(
  asset: CanvasAssetRecord,
): Promise<CanvasAssetRecord> {
  if (asset.dataUrl.startsWith("data:")) return { ...asset, blob: undefined };
  if (!asset.blob) throw new Error(`素材“${asset.name}”缺少可降级保存的字节。`);
  return {
    ...asset,
    dataUrl: await blobToDataUrl(asset.blob),
    blob: undefined,
  };
}
