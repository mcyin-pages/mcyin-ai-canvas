import type { CanvasAssetRecord, CanvasAssetSummary } from "../types";
import {
  ASSET_STORE_NAME,
  ASSET_SUMMARY_STORE_NAME,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import { notifyAssetsChanged } from "./events";
import { readAssetFallback, writeAssetFallback } from "./asset-fallback";
import { normalizeAssetRecord, normalizeAssetSummary } from "./asset-record";
import {
  toFallbackAssetRecord,
  toStoredAssetRecord,
  acquireAssetObjectUrl,
  revokeAssetObjectUrls,
  revokeAllAssetObjectUrls,
} from "./asset-media";
import { iterateStoreBatched } from "./cursor-batch";
import {
  cacheAssetRecord,
  getCachedAssetRecord,
  invalidateAssetRecordCache,
} from "./asset-record-cache";
import { collectReferencedAssetIds } from "./asset-references";
import { invalidateAssetMetricsCache } from "./storage-metrics";
import {
  clearAssetSummaryCache,
  getCachedAssetSummaries,
  removeCachedAssetSummaries,
  setCachedAssetSummaries,
  toAssetSummary,
  updateCachedAssetSummaries,
} from "./asset-summary-cache";

/** Counts asset records without deserializing bulky base64 payloads. */
export async function countAssets(): Promise<number> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const keys = await requestToPromise(
        db
          .transaction(ASSET_STORE_NAME, "readonly")
          .objectStore(ASSET_STORE_NAME)
          .getAllKeys(),
      );
      const ids = new Set(keys.map(String));
      for (const asset of readAssetFallback()) ids.add(asset.id);
      return ids.size;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  return readAssetFallback().length;
}

async function readIndexedAssetSummaries(): Promise<CanvasAssetSummary[]> {
  const db = await openDb();
  const tx = db.transaction(
    [ASSET_SUMMARY_STORE_NAME, ASSET_STORE_NAME],
    "readonly",
  );
  const [stored, assetCount] = await Promise.all([
    requestToPromise(tx.objectStore(ASSET_SUMMARY_STORE_NAME).getAll()),
    requestToPromise(tx.objectStore(ASSET_STORE_NAME).count()),
  ]);
  const summaries = (stored as CanvasAssetSummary[]).filter(
    (item) =>
      item && typeof item.id === "string" && typeof item.name === "string",
  );
  if (summaries.length === assetCount) return summaries;
  // Rebuild a missing/interrupted summary index without retaining original bytes.
  const rebuilt: CanvasAssetSummary[] = [];
  await iterateStoreBatched<unknown>(db, ASSET_STORE_NAME, (value) => {
    const summary = normalizeAssetSummary(value);
    if (summary) rebuilt.push(summary);
  });
  const writeTx = db.transaction(ASSET_SUMMARY_STORE_NAME, "readwrite");
  const store = writeTx.objectStore(ASSET_SUMMARY_STORE_NAME);
  store.clear();
  for (const summary of rebuilt) store.put(summary);
  await transactionDone(writeTx);
  return rebuilt;
}

/**
 * Lists asset metadata without loading bulky base64 `dataUrl` payloads.
 * Results are cached in memory and maintained incrementally by writes, so
 * opening the side panel or batch-uploading does not rescan the whole store.
 */
export async function listAssetSummaries(
  options: { force?: boolean } = {},
): Promise<CanvasAssetSummary[]> {
  const cached = options.force ? null : getCachedAssetSummaries();
  if (cached) return cached;
  if (supportsIndexedDb()) {
    try {
      const records = await readIndexedAssetSummaries();
      const merged = new Map(
        readAssetFallback().map((asset) => [asset.id, toAssetSummary(asset)]),
      );
      for (const summary of records) merged.set(summary.id, summary);
      return setCachedAssetSummaries([...merged.values()]);
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  return setCachedAssetSummaries(readAssetFallback().map(toAssetSummary));
}

/** Loads one full asset record, including image data, only when it is used. */
export async function getAsset(
  id: string,
  owner = "asset-library",
): Promise<CanvasAssetRecord | null> {
  const cached = getCachedAssetRecord(id);
  if (cached) {
    return cached.blob
      ? { ...cached, dataUrl: acquireAssetObjectUrl(id, cached.blob, owner) }
      : cached;
  }
  if (supportsIndexedDb()) {
    let db: IDBDatabase;
    try {
      db = await openDb();
    } catch {
      const fallback =
        readAssetFallback().find((item) => item.id === id) ?? null;
      if (fallback) cacheAssetRecord(fallback);
      return fallback;
    }
    const tx = db.transaction(ASSET_STORE_NAME, "readonly");
    const record = await requestToPromise(
      tx.objectStore(ASSET_STORE_NAME).get(id),
    );
    const normalized = normalizeAssetRecord(record, owner);
    if (normalized) {
      cacheAssetRecord(normalized);
      return normalized;
    }
    // A fallback-only asset may have been written while IndexedDB was full or blocked.
    const fallback = readAssetFallback().find((item) => item.id === id) ?? null;
    if (fallback) cacheAssetRecord(fallback);
    return fallback;
  }
  const fallback = readAssetFallback().find((item) => item.id === id) ?? null;
  if (fallback) cacheAssetRecord(fallback);
  return fallback;
}

/** Writes multiple assets in one transaction and notifies listeners once. */
export async function putAssets(assets: CanvasAssetRecord[]): Promise<void> {
  if (assets.length === 0) return;
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const storedRecords = await Promise.all(
        assets.map((asset) => toStoredAssetRecord(asset)),
      );
      const tx = db.transaction(
        [ASSET_STORE_NAME, ASSET_SUMMARY_STORE_NAME],
        "readwrite",
      );
      const store = tx.objectStore(ASSET_STORE_NAME);
      const summaryStore = tx.objectStore(ASSET_SUMMARY_STORE_NAME);
      for (let index = 0; index < assets.length; index += 1) {
        const asset = assets[index];
        store.put(storedRecords[index]);
        summaryStore.put(toAssetSummary(asset));
      }
      await transactionDone(tx);
      const ids = assets.map((asset) => asset.id);
      invalidateAssetMetricsCache(ids);
      invalidateAssetRecordCache(ids);
      updateCachedAssetSummaries(assets);
      notifyAssetsChanged();
      return;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  const next = new Map(readAssetFallback().map((item) => [item.id, item]));
  const fallbackAssets = await Promise.all(
    assets.map((asset) => toFallbackAssetRecord(asset)),
  );
  for (const asset of fallbackAssets) next.set(asset.id, asset);
  writeAssetFallback([...next.values()]);
  invalidateAssetMetricsCache(assets.map((asset) => asset.id));
  invalidateAssetRecordCache(assets.map((asset) => asset.id));
  updateCachedAssetSummaries(assets);
  notifyAssetsChanged();
}

export async function putAsset(asset: CanvasAssetRecord): Promise<void> {
  await putAssets([asset]);
}

const DELETE_BATCH_SIZE = 80;

export type RemoveAssetsResult = {
  deletedIds: string[];
  failedIds: string[];
  error: unknown;
};

function yieldForDeleteProgress(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      setTimeout(resolve, 0);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    window.requestAnimationFrame(finish);
    // Keep progressing when the tab is hidden and rAF is suspended.
    window.setTimeout(finish, 50);
  });
}

/**
 * Deletes assets in bounded IndexedDB transactions so large batch deletions can
 * paint progress between chunks and leave already-deleted ids cleaned up even
 * when a later chunk fails.
 */
export async function removeAssets(
  ids: string[],
  onProgress?: (completed: number, total: number) => void,
): Promise<RemoveAssetsResult> {
  const uniqueIds = [
    ...new Set(ids.filter((id) => typeof id === "string" && id.length > 0)),
  ];
  if (uniqueIds.length === 0) {
    return { deletedIds: [], failedIds: [], error: null };
  }
  const total = uniqueIds.length;
  let references: Set<string>;
  try {
    references = await collectReferencedAssetIds();
  } catch (referenceError) {
    return { deletedIds: [], failedIds: [...uniqueIds], error: referenceError };
  }
  const protectedIds = uniqueIds.filter((id) => references.has(id));
  const deletableIds = uniqueIds.filter((id) => !references.has(id));
  const deletedIds: string[] = [];
  const failedIds: string[] = [...protectedIds];
  let error: unknown =
    protectedIds.length > 0
      ? new Error(
          `${protectedIds.length} 项素材仍被画布引用，已保留；请先删除对应节点或导出完整备份。`,
        )
      : null;
  if (deletableIds.length === 0) return { deletedIds, failedIds, error };
  onProgress?.(protectedIds.length, total);

  if (supportsIndexedDb()) {
    let db: IDBDatabase;
    try {
      db = await openDb();
    } catch (openError) {
      return { deletedIds, failedIds: [...uniqueIds], error: openError };
    }
    for (
      let offset = 0;
      offset < deletableIds.length;
      offset += DELETE_BATCH_SIZE
    ) {
      const batchIds = deletableIds.slice(offset, offset + DELETE_BATCH_SIZE);
      try {
        const tx = db.transaction(
          [ASSET_STORE_NAME, ASSET_SUMMARY_STORE_NAME],
          "readwrite",
        );
        const store = tx.objectStore(ASSET_STORE_NAME);
        const summaryStore = tx.objectStore(ASSET_SUMMARY_STORE_NAME);
        for (const id of batchIds) {
          store.delete(id);
          summaryStore.delete(id);
        }
        await transactionDone(tx);
        deletedIds.push(...batchIds);
        onProgress?.(protectedIds.length + deletedIds.length, total);
        if (offset + DELETE_BATCH_SIZE < deletableIds.length)
          await yieldForDeleteProgress();
      } catch (batchError) {
        error = batchError;
        failedIds.push(...deletableIds.slice(offset));
        break;
      }
    }
  } else {
    try {
      const removed = new Set(deletableIds);
      writeAssetFallback(
        readAssetFallback().filter((item) => !removed.has(item.id)),
      );
      deletedIds.push(...uniqueIds);
      onProgress?.(total, total);
    } catch (fallbackError) {
      return { deletedIds, failedIds: [...uniqueIds], error: fallbackError };
    }
  }

  if (deletedIds.length === 0) return { deletedIds, failedIds, error };

  const removed = new Set(deletedIds);
  const fallback = readAssetFallback();
  if (fallback.some((item) => removed.has(item.id))) {
    try {
      writeAssetFallback(fallback.filter((item) => !removed.has(item.id)));
    } catch {
      error = new Error(
        "主数据库已删除，但降级副本清理失败。请重试清理，勿视为全部删除成功。",
      );
    }
  }
  invalidateAssetMetricsCache(deletedIds);
  invalidateAssetRecordCache(deletedIds);
  revokeAssetObjectUrls(deletedIds);
  removeCachedAssetSummaries(deletedIds);
  notifyAssetsChanged();
  return { deletedIds, failedIds, error };
}

export async function removeAsset(id: string): Promise<void> {
  const result = await removeAssets([id]);
  if (result.error) throw result.error;
}

export async function renameAsset(id: string, name: string): Promise<void> {
  const nextName = name.trim();
  if (!nextName) throw new Error("请输入素材名称。");
  if (nextName.length > 80) throw new Error("素材名称不能超过 80 个字符。");

  if (supportsIndexedDb()) {
    let db: IDBDatabase | null = null;
    try {
      db = await openDb();
    } catch {
      db = null;
    }
    if (db) {
      const raw = await requestToPromise(
        db
          .transaction(ASSET_STORE_NAME, "readonly")
          .objectStore(ASSET_STORE_NAME)
          .get(id),
      );
      const existing = normalizeAssetRecord(raw);
      if (existing) {
        const updated: CanvasAssetRecord = { ...existing, name: nextName };
        const stored = await toStoredAssetRecord(updated);
        const tx = db.transaction(
          [ASSET_STORE_NAME, ASSET_SUMMARY_STORE_NAME],
          "readwrite",
        );
        tx.objectStore(ASSET_STORE_NAME).put(stored);
        tx.objectStore(ASSET_SUMMARY_STORE_NAME).put(toAssetSummary(updated));
        await transactionDone(tx);
        invalidateAssetMetricsCache([id]);
        invalidateAssetRecordCache([id]);
        updateCachedAssetSummaries([updated]);
        notifyAssetsChanged();
        return;
      }
      // A fallback-only record is handled below.
    }
  }

  const fallback = readAssetFallback();
  const index = fallback.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("素材不存在或已被删除。");
  const updated = { ...fallback[index], name: nextName };
  const next = [...fallback];
  next[index] = updated;
  writeAssetFallback(next);
  invalidateAssetMetricsCache([id]);
  invalidateAssetRecordCache([id]);
  updateCachedAssetSummaries([updated]);
  notifyAssetsChanged();
}

export async function clearAllAssets(): Promise<void> {
  const references = await collectReferencedAssetIds();
  if (references.size > 0) {
    throw new Error(
      `仍有 ${references.size} 项素材被画布引用。为避免破坏离线项目，已取消清空；请先清空相关画布或仅清理未使用素材。`,
    );
  }
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(
        [ASSET_STORE_NAME, ASSET_SUMMARY_STORE_NAME],
        "readwrite",
      );
      tx.objectStore(ASSET_STORE_NAME).clear();
      tx.objectStore(ASSET_SUMMARY_STORE_NAME).clear();
      await transactionDone(tx);
    } catch (error) {
      throw error instanceof Error ? error : new Error("清空素材失败。");
    }
  }
  writeAssetFallback([]);
  invalidateAssetMetricsCache();
  invalidateAssetRecordCache();
  revokeAllAssetObjectUrls();
  clearAssetSummaryCache();
  notifyAssetsChanged();
}
