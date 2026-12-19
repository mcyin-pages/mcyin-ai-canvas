import type { CanvasAssetRecord, Project } from "./types";
import { normalizeProject } from "./projects";

const DB_NAME = "mcyin-ai-canvas";
const DB_VERSION = 2;
const STORE_NAME = "projects";
const ASSET_STORE_NAME = "assets";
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
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains(ASSET_STORE_NAME)) {
            db.createObjectStore(ASSET_STORE_NAME, { keyPath: "id" });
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
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("保存失败"));
        tx.onabort = () => reject(tx.error ?? new Error("保存被中断"));
      });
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
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("删除失败"));
        tx.onabort = () => reject(tx.error ?? new Error("删除被中断"));
      });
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
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("清空失败"));
      });
    } catch {
      // Ignore and clear fallback below.
    }
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    // Ignore storage access errors.
  }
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
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(ASSET_STORE_NAME, "readwrite");
        tx.objectStore(ASSET_STORE_NAME).put(asset);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("保存素材失败"));
        tx.onabort = () => reject(tx.error ?? new Error("保存素材被中断"));
      });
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
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(ASSET_STORE_NAME, "readwrite");
        tx.objectStore(ASSET_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("删除素材失败"));
        tx.onabort = () => reject(tx.error ?? new Error("删除素材被中断"));
      });
    } catch {
      // Ignore and clean fallback below.
    }
  }
  const fallback = readAssetFallback();
  if (fallback.some((item) => item.id === id)) {
    try {
      localStorage.setItem(ASSET_FALLBACK_KEY, JSON.stringify(fallback.filter((item) => item.id !== id)));
    } catch {
      // Ignore storage access errors.
    }
  }
  notifyAssetsChanged();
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
