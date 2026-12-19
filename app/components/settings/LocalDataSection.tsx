import { useEffect, useState } from "react";
import { Database, Trash2 } from "lucide-react";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { StorageCleanupCard } from "./StorageCleanupCard";
import { useProjects } from "../../context/ProjectsContext";
import { useToast } from "../../context/ToastContext";
import { getErrorMessage } from "../../lib/agnes";
import { formatBytes } from "../../lib/format";
import {
  cleanupBrowserStorage,
  getStorageBreakdown,
  resetBrowserStorage,
  type StorageBreakdown,
} from "../../lib/storage";

/** Local browser data overview: storage estimate, cleanup, clear-all and reset flows. */
export function LocalDataSection() {
  const { metas, ready, clearAll, refresh } = useProjects();
  const { toast } = useToast();

  const [storageUsage, setStorageUsage] = useState<string>("正在估算…");
  const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null);
  const [analyzingStorage, setAnalyzingStorage] = useState(true);
  const [storageRefreshKey, setStorageRefreshKey] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function estimate() {
      try {
        if (navigator.storage?.estimate) {
          const result = await navigator.storage.estimate();
          if (!cancelled) {
            const usage = result.usage ?? 0;
            const quota = result.quota ?? 0;
            setStorageUsageBytes(usage);
            setStorageUsage(quota > 0 ? `${formatBytes(usage)} / ${formatBytes(quota)}` : formatBytes(usage));
          }
        } else if (!cancelled) {
          setStorageUsageBytes(null);
          setStorageUsage("浏览器未提供估算信息");
        }
      } catch {
        if (!cancelled) {
          setStorageUsageBytes(null);
          setStorageUsage("浏览器未提供估算信息");
        }
      }
    }
    async function analyze() {
      setAnalyzingStorage(true);
      try {
        const next = await getStorageBreakdown();
        if (!cancelled) setBreakdown(next);
      } catch {
        if (!cancelled) setBreakdown(null);
      } finally {
        if (!cancelled) setAnalyzingStorage(false);
      }
    }
    void estimate();
    void analyze();
    return () => {
      cancelled = true;
    };
  }, [metas.length, storageRefreshKey]);

  const cleanableParts: string[] = [];
  if (breakdown?.unusedAssetCount) cleanableParts.push(`${breakdown.unusedAssetCount} 个未使用素材`);
  if (breakdown?.duplicateAssetCount) cleanableParts.push(`${breakdown.duplicateAssetCount} 个重复素材`);
  if (breakdown && breakdown.cleanableFallbackBytes > 0) cleanableParts.push("残留本地缓存");
  if (breakdown?.cacheCount) cleanableParts.push(`${breakdown.cacheCount} 个浏览器缓存`);
  const cleanableBytes = breakdown ? breakdown.cleanableAssetBytes + breakdown.cleanableFallbackBytes : 0;
  const hasCleanable = cleanableBytes > 0 || (breakdown?.cacheCount ?? 0) > 0;
  const hasAnyLocalData = metas.length > 0 || (breakdown?.assetCount ?? 0) > 0;

  async function handleClearAllProjects() {
    if (clearing) return;
    setClearing(true);
    try {
      await clearAll();
      toast("已清空全部画布与素材数据。", "success");
      setConfirmClear(false);
      setStorageRefreshKey((value) => value + 1);
    } catch (error) {
      toast(`清空失败：${getErrorMessage(error)}`, "error");
    } finally {
      setClearing(false);
    }
  }

  async function handleCleanupStorage() {
    if (cleaning) return;
    setCleaning(true);
    try {
      const result = await cleanupBrowserStorage();
      await refresh();
      const parts: string[] = [];
      if (result.removedAssets > 0) parts.push(`${result.removedAssets} 个未使用或重复素材`);
      if (result.removedFallbackKeys > 0) parts.push(`${result.removedFallbackKeys} 个残留本地缓存`);
      if (result.clearedCaches > 0) parts.push(`${result.clearedCaches} 个浏览器缓存`);
      const freed = result.removedAssetBytes + result.removedFallbackBytes;
      if (parts.length > 0) {
        toast(`已清理 ${parts.join("、")}${freed > 0 ? `，释放约 ${formatBytes(freed)}` : ""}。`, "success");
      } else {
        toast("没有可清理的冗余数据。", "info");
      }
      setConfirmCleanup(false);
      setStorageRefreshKey((value) => value + 1);
    } catch (error) {
      toast(`清理失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCleaning(false);
    }
  }

  async function handleResetStorage() {
    if (resetting) return;
    setResetting(true);
    try {
      await resetBrowserStorage();
      await refresh();
      setConfirmReset(false);
      setStorageRefreshKey((value) => value + 1);
      toast("已重置本地存储并重建数据库。若占用估算未立即下降，浏览器稍后会回收空间。", "success");
    } catch (error) {
      toast(`重置失败：${getErrorMessage(error)}`, "error");
    } finally {
      setResetting(false);
    }
  }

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
              <p className="mt-0.5 text-[11.5px] text-sand-500">画布、节点与生成结果保存在当前浏览器</p>
            </div>
          </div>
        </div>
        <div className="px-5 py-5 sm:px-6">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
              <dt className="text-[11px] text-sand-500">画布数量</dt>
              <dd className="mt-1 font-display text-xl font-semibold text-cream" data-testid="settings-project-count">
                {ready ? metas.length : "…"}
              </dd>
            </div>
            <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
              <dt className="text-[11px] text-sand-500">素材库数量</dt>
              <dd className="mt-1 font-display text-xl font-semibold text-cream" data-testid="settings-asset-count">
                {breakdown ? breakdown.assetCount : "…"}
              </dd>
            </div>
            <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
              <dt className="text-[11px] text-sand-500">存储方式</dt>
              <dd className="mt-1 text-[13px] font-semibold text-cream">IndexedDB · 本地</dd>
            </div>
            <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
              <dt className="text-[11px] text-sand-500">浏览器存储占用估算</dt>
              <dd className="mt-1 truncate text-[13px] font-semibold text-cream" title={storageUsage}>
                {storageUsage}
              </dd>
            </div>
          </dl>

          <StorageCleanupCard
            breakdown={breakdown}
            analyzing={analyzingStorage}
            hasCleanable={hasCleanable}
            cleanableParts={cleanableParts}
            cleanableBytes={cleanableBytes}
            estimateBytes={storageUsageBytes}
            cleaning={cleaning}
            onCleanup={() => setConfirmCleanup(true)}
          />

          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-red-400/15 bg-red-500/[0.04] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[12.5px] font-medium text-sand-100">清空全部画布</div>
              <p className="mt-0.5 text-[11.5px] text-sand-500">永久删除当前浏览器里的所有画布与素材，操作不可恢复。</p>
            </div>
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              disabled={!ready || !hasAnyLocalData}
              onClick={() => setConfirmClear(true)}
              data-testid="settings-clear-projects"
            >
              清空全部画布
            </Button>
          </div>

          <div
            className="mt-4 flex flex-col gap-3 rounded-xl border border-red-400/15 bg-red-500/[0.04] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            data-testid="settings-reset-storage-panel"
          >
            <div>
              <div className="text-[12.5px] font-medium text-sand-100">重置本地存储</div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-sand-500">
                删除全部画布、素材与本地缓存并重建 IndexedDB 数据库，彻底释放剩余占用；API Key 与主题设置会保留。
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              loading={resetting}
              disabled={cleaning}
              onClick={() => setConfirmReset(true)}
              data-testid="settings-reset-storage"
            >
              重置本地存储
            </Button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="清空全部画布数据？"
        description={
          <>
            将永久删除当前浏览器中保存的全部{" "}
            <span className="font-medium text-cream">{metas.length}</span> 张画布
            {breakdown && breakdown.assetCount > 0 ? (
              <>
                {" "}及 <span className="font-medium text-cream">{breakdown.assetCount}</span> 个素材库素材
              </>
            ) : null}
            ，包含节点与生成结果。
            <span className="mt-2 block text-sand-500">此操作不可恢复，API Key 不会被一并清除。</span>
          </>
        }
        confirmLabel="确认清空"
        danger
        loading={clearing}
        onClose={() => {
          if (!clearing) setConfirmClear(false);
        }}
        onConfirm={() => void handleClearAllProjects()}
        testId="clear-all-projects-dialog"
      />

      <ConfirmDialog
        open={confirmCleanup}
        title="清理浏览器存储？"
        description={
          <>
            {cleanableParts.length > 0 ? (
              <>
                将清理 <span className="font-medium text-cream">{cleanableParts.join("、")}</span>
                {cleanableBytes > 0 ? (
                  <>
                    ，预计释放约 <span className="font-medium text-cream">{formatBytes(cleanableBytes)}</span>
                  </>
                ) : null}
                。
              </>
            ) : (
              "将清理冗余的素材与缓存。"
            )}
            <span className="mt-2 block text-sand-500">
              未被引用的素材库素材会被删除，仍被画布使用的素材和所有画布都会保留；此操作不可撤销。
            </span>
          </>
        }
        confirmLabel="确认清理"
        loading={cleaning}
        onClose={() => {
          if (!cleaning) setConfirmCleanup(false);
        }}
        onConfirm={() => void handleCleanupStorage()}
        testId="cleanup-storage-dialog"
      />

      <ConfirmDialog
        open={confirmReset}
        title="重置浏览器本地存储？"
        description={
          <>
            将永久删除当前浏览器里的全部{" "}
            <span className="font-medium text-cream">{metas.length || 0}</span> 张画布和素材，并重建 IndexedDB 数据库以释放剩余占用。
            <span className="mt-2 block text-sand-500">此操作不可恢复；API Key 与主题设置会保留。</span>
          </>
        }
        confirmLabel="确认重置"
        danger
        loading={resetting}
        onClose={() => {
          if (!resetting) setConfirmReset(false);
        }}
        onConfirm={() => void handleResetStorage()}
        testId="reset-storage-dialog"
      />
    </>
  );
}