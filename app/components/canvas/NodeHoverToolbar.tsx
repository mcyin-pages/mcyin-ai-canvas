import {
  Copy,
  Download,
  Info,
  LocateFixed,
  Maximize2,
  RefreshCw,
  Trash2,
  Ungroup,
} from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { CanvasNode, ImageNodeData } from "../../lib/types";
import { getPrimaryImageUrl } from "../../lib/image-data";
import { cx } from "../../lib/utils";

export type HoverToolbarActions = {
  onInfo: () => void;
  onDownload?: () => void;
  onView?: () => void;
  onCopyResult?: () => void;
  onRetry?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onFocus: () => void;
  onUngroup?: () => void;
};

function ToolButton({
  label,
  onClick,
  danger,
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
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cx(
        "focus-ring flex h-8 w-8 items-center justify-center rounded-lg transition",
        danger
          ? "text-sand-300 hover:bg-red-500/15 hover:text-red-300"
          : "text-sand-300 hover:bg-ink-750 hover:text-brand-200",
      )}
    >
      {children}
    </button>
  );
}

export function NodeHoverToolbar({
  node,
  left,
  top,
  actions,
  onMouseEnter,
  onMouseLeave,
}: {
  node: CanvasNode;
  left: number;
  top: number;
  actions: HoverToolbarActions;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const isGroup = node.type === "group";
  const isVideo = node.type === "video";
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left, top });

  // Keep the toolbar inside the viewport: nodes near a phone screen's edges would
  // otherwise push the toolbar (and its buttons) off-screen.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const margin = 8;
    const minLeft = width / 2 + margin;
    const maxLeft = Math.max(minLeft, window.innerWidth - width / 2 - margin);
    const nextLeft = Math.min(Math.max(left, minLeft), maxLeft);
    const nextTop = Math.max(top, height + 68);
    setPosition((current) =>
      current.left === nextLeft && current.top === nextTop
        ? current
        : { left: nextLeft, top: nextTop },
    );
  });
  const data = node.data as {
    status?: string;
    groupId?: string;
    videoUrl?: string;
  };
  const hasError = data.status === "error";
  const hasMedia =
    node.type === "image"
      ? Boolean(getPrimaryImageUrl(node.data as ImageNodeData))
      : isVideo
        ? Boolean(data.videoUrl)
        : false;
  const viewLabel = isVideo ? "放大预览视频" : "查看大图";
  const downloadLabel = isVideo ? "下载视频" : "下载图片";

  return (
    <div
      ref={ref}
      data-node-toolbar={node.id}
      className="absolute z-[65] flex h-10 -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-xl border border-ink-600/90 bg-ink-850/95 px-1 text-sand-200 shadow-[0_16px_44px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      style={{ left: position.left, top: position.top }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <ToolButton label="查看节点信息" onClick={actions.onInfo}>
        <Info size={14} />
      </ToolButton>
      {hasMedia && actions.onView && (
        <ToolButton label={viewLabel} onClick={actions.onView}>
          <Maximize2 size={14} />
        </ToolButton>
      )}
      {hasMedia && actions.onDownload && (
        <ToolButton label={downloadLabel} onClick={actions.onDownload}>
          <Download size={14} />
        </ToolButton>
      )}
      {hasError && actions.onRetry && (
        <ToolButton label="重新生成" onClick={actions.onRetry}>
          <RefreshCw size={14} />
        </ToolButton>
      )}
      <ToolButton label="创建副本" onClick={actions.onDuplicate}>
        <Copy size={14} />
      </ToolButton>
      <ToolButton label="居中聚焦" onClick={actions.onFocus}>
        <LocateFixed size={14} />
      </ToolButton>
      {!isGroup && data.groupId && actions.onUngroup && (
        <ToolButton label="移出分组" onClick={actions.onUngroup}>
          <Ungroup size={14} />
        </ToolButton>
      )}
      <ToolButton label="删除节点" danger onClick={actions.onDelete}>
        <Trash2 size={14} />
      </ToolButton>
    </div>
  );
}
