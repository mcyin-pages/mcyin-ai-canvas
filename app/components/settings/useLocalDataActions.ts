import { useState } from "react";
import { getErrorMessage } from "../../lib/agnes";
import { formatBytes } from "../../lib/format";
import {
  cleanupAssetStorage,
  cleanupCanvasStorage,
  clearAllAssets,
  resetBrowserStorage,
  type StorageBreakdown,
} from "../../lib/storage";

type BusyAction =
  | "clearProjects"
  | "cleanupCanvas"
  | "cleanupAssets"
  | "clearAssets"
  | "reset"
  | null;
type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/** Cleanup/reset actions and confirm-dialog state for the local-data settings section. */
export function useLocalDataActions({
  breakdown,
  clearProjects,
  refreshProjects,
  refreshBreakdown,
  toast,
}: {
  breakdown: StorageBreakdown | null;
  clearProjects: () => Promise<void>;
  refreshProjects: () => Promise<void>;
  refreshBreakdown: () => void;
  toast: ToastFn;
}) {
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [confirmClearProjects, setConfirmClearProjects] = useState(false);
  const [confirmCleanupCanvas, setConfirmCleanupCanvas] = useState(false);
  const [confirmCleanupAssets, setConfirmCleanupAssets] = useState(false);
  const [confirmClearAssets, setConfirmClearAssets] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const canvasCleanableParts: string[] = [];
  if (breakdown?.cleanableProjectFallbackBytes)
    canvasCleanableParts.push("残留画布缓存");
  if (breakdown?.staleMetaCount) {
    canvasCleanableParts.push(`${breakdown.staleMetaCount} 条失效画布元数据`);
  }
  if (breakdown?.orphanChunkCount) {
    canvasCleanableParts.push(`${breakdown.orphanChunkCount} 个孤立节点分块`);
  }
  if (breakdown?.cacheCount)
    canvasCleanableParts.push(`${breakdown.cacheCount} 个浏览器缓存`);
  const canvasCleanableBytes = breakdown
    ? breakdown.cleanableProjectFallbackBytes +
      breakdown.staleMetaBytes +
      breakdown.orphanChunkBytes
    : 0;
  const hasCanvasCleanable =
    canvasCleanableBytes > 0 ||
    (breakdown?.staleMetaCount ?? 0) > 0 ||
    (breakdown?.orphanChunkCount ?? 0) > 0 ||
    (breakdown?.cacheCount ?? 0) > 0;

  const assetCleanableParts: string[] = [];
  if (breakdown?.unusedAssetCount) {
    assetCleanableParts.push(`${breakdown.unusedAssetCount} 个未使用素材`);
  }
  if (breakdown?.duplicateAssetCount) {
    assetCleanableParts.push(`${breakdown.duplicateAssetCount} 个重复素材`);
  }
  if (breakdown?.cleanableAssetFallbackBytes)
    assetCleanableParts.push("残留素材缓存");
  const assetCleanableBytes = breakdown
    ? breakdown.cleanableAssetBytes + breakdown.cleanableAssetFallbackBytes
    : 0;
  const assetScanComplete = breakdown ? breakdown.assetScanComplete : false;
  const hasAssetCleanable =
    assetScanComplete &&
    (assetCleanableBytes > 0 ||
      (breakdown?.cleanableAssetCount ?? 0) > 0 ||
      (breakdown?.cleanableAssetFallbackBytes ?? 0) > 0);

  const busy = busyAction !== null;

  async function handleClearAllProjects() {
    if (busyAction) return;
    setBusyAction("clearProjects");
    try {
      await clearProjects();
      toast("已清空全部画布，素材库与提示词已保留。", "success");
      setConfirmClearProjects(false);
      refreshBreakdown();
    } catch (error) {
      toast(`清空失败：${getErrorMessage(error)}`, "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCleanupCanvas() {
    if (busyAction) return;
    setBusyAction("cleanupCanvas");
    try {
      const result = await cleanupCanvasStorage();
      await refreshProjects();
      const parts: string[] = [];
      if (result.removedProjectFallbackKeys > 0) parts.push("残留画布缓存");
      if (result.removedStaleMetaCount > 0) {
        parts.push(`${result.removedStaleMetaCount} 条失效画布元数据`);
      }
      if (result.removedOrphanChunkCount > 0) {
        parts.push(`${result.removedOrphanChunkCount} 个孤立节点分块`);
      }
      if (result.clearedCaches > 0)
        parts.push(`${result.clearedCaches} 个浏览器缓存`);
      if (parts.length > 0) {
        const freed = canvasCleanableBytes;
        toast(
          `已清理 ${parts.join("、")}${freed > 0 ? `，释放约 ${formatBytes(freed)}` : ""}。`,
          "success",
        );
      } else {
        toast("没有可清理的画布冗余数据。", "info");
      }
      setConfirmCleanupCanvas(false);
      refreshBreakdown();
    } catch (error) {
      toast(`清理失败：${getErrorMessage(error)}`, "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCleanupAssets() {
    if (busyAction) return;
    setBusyAction("cleanupAssets");
    try {
      const result = await cleanupAssetStorage();
      if (result.scanIncomplete) {
        toast("素材存储扫描未完成，已跳过清理，请稍后重试。", "error");
        return;
      }
      const parts: string[] = [];
      if (result.removedAssets > 0)
        parts.push(`${result.removedAssets} 个未使用或重复素材`);
      if (result.removedAssetFallbackKeys > 0) parts.push("残留素材缓存");
      if (parts.length > 0) {
        const freed =
          result.removedAssetBytes + result.removedAssetFallbackBytes;
        toast(
          `已清理 ${parts.join("、")}${freed > 0 ? `，释放约 ${formatBytes(freed)}` : ""}。`,
          "success",
        );
      } else {
        toast("没有可清理的素材冗余数据。", "info");
      }
      setConfirmCleanupAssets(false);
      refreshBreakdown();
    } catch (error) {
      toast(`清理失败：${getErrorMessage(error)}`, "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleClearAllAssets() {
    if (busyAction) return;
    setBusyAction("clearAssets");
    try {
      await clearAllAssets();
      toast("已清空全部素材，画布与提示词已保留。", "success");
      setConfirmClearAssets(false);
      refreshBreakdown();
    } catch (error) {
      toast(`清空失败：${getErrorMessage(error)}`, "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetStorage() {
    if (busyAction) return;
    setBusyAction("reset");
    try {
      await resetBrowserStorage();
      await refreshProjects();
      setConfirmReset(false);
      refreshBreakdown();
      toast(
        "已重置本地存储并重建数据库，画布、素材库与提示词库已清空。若占用估算未立即下降，浏览器稍后会回收空间。",
        "success",
      );
    } catch (error) {
      toast(`重置失败：${getErrorMessage(error)}`, "error");
    } finally {
      setBusyAction(null);
    }
  }

  return {
    busyAction,
    busy,
    confirmClearProjects,
    setConfirmClearProjects,
    confirmCleanupCanvas,
    setConfirmCleanupCanvas,
    confirmCleanupAssets,
    setConfirmCleanupAssets,
    confirmClearAssets,
    setConfirmClearAssets,
    confirmReset,
    setConfirmReset,
    canvasCleanableParts,
    canvasCleanableBytes,
    hasCanvasCleanable,
    assetCleanableParts,
    assetCleanableBytes,
    assetScanComplete,
    hasAssetCleanable,
    handleClearAllProjects,
    handleCleanupCanvas,
    handleCleanupAssets,
    handleClearAllAssets,
    handleResetStorage,
  };
}
