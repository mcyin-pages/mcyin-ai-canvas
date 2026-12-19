import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Trash2, Upload } from "lucide-react";
import type { CanvasAssetRecord } from "../../../lib/types";
import { listAssets, putAsset, removeAsset, subscribeAssetsChanged } from "../../../lib/storage";
import { fileStem, fileToLosslessDataUrl, pickImageFile, uid } from "../../../lib/utils";
import { getErrorMessage } from "../../../lib/agnes";
import { useToast } from "../../../context/ToastContext";

/** Asset library state and upload/delete actions for the side panel. */
export function useSidePanelAssets(active: boolean) {
  const { toast } = useToast();
  const [assets, setAssets] = useState<CanvasAssetRecord[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const refreshAssets = useCallback(async (silent = false) => {
    if (!silent) setAssetsLoading(true);
    try {
      setAssets(await listAssets());
    } catch {
      if (!silent) setAssets([]);
    } finally {
      if (!silent) setAssetsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refreshAssets();
    // The left toolbar upload button (and node uploads) save assets from
    // CanvasEditor, so refresh the visible asset list whenever the store changes.
    return subscribeAssetsChanged(() => void refreshAssets(true));
  }, [active, refreshAssets]);

  async function handleUploadAsset() {
    if (uploading) return;
    const file = await pickImageFile();
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToLosslessDataUrl(file);
      await putAsset({
        id: uid("asset"),
        name: fileStem(file.name),
        dataUrl,
        createdAt: Date.now(),
      });
      await refreshAssets();
      toast("素材已加入我的资产。", "success");
    } catch (error) {
      toast(getErrorMessage(error), "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAsset(id: string) {
    try {
      await removeAsset(id);
      setAssets((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      toast(getErrorMessage(error), "error");
    }
  }

  return {
    assets,
    assetsLoading,
    uploading,
    handleUploadAsset,
    handleDeleteAsset,
  };
}

export function SidePanelAssetsTab({
  active,
  onAddImage,
}: {
  active: boolean;
  onAddImage: (dataUrl: string, name: string) => void;
}) {
  const { assets, assetsLoading, uploading, handleUploadAsset, handleDeleteAsset } =
    useSidePanelAssets(active);
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => void handleUploadAsset()}
        disabled={uploading}
        data-testid="asset-upload"
        className="focus-ring inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600 bg-ink-850/60 text-[11.5px] font-medium text-sand-200 transition hover:border-brand-300/45 hover:text-brand-200 disabled:opacity-60"
      >
        {uploading ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}
        上传图片素材
      </button>
      {assetsLoading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-sand-500">
          <LoaderCircle size={13} className="animate-spin" />
          正在读取资产…
        </div>
      ) : assets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
          还没有保存的素材。上传的图片会保存在当前浏览器，可随时拖入画布复用。
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="group/asset relative overflow-hidden rounded-xl border border-ink-700/80 bg-ink-850/70"
            >
              <button
                type="button"
                onClick={() => onAddImage(asset.dataUrl, asset.name)}
                title={`添加「${asset.name}」到画布`}
                data-testid={`asset-use-${asset.id}`}
                className="focus-ring block w-full"
              >
                <div className="aspect-square w-full overflow-hidden bg-[#090708]">
                  <img src={asset.dataUrl} alt={asset.name} draggable={false} className="h-full w-full object-cover" />
                </div>
                <div className="truncate px-2 py-1.5 text-left text-[10px] text-sand-400">{asset.name}</div>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAsset(asset.id)}
                aria-label={`删除素材 ${asset.name}`}
                title="删除素材"
                className="focus-ring absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-ink-950/80 text-sand-300 backdrop-blur transition hover:text-red-300 group-hover/asset:flex"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}