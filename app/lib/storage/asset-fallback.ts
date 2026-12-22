import type { CanvasAssetRecord } from "../types";
import { ASSET_FALLBACK_KEY } from "./constants";
import { normalizeAssetRecord } from "./asset-record";

export function readAssetFallback(): CanvasAssetRecord[] {
  try {
    const raw = localStorage.getItem(ASSET_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((raw) => normalizeAssetRecord(raw))
      .filter((item): item is CanvasAssetRecord => Boolean(item));
  } catch {
    return [];
  }
}

export function writeAssetFallback(assets: CanvasAssetRecord[]): void {
  try {
    if (assets.length === 0) localStorage.removeItem(ASSET_FALLBACK_KEY);
    else localStorage.setItem(ASSET_FALLBACK_KEY, JSON.stringify(assets));
  } catch {
    throw new Error("浏览器存储空间不足或不可写，素材尚未保存。");
  }
}
