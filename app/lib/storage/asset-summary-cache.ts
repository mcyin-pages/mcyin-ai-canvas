import type { CanvasAssetRecord, CanvasAssetSummary } from "../types";

let assetSummaryCache: CanvasAssetSummary[] | null = null;

export function toAssetSummary(asset: CanvasAssetRecord): CanvasAssetSummary {
  return {
    id: asset.id,
    name: asset.name,
    kind: asset.kind ?? "image",
    ...((asset.byteSize ?? asset.blob?.size) !== undefined
      ? { byteSize: asset.byteSize ?? asset.blob?.size }
      : {}),
    ...(asset.previewUrl ? { previewUrl: asset.previewUrl } : {}),
    ...(asset.naturalWidth && asset.naturalHeight
      ? { naturalWidth: asset.naturalWidth, naturalHeight: asset.naturalHeight }
      : {}),
    createdAt: asset.createdAt,
  };
}

function sortSummaries(summaries: CanvasAssetSummary[]): CanvasAssetSummary[] {
  return [...summaries].sort((a, b) => b.createdAt - a.createdAt);
}

export function getCachedAssetSummaries(): CanvasAssetSummary[] | null {
  return assetSummaryCache;
}

export function setCachedAssetSummaries(
  summaries: CanvasAssetSummary[],
): CanvasAssetSummary[] {
  assetSummaryCache = sortSummaries(summaries);
  return assetSummaryCache;
}

export function updateCachedAssetSummaries(records: CanvasAssetRecord[]): void {
  if (!assetSummaryCache) return;
  if (records.length === 0) return;
  const byId = new Map(
    assetSummaryCache.map((summary) => [summary.id, summary]),
  );
  for (const record of records) byId.set(record.id, toAssetSummary(record));
  assetSummaryCache = sortSummaries([...byId.values()]);
}

export function removeCachedAssetSummaries(ids: string[]): void {
  if (!assetSummaryCache) return;
  const removing = new Set(ids);
  assetSummaryCache = assetSummaryCache.filter(
    (summary) => !removing.has(summary.id),
  );
}

export function clearAssetSummaryCache(): void {
  assetSummaryCache = null;
}
