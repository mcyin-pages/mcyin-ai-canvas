import { Database, RefreshCw } from "lucide-react";
import { CanvasStorageCard } from "./CanvasStorageCard";
import { AssetStorageCard } from "./AssetStorageCard";
import { LocalDataDangerZone } from "./LocalDataDangerZone";
import { LocalDataDialogs } from "./LocalDataDialogs";
import { LocalDataStats } from "./LocalDataStats";
import { useLocalDataBreakdown } from "./useLocalDataBreakdown";
import { useLocalDataActions } from "./useLocalDataActions";
import { Button } from "../ui/Button";
import { useProjects } from "../../context/ProjectsContext";
import { useToast } from "../../context/ToastContext";

/** Local browser data overview: storage estimate, separate canvas/asset cleanup and reset flows. */
export function LocalDataSection() {
  const { metas, ready, clearAll, refresh } = useProjects();
  const { toast } = useToast();
  const data = useLocalDataBreakdown({ ready });
  const actions = useLocalDataActions({
    breakdown: data.breakdown,
    clearProjects: clearAll,
    refreshProjects: refresh,
    refreshBreakdown: data.refresh,
    toast,
  });
  const assetCount = data.assetCount ?? 0;

  return (
    <>
      <section className="rounded-2xl border border-ink-700/85 bg-ink-850/90">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ember-400/25 bg-ember-400/10 text-peach-200">
              <Database size={17} />
            </span>
            <div>
              <h2 className="text-[14px] font-semibold text-cream">本地数据</h2>
              <p className="mt-0.5 text-[11.5px] text-sand-500">
                画布、素材库与提示词保存在当前浏览器，可分别清理或重置
              </p>
            </div>
          </div>
        </div>
        <div className="px-5 py-5 sm:px-6">
          <LocalDataStats
            ready={ready}
            projectCount={metas.length}
            assetCount={data.assetCount}
            promptCount={data.promptCount}
            storageUsage={data.storageUsage}
          />

          {!data.analysisRequested ? (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-ink-700/75 bg-ink-900/40 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[12.5px] font-medium text-sand-100">
                  清理冗余数据
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-sand-500">
                  按需分析画布残留与素材库冗余占用；分析只读取本地数据，不会修改任何画布、素材或提示词。
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw size={13} />}
                disabled={!ready}
                onClick={data.triggerAnalysis}
                data-testid="settings-analyze-storage"
              >
                分析可清理空间
              </Button>
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11.5px] text-sand-500">
                  {data.analyzingStorage && !data.breakdown
                    ? "正在分析画布与素材库的可清理空间…"
                    : "分析完成；清理前会再次确认具体项目与预计释放空间。"}
                </p>
                <Button
                  variant="ghost"
                  size="xs"
                  leftIcon={<RefreshCw size={12} />}
                  loading={data.analyzingStorage}
                  onClick={data.triggerAnalysis}
                  data-testid="settings-refresh-analysis"
                >
                  重新分析
                </Button>
              </div>

              <CanvasStorageCard
                breakdown={data.breakdown}
                analyzing={data.analyzingStorage}
                hasCleanable={actions.hasCanvasCleanable}
                cleanableParts={actions.canvasCleanableParts}
                cleanableBytes={actions.canvasCleanableBytes}
                cleaning={actions.busyAction === "cleanupCanvas"}
                onCleanup={() => actions.setConfirmCleanupCanvas(true)}
              />

              <AssetStorageCard
                breakdown={data.breakdown}
                analyzing={data.analyzingStorage}
                hasCleanable={actions.hasAssetCleanable}
                cleanableParts={actions.assetCleanableParts}
                cleanableBytes={actions.assetCleanableBytes}
                cleaning={actions.busyAction === "cleanupAssets"}
                onCleanup={() => actions.setConfirmCleanupAssets(true)}
              />
            </>
          )}

          <LocalDataDangerZone
            ready={ready}
            hasProjects={metas.length > 0}
            hasAssets={assetCount > 0}
            clearingProjects={actions.busyAction === "clearProjects"}
            clearingAssets={actions.busyAction === "clearAssets"}
            resetting={actions.busyAction === "reset"}
            busy={actions.busy}
            onRequestClearProjects={() => actions.setConfirmClearProjects(true)}
            onRequestClearAssets={() => actions.setConfirmClearAssets(true)}
            onRequestReset={() => actions.setConfirmReset(true)}
          />
        </div>
      </section>

      <LocalDataDialogs
        confirmClearProjects={actions.confirmClearProjects}
        clearingProjects={actions.busyAction === "clearProjects"}
        onCloseClearProjects={() => actions.setConfirmClearProjects(false)}
        onConfirmClearProjects={() => void actions.handleClearAllProjects()}
        metasCount={metas.length}
        confirmCleanupCanvas={actions.confirmCleanupCanvas}
        cleaningCanvas={actions.busyAction === "cleanupCanvas"}
        onCloseCleanupCanvas={() => actions.setConfirmCleanupCanvas(false)}
        onConfirmCleanupCanvas={() => void actions.handleCleanupCanvas()}
        canvasCleanableParts={actions.canvasCleanableParts}
        canvasCleanableBytes={actions.canvasCleanableBytes}
        confirmCleanupAssets={actions.confirmCleanupAssets}
        cleaningAssets={actions.busyAction === "cleanupAssets"}
        onCloseCleanupAssets={() => actions.setConfirmCleanupAssets(false)}
        onConfirmCleanupAssets={() => void actions.handleCleanupAssets()}
        assetCleanableParts={actions.assetCleanableParts}
        assetCleanableBytes={actions.assetCleanableBytes}
        confirmClearAssets={actions.confirmClearAssets}
        clearingAssets={actions.busyAction === "clearAssets"}
        onCloseClearAssets={() => actions.setConfirmClearAssets(false)}
        onConfirmClearAssets={() => void actions.handleClearAllAssets()}
        assetCount={assetCount}
        confirmReset={actions.confirmReset}
        resetting={actions.busyAction === "reset"}
        onCloseReset={() => actions.setConfirmReset(false)}
        onConfirmReset={() => void actions.handleResetStorage()}
      />
    </>
  );
}
