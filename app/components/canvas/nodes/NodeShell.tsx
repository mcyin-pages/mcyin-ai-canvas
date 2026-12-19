import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Copy, Trash2, X } from "lucide-react";
import { Handle, NodeResizer, Position, useViewport } from "@xyflow/react";
import type { CanvasNodeKind } from "../../../lib/types";
import { useIsNarrow } from "../../../lib/useIsNarrow";
import { cx } from "../../../lib/utils";
import { useCanvasCommands, useCanvasPanelNodeId } from "../CanvasActionsContext";

interface NodeShellProps {
  id: string;
  kind: CanvasNodeKind;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  accentClass: string;
  selected?: boolean;
  minWidth?: number;
  minHeight?: number;
  showTarget?: boolean;
  showSource?: boolean;
  highlight?: boolean;
  /** Configuration panel rendered below the node while it is the single selection. */
  panel?: ReactNode;
  children: ReactNode;
  titleEditable?: boolean;
  bodyClassName?: string;
  resizable?: boolean;
}

export function NodeShell({
  id,
  kind,
  title,
  subtitle,
  icon,
  accentClass,
  selected,
  minWidth = 280,
  minHeight = 140,
  showTarget = true,
  showSource = kind !== "video",
  highlight = false,
  panel,
  children,
  titleEditable = true,
  bodyClassName,
  resizable = true,
}: NodeShellProps) {
  const {
    renameNode,
    beginHistoryGesture,
    endHistoryGesture,
    clearSelection,
    duplicateNode,
    deleteNode,
  } = useCanvasCommands();
  const panelNodeId = useCanvasPanelNodeId();
  const { zoom } = useViewport();
  const isNarrow = useIsNarrow();
  const isGroup = kind === "group";
  const panelOpen = Boolean(panel) && panelNodeId === id;
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingTitle) setTitleDraft(title);
  }, [title, editingTitle]);

  useEffect(() => {
    if (!editingTitle) return;
    titleInputRef.current?.focus();
    titleInputRef.current?.select();
  }, [editingTitle]);

  function finishTitleEditing() {
    const next = titleDraft.trim();
    setEditingTitle(false);
    if (next && next !== title) renameNode(id, next);
    else setTitleDraft(title);
  }

  const rootClass = cx("group/node relative w-full", isGroup && "h-full");
  const frameClass = isGroup
    ? cx(
        "relative flex h-full w-full flex-col rounded-[22px] border-2 border-dashed transition-[border-color,background-color] duration-200",
        selected
          ? "border-brand-300/80 bg-brand-300/[0.045]"
          : "border-ink-600/80 bg-transparent hover:border-brand-300/45",
        highlight && !selected && "border-brand-300/50",
      )
    : cx(
        "relative w-full rounded-[18px] border bg-ink-850/95 text-cream shadow-[0_20px_55px_-26px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-[border-color,box-shadow] duration-200",
        selected
          ? "border-brand-300/65 shadow-[0_0_0_1px_rgba(250,213,81,0.28),0_24px_65px_-26px_rgba(250,213,81,0.32)]"
          : "border-ink-600/90 hover:border-ink-500",
        highlight && !selected && "border-brand-300/40",
      );

  return (
    <div
      data-testid={`node-${id}`}
      data-node-kind={kind}
      className={rootClass}
    >
      {resizable && (
        <NodeResizer
          isVisible={Boolean(selected)}
          minWidth={minWidth}
          minHeight={minHeight}
          color="#FAD551"
          handleStyle={{ width: 9, height: 9, borderRadius: 3, background: "#FAD551", border: "1px solid #171314" }}
          onResizeStart={() => beginHistoryGesture()}
          onResizeEnd={() => endHistoryGesture()}
        />
      )}

      {showTarget && (
        <Handle
          type="target"
          position={Position.Left}
          id="in"
          title="输入端口：从这里接入上游节点"
          aria-label="输入端口"
        />
      )}
      {showSource && (
        <Handle
          type="source"
          position={Position.Right}
          id="out"
          title="输出端口：拖到下游节点完成连线"
          aria-label="输出端口"
        />
      )}

      <div className={frameClass}>
        {!isGroup && (
          <div
            className={cx(
              "pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-80",
              accentClass,
            )}
          />
        )}

        <div
          className={cx(
            "flex select-none items-center gap-2.5 px-3.5 pb-2.5 pt-3",
            isGroup ? "cursor-grab pb-2 pt-2.5 active:cursor-grabbing" : "cursor-grab active:cursor-grabbing",
          )}
        >
          <div
            className={cx(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border bg-ink-900/70",
              accentClass,
            )}
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <input
                ref={titleInputRef}
                value={titleDraft}
                maxLength={48}
                aria-label="节点名称"
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={finishTitleEditing}
                onKeyDown={(event) => {
                  if (event.key === "Enter") finishTitleEditing();
                  if (event.key === "Escape") {
                    setTitleDraft(title);
                    setEditingTitle(false);
                  }
                }}
                className="nodrag nopan focus-ring w-full rounded-md border border-brand-300/50 bg-ink-900/90 px-1.5 py-0.5 text-[13px] font-semibold tracking-tight text-cream outline-none"
              />
            ) : (
              <div
                className={cx(
                  "truncate text-[13px] font-semibold tracking-tight text-cream",
                  titleEditable && "cursor-text",
                )}
                title={titleEditable ? "双击修改节点名称" : title}
                onDoubleClick={(event) => {
                  if (!titleEditable) return;
                  event.stopPropagation();
                  setEditingTitle(true);
                }}
              >
                {title}
              </div>
            )}
            {subtitle && (
              <div className="mt-0.5 truncate font-mono text-[9.5px] tracking-wide text-sand-500">{subtitle}</div>
            )}
          </div>
        </div>

        <div className={cx(isGroup ? "min-h-0 flex-1" : "nodrag nowheel px-3.5 pb-3.5", bodyClassName)}>
          {children}
        </div>
      </div>

      {panelOpen && panel ? (
        isNarrow ? (
          // On phones the anchored 560px panel is mostly off-screen, so show the
          // config as a full-width bottom sheet instead (portaled outside the zoomed flow).
          createPortal(
            <div
              data-node-panel={id}
              data-testid="mobile-node-panel"
              className="fixed inset-0 z-[240] flex flex-col justify-end"
            >
              <div
                className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
                aria-hidden="true"
                onClick={clearSelection}
              />
              <div className="relative flex max-h-[82dvh] flex-col overflow-hidden rounded-t-2xl border-t border-ink-600/90 bg-ink-850 text-cream shadow-[0_-24px_70px_-20px_rgba(0,0,0,0.95)]">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ink-700/70 px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="h-1 w-8 shrink-0 rounded-full bg-ink-600" aria-hidden="true" />
                    <span className="truncate text-[12px] font-semibold text-sand-100">{title}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => duplicateNode(id)}
                      aria-label="创建副本"
                      title="创建副本"
                      data-testid="mobile-duplicate-node"
                      className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-brand-200"
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNode(id)}
                      aria-label="删除节点"
                      title="删除节点"
                      data-testid="mobile-delete-node"
                      className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={clearSelection}
                      aria-label="关闭配置面板"
                      data-testid="close-node-panel"
                      className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
                  {panel}
                </div>
              </div>
            </div>,
            document.body,
          )
        ) : (
          <div
            data-node-panel={id}
            className="nodrag nopan nowheel absolute left-1/2 top-[calc(100%+14px)] z-[70] w-[560px]"
            style={{
              transform: `translateX(-50%) scale(${1 / zoom})`,
              transformOrigin: "top center",
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.stopPropagation()}
          >
            <div className="rounded-2xl border border-ink-600/90 bg-ink-850/95 p-3.5 text-cream shadow-[0_28px_80px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl">
              {panel}
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}

export function NodeError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-2.5 py-2 text-[11.5px] leading-relaxed text-red-200"
    >
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function CountBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ink-600/80 bg-ink-900/70 px-2 py-0.5 text-[10px] font-medium text-sand-300">
      {children}
    </span>
  );
}
