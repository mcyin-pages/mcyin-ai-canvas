import type { XYPosition } from "@xyflow/react";
import {
  Copy,
  Eraser,
  Group,
  Image as ImageIcon,
  LayoutGrid,
  Maximize2,
  Package,
  StickyNote,
  Trash2,
  Type,
  Ungroup,
  Upload,
  Video,
} from "lucide-react";
import type { CreatableNodeKind } from "../CanvasActionsContext";
import { CanvasMenu } from "./CanvasMenu";

export function PaneContextMenu({
  x,
  y,
  flow,
  onClose,
  onAddNode,
  onTriggerUploadNew,
  onPasteClipboard,
  onSelectAll,
  onTidyCanvas,
  onFitView,
}: {
  x: number;
  y: number;
  flow: XYPosition;
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind, position?: XYPosition) => void;
  onTriggerUploadNew: (position?: XYPosition) => void;
  onPasteClipboard: () => void;
  onSelectAll: () => void;
  onTidyCanvas: () => void;
  onFitView: () => void;
}) {
  return (
    <CanvasMenu
      x={x}
      y={y}
      title="画布"
      testId="pane-context-menu"
      onClose={onClose}
      items={[
        {
          type: "item",
          id: "add-text",
          label: "添加文本生成",
          icon: <Type size={13} />,
          onSelect: () => onAddNode("text", flow),
        },
        {
          type: "item",
          id: "add-image",
          label: "添加图片生成",
          icon: <ImageIcon size={13} />,
          onSelect: () => onAddNode("image", flow),
        },
        {
          type: "item",
          id: "add-video",
          label: "添加视频生成",
          icon: <Video size={13} />,
          onSelect: () => onAddNode("video", flow),
        },
        {
          type: "item",
          id: "add-note",
          label: "添加灵感便签",
          icon: <StickyNote size={13} />,
          onSelect: () => onAddNode("note", flow),
        },
        {
          type: "item",
          id: "upload-image",
          label: "上传图片",
          icon: <Upload size={13} />,
          onSelect: () => onTriggerUploadNew(flow),
        },
        { type: "separator", id: "sep-1" },
        {
          type: "item",
          id: "paste",
          label: "粘贴",
          icon: <Package size={13} />,
          shortcut: "Ctrl+V",
          onSelect: onPasteClipboard,
        },
        {
          type: "item",
          id: "select-all",
          label: "全选节点",
          shortcut: "Ctrl+A",
          onSelect: onSelectAll,
        },
        {
          type: "item",
          id: "tidy",
          label: "整理画布",
          icon: <LayoutGrid size={13} />,
          onSelect: onTidyCanvas,
        },
        {
          type: "item",
          id: "fit-view",
          label: "适应画布",
          icon: <Maximize2 size={13} />,
          onSelect: onFitView,
        },
      ]}
    />
  );
}

export function SelectionContextMenu({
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
}: {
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
}) {
  return (
    <CanvasMenu
      x={x}
      y={y}
      title={`已选 ${selectedCount} 个节点`}
      testId="selection-context-menu"
      onClose={onClose}
      items={[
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
        {
          type: "item",
          id: "copy",
          label: "复制",
          icon: <Copy size={13} />,
          shortcut: "Ctrl+C",
          onSelect: onCopySelection,
        },
        { type: "separator", id: "sep-1" },
        {
          type: "item",
          id: "delete",
          label: `删除选中（${selectedCount} 个）`,
          icon: <Trash2 size={13} />,
          danger: true,
          shortcut: "Delete",
          onSelect: onDeleteSelection,
        },
      ]}
    />
  );
}

export function EdgeContextMenu({
  x,
  y,
  edgeId,
  onClose,
  onDeleteEdge,
}: {
  x: number;
  y: number;
  edgeId: string;
  onClose: () => void;
  onDeleteEdge: (id: string) => void;
}) {
  return (
    <CanvasMenu
      x={x}
      y={y}
      title="连线"
      testId="edge-context-menu"
      onClose={onClose}
      items={[
        {
          type: "item",
          id: "delete-edge",
          label: "断开连线",
          icon: <Eraser size={13} />,
          danger: true,
          shortcut: "Delete",
          onSelect: () => onDeleteEdge(edgeId),
        },
      ]}
    />
  );
}
