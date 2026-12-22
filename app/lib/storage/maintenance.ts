import { writeAssetFallback } from "./asset-fallback";
import { removeAssets } from "./asset-store";
import { clearAssetSummaryCache } from "./asset-summary-cache";
import { invalidateAssetRecordCache } from "./asset-record-cache";
import { invalidateAssetMetricsCache } from "./storage-metrics";
import {
  ASSET_FALLBACK_KEY,
  FALLBACK_KEY,
  PROMPT_LIBRARY_KEY,
  readRawStorage,
} from "./constants";
import {
  META_STORE_NAME,
  PROJECT_CHUNK_STORE_NAME,
  STORE_NAME,
  deleteStorageDatabase,
  getAvailableDb,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import { notifyAssetsChanged } from "./events";
import { invalidateStorageBreakdownCache } from "./breakdown";
import { readCacheKeys, scanStorage } from "./storage-scan";
import { projectIdFromChunkKey } from "./project-chunks";
import { resetPromptLibrary } from "./prompt-store";
import { clearProjectFallback, readProjectFallback } from "./project-fallback";

export { getStorageBreakdown, type StorageBreakdown } from "./breakdown";

export type CanvasCleanupResult = {
  removedProjectFallbackKeys: number;
  removedProjectFallbackBytes: number;
  removedStaleMetaCount: number;
  removedOrphanChunkCount: number;
  clearedCaches: number;
};

export type AssetCleanupResult = {
  removedAssets: number;
  removedAssetBytes: number;
  removedAssetFallbackKeys: number;
  removedAssetFallbackBytes: number;
  /** True when storage scanning failed and cleanup was skipped for safety. */
  scanIncomplete: boolean;
};

export type StorageResetResult = {
  rebuiltDatabase: boolean;
  clearedCaches: number;
  removedFallbackKeys: number;
};

/**
 * Cleans only canvas-related leftovers: stale project fallback, orphaned project
 * metadata / node chunks, and browser caches. Assets and prompts are untouched.
 */
export async function cleanupCanvasStorage(): Promise<CanvasCleanupResult> {
  const result: CanvasCleanupResult = {
    removedProjectFallbackKeys: 0,
    removedProjectFallbackBytes: 0,
    removedStaleMetaCount: 0,
    removedOrphanChunkCount: 0,
    clearedCaches: 0,
  };
  const db = await getAvailableDb();

  if (db) {
    try {
      const projectKeys = await requestToPromise(
        db
          .transaction(STORE_NAME, "readonly")
          .objectStore(STORE_NAME)
          .getAllKeys(),
      );
      const projectIds = new Set(projectKeys.map((key) => String(key)));
      for (const project of readProjectFallback()) projectIds.add(project.id);

      const [metaKeys, chunkKeys] = await Promise.all([
        requestToPromise(
          db
            .transaction(META_STORE_NAME, "readonly")
            .objectStore(META_STORE_NAME)
            .getAllKeys(),
        ),
        requestToPromise(
          db
            .transaction(PROJECT_CHUNK_STORE_NAME, "readonly")
            .objectStore(PROJECT_CHUNK_STORE_NAME)
            .getAllKeys(),
        ),
      ]);
      const staleMetaKeys = metaKeys.filter(
        (key) => !projectIds.has(String(key)),
      );
      const orphanChunkKeys = chunkKeys.filter((key) => {
        const projectId = projectIdFromChunkKey(String(key));
        return !projectId || !projectIds.has(projectId);
      });

      if (staleMetaKeys.length > 0 || orphanChunkKeys.length > 0) {
        const tx = db.transaction(
          [META_STORE_NAME, PROJECT_CHUNK_STORE_NAME],
          "readwrite",
        );
        const metaStore = tx.objectStore(META_STORE_NAME);
        for (const key of staleMetaKeys) metaStore.delete(key);
        const chunkStore = tx.objectStore(PROJECT_CHUNK_STORE_NAME);
        for (const key of orphanChunkKeys) chunkStore.delete(key);
        await transactionDone(tx);
        result.removedStaleMetaCount = staleMetaKeys.length;
        result.removedOrphanChunkCount = orphanChunkKeys.length;
      }
    } catch {
      // Best-effort canvas cleanup; browser cache cleanup below still runs.
    }
  }

  const cacheKeys = await readCacheKeys();
  for (const key of cacheKeys) {
    try {
      if (typeof caches !== "undefined" && (await caches.delete(key)))
        result.clearedCaches += 1;
    } catch {
      // Ignore cache deletion failures.
    }
  }
  invalidateStorageBreakdownCache();
  return result;
}

/**
 * Cleans only asset-library leftovers: unused or duplicate assets and the stale
 * asset fallback mirror. Canvas projects and prompts are untouched.
 */
export async function cleanupAssetStorage(): Promise<AssetCleanupResult> {
  const result: AssetCleanupResult = {
    removedAssets: 0,
    removedAssetBytes: 0,
    removedAssetFallbackKeys: 0,
    removedAssetFallbackBytes: 0,
    scanIncomplete: false,
  };
  const db = await getAvailableDb();
  const scan = await scanStorage(db);
  if (!scan.assetScanComplete) {
    result.scanIncomplete = true;
    return result;
  }
  const removeIds = new Set(scan.cleanableAssetIds);
  let assetsChanged = false;

  if (removeIds.size > 0) {
    const removal = await removeAssets([...removeIds]);
    if (removal.error) {
      throw removal.error instanceof Error
        ? removal.error
        : new Error("清理素材仅部分完成，请重试。");
    }
    result.removedAssets = removal.deletedIds.length;
    result.removedAssetBytes = scan.cleanableAssetBytes;
    assetsChanged = removal.deletedIds.length > 0;
  }

  if (assetsChanged) {
    invalidateAssetMetricsCache([...removeIds]);
    invalidateAssetRecordCache([...removeIds]);
    clearAssetSummaryCache();
    notifyAssetsChanged();
  }
  invalidateStorageBreakdownCache();
  return result;
}

/**
 * Fully resets local app storage: deletes the whole IndexedDB database (releasing
 * its on-disk backing files), clears fallback localStorage keys, the prompt library
 * and Cache Storage, then recreates an empty database. API Key and theme stay.
 */
export async function resetBrowserStorage(): Promise<StorageResetResult> {
  const result: StorageResetResult = {
    rebuiltDatabase: false,
    clearedCaches: 0,
    removedFallbackKeys: 0,
  };
  if (supportsIndexedDb()) {
    // Stop before touching any fallback/prompt data if the primary deletion fails.
    await deleteStorageDatabase();
  }
  const hadProjectFallback = readRawStorage(FALLBACK_KEY) !== null;
  const hadAssetFallback = readRawStorage(ASSET_FALLBACK_KEY) !== null;
  const hadPromptLibrary = readRawStorage(PROMPT_LIBRARY_KEY) !== null;
  const errors: string[] = [];
  try {
    clearProjectFallback();
    if (hadProjectFallback) result.removedFallbackKeys += 1;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  try {
    writeAssetFallback([]);
    if (hadAssetFallback) result.removedFallbackKeys += 1;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  try {
    resetPromptLibrary();
    if (hadPromptLibrary) result.removedFallbackKeys += 1;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  const cacheKeys = await readCacheKeys();
  for (const key of cacheKeys) {
    try {
      if (typeof caches !== "undefined" && (await caches.delete(key)))
        result.clearedCaches += 1;
    } catch {
      // Cache counts report verified deletions only.
    }
  }

  if (supportsIndexedDb()) {
    await openDb();
    result.rebuiltDatabase = true;
  }
  invalidateAssetMetricsCache();
  invalidateAssetRecordCache();
  clearAssetSummaryCache();
  notifyAssetsChanged();
  invalidateStorageBreakdownCache();
  if (errors.length)
    throw new AggregateError(
      errors.map((message) => new Error(message)),
      `重置仅部分完成：${errors.join("；")}`,
    );
  return result;
}
