import { scanFallbackStorage } from "./storage-fallback-scan";
import { scanIndexedDb } from "./storage-project-scan";
import type { StorageScan } from "./storage-scan-types";

export type { StorageScan } from "./storage-scan-types";

export async function scanStorage(
  db: IDBDatabase | null,
): Promise<StorageScan> {
  return db ? scanIndexedDb(db) : scanFallbackStorage();
}

export async function readCacheKeys(): Promise<string[]> {
  try {
    if (typeof caches === "undefined") return [];
    return await caches.keys();
  } catch {
    return [];
  }
}
