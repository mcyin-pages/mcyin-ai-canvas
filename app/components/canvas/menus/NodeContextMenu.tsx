import {
  Copy,
  Download,
  Group,
  LocateFixed,
  Maximize2,
  Package,
  Sparkles,
  Trash2,
  Ungroup,
} from "lucide-react";
import type {
  CanvasNode,
  ImageNodeData,
  LightboxPayload,
} from "../../../lib/types";
import { getNodeTitle } from "../../../lib/graph";
import { getPrimaryImageUrl } from "../../../lib/image-data";
import { CanvasMenu } from "./CanvasMenu";

export function NodeContextMenu({
  menuNode,
  x,
  y,
  selectedCount,
  canGroup,
  canUngroup,
  onClose,
  onGroupSelection,
  onUngroupSelection,
  onCopySelection,
  onDeleteSelection,
  onDuplicateNode,
  onOpenLightbox,
  onDownloadUrl,
  onRetryNode,
  onFocusNode,
  onOpenNodeInfo,
  onDeleteNode,
}: {
  menuNode: CanvasNode;
  x: number;
  y: number;
  selectedCount: number;
  canGroup: boolean;
  canUngroup: boolean;
  onClose: () => void;
  onGroupSelection: () => void;
  onUngroupSelection: (ids?: string[]) => void;
  onCopySelection: () => void;
  onDeleteSelection: () => void;
  onDuplicateNode: (id: string) => void;
  onOpenLightbox: (payload: LightboxPayload) => void;
  onDownloadUrl: (url: string, filename: string) => void;
  onRetryNode: (id: string) => void;
  onFocusNode: (id: string) => void;
  onOpenNodeInfo: (id: string) => void;
  onDeleteNode: (id: string) => void;
}) {
  const imageData =
    menuNode.type === "image" ? (menuNode.data as ImageNodeData) : null;
  const imageUrl = imageData ? getPrimaryImageUrl(imageData) : undefined;

  return (
    <CanvasMenu
      x={x}
      y={y}
      title={getNodeTitle(menuNode.type ?? "note", menuNode.data)}
      testId="node-context-menu"
      onClose={onClose}
      items={[
        {
          type: "item",
          id: "duplicate",
          label: "创建副本",
          icon: <Copy size={13} />,
          onSelect: () => onDuplicateNode(menuNode.id),
        },
        {
          type: "item",
          id: "copy",
          label: "复制",
          icon: <Copy size={13} />,
          shortcut: "Ctrl+C",
          onSelect: onCopySelection,
        },
        ...(imageUrl
          ? [
              {
                type: "item" as const,
                id: "view-image",
                label: "查看大图",
                icon: <Maximize2 size={13} />,
                onSelect: () =>
                  onOpenLightbox({
                    type: "image",
                    url: imageUrl,
                    title: imageData?.prompt || "图片预览",
                  }),
              },
              {
                type: "item" as const,
                id: "download-image",
                label: "下载图片",
                icon: <Download size={13} />,
                onSelect: () =>
                  onDownloadUrl(imageUrl, `mcyin-image-${menuNode.id}.png`),
              },
            ]
          : []),
        ...((menuNode.data as { status?: string }).status === "error"
          ? [
              {
                type: "item" as const,
                id: "retry",
                label: "重新生成",
                icon: <Sparkles size={13} />,
                onSelect: () => onRetryNode(menuNode.id),
              },
            ]
          : []),
        {
          type: "item",
          id: "focus",
          label: "居中聚焦",
          icon: <LocateFixed size={13} />,
          onSelect: () => onFocusNode(menuNode.id),
        },
        {
          type: "item",
          id: "info",
          label: "节点信息",
          icon: <Package size={13} />,
          onSelect: () => onOpenNodeInfo(menuNode.id),
        },
        ...(canGroup
          ? [
              {
                type: "item" as const,
                id: "group",
                label: "打组",
                icon: <Group size={13} />,
                shortcut: "Ctrl+G",
                onSelect: onGroupSelection,
              },
            ]
          : []),
        ...(canUngroup
          ? [
              {
                type: "item" as const,
                id: "ungroup",
                label: "解散分组",
                icon: <Ungroup size={13} />,
                shortcut: "Ctrl+Shift+G",
                onSelect: () => onUngroupSelection(),
              },
            ]
          : []),
        { type: "separator", id: "sep-1" },
        {
          type: "item",
          id: "delete",
          label:
            menuNode.selected && selectedCount > 1
              ? `删除选中（${selectedCount} 个）`
              : "删除节点",
          icon: <Trash2 size={13} />,
          danger: true,
          shortcut: "Delete",
          onSelect: () =>
            menuNode.selected && selectedCount > 1
              ? onDeleteSelection()
              : onDeleteNode(menuNode.id),
        },
      ]}
    />
  );
}
