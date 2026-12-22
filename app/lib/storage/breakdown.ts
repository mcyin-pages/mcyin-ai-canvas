import {
  ASSETS_CHANGED_EVENT,
  ASSET_FALLBACK_KEY,
  FALLBACK_KEY,
  PROJECTS_CHANGED_EVENT,
  PROMPTS_CHANGED_EVENT,
  readRawStorage,
} from "./constants";
import { getAvailableDb } from "./db";
import { getPromptLibraryStats } from "./prompt-store";
import { readCacheKeys, scanStorage } from "./storage-scan";
import { serializedBytes } from "./storage-metrics";

export type StorageBreakdown = {
  projectCount: number;
  projectBytes: number;
  assetCount: number;
  assetBytes: number;
  promptCount: number;
  promptBytes: number;
  unusedAssetCount: number;
  unusedAssetBytes: number;
  duplicateAssetCount: number;
  duplicateAssetBytes: number;
  cleanableAssetCount: number;
  cleanableAssetBytes: number;
  /** False when project references or the asset store could not be scanned completely. */
  assetScanComplete: boolean;
  projectFallbackBytes: number;
  cleanableProjectFallbackBytes: number;
  assetFallbackBytes: number;
  cleanableAssetFallbackBytes: number;
  staleMetaCount: number;
  staleMetaBytes: number;
  orphanChunkCount: number;
  orphanChunkBytes: number;
  cacheCount: number;
};

let breakdownCache: StorageBreakdown | null = null;
let breakdownInFlight: {
  version: number;
  promise: Promise<StorageBreakdown>;
} | null = null;
let breakdownVersion = 0;
let cacheInvalidationBound = false;

export function invalidateStorageBreakdownCache(): void {
  breakdownVersion += 1;
  breakdownCache = null;
  breakdownInFlight = null;
}

function bindBreakdownInvalidation(): void {
  if (cacheInvalidationBound || typeof window === "undefined") return;
  cacheInvalidationBound = true;
  const invalidate = () => invalidateStorageBreakdownCache();
  window.addEventListener(ASSETS_CHANGED_EVENT, invalidate);
  window.addEventListener(PROMPTS_CHANGED_EVENT, invalidate);
  window.addEventListener(PROJECTS_CHANGED_EVENT, invalidate);
  window.addEventListener("storage", invalidate);
}

async function computeStorageBreakdown(): Promise<StorageBreakdown> {
  const [db, cacheKeys] = await Promise.all([
    getAvailableDb(),
    readCacheKeys(),
  ]);
  const scan = await scanStorage(db);
  const promptStats = getPromptLibraryStats();

  const projectRaw = readRawStorage(FALLBACK_KEY);
  const assetRaw = readRawStorage(ASSET_FALLBACK_KEY);
  let projectFallbackBytes = 0;
  let cleanableProjectFallbackBytes = 0;
  let assetFallbackBytes = 0;
  let cleanableAssetFallbackBytes = 0;
  if (projectRaw) {
    const bytes = serializedBytes(projectRaw);
    projectFallbackBytes = bytes;
    // Only stale when IndexedDB has the authoritative copy; otherwise it is live data.
    if (db && scan.idbProjectCount > 0) cleanableProjectFallbackBytes = bytes;
  }
  if (assetRaw) {
    const bytes = serializedBytes(assetRaw);
    assetFallbackBytes = bytes;
    // Fallback assets are ignored as soon as IndexedDB is readable.
    if (db) cleanableAssetFallbackBytes = bytes;
  }

  return {
    projectCount: scan.projectCount,
    projectBytes: scan.projectBytes,
    assetCount: scan.assetCount,
    assetBytes: scan.assetBytes,
    promptCount: promptStats.count,
    promptBytes: promptStats.bytes,
    unusedAssetCount: scan.unusedAssetCount,
    unusedAssetBytes: scan.unusedAssetBytes,
    duplicateAssetCount: scan.duplicateAssetCount,
    duplicateAssetBytes: scan.duplicateAssetBytes,
    cleanableAssetCount: scan.cleanableAssetIds.length,
    cleanableAssetBytes: scan.cleanableAssetBytes,
    assetScanComplete: scan.assetScanComplete,
    projectFallbackBytes,
    cleanableProjectFallbackBytes,
    assetFallbackBytes,
    cleanableAssetFallbackBytes,
    staleMetaCount: scan.staleMetaCount,
    staleMetaBytes: scan.staleMetaBytes,
    orphanChunkCount: scan.orphanChunkCount,
    orphanChunkBytes: scan.orphanChunkBytes,
    cacheCount: cacheKeys.length,
  };
}

export async function getStorageBreakdown(
  options: { force?: boolean } = {},
): Promise<StorageBreakdown> {
  bindBreakdownInvalidation();
  if (!options.force) {
    if (breakdownCache) return breakdownCache;
    if (breakdownInFlight) return breakdownInFlight.promise;
  } else {
    breakdownVersion += 1;
  }
  const version = breakdownVersion;
  const promise = computeStorageBreakdown();
  breakdownInFlight = { version, promise };
  try {
    const result = await promise;
    // Do not cache an incomplete asset scan; a later open/retry should rescan.
    if (version === breakdownVersion && result.assetScanComplete)
      breakdownCache = result;
    return result;
  } finally {
    if (breakdownInFlight?.promise === promise) breakdownInFlight = null;
  }
}
