import { memo, type ReactNode } from "react";
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  Pencil,
  Trash2,
} from "lucide-react";
import type { CanvasAssetSummary } from "../../lib/types";
import { cx } from "../../lib/utils";
import { HighlightText } from "../ui/HighlightText";

export type AssetCardProps = {
  asset: CanvasAssetSummary;
  query?: string;
  compact?: boolean;
  busy?: boolean;
  selected?: boolean;
  onToggleSelect?: (asset: CanvasAssetSummary) => void;
  onOpen: (asset: CanvasAssetSummary) => void;
  openLabel?: string;
  testId?: string;
  onDelete?: (asset: CanvasAssetSummary) => void;
  onRename?: (asset: CanvasAssetSummary) => void;
  onDownload?: (asset: CanvasAssetSummary) => void;
  onCopy?: (asset: CanvasAssetSummary) => void;
};

function ActionButton({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        "focus-ring inline-flex h-7 w-7 items-center justify-center rounded-lg border border-ink-700/70 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200",
        danger && "hover:border-red-400/40 hover:text-red-300",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Memoized asset tile. Parents should pass stable callbacks that accept the
 * asset argument so toggling selection or previewing one item does not
 * re-render every card in the grid.
 */
export const AssetCard = memo(function AssetCard({
  asset,
  query,
  compact = false,
  busy = false,
  selected = false,
  onToggleSelect,
  onOpen,
  openLabel,
  testId,
  onDelete,
  onRename,
  onDownload,
  onCopy,
}: AssetCardProps) {
  const label = openLabel ?? `预览素材 ${asset.name}`;
  return (
    <div
      className={cx(
        "group/asset relative overflow-hidden rounded-xl border bg-ink-850/70 transition",
        selected
          ? "border-brand-300/70 ring-1 ring-brand-300/25"
          : "border-ink-700/80 hover:border-brand-300/35",
      )}
    >
      {onToggleSelect && (
        <button
          type="button"
          onClick={() => onToggleSelect(asset)}
          aria-pressed={selected}
          aria-label={
            selected ? `取消选择 ${asset.name}` : `选择 ${asset.name}`
          }
          className={cx(
            "focus-ring absolute top-1.5 left-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-md border backdrop-blur transition",
            selected
              ? "border-brand-300/80 bg-brand-300 text-ink-950"
              : "border-white/20 bg-ink-950/70 text-transparent hover:border-brand-300/60 hover:text-sand-300",
          )}
        >
          <Check size={13} />
        </button>
      )}
      <button
        type="button"
        onClick={() => onOpen(asset)}
        disabled={busy}
        title={label}
        data-testid={testId}
        className="focus-ring block w-full disabled:cursor-wait disabled:opacity-70"
      >
        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-[#090708]">
          {asset.previewUrl ? (
            <img
              src={asset.previewUrl}
              alt={asset.name}
              draggable={false}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon size={20} className="text-sand-600" aria-hidden="true" />
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-ink-950/55">
              <LoaderCircle size={16} className="animate-spin text-brand-200" />
            </span>
          )}
        </div>
        <div
          className="truncate px-2 py-1.5 text-left text-[10px] text-sand-400"
          title={asset.name}
        >
          <HighlightText text={asset.name} query={query} />
        </div>
      </button>

      {compact && onDelete && (
        <button
          type="button"
          onClick={() => onDelete(asset)}
          aria-label={`删除素材 ${asset.name}`}
          title="删除素材"
          className="focus-ring absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-ink-950/80 text-sand-300 backdrop-blur transition hover:text-red-300"
        >
          <Trash2 size={12} />
        </button>
      )}

      {!compact && (
        <div className="flex items-center justify-end gap-1 border-t border-ink-700/60 bg-ink-900/45 px-1.5 py-1.5">
          {onRename && (
            <ActionButton
              label={`重命名素材 ${asset.name}`}
              onClick={() => onRename(asset)}
            >
              <Pencil size={12} />
            </ActionButton>
          )}
          {onDownload && (
            <ActionButton
              label={`下载素材 ${asset.name}`}
              onClick={() => onDownload(asset)}
            >
              <Download size={12} />
            </ActionButton>
          )}
          {onCopy && (
            <ActionButton
              label={`复制素材 ${asset.name}`}
              onClick={() => onCopy(asset)}
            >
              <Copy size={12} />
            </ActionButton>
          )}
          {onDelete && (
            <ActionButton
              label={`删除素材 ${asset.name}`}
              onClick={() => onDelete(asset)}
              danger
            >
              <Trash2 size={12} />
            </ActionButton>
          )}
        </div>
      )}
    </div>
  );
});
