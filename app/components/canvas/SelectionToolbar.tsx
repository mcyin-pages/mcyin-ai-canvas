import { useLayoutEffect, useRef, useState } from "react";
import { Copy, Group, Trash2, Ungroup } from "lucide-react";

export function SelectionToolbar({
  count,
  left,
  top,
  minTop = 68,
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
  /** Minimum visual top (px) so the toolbar clears the header / multi-select bar. */
  minTop?: number;
  canGroup: boolean;
  canUngroup: boolean;
  onGroup: () => void;
  onUngroup: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left, top });

  // Clamp within the viewport so the toolbar stays usable on narrow screens.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const margin = 8;
    const minLeft = width / 2 + margin;
    const maxLeft = Math.max(minLeft, window.innerWidth - width / 2 - margin);
    const nextLeft = Math.min(Math.max(left, minLeft), maxLeft);
    const nextTop = Math.max(top, height + minTop);
    setPosition((current) =>
      current.left === nextLeft && current.top === nextTop
        ? current
        : { left: nextLeft, top: nextTop },
    );
  });

  if (count < 2) return null;
  return (
    <div
      ref={ref}
      data-selection-toolbar
      className="absolute z-[66] flex h-11 max-w-[calc(100vw-16px)] -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-xl border border-ink-600/90 bg-ink-850/95 px-1.5 text-sand-200 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:gap-1"
      style={{ left: position.left, top: position.top }}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="px-1.5 text-[11px] font-medium whitespace-nowrap text-sand-400 sm:px-2">
        已选 {count} 个节点
      </span>
      <button
        type="button"
        onClick={onGroup}
        disabled={!canGroup}
        data-testid="selection-group"
        aria-label="打组"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-40"
        title="打组（Ctrl/Cmd+G）"
      >
        <Group size={13} />
        <span className="hidden sm:inline">打组</span>
      </button>
      <button
        type="button"
        onClick={onUngroup}
        disabled={!canUngroup}
        data-testid="selection-ungroup"
        aria-label="解组"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-40"
        title="解散分组（Ctrl/Cmd+Shift+G）"
      >
        <Ungroup size={13} />
        <span className="hidden sm:inline">解组</span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        data-testid="selection-copy"
        aria-label="复制"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
        title="复制（Ctrl/Cmd+C）"
      >
        <Copy size={13} />
        <span className="hidden sm:inline">复制</span>
      </button>
      <button
        type="button"
        onClick={onDelete}
        data-testid="selection-delete"
        aria-label="删除"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
        title="删除（Delete）"
      >
        <Trash2 size={13} />
        <span className="hidden sm:inline">删除</span>
      </button>
    </div>
  );
}
