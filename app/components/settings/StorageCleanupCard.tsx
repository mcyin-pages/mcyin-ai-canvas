import { Eraser } from "lucide-react";
import { Button } from "../ui/Button";
import { formatBytes } from "../../lib/format";
import type { StorageBreakdown } from "../../lib/storage";

export function StorageCleanupCard(props: {
  breakdown: StorageBreakdown | null;
  analyzing: boolean;
  hasCleanable: boolean;
  cleanableParts: string[];
  cleanableBytes: number;
  estimateBytes: number | null;
  cleaning: boolean;
  resetting: boolean;
  onCleanup: () => void;
  onReset: () => void;
}) {
  const { breakdown } = props;
  const activeBytes = breakdown ? breakdown.projectBytes + breakdown.assetBytes + breakdown.fallbackBytes : 0;
  return (
    <div
      className="mt-4 rounded-xl border border-ink-700/75 bg-ink-900/40 px-4 py-4"
      data-testid="settings-storage-cleanup"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Eraser size={14} className="text-brand-300" />
            <div className="text-[12.5px] font-medium text-sand-100">存储占用清理</div>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-sand-500">
            清理未被任何画布引用的素材、重复素材、残留的本地缓存与浏览器缓存；不会删除画布或仍在使用的内容。
          </p>
          {breakdown ? (
            <>
              <div className="mt-3 grid gap-2 text-[11.5px] sm:grid-cols-3">
                <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                  <div className="text-sand-500">画布数据</div>
                  <div className="mt-0.5 font-medium text-sand-200" data-testid="settings-project-bytes">
                    {breakdown.projectCount} 个 · {formatBytes(breakdown.projectBytes)}
                  </div>
                </div>
                <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                  <div className="text-sand-500">素材库</div>
                  <div className="mt-0.5 font-medium text-sand-200" data-testid="settings-asset-bytes">
                    {breakdown.assetCount} 个 · {formatBytes(breakdown.assetBytes)}
                  </div>
                </div>
                <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                  <div className="text-sand-500">缓存与残留</div>
                  <div className="mt-0.5 font-medium text-sand-200">
                    {formatBytes(breakdown.fallbackBytes)}
                    {breakdown.cacheCount > 0 ? ` · ${breakdown.cacheCount} 个缓存` : ""}
                  </div>
                </div>
              </div>
              <p
                className={`mt-2.5 text-[11.5px] ${props.hasCleanable ? "text-emerald-300" : "text-sand-500"}`}
                data-testid="settings-cleanable-summary"
              >
                {props.hasCleanable
                  ? `可清理：${props.cleanableParts.join(" · ")}${
                      props.cleanableBytes > 0 ? `，素材与残留约 ${formatBytes(props.cleanableBytes)}` : ""
                    }${activeBytes > 0 ? `；仍在使用的画布与素材约 ${formatBytes(activeBytes)} 会保留。` : "。"}`
                  : activeBytes > 0
                    ? `当前没有可清理的冗余数据；约 ${formatBytes(activeBytes)} 为正在使用的画布与素材，清理不会删除。`
                    : (props.estimateBytes ?? 0) > 0
                      ? "当前没有可清理的冗余数据；浏览器估算的占用可能是数据库尚未回收的空间或浏览器统计开销。"
                      : "当前没有可清理的冗余数据。"}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-sand-500">
                「浏览器存储占用估算」由浏览器统计，包含正在使用的画布、素材及数据库开销，不等同于可清理空间。如需释放使用中的画布，请到「我的画布」删除画布，或使用下方「清空全部画布」。
              </p>
            </>
          ) : (
            <p className="mt-2.5 text-[11.5px] text-sand-500">
              {props.analyzing ? "正在分析存储占用与可清理空间…" : "无法读取本地存储明细。"}
            </p>
          )}
        </div>
        <div className="shrink-0">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Eraser size={13} />}
            loading={props.cleaning}
            disabled={props.analyzing || !breakdown || !props.hasCleanable}
            onClick={props.onCleanup}
            data-testid="settings-cleanup-storage"
          >
            清理可释放空间
          </Button>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 border-t border-ink-700/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-sand-500">
          若清空画布后占用仍偏高，可重置本地存储：删除全部画布、素材与本地缓存，并重建 IndexedDB 数据库以释放底层占用。API Key 与主题设置会保留。
        </p>
        <Button
          variant="danger"
          size="sm"
          loading={props.resetting}
          disabled={props.analyzing || props.cleaning}
          onClick={props.onReset}
          data-testid="settings-reset-storage"
        >
          重置本地存储
        </Button>
      </div>
    </div>
  );
}