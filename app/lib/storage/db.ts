import { normalizeProject, projectToMeta } from "../projects";

export const DB_NAME = "mcyin-ai-canvas";
export const DB_VERSION = 3;
export const STORE_NAME = "projects";
export const ASSET_STORE_NAME = "assets";
export const META_STORE_NAME = "project_metas";

let dbPromise: Promise<IDBDatabase> | null = null;

export function supportsIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

export function openDb(): Promise<IDBDatabase> {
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

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("本地数据库操作失败"));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("本地数据库操作失败"));
    tx.onabort = () => reject(tx.error ?? new Error("本地数据库操作被中断"));
  });
}

export async function getAvailableDb(): Promise<IDBDatabase | null> {
  if (!supportsIndexedDb()) return null;
  try {
    return await openDb();
  } catch {
    return null;
  }
}

export function resetStorageConnectionForTests(): void {
  const pending = dbPromise;
  dbPromise = null;
  void pending?.then((db) => db.close()).catch(() => {});
}

export async function deleteStorageDatabase(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) {
    try {
      (await pending).close();
    } catch {
      // Connection never opened; nothing to close.
    }
  }
  if (!supportsIndexedDb()) return;
  await new Promise<void>((resolve, reject) => {
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("重建本地数据库失败"));
      request.onblocked = () => reject(new Error("本地数据库被其他标签页占用，请关闭其他标签页后重试"));
    } catch (error) {
      reject(error);
    }
  });
}