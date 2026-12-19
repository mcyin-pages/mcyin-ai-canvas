import type { CanvasAssetRecord } from "../types";
import { ASSET_FALLBACK_KEY } from "./constants";
import { ASSET_STORE_NAME, openDb, requestToPromise, supportsIndexedDb, transactionDone } from "./db";
import { notifyAssetsChanged } from "./events";

export function readAssetFallback(): CanvasAssetRecord[] {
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

export function writeAssetFallback(assets: CanvasAssetRecord[]): void {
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