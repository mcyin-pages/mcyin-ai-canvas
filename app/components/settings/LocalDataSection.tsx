import { useEffect, useState } from "react";
import { Database } from "lucide-react";
import { StorageCleanupCard } from "./StorageCleanupCard";
import { LocalDataDangerZone } from "./LocalDataDangerZone";
import { LocalDataDialogs } from "./LocalDataDialogs";
import { LocalDataStats } from "./LocalDataStats";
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
          <LocalDataStats
            ready={ready}
            projectCount={metas.length}
            assetCount={breakdown ? breakdown.assetCount : null}
            storageUsage={storageUsage}
          />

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

          <LocalDataDangerZone
            ready={ready}
            hasAnyLocalData={hasAnyLocalData}
            cleaning={cleaning}
            resetting={resetting}
            onRequestClear={() => setConfirmClear(true)}
            onRequestReset={() => setConfirmReset(true)}
          />
        </div>
      </section>

      <LocalDataDialogs
        confirmClear={confirmClear}
        clearing={clearing}
        onCloseClear={() => setConfirmClear(false)}
        onConfirmClear={() => void handleClearAllProjects()}
        metasCount={metas.length}
        assetCount={breakdown?.assetCount ?? 0}
        confirmCleanup={confirmCleanup}
        cleaning={cleaning}
        onCloseCleanup={() => setConfirmCleanup(false)}
        onConfirmCleanup={() => void handleCleanupStorage()}
        cleanableParts={cleanableParts}
        cleanableBytes={cleanableBytes}
        confirmReset={confirmReset}
        resetting={resetting}
        onCloseReset={() => setConfirmReset(false)}
        onConfirmReset={() => void handleResetStorage()}
      />
    </>
  );
}