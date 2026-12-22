import type { ReactNode } from "react";
import { Handle, NodeResizer, Position } from "@xyflow/react";
import type { CanvasNodeKind } from "../../../lib/types";
import { cx } from "../../../lib/utils";
import { useCanvasCommands } from "../CanvasActionsContext";
import { NodePanelPortal } from "./NodePanelPortal";
import { useNodeTitleEditing } from "./useNodeTitleEditing";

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
  const { renameNode, beginHistoryGesture, endHistoryGesture } =
    useCanvasCommands();
  const isGroup = kind === "group";
  const {
    editingTitle,
    titleDraft,
    setTitleDraft,
    titleInputRef,
    beginEditing,
    finishTitleEditing,
    cancelTitleEditing,
  } = useNodeTitleEditing({ id, title, renameNode });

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
    <div data-testid={`node-${id}`} data-node-kind={kind} className={rootClass}>
      {resizable && (
        <NodeResizer
          isVisible={Boolean(selected)}
          minWidth={minWidth}
          minHeight={minHeight}
          color="#FAD551"
          handleStyle={{
            width: 9,
            height: 9,
            borderRadius: 3,
            background: "#FAD551",
            border: "1px solid #171314",
          }}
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
            "flex items-center gap-2.5 px-3.5 pt-3 pb-2.5 select-none",
            isGroup
              ? "cursor-grab pt-2.5 pb-2 active:cursor-grabbing"
              : "cursor-grab active:cursor-grabbing",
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
                  if (event.key === "Escape") cancelTitleEditing();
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
                  beginEditing();
                }}
              >
                {title}
              </div>
            )}
            {subtitle && (
              <div className="mt-0.5 truncate font-mono text-[9.5px] tracking-wide text-sand-500">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <div
          className={cx(
            isGroup ? "min-h-0 flex-1" : "nodrag nowheel px-3.5 pb-3.5",
            bodyClassName,
          )}
        >
          {children}
        </div>
      </div>

      <NodePanelPortal id={id} title={title} panel={panel} />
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
