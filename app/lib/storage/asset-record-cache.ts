import type { CanvasAssetRecord } from "../types";

const ASSET_RECORD_CACHE_LIMIT = 3;

const assetRecordCache = new Map<string, CanvasAssetRecord>();

/** Returns a recently loaded full asset record (LRU of 3) when still cached. */
export function getCachedAssetRecord(id: string): CanvasAssetRecord | null {
  const record = assetRecordCache.get(id);
  if (!record) return null;
  assetRecordCache.delete(id);
  assetRecordCache.set(id, record);
  return record;
}

export function cacheAssetRecord(record: CanvasAssetRecord): void {
  assetRecordCache.delete(record.id);
  assetRecordCache.set(record.id, record);
  while (assetRecordCache.size > ASSET_RECORD_CACHE_LIMIT) {
    const oldest = assetRecordCache.keys().next().value;
    if (oldest === undefined) break;
    assetRecordCache.delete(oldest);
  }
}

export function invalidateAssetRecordCache(ids?: string[]): void {
  if (!ids) {
    assetRecordCache.clear();
    return;
  }
  for (const id of ids) assetRecordCache.delete(id);
}
