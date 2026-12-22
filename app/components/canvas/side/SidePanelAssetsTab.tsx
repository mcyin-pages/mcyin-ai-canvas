import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import {
  FolderOpen,
  Image as ImageIcon,
  LoaderCircle,
  Upload,
} from "lucide-react";
import type { CanvasAssetSummary } from "../../../lib/types";
import type { UploadedImageInput } from "../../../lib/image-data";
import { getAsset } from "../../../lib/storage";
import { getErrorMessage } from "../../../lib/agnes";
import { releaseAssetObjectUrlOwner } from "../../../lib/storage/asset-media";
import { useToast } from "../../../context/ToastContext";
import { usePagination } from "../../../lib/usePagination";
import { Pagination } from "../../ui/Pagination";
import { SearchField } from "../../ui/SearchField";
import { useAssetLibrary } from "../../assets/useAssetLibrary";
import { AssetCard } from "../../assets/AssetCard";

const SIDE_ASSET_PAGE_SIZE = 8;

export function SidePanelAssetsTab({
  active,
  onAddImage,
}: {
  active: boolean;
  onAddImage: (upload: UploadedImageInput, name: string) => void;
}) {
  const { toast } = useToast();
  const {
    assets,
    assetsLoading,
    assetsError,
    uploading,
    refreshAssets,
    handleUploadAssets,
    handleDeleteAsset,
  } = useAssetLibrary(active);
  const [addingAssetId, setAddingAssetId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const addingRef = useRef(false);
  useEffect(() => {
    if (!active) releaseAssetObjectUrlOwner("side-panel-assets");
    return () => releaseAssetObjectUrlOwner("side-panel-assets");
  }, [active]);
  const deferredQuery = useDeferredValue(query);
  const indexedAssets = useMemo(
    () =>
      assets.map((asset) => ({ asset, searchName: asset.name.toLowerCase() })),
    [assets],
  );
  const filteredAssets = useMemo(() => {
    const keyword = deferredQuery.trim().toLowerCase();
    if (!keyword) return assets;
    return indexedAssets
      .filter((entry) => entry.searchName.includes(keyword))
      .map((entry) => entry.asset);
  }, [assets, indexedAssets, deferredQuery]);
  const keyword = deferredQuery.trim();
  const pagination = usePagination(
    filteredAssets.length,
    SIDE_ASSET_PAGE_SIZE,
    query.trim().toLowerCase(),
  );
  const pagedAssets = filteredAssets.slice(pagination.start, pagination.end);

  const handleUseAsset = useCallback(
    async (asset: CanvasAssetSummary) => {
      if (addingRef.current) return;
      addingRef.current = true;
      setAddingAssetId(asset.id);
      try {
        const record = await getAsset(asset.id, "side-panel-assets");
        if (!record) {
          toast("素材不存在或已被清理。", "error");
          await refreshAssets(true, true);
          return;
        }
        const previewUrl = record.previewUrl ?? asset.previewUrl;
        const naturalWidth = record.naturalWidth ?? asset.naturalWidth;
        const naturalHeight = record.naturalHeight ?? asset.naturalHeight;
        onAddImage(
          {
            url: record.dataUrl,
            assetId: record.id,
            blob: record.blob,
            ...(previewUrl ? { previewUrl } : {}),
            ...(naturalWidth && naturalHeight
              ? { naturalWidth, naturalHeight }
              : {}),
          },
          record.name,
        );
      } catch (error) {
        toast(getErrorMessage(error), "error");
      } finally {
        addingRef.current = false;
        setAddingAssetId(null);
      }
    },
    [onAddImage, refreshAssets, toast],
  );

  const handleDeleteCard = useCallback(
    (asset: CanvasAssetSummary) => void handleDeleteAsset(asset.id),
    [handleDeleteAsset],
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleUploadAssets()}
          disabled={uploading}
          data-testid="asset-upload"
          title="支持一次选择多张图片"
          className="focus-ring inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600 bg-ink-850/60 px-2 text-[11.5px] font-medium text-sand-200 transition hover:border-brand-300/45 hover:text-brand-200 disabled:opacity-60"
        >
          {uploading ? (
            <LoaderCircle size={14} className="animate-spin" />
          ) : (
            <Upload size={14} />
          )}
          {uploading ? "正在处理图片…" : "上传图片素材"}
        </button>
        <Link
          to="/assets"
          title="管理全部素材"
          className="focus-ring inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-ink-700/80 bg-ink-850/60 px-2.5 text-[11px] font-medium text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
        >
          <FolderOpen size={13} />
          管理
        </Link>
      </div>
      {assetsError && (
        <p
          role="alert"
          className="rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-200"
        >
          {assetsError}
        </p>
      )}
      {assetsLoading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-sand-500">
          <LoaderCircle size={13} className="animate-spin" />
          正在读取资产…
        </div>
      ) : assets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
          还没有保存的素材。上传的图片会保存在当前浏览器，所有画布共享复用。
        </p>
      ) : (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="搜索素材名称…"
            ariaLabel="搜索素材"
            testId="side-assets-search"
          />
          {filteredAssets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
              {keyword
                ? `没有找到匹配「${keyword}」的素材。`
                : "还没有保存的素材。"}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {pagedAssets.map((asset) => (
                  <AssetCard
                    key={asset.id}
                    asset={asset}
                    query={keyword}
                    compact
                    busy={addingAssetId === asset.id}
                    onOpen={handleUseAsset}
                    openLabel={`添加「${asset.name}」到画布`}
                    testId={`asset-use-${asset.id}`}
                    onDelete={handleDeleteCard}
                  />
                ))}
              </div>
              <Pagination
                page={pagination.page}
                pageCount={pagination.pageCount}
                onChange={pagination.setPage}
                testIdPrefix="side-assets-pagination"
                className="pt-1"
              />
            </>
          )}
        </>
      )}
      {assets.length > 0 && (
        <p className="flex items-center gap-1.5 px-0.5 text-[10px] leading-relaxed text-sand-600">
          <ImageIcon size={11} />
          素材库由所有画布共享，点击素材即可添加到当前画布。
        </p>
      )}
    </div>
  );
}
