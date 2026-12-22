export const DB_NAME = "mcyin-ai-canvas";
export const DB_VERSION = 1;
export const STORE_NAME = "projects";
export const ASSET_STORE_NAME = "assets";
export const ASSET_SUMMARY_STORE_NAME = "asset_summaries";
export const META_STORE_NAME = "project_metas";
export const PROJECT_CHUNK_STORE_NAME = "project_chunks";

let dbPromise: Promise<IDBDatabase> | null = null;

export function supportsIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function ensureStore(
  db: IDBDatabase,
  name: string,
  options: IDBObjectStoreParameters,
): void {
  if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options);
}

function openFreshDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        ensureStore(db, STORE_NAME, { keyPath: "id" });
        ensureStore(db, ASSET_STORE_NAME, { keyPath: "id" });
        ensureStore(db, ASSET_SUMMARY_STORE_NAME, { keyPath: "id" });
        ensureStore(db, PROJECT_CHUNK_STORE_NAME, { keyPath: "key" });
        ensureStore(db, META_STORE_NAME, { keyPath: "id" });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("无法打开本地数据库"));
      request.onblocked = () =>
        reject(new Error("本地数据库被其他标签页占用，请关闭其他标签页后重试"));
    } catch (error) {
      reject(error);
    }
  });
}

function deleteDatabaseRaw(): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(request.error ?? new Error("删除本地数据库失败"));
      request.onblocked = () =>
        reject(new Error("本地数据库被其他标签页占用，请关闭其他标签页后重试"));
    } catch (error) {
      reject(error);
    }
  });
}

export class DatabaseVersionMismatchError extends Error {
  constructor() {
    super(
      "本地数据格式与当前版本不匹配。请刷新页面，或在设置中确认清空并重建本地数据。",
    );
    this.name = "DatabaseVersionMismatchError";
  }
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    const opening = openFreshDb().catch((error: unknown) => {
      if ((error as { name?: string } | null)?.name === "VersionError") {
        throw new DatabaseVersionMismatchError();
      }
      throw error;
    });
    dbPromise = opening.catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("本地数据库操作失败"));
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
  } catch (error) {
    if (error instanceof DatabaseVersionMismatchError) throw error;
    return null;
  }
}

/** Destructive by design: only the explicit user-confirmed reset flow calls this. */
export async function deleteStorageDatabase(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) {
    try {
      (await pending).close();
    } catch {
      // The failed opening has no live connection to close.
    }
  }
  if (!supportsIndexedDb()) return;
  await deleteDatabaseRaw();
}
