import { useCallback, useEffect, useRef, useState } from "react";
import { formatBytes } from "../../lib/format";
import {
  countAssets,
  getPromptLibraryStats,
  getStorageBreakdown,
  type StorageBreakdown,
} from "../../lib/storage";

/**
 * Local-data overview state. Only lightweight counts and navigator.storage
 * estimates load on mount; the deep IndexedDB/reference scan runs on demand
 * via triggerAnalysis() (or after a cleanup once analysis was requested).
 */
export function useLocalDataBreakdown({ ready }: { ready: boolean }) {
  const [storageUsage, setStorageUsage] = useState("正在估算…");
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null);
  const [analyzingStorage, setAnalyzingStorage] = useState(false);
  const [analysisRequested, setAnalysisRequested] = useState(false);
  const [quickAssetCount, setQuickAssetCount] = useState<number | null>(null);
  const [quickPromptCount, setQuickPromptCount] = useState<number | null>(
    () => {
      try {
        return getPromptLibraryStats().count;
      } catch {
        return null;
      }
    },
  );
  const [localRefreshKey, setLocalRefreshKey] = useState(0);
  const requestIdRef = useRef(0);

  const refresh = useCallback(
    () => setLocalRefreshKey((value) => value + 1),
    [],
  );
  const triggerAnalysis = useCallback(() => {
    setAnalysisRequested(true);
    setLocalRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function estimate() {
      try {
        if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
          const result = await navigator.storage.estimate();
          if (!cancelled) {
            const usage = result.usage ?? 0;
            const quota = result.quota ?? 0;
            setStorageUsage(
              quota > 0
                ? `${formatBytes(usage)} / ${formatBytes(quota)}`
                : formatBytes(usage),
            );
          }
        } else if (!cancelled) {
          setStorageUsage("浏览器未提供估算信息");
        }
      } catch {
        if (!cancelled) setStorageUsage("浏览器未提供估算信息");
      }
    }
    void estimate();
    return () => {
      cancelled = true;
    };
  }, [localRefreshKey]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    try {
      setQuickPromptCount(getPromptLibraryStats().count);
    } catch {
      setQuickPromptCount(null);
    }
    countAssets()
      .then((count) => {
        if (!cancelled) setQuickAssetCount(count);
      })
      .catch(() => {
        if (!cancelled) setQuickAssetCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, localRefreshKey]);

  useEffect(() => {
    if (!ready || !analysisRequested) return;
    const requestId = ++requestIdRef.current;
    let cancelled = false;
    setAnalyzingStorage(true);
    getStorageBreakdown({ force: true })
      .then((next) => {
        if (!cancelled && requestId === requestIdRef.current)
          setBreakdown(next);
      })
      .catch(() => {
        if (!cancelled && requestId === requestIdRef.current)
          setBreakdown(null);
      })
      .finally(() => {
        if (!cancelled && requestId === requestIdRef.current)
          setAnalyzingStorage(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, analysisRequested, localRefreshKey]);

  return {
    storageUsage,
    breakdown,
    analyzingStorage,
    analysisRequested,
    assetCount: breakdown ? breakdown.assetCount : quickAssetCount,
    promptCount: breakdown ? breakdown.promptCount : quickPromptCount,
    refresh,
    triggerAnalysis,
  };
}
