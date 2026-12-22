import { formatBytes } from "../../lib/format";
import type { StorageBreakdown } from "../../lib/storage";
import { StorageCleanupCard } from "./StorageCleanupCard";

type CanvasStorageCardProps = {
  breakdown: StorageBreakdown | null;
  analyzing: boolean;
  hasCleanable: boolean;
  cleanableParts: string[];
  cleanableBytes: number;
  cleaning: boolean;
  onCleanup: () => void;
};

/** Canvas-only cleanup card: stale fallback, metadata, chunks and browser caches. */
export function CanvasStorageCard({
  breakdown,
  analyzing,
  hasCleanable,
  cleanableParts,
  cleanableBytes,
  cleaning,
  onCleanup,
}: CanvasStorageCardProps) {
  const staleBytes = breakdown
    ? breakdown.cleanableProjectFallbackBytes +
      breakdown.staleMetaBytes +
      breakdown.orphanChunkBytes
    : 0;

  const stats = breakdown
    ? [
        {
          label: "画布数据",
          value: `${breakdown.projectCount} 个 · ${formatBytes(breakdown.projectBytes)}`,
          valueTestId: "settings-project-bytes",
        },
        {
          label: "画布残留数据",
          value: `${formatBytes(staleBytes)}${
            breakdown.staleMetaCount + breakdown.orphanChunkCount > 0
              ? ` · ${breakdown.staleMetaCount + breakdown.orphanChunkCount} 项`
              : ""
          }`,
        },
        {
          label: "浏览器缓存",
          value:
            breakdown.cacheCount > 0
              ? `${breakdown.cacheCount} 个缓存`
              : "无缓存",
        },
      ]
    : null;

  const summary = breakdown
    ? hasCleanable
      ? `可清理：${cleanableParts.join(" · ")}${
          cleanableBytes > 0 ? `，约 ${formatBytes(cleanableBytes)}` : ""
        }。`
      : breakdown.projectCount > 0
        ? "当前没有可清理的画布冗余数据，所有画布都会保留。"
        : "当前没有可清理的画布冗余数据。"
    : null;

  return (
    <StorageCleanupCard
      title="画布冗余清理"
      description="清理画布残留的本地缓存、失效元数据、孤立节点分块与浏览器缓存；不会删除任何画布，也不影响素材库与提示词。"
      testId="settings-canvas-cleanup"
      stats={stats}
      summary={summary}
      summaryTestId="settings-canvas-cleanable-summary"
      summaryTone={hasCleanable ? "success" : "muted"}
      analyzing={analyzing}
      analyzingText="正在分析画布存储明细…"
      canCleanup={hasCleanable}
      cleaning={cleaning}
      cleanupLabel="清理画布冗余"
      cleanupTestId="settings-cleanup-canvas"
      onCleanup={onCleanup}
    />
  );
}
