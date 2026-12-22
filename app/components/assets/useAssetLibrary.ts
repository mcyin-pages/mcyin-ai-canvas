import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasAssetSummary } from "../../lib/types";
import {
  listAssetSummaries,
  putAssets,
  removeAsset,
  removeAssets,
  renameAsset,
  subscribeAssetsChanged,
} from "../../lib/storage";
import {
  localImageUploadsToAssetRecords,
  prepareLocalImageUploads,
} from "../../lib/local-image-upload";
import { pickImageFiles } from "../../lib/utils";
import { getErrorMessage } from "../../lib/agnes";
import { useToast } from "../../context/ToastContext";

/** Shared asset-library state and actions for the side panel and /assets page. */
export function useAssetLibrary(active = true) {
  const { toast } = useToast();
  const [assets, setAssets] = useState<CanvasAssetSummary[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const requestIdRef = useRef(0);

  const refreshAssets = useCallback(async (silent = false, force = false) => {
    const requestId = ++requestIdRef.current;
    if (!silent) setAssetsLoading(true);
    try {
      const next = await listAssetSummaries({ force });
      if (requestId !== requestIdRef.current) return;
      setAssets(next.filter((asset) => asset.kind !== "video"));
      setAssetsError(null);
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setAssetsError(
          `素材列表刷新失败，当前显示上次成功结果：${getErrorMessage(error)}`,
        );
      }
    } finally {
      if (requestId === requestIdRef.current && !silent)
        setAssetsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refreshAssets();
    const unsubscribe = subscribeAssetsChanged(() => void refreshAssets(true));
    return () => {
      // Ignore late responses after the tab becomes inactive or unmounts.
      requestIdRef.current += 1;
      unsubscribe();
    };
  }, [active, refreshAssets]);

  const handleUploadAssets = useCallback(async () => {
    if (uploading) return;
    const files = await pickImageFiles({ multiple: true });
    if (files.length === 0) return;
    setUploading(true);
    try {
      const { uploads, failedCount, firstError } =
        await prepareLocalImageUploads(files);
      if (uploads.length > 0) {
        // putAssets updates the summary cache and notifies subscribers once.
        await putAssets(localImageUploadsToAssetRecords(uploads));
      }
      if (failedCount > 0) {
        const message = getErrorMessage(firstError);
        toast(
          uploads.length > 0
            ? `已添加 ${uploads.length} 张，${failedCount} 张失败：${message}`
            : `${failedCount} 张图片未上传：${message}`,
          "error",
        );
      } else {
        toast(
          uploads.length > 1
            ? `已将 ${uploads.length} 张素材加入我的资产。`
            : "素材已加入我的资产。",
          "success",
        );
      }
    } catch (error) {
      toast(getErrorMessage(error), "error");
    } finally {
      setUploading(false);
    }
  }, [toast, uploading]);

  const handleDeleteAsset = useCallback(
    async (id: string) => {
      try {
        await removeAsset(id);
        return true;
      } catch (error) {
        toast(getErrorMessage(error), "error");
        return false;
      }
    },
    [toast],
  );

  const handleDeleteAssets = useCallback(
    async (
      ids: string[],
      onProgress?: (completed: number, total: number) => void,
    ) => {
      if (ids.length === 0) return { ok: false, deletedIds: [], failedIds: [] };
      try {
        const result = await removeAssets(ids, onProgress);
        if (result.error) {
          const message = getErrorMessage(result.error);
          toast(
            result.deletedIds.length > 0
              ? `已删除 ${result.deletedIds.length} 个素材，剩余 ${result.failedIds.length} 个删除失败：${message}`
              : `删除失败：${message}`,
            "error",
          );
          return {
            ok: false,
            deletedIds: result.deletedIds,
            failedIds: result.failedIds,
          };
        }
        toast(
          ids.length > 1 ? `已删除 ${ids.length} 个素材。` : "素材已删除。",
          "success",
        );
        return {
          ok: true,
          deletedIds: result.deletedIds,
          failedIds: result.failedIds,
        };
      } catch (error) {
        toast(getErrorMessage(error), "error");
        return { ok: false, deletedIds: [], failedIds: ids };
      }
    },
    [toast],
  );

  const handleRenameAsset = useCallback(
    async (id: string, name: string) => {
      try {
        await renameAsset(id, name);
        toast("素材已重命名。", "success");
        return true;
      } catch (error) {
        toast(getErrorMessage(error), "error");
        return false;
      }
    },
    [toast],
  );

  return {
    assets,
    assetsLoading,
    assetsError,
    uploading,
    refreshAssets,
    handleUploadAssets,
    handleDeleteAsset,
    handleDeleteAssets,
    handleRenameAsset,
  };
}
