import { formatBytes } from "../../lib/format";
import type { StorageBreakdown } from "../../lib/storage";
import { StorageCleanupCard } from "./StorageCleanupCard";

type AssetStorageCardProps = {
  breakdown: StorageBreakdown | null;
  analyzing: boolean;
  hasCleanable: boolean;
  cleanableParts: string[];
  cleanableBytes: number;
  cleaning: boolean;
  onCleanup: () => void;
};

/** Asset-only cleanup card: unused / duplicate assets and stale asset fallback. */
export function AssetStorageCard({
  breakdown,
  analyzing,
  hasCleanable,
  cleanableParts,
  cleanableBytes,
  cleaning,
  onCleanup,
}: AssetStorageCardProps) {
  const activeBytes = breakdown ? breakdown.assetBytes : 0;
  const scanIncomplete = breakdown ? !breakdown.assetScanComplete : false;

  const stats = breakdown
    ? [
        {
          label: "素材库",
          value: `${breakdown.assetCount} 个 · ${formatBytes(breakdown.assetBytes)}`,
          valueTestId: "settings-asset-bytes",
        },
        {
          label: "未使用 / 重复",
          value: scanIncomplete
            ? "扫描未完成"
            : `${breakdown.unusedAssetCount} / ${breakdown.duplicateAssetCount}${
                breakdown.unusedAssetBytes + breakdown.duplicateAssetBytes > 0
                  ? ` · ${formatBytes(breakdown.unusedAssetBytes + breakdown.duplicateAssetBytes)}`
                  : ""
              }`,
        },
        {
          label: "素材残留缓存",
          value:
            breakdown.cleanableAssetFallbackBytes > 0
              ? formatBytes(breakdown.cleanableAssetFallbackBytes)
              : "无残留",
        },
      ]
    : null;

  const summary = breakdown
    ? scanIncomplete
      ? "存储扫描未完成，暂时无法判断可清理素材，请稍后重试。"
      : hasCleanable
        ? `可清理：${cleanableParts.join(" · ")}${
            cleanableBytes > 0 ? `，约 ${formatBytes(cleanableBytes)}` : ""
          }。`
        : activeBytes > 0
          ? `当前没有可清理的冗余素材；正在使用的 ${breakdown.assetCount} 个素材约 ${formatBytes(activeBytes)} 会保留。`
          : "当前没有可清理的素材冗余数据。"
    : null;

  return (
    <StorageCleanupCard
      title="素材库清理"
      description="清理未被任何画布引用的素材、重复素材与残留的素材缓存；不会删除画布，也不影响提示词库。"
      testId="settings-asset-cleanup"
      stats={stats}
      summary={summary}
      summaryTestId="settings-asset-cleanable-summary"
      summaryTone={
        scanIncomplete ? "warning" : hasCleanable ? "success" : "muted"
      }
      analyzing={analyzing}
      analyzingText="正在分析素材库存储明细…"
      canCleanup={!scanIncomplete && hasCleanable}
      cleaning={cleaning}
      cleanupLabel="清理素材库"
      cleanupTestId="settings-cleanup-assets"
      onCleanup={onCleanup}
    />
  );
}
