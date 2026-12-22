import { Image as ImageIcon, LoaderCircle, Upload } from "lucide-react";
import type { CanvasAssetSummary } from "../../lib/types";
import { Button } from "../ui/Button";
import { AssetCard } from "./AssetCard";

export function AssetGrid({
  assets,
  totalCount,
  loading,
  uploading,
  query,
  highlightQuery,
  previewingId,
  selectedIds,
  onUpload,
  onToggleSelect,
  onOpen,
  onRename,
  onDownload,
  onCopy,
  onDelete,
}: {
  assets: CanvasAssetSummary[];
  totalCount: number;
  loading: boolean;
  uploading: boolean;
  query: string;
  highlightQuery?: string;
  previewingId: string | null;
  selectedIds: Set<string>;
  onUpload: () => void;
  onToggleSelect: (asset: CanvasAssetSummary) => void;
  onOpen: (asset: CanvasAssetSummary) => void;
  onRename: (asset: CanvasAssetSummary) => void;
  onDownload: (asset: CanvasAssetSummary) => void;
  onCopy: (asset: CanvasAssetSummary) => void;
  onDelete: (asset: CanvasAssetSummary) => void;
}) {
  if (loading && totalCount === 0) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-700/80 py-16 text-xs text-sand-500">
        <LoaderCircle size={15} className="animate-spin" />
        正在读取素材库…
      </div>
    );
  }
  if (totalCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-700/80 px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-ink-700 bg-ink-900/70 text-sand-500">
          <ImageIcon size={20} />
        </div>
        <p className="mt-4 text-sm font-medium text-sand-200">
          还没有保存的素材
        </p>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-sand-500">
          上传的图片会保存在当前浏览器并加入共享素材库，可在任意画布侧栏中添加到画布。
        </p>
        <Button
          className="mt-5"
          variant="primary"
          leftIcon={<Upload size={15} />}
          loading={uploading}
          onClick={onUpload}
        >
          上传图片素材
        </Button>
      </div>
    );
  }
  if (assets.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink-700/80 px-6 py-14 text-center text-xs text-sand-500">
        没有匹配“{query.trim()}”的素材，试试更换关键词。
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
      {assets.map((asset) => (
        <AssetCard
          key={asset.id}
          asset={asset}
          query={highlightQuery}
          busy={previewingId === asset.id}
          selected={selectedIds.has(asset.id)}
          onToggleSelect={onToggleSelect}
          onOpen={onOpen}
          testId={`asset-open-${asset.id}`}
          onRename={onRename}
          onDownload={onDownload}
          onCopy={onCopy}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
