import type { CanvasAssetRecord, Project } from "../types";
import { listAssets, readAssetFallback, writeAssetFallback } from "./asset-store";
import {
  ASSET_FALLBACK_KEY,
  FALLBACK_KEY,
  readRawStorage,
  removeStorageKey,
} from "./constants";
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

export type StorageBreakdown = {
  projectCount: number;
  projectBytes: number;
  assetCount: number;
  assetBytes: number;
  unusedAssetCount: number;
  unusedAssetBytes: number;
  duplicateAssetCount: number;
  duplicateAssetBytes: number;
  cleanableAssetCount: number;
  cleanableAssetBytes: number;
  fallbackBytes: number;
  cleanableFallbackBytes: number;
  cacheCount: number;
};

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

function serializedBytes(value: unknown): number {
  try {
    const text = typeof value === "string" ? value : JSON.stringify(value);
    if (!text) return 0;
    return new Blob([text]).size;
  } catch {
    return 0;
  }
}

function collectMediaUrls(value: unknown, out: Set<string>, depth = 0): void {
  if (value == null || depth > 8) return;
  if (typeof value === "string") {
    if (value.length > 16 && (value.startsWith("data:") || value.startsWith("blob:") || value.startsWith("http"))) {
      out.add(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectMediaUrls(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectMediaUrls(item, out, depth + 1);
    }
  }
}

function collectReferencedMedia(projects: Project[]): Set<string> {
  const urls = new Set<string>();
  for (const project of projects) {
    for (const node of project.nodes) collectMediaUrls(node.data, urls);
  }
  return urls;
}

function analyzeAssets(assets: CanvasAssetRecord[], referenced: Set<string>) {
  const sorted = [...assets].sort((a, b) => b.createdAt - a.createdAt);
  const seen = new Set<string>();
  const cleanableIds: string[] = [];
  let unusedAssetCount = 0;
  let unusedAssetBytes = 0;
  let duplicateAssetCount = 0;
  let duplicateAssetBytes = 0;
  let assetBytes = 0;
  for (const asset of sorted) {
    const bytes = serializedBytes(asset);
    assetBytes += bytes;
    const duplicate = seen.has(asset.dataUrl);
    seen.add(asset.dataUrl);
    if (duplicate) {
      duplicateAssetCount += 1;
      duplicateAssetBytes += bytes;
      cleanableIds.push(asset.id);
    } else if (!referenced.has(asset.dataUrl)) {
      unusedAssetCount += 1;
      unusedAssetBytes += bytes;
      cleanableIds.push(asset.id);
    }
  }
  return {
    assetCount: assets.length,
    assetBytes,
    unusedAssetCount,
    unusedAssetBytes,
    duplicateAssetCount,
    duplicateAssetBytes,
    cleanableIds,
    cleanableAssetBytes: unusedAssetBytes + duplicateAssetBytes,
  };
}

async function countIdbProjects(db: IDBDatabase): Promise<number> {
  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    return await requestToPromise(tx.objectStore(STORE_NAME).count());
  } catch {
    return 0;
  }
}

async function readCacheKeys(): Promise<string[]> {
  try {
    if (typeof caches === "undefined") return [];
    return await caches.keys();
  } catch {
    return [];
  }
}

export async function getStorageBreakdown(): Promise<StorageBreakdown> {
  const [projects, assets, db, cacheKeys] = await Promise.all([
    loadAllProjects(),
    listAssets(),
    getAvailableDb(),
    readCacheKeys(),
  ]);
  const referenced = collectReferencedMedia(projects);
  const assetAnalysis = analyzeAssets(assets, referenced);
  const idbProjectCount = db ? await countIdbProjects(db) : 0;
  let projectBytes = 0;
  for (const project of projects) projectBytes += serializedBytes(project);

  const projectRaw = readRawStorage(FALLBACK_KEY);
  const assetRaw = readRawStorage(ASSET_FALLBACK_KEY);
  let fallbackBytes = 0;
  let cleanableFallbackBytes = 0;
  if (projectRaw) {
    const bytes = serializedBytes(projectRaw);
    fallbackBytes += bytes;
    // Only stale when IndexedDB has the authoritative copy; otherwise it is live data.
    if (db && idbProjectCount > 0) cleanableFallbackBytes += bytes;
  }
  if (assetRaw) {
    const bytes = serializedBytes(assetRaw);
    fallbackBytes += bytes;
    // listAssets() ignores the fallback as soon as IndexedDB is readable.
    if (db) cleanableFallbackBytes += bytes;
  }

  return {
    projectCount: projects.length,
    projectBytes,
    assetCount: assetAnalysis.assetCount,
    assetBytes: assetAnalysis.assetBytes,
    unusedAssetCount: assetAnalysis.unusedAssetCount,
    unusedAssetBytes: assetAnalysis.unusedAssetBytes,
    duplicateAssetCount: assetAnalysis.duplicateAssetCount,
    duplicateAssetBytes: assetAnalysis.duplicateAssetBytes,
    cleanableAssetCount: assetAnalysis.cleanableIds.length,
    cleanableAssetBytes: assetAnalysis.cleanableAssetBytes,
    fallbackBytes,
    cleanableFallbackBytes,
    cacheCount: cacheKeys.length,
  };
}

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