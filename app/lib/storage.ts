import type { CanvasAssetRecord, Project, ProjectMeta } from "./types";
import { normalizeProject, projectToMeta } from "./projects";

const DB_NAME = "mcyin-ai-canvas";
const DB_VERSION = 3;
const STORE_NAME = "projects";
const ASSET_STORE_NAME = "assets";
const META_STORE_NAME = "project_metas";
const FALLBACK_KEY = "mcyin:projects:fallback";
const ASSET_FALLBACK_KEY = "mcyin:assets:fallback";
export const ASSETS_CHANGED_EVENT = "mcyin:assets-changed";

function notifyAssetsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ASSETS_CHANGED_EVENT));
  }
}

function subscribeAssetsChanged(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(ASSETS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ASSETS_CHANGED_EVENT, listener);
}

export { subscribeAssetsChanged };

let dbPromise: Promise<IDBDatabase> | null = null;

function supportsIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          const tx = request.transaction;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains(ASSET_STORE_NAME)) {
            db.createObjectStore(ASSET_STORE_NAME, { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains(META_STORE_NAME)) {
            const metaStore = db.createObjectStore(META_STORE_NAME, { keyPath: "id" });
            // Backfill lightweight metadata for canvases saved before this store existed.
            if (tx && db.objectStoreNames.contains(STORE_NAME)) {
              const cursorRequest = tx.objectStore(STORE_NAME).openCursor();
              cursorRequest.onsuccess = () => {
                const cursor = cursorRequest.result;
                if (!cursor) return;
                const normalized = normalizeProject(cursor.value);
                if (normalized) metaStore.put(projectToMeta(normalized));
                cursor.continue();
              };
            }
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("无法打开本地数据库"));
        request.onblocked = () => reject(new Error("本地数据库被其他标签页占用"));
      } catch (error) {
        reject(error);
      }
    });
  }
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("本地数据库操作失败"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("本地数据库操作失败"));
    tx.onabort = () => reject(tx.error ?? new Error("本地数据库操作被中断"));
  });
}

function readFallback(): Project[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeProject).filter((item): item is Project => Boolean(item));
  } catch {
    return [];
  }
}

function writeFallback(projects: Project[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(projects));
  } catch {
    throw new Error("浏览器存储空间不足，请删除部分含大图的画布后重试。");
  }
}

function sortMetas(metas: ProjectMeta[]): ProjectMeta[] {
  return [...metas].sort((a, b) => b.updatedAt - a.updatedAt);
}

async function persistMetas(db: IDBDatabase, metas: ProjectMeta[]): Promise<void> {
  try {
    const tx = db.transaction(META_STORE_NAME, "readwrite");
    const store = tx.objectStore(META_STORE_NAME);
    store.clear();
    for (const meta of metas) store.put(meta);
    await transactionDone(tx);
  } catch {
    // Metadata is a cached index; failures are recovered on the next read.
  }
}

export async function loadAllProjects(): Promise<Project[]> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, "readonly");
      const all = await requestToPromise(tx.objectStore(STORE_NAME).getAll());
      const normalized = (all as unknown[]).map(normalizeProject).filter((item): item is Project => Boolean(item));
      if (normalized.length > 0) {
        return normalized.sort((a, b) => b.updatedAt - a.updatedAt);
      }
    } catch {
      // Fall back to localStorage below.
    }
  }
  return readFallback().sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Loads only the lightweight project cards list (no nodes, edges or embedded media).
 * The metadata store is kept in sync on every write, avoiding a full parse of every
 * canvas — and every base64 image inside them — just to render lists.
 */
export async function loadProjectMetas(): Promise<ProjectMeta[]> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([META_STORE_NAME, STORE_NAME], "readonly");
      const [stored, keys] = await Promise.all([
        requestToPromise(tx.objectStore(META_STORE_NAME).getAll()),
        requestToPromise(tx.objectStore(STORE_NAME).getAllKeys()),
      ]);
      const keySet = new Set(keys.map((key) => String(key)));
      if (keySet.size === 0) {
        // Same rule as loadAllProjects: an empty IndexedDB falls back to legacy localStorage data.
        return sortMetas(readFallback().map(projectToMeta));
      }
      const valid = (stored as ProjectMeta[]).filter(
        (meta) => meta && typeof meta.id === "string" && keySet.has(meta.id),
      );
      if (valid.length >= keySet.size) {
        return sortMetas(valid);
      }
      // Metadata store was missing entries (e.g. from an interrupted upgrade): rebuild lazily.
      const fullTx = db.transaction(STORE_NAME, "readonly");
      const all = await requestToPromise(fullTx.objectStore(STORE_NAME).getAll());
      const rebuilt = (all as unknown[])
        .map(normalizeProject)
        .filter((item): item is Project => Boolean(item))
        .map(projectToMeta);
      void persistMetas(db, rebuilt);
      return sortMetas(rebuilt);
    } catch {
      // Fall back to localStorage below.
    }
  }
  return sortMetas(readFallback().map(projectToMeta));
}

export async function loadProject(id: string): Promise<Project | null> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, "readonly");
      const record = await requestToPromise(tx.objectStore(STORE_NAME).get(id));
      if (record) return normalizeProject(record);
    } catch {
      // Fall through to localStorage.
    }
  }
  return readFallback().find((project) => project.id === id) ?? null;
}

export async function putProject(project: Project): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).put(project);
      tx.objectStore(META_STORE_NAME).put(projectToMeta(project));
      await transactionDone(tx);
      return;
    } catch (error) {
      // Some privacy modes expose indexedDB but reject writes. Try localStorage.
      try {
        const fallback = readFallback().filter((item) => item.id !== project.id);
        fallback.push(project);
        writeFallback(fallback);
        return;
      } catch {
        throw error instanceof Error ? error : new Error("保存画布失败");
      }
    }
  }
  const fallback = readFallback().filter((item) => item.id !== project.id);
  fallback.push(project);
  writeFallback(fallback);
}

export async function removeProject(id: string): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.objectStore(META_STORE_NAME).delete(id);
      await transactionDone(tx);
    } catch {
      // Also make sure the fallback mirror is cleaned up.
    }
  }
  const fallback = readFallback();
  if (fallback.some((item) => item.id === id)) {
    writeFallback(fallback.filter((item) => item.id !== id));
  }
}

export async function clearAllProjects(): Promise<void> {
  if (supportsIndexedDb()) {
    const db = await openDb();
    const tx = db.transaction([STORE_NAME, META_STORE_NAME, ASSET_STORE_NAME], "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.objectStore(META_STORE_NAME).clear();
    tx.objectStore(ASSET_STORE_NAME).clear();
    await transactionDone(tx);
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
    localStorage.removeItem(ASSET_FALLBACK_KEY);
  } catch {
    // Ignore storage access errors.
  }
  notifyAssetsChanged();
}

/* --------------------------------- Assets --------------------------------- */

function readAssetFallback(): CanvasAssetRecord[] {
  try {
    const raw = localStorage.getItem(ASSET_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CanvasAssetRecord =>
        Boolean(item && typeof item.id === "string" && typeof item.dataUrl === "string"),
    );
  } catch {
    return [];
  }
}

function writeAssetFallback(assets: CanvasAssetRecord[]): void {
  try {
    if (assets.length === 0) localStorage.removeItem(ASSET_FALLBACK_KEY);
    else localStorage.setItem(ASSET_FALLBACK_KEY, JSON.stringify(assets));
  } catch {
    // Ignore storage access errors.
  }
}

export async function listAssets(): Promise<CanvasAssetRecord[]> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(ASSET_STORE_NAME, "readonly");
      const all = await requestToPromise(tx.objectStore(ASSET_STORE_NAME).getAll());
      const records = (all as CanvasAssetRecord[]).filter((item) => item && typeof item.id === "string");
      return records.sort((a, b) => b.createdAt - a.createdAt);
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  return readAssetFallback().sort((a, b) => b.createdAt - a.createdAt);
}

export async function putAsset(asset: CanvasAssetRecord): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(ASSET_STORE_NAME, "readwrite");
      tx.objectStore(ASSET_STORE_NAME).put(asset);
      await transactionDone(tx);
      notifyAssetsChanged();
      return;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  const fallback = readAssetFallback().filter((item) => item.id !== asset.id);
  fallback.push(asset);
  try {
    localStorage.setItem(ASSET_FALLBACK_KEY, JSON.stringify(fallback));
  } catch {
    throw new Error("浏览器存储空间不足，无法保存素材。");
  }
  notifyAssetsChanged();
}

export async function removeAsset(id: string): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(ASSET_STORE_NAME, "readwrite");
      tx.objectStore(ASSET_STORE_NAME).delete(id);
      await transactionDone(tx);
    } catch {
      // Ignore and clean fallback below.
    }
  }
  const fallback = readAssetFallback();
  if (fallback.some((item) => item.id === id)) {
    writeAssetFallback(fallback.filter((item) => item.id !== id));
  }
  notifyAssetsChanged();
}

/* -------------------------- Storage maintenance --------------------------- */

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

async function analyzeAssets(assets: CanvasAssetRecord[], referenced: Set<string>) {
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

async function getAvailableDb(): Promise<IDBDatabase | null> {
  if (!supportsIndexedDb()) return null;
  try {
    return await openDb();
  } catch {
    return null;
  }
}

function readRawStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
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
  const assetAnalysis = await analyzeAssets(assets, referenced);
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
  const analysis = await analyzeAssets(assets, referenced);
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
      try {
        localStorage.removeItem(key);
        result.removedFallbackKeys += 1;
        result.removedFallbackBytes += serializedBytes(raw);
      } catch {
        // Ignore storage access errors.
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

export function resetStorageConnectionForTests(): void {
  dbPromise = null;
}

export function downloadProjectJson(project: Project): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${project.name.replace(/[\\/:*?"<>|]+/g, "-") || "mcyin-project"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}