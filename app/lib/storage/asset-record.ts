import type { CanvasAssetRecord, CanvasAssetSummary } from "../types";
import { acquireAssetObjectUrl } from "./asset-media";

export function normalizeAssetSummary(raw: unknown): CanvasAssetSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return null;
  return {
    id: record.id,
    name: typeof record.name === "string" ? record.name : "未命名素材",
    kind: record.kind === "video" ? "video" : "image",
    ...(typeof record.byteSize === "number" &&
    Number.isFinite(record.byteSize) &&
    record.byteSize >= 0
      ? { byteSize: record.byteSize }
      : {}),
    ...(typeof record.previewUrl === "string" && record.previewUrl
      ? { previewUrl: record.previewUrl }
      : {}),
    ...(typeof record.naturalWidth === "number" &&
    record.naturalWidth > 0 &&
    typeof record.naturalHeight === "number" &&
    record.naturalHeight > 0
      ? {
          naturalWidth: record.naturalWidth,
          naturalHeight: record.naturalHeight,
        }
      : {}),
    createdAt:
      typeof record.createdAt === "number" && Number.isFinite(record.createdAt)
        ? record.createdAt
        : 0,
  };
}

/** Materializes a stored Blob only on demand; summary scans use normalizeAssetSummary instead. */
export function normalizeAssetRecord(
  raw: unknown,
  owner?: string,
): CanvasAssetRecord | null {
  const summary = normalizeAssetSummary(raw);
  if (!summary || !raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const blob =
    typeof Blob !== "undefined" && record.blob instanceof Blob
      ? record.blob
      : null;
  const storedDataUrl =
    typeof record.dataUrl === "string" ? record.dataUrl : "";
  if (!blob && !storedDataUrl) return null;
  const dataUrl = blob
    ? acquireAssetObjectUrl(summary.id, blob, owner ?? `asset:${summary.id}`)
    : storedDataUrl;
  return {
    ...summary,
    dataUrl,
    ...(blob ? { blob } : {}),
    ...(typeof record.remoteUrl === "string" && record.remoteUrl
      ? { remoteUrl: record.remoteUrl }
      : {}),
  };
}
