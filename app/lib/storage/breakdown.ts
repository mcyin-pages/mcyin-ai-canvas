import type { CanvasAssetRecord, Project } from "../types";
import { listAssets } from "./asset-store";
import { ASSET_FALLBACK_KEY, FALLBACK_KEY, readRawStorage } from "./constants";
import { STORE_NAME, getAvailableDb, requestToPromise } from "./db";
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

export function serializedBytes(value: unknown): number {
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

export function collectReferencedMedia(projects: Project[]): Set<string> {
  const urls = new Set<string>();
  for (const project of projects) {
    for (const node of project.nodes) collectMediaUrls(node.data, urls);
  }
  return urls;
}

export function analyzeAssets(assets: CanvasAssetRecord[], referenced: Set<string>) {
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

export async function countIdbProjects(db: IDBDatabase): Promise<number> {
  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    return await requestToPromise(tx.objectStore(STORE_NAME).count());
  } catch {
    return 0;
  }
}

export async function readCacheKeys(): Promise<string[]> {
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
