import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasAssetRecord, CanvasAssetSummary } from "../../lib/types";
import { getAsset } from "../../lib/storage";
import { copyText, downloadUrl } from "../../lib/utils";
import { getErrorMessage } from "../../lib/agnes";
import { releaseAssetObjectUrlOwner } from "../../lib/storage/asset-media";
import { useToast } from "../../context/ToastContext";

function buildAssetFilename(record: CanvasAssetRecord): string {
  const match = /^data:image\/([a-zA-Z0-9.+-]+)/.exec(record.dataUrl);
  const rawExt = match?.[1]?.toLowerCase() ?? "png";
  const ext = rawExt === "jpeg" ? "jpg" : rawExt === "svg+xml" ? "svg" : rawExt;
  const base = record.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "asset";
  return /\.[a-z0-9]{2,5}$/i.test(base) ? base : `${base}.${ext}`;
}

/**
 * Preview/download/copy/rename/delete flows for the /assets page. Callbacks
 * are stable (asset passed as argument) so memoized cards in the grid only
 * re-render when their own selection or busy state changes.
 */
export function useAssetActions({
  refreshAssets,
  handleDeleteAssets,
  handleRenameAsset,
  onRemoved,
}: {
  refreshAssets: (silent?: boolean, force?: boolean) => Promise<void>;
  handleDeleteAssets: (
    ids: string[],
    onProgress?: (completed: number, total: number) => void,
  ) => Promise<{ ok: boolean; deletedIds: string[]; failedIds: string[] }>;
  handleRenameAsset: (id: string, name: string) => Promise<boolean>;
  onRemoved: (ids: string[]) => void;
}) {
  const { toast } = useToast();
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewRecord, setPreviewRecord] = useState<CanvasAssetRecord | null>(
    null,
  );
  const [renameTarget, setRenameTarget] = useState<CanvasAssetSummary | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<{
    ids: string[];
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const previewingRef = useRef(false);
  useEffect(() => () => releaseAssetObjectUrlOwner("asset-library"), []);

  const loadRecord = useCallback(
    async (asset: CanvasAssetSummary): Promise<CanvasAssetRecord | null> => {
      try {
        const record = await getAsset(asset.id);
        if (!record) {
          toast("素材不存在或已被清理。", "error");
          await refreshAssets(true, true);
          return null;
        }
        return record;
      } catch (error) {
        toast(getErrorMessage(error), "error");
        return null;
      }
    },
    [refreshAssets, toast],
  );

  const handlePreview = useCallback(
    async (asset: CanvasAssetSummary) => {
      if (previewingRef.current) return;
      previewingRef.current = true;
      setPreviewingId(asset.id);
      try {
        const record = await loadRecord(asset);
        if (record) setPreviewRecord(record);
      } finally {
        previewingRef.current = false;
        setPreviewingId(null);
      }
    },
    [loadRecord],
  );

  const handleDownloadRecord = useCallback(
    async (record: CanvasAssetRecord) => {
      try {
        const result = await downloadUrl(
          record.dataUrl,
          buildAssetFilename(record),
        );
        toast(
          result === "downloaded"
            ? "素材下载已完成。"
            : "无法直接下载远端素材，已打开原始地址；请在新标签页中手动保存。",
          result === "downloaded" ? "success" : "info",
        );
      } catch (error) {
        toast(getErrorMessage(error), "error");
      }
    },
    [toast],
  );

  const handleDownload = useCallback(
    async (asset: CanvasAssetSummary) => {
      const record = await loadRecord(asset);
      if (!record) return;
      await handleDownloadRecord(record);
    },
    [handleDownloadRecord, loadRecord],
  );

  const handleCopyRecord = useCallback(
    async (record: CanvasAssetRecord) => {
      const ok = await copyText(record.dataUrl);
      toast(
        ok ? "已复制图片数据。" : "复制失败，请检查浏览器剪贴板权限。",
        ok ? "success" : "error",
      );
    },
    [toast],
  );

  const handleCopy = useCallback(
    async (asset: CanvasAssetSummary) => {
      const record = await loadRecord(asset);
      if (!record) return;
      await handleCopyRecord(record);
    },
    [handleCopyRecord, loadRecord],
  );

  const requestRename = useCallback((asset: CanvasAssetSummary) => {
    setRenameTarget(asset);
  }, []);

  const requestDeleteSingle = useCallback((asset: CanvasAssetSummary) => {
    setPendingDelete({ ids: [asset.id], label: `素材「${asset.name}」` });
  }, []);

  const requestDeleteSelected = useCallback(
    (selectedAssets: CanvasAssetSummary[]) => {
      if (selectedAssets.length === 0) return;
      setPendingDelete({
        ids: selectedAssets.map((asset) => asset.id),
        label: `选中的 ${selectedAssets.length} 个素材`,
      });
    },
    [],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDelete || deleting) return;
    const ids = pendingDelete.ids;
    setDeleting(true);
    setDeleteProgress({ done: 0, total: ids.length });
    try {
      const outcome = await handleDeleteAssets(ids, (done, total) => {
        setDeleteProgress((current) =>
          current && current.done === done && current.total === total
            ? current
            : { done, total },
        );
      });
      if (outcome.deletedIds.length > 0) {
        const deleted = new Set(outcome.deletedIds);
        onRemoved(outcome.deletedIds);
        setPreviewRecord((current) =>
          current && deleted.has(current.id) ? null : current,
        );
      }
      if (outcome.ok || outcome.deletedIds.length > 0) {
        setPendingDelete(null);
      }
    } finally {
      setDeleting(false);
      setDeleteProgress(null);
    }
  }, [deleting, handleDeleteAssets, onRemoved, pendingDelete]);

  const handleRenameSubmit = useCallback(
    async (name: string) => {
      if (!renameTarget) return false;
      const ok = await handleRenameAsset(renameTarget.id, name);
      if (ok) setRenameTarget(null);
      return ok;
    },
    [handleRenameAsset, renameTarget],
  );

  return {
    previewingId,
    previewRecord,
    setPreviewRecord,
    renameTarget,
    setRenameTarget,
    pendingDelete,
    setPendingDelete,
    deleting,
    deleteProgress,
    handlePreview,
    handleDownloadRecord,
    handleCopyRecord,
    handleDownload,
    handleCopy,
    requestRename,
    requestDeleteSingle,
    requestDeleteSelected,
    handleConfirmDelete,
    handleRenameSubmit,
  };
}
