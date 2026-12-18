import { Copy, Group, Trash2, Ungroup } from "lucide-react";

export function SelectionToolbar({
  count,
  left,
  top,
  canGroup,
  canUngroup,
  onGroup,
  onUngroup,
  onCopy,
  onDelete,
}: {
  count: number;
  left: number;
  top: number;
  canGroup: boolean;
  canUngroup: boolean;
  onGroup: () => void;
  onUngroup: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  if (count < 2) return null;
  return (
    <div
      data-selection-toolbar
      className="absolute z-[66] flex h-11 -translate-x-1/2 -translate-y-full items-center gap-1 rounded-xl border border-ink-600/90 bg-ink-850/95 px-1.5 text-sand-200 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      style={{ left, top }}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="px-2 text-[11px] font-medium text-sand-400">已选 {count} 个节点</span>
      <button
        type="button"
        onClick={onGroup}
        disabled={!canGroup}
        data-testid="selection-group"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-40"
        title="打组（Ctrl/Cmd+G）"
      >
        <Group size={13} />
        打组
      </button>
      <button
        type="button"
        onClick={onUngroup}
        disabled={!canUngroup}
        data-testid="selection-ungroup"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-40"
        title="解散分组（Ctrl/Cmd+Shift+G）"
      >
        <Ungroup size={13} />
        解组
      </button>
      <button
        type="button"
        onClick={onCopy}
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
        title="复制（Ctrl/Cmd+C）"
      >
        <Copy size={13} />
        复制
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
        title="删除（Delete）"
      >
        <Trash2 size={13} />
        删除
      </button>
    </div>
  );
}
