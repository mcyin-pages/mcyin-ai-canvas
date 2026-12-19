import { listAssets, readAssetFallback, writeAssetFallback } from "./asset-store";
import { ASSET_FALLBACK_KEY, FALLBACK_KEY, readRawStorage, removeStorageKey } from "./constants";
import {
  ASSET_STORE_NAME,
  META_STORE_NAME,
  STORE_NAME,
  deleteStorageDatabase,
  getAvailableDb,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import { notifyAssetsChanged } from "./events";
import { loadAllProjects } from "./project-store";
import {
  analyzeAssets,
  collectReferencedMedia,
  countIdbProjects,
  readCacheKeys,
  serializedBytes,
} from "./breakdown";

export { getStorageBreakdown, type StorageBreakdown } from "./breakdown";
export type StorageCleanupResult = {
  removedAssets: number;
  removedAssetBytes: number;
  removedFallbackKeys: number;
  removedFallbackBytes: number;
  clearedCaches: number;
};

export type StorageResetResult = {
  rebuiltDatabase: boolean;
  clearedCaches: number;
  removedFallbackKeys: number;
};

export async function cleanupBrowserStorage(): Promise<StorageCleanupResult> {
  const result: StorageCleanupResult = {
    removedAssets: 0,
    removedAssetBytes: 0,
    removedFallbackKeys: 0,
    removedFallbackBytes: 0,
    clearedCaches: 0,
  };
  const [projects, assets, db] = await Promise.all([loadAllProjects(), listAssets(), getAvailableDb()]);
  const referenced = collectReferencedMedia(projects);
  const analysis = analyzeAssets(assets, referenced);
  const removeIds = new Set(analysis.cleanableIds);

  if (removeIds.size > 0) {
    const removedRecords = assets.filter((asset) => removeIds.has(asset.id));
    result.removedAssets = removedRecords.length;
    for (const asset of removedRecords) result.removedAssetBytes += serializedBytes(asset);
    if (db) {
      try {
        const tx = db.transaction(ASSET_STORE_NAME, "readwrite");
        const store = tx.objectStore(ASSET_STORE_NAME);
        for (const id of removeIds) store.delete(id);
        await transactionDone(tx);
      } catch {
        // Fallback cleanup below still runs.
      }
    }
    const fallbackAssets = readAssetFallback();
    if (fallbackAssets.some((asset) => removeIds.has(asset.id))) {
      writeAssetFallback(fallbackAssets.filter((asset) => !removeIds.has(asset.id)));
    }
    notifyAssetsChanged();
  }

  if (db) {
    const removeKey = (key: string) => {
      const raw = readRawStorage(key);
      if (raw === null) return;
      if (removeStorageKey(key)) {
        result.removedFallbackKeys += 1;
        result.removedFallbackBytes += serializedBytes(raw);
      }
    };
    const idbProjectCount = await countIdbProjects(db);
    if (idbProjectCount > 0) removeKey(FALLBACK_KEY);
    removeKey(ASSET_FALLBACK_KEY);

    // Drop metadata entries whose project no longer exists.
    try {
      const tx = db.transaction([META_STORE_NAME, STORE_NAME], "readonly");
      const [metaKeys, projectKeys] = await Promise.all([
        requestToPromise(tx.objectStore(META_STORE_NAME).getAllKeys()),
        requestToPromise(tx.objectStore(STORE_NAME).getAllKeys()),
      ]);
      const projectKeySet = new Set(projectKeys.map((key) => String(key)));
      const staleKeys = metaKeys.filter((key) => !projectKeySet.has(String(key)));
      if (staleKeys.length > 0) {
        const cleanTx = db.transaction(META_STORE_NAME, "readwrite");
        const metaStore = cleanTx.objectStore(META_STORE_NAME);
        for (const key of staleKeys) metaStore.delete(key);
        await transactionDone(cleanTx);
      }
    } catch {
      // Best-effort metadata cleanup.
    }
  }

  const cacheKeys = await readCacheKeys();
  for (const key of cacheKeys) {
    try {
      if (typeof caches !== "undefined" && (await caches.delete(key))) result.clearedCaches += 1;
    } catch {
      // Ignore cache deletion failures.
    }
  }

  return result;
}

/**
 * Fully resets local app storage: deletes the whole IndexedDB database (releasing
 * its on-disk backing files), clears fallback localStorage keys and Cache Storage,
 * then recreates an empty database. User preferences such as API Key and theme stay.
 */
export async function resetBrowserStorage(): Promise<StorageResetResult> {
  const result: StorageResetResult = {
    rebuiltDatabase: false,
    clearedCaches: 0,
    removedFallbackKeys: 0,
  };
  let deleteError: unknown = null;
  try {
    await deleteStorageDatabase();
  } catch (error) {
    deleteError = error;
  }

  if (removeStorageKey(FALLBACK_KEY)) result.removedFallbackKeys += 1;
  if (removeStorageKey(ASSET_FALLBACK_KEY)) result.removedFallbackKeys += 1;

  const cacheKeys = await readCacheKeys();
  for (const key of cacheKeys) {
    try {
      if (typeof caches !== "undefined" && (await caches.delete(key))) result.clearedCaches += 1;
    } catch {
      // Ignore cache deletion failures.
    }
  }

  if (!deleteError && supportsIndexedDb()) {
    try {
      await openDb();
      result.rebuiltDatabase = true;
    } catch {
      // The database is created lazily on the next operation.
    }
  }
  notifyAssetsChanged();
  if (deleteError) throw deleteError;
  return result;
}
