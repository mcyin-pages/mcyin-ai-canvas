import type { XYPosition } from "@xyflow/react";
import {
  Copy,
  Download,
  Eraser,
  Group,
  Image as ImageIcon,
  LayoutGrid,
  LocateFixed,
  Maximize2,
  Package,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Ungroup,
  Upload,
  Video,
} from "lucide-react";
import type { CanvasEdge, CanvasNode, ImageNodeData, LightboxPayload } from "../../lib/types";
import { getNodeTitle } from "../../lib/graph";
import type { CreatableNodeKind } from "./CanvasActionsContext";
import { CanvasMenu } from "./menus/CanvasMenu";

export type ContextMenuState =
  | { type: "pane"; x: number; y: number; flow: XYPosition }
  | { type: "node"; x: number; y: number; nodeId: string }
  | { type: "edge"; x: number; y: number; edgeId: string }
  | { type: "selection"; x: number; y: number; count: number };

export type CreateMenuState = {
  x: number;
  y: number;
  flow: XYPosition;
  sourceNodeId?: string;
  targetNodeId?: string;
};

type CanvasContextMenusProps = {
  contextMenu: ContextMenuState | null;
  createMenu: CreateMenuState | null;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedCount: number;
  canGroup: boolean;
  canUngroup: boolean;
  onCloseContextMenu: () => void;
  onCloseCreateMenu: () => void;
  onAddNode: (kind: CreatableNodeKind, position?: XYPosition) => void;
  onTriggerUploadNew: (position?: XYPosition) => void;
  onPasteClipboard: () => void;
  onSelectAll: () => void;
  onTidyCanvas: () => void;
  onFitView: () => void;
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
  onDeleteEdge: (id: string) => void;
  onCreateFromConnection: (kind: CreatableNodeKind) => void;
};

export function CanvasContextMenus({
  contextMenu,
  createMenu,
  nodes,
  edges,
  selectedCount,
  canGroup,
  canUngroup,
  onCloseContextMenu,
  onCloseCreateMenu,
  onAddNode,
  onTriggerUploadNew,
  onPasteClipboard,
  onSelectAll,
  onTidyCanvas,
  onFitView,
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
  onDeleteEdge,
  onCreateFromConnection,
}: CanvasContextMenusProps) {
  const menuNode =
    contextMenu?.type === "node"
      ? nodes.find((node) => node.id === contextMenu.nodeId) ?? null
      : null;
  const menuEdge =
    contextMenu?.type === "edge"
      ? edges.find((edge) => edge.id === contextMenu.edgeId) ?? null
      : null;

  return (
    <>
      {contextMenu?.type === "pane" && (
        <CanvasMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title="画布"
          testId="pane-context-menu"
          onClose={onCloseContextMenu}
          items={[
            { type: "item", id: "add-text", label: "添加文本生成", icon: <Type size={13} />, onSelect: () => onAddNode("text", contextMenu.flow) },
            { type: "item", id: "add-image", label: "添加图片生成", icon: <ImageIcon size={13} />, onSelect: () => onAddNode("image", contextMenu.flow) },
            { type: "item", id: "add-video", label: "添加视频生成", icon: <Video size={13} />, onSelect: () => onAddNode("video", contextMenu.flow) },
            { type: "item", id: "add-note", label: "添加灵感便签", icon: <StickyNote size={13} />, onSelect: () => onAddNode("note", contextMenu.flow) },
            { type: "item", id: "upload-image", label: "上传图片", icon: <Upload size={13} />, onSelect: () => onTriggerUploadNew(contextMenu.flow) },
            { type: "separator", id: "sep-1" },
            { type: "item", id: "paste", label: "粘贴", icon: <Package size={13} />, shortcut: "Ctrl+V", onSelect: onPasteClipboard },
            { type: "item", id: "select-all", label: "全选节点", shortcut: "Ctrl+A", onSelect: onSelectAll },
            { type: "item", id: "tidy", label: "整理画布", icon: <LayoutGrid size={13} />, onSelect: onTidyCanvas },
            { type: "item", id: "fit-view", label: "适应画布", icon: <Maximize2 size={13} />, onSelect: onFitView },
          ]}
        />
      )}

      {contextMenu?.type === "selection" && selectedCount > 1 && (
        <CanvasMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={`已选 ${selectedCount} 个节点`}
          testId="selection-context-menu"
          onClose={onCloseContextMenu}
          items={[
            ...(canGroup
              ? [{ type: "item" as const, id: "group", label: "打组", icon: <Group size={13} />, shortcut: "Ctrl+G", onSelect: onGroupSelection }]
              : []),
            ...(canUngroup
              ? [{ type: "item" as const, id: "ungroup", label: "解散分组", icon: <Ungroup size={13} />, shortcut: "Ctrl+Shift+G", onSelect: () => onUngroupSelection() }]
              : []),
            { type: "item", id: "copy", label: "复制", icon: <Copy size={13} />, shortcut: "Ctrl+C", onSelect: onCopySelection },
            { type: "separator", id: "sep-1" },
            { type: "item", id: "delete", label: `删除选中（${selectedCount} 个）`, icon: <Trash2 size={13} />, danger: true, shortcut: "Delete", onSelect: onDeleteSelection },
          ]}
        />
      )}

      {contextMenu?.type === "node" && menuNode && (
        <CanvasMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={getNodeTitle(menuNode.type ?? "note", menuNode.data)}
          testId="node-context-menu"
          onClose={onCloseContextMenu}
          items={[
            { type: "item", id: "duplicate", label: "创建副本", icon: <Copy size={13} />, onSelect: () => onDuplicateNode(menuNode.id) },
            { type: "item", id: "copy", label: "复制", icon: <Copy size={13} />, shortcut: "Ctrl+C", onSelect: onCopySelection },
            ...(menuNode.type === "image" && (menuNode.data as ImageNodeData).imageUrl
              ? [
                  {
                    type: "item" as const,
                    id: "view-image",
                    label: "查看大图",
                    icon: <Maximize2 size={13} />,
                    onSelect: () =>
                      onOpenLightbox({
                        type: "image",
                        url: (menuNode.data as ImageNodeData).imageUrl!,
                        title: (menuNode.data as ImageNodeData).prompt || "图片预览",
                      }),
                  },
                  {
                    type: "item" as const,
                    id: "download-image",
                    label: "下载图片",
                    icon: <Download size={13} />,
                    onSelect: () =>
                      onDownloadUrl(
                        (menuNode.data as ImageNodeData).imageUrl!,
                        `mcyin-image-${menuNode.id}.png`,
                      ),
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
            { type: "item", id: "focus", label: "居中聚焦", icon: <LocateFixed size={13} />, onSelect: () => onFocusNode(menuNode.id) },
            { type: "item", id: "info", label: "节点信息", icon: <Package size={13} />, onSelect: () => onOpenNodeInfo(menuNode.id) },
            ...(canGroup
              ? [{ type: "item" as const, id: "group", label: "打组", icon: <Group size={13} />, shortcut: "Ctrl+G", onSelect: onGroupSelection }]
              : []),
            ...(canUngroup
              ? [{ type: "item" as const, id: "ungroup", label: "解散分组", icon: <Ungroup size={13} />, shortcut: "Ctrl+Shift+G", onSelect: () => onUngroupSelection() }]
              : []),
            { type: "separator", id: "sep-1" },
            {
              type: "item",
              id: "delete",
              label: menuNode.selected && selectedCount > 1 ? `删除选中（${selectedCount} 个）` : "删除节点",
              icon: <Trash2 size={13} />,
              danger: true,
              shortcut: "Delete",
              onSelect: () => (menuNode.selected && selectedCount > 1 ? onDeleteSelection() : onDeleteNode(menuNode.id)),
            },
          ]}
        />
      )}

      {contextMenu?.type === "edge" && menuEdge && (
        <CanvasMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title="连线"
          testId="edge-context-menu"
          onClose={onCloseContextMenu}
          items={[
            { type: "item", id: "delete-edge", label: "断开连线", icon: <Eraser size={13} />, danger: true, shortcut: "Delete", onSelect: () => onDeleteEdge(menuEdge.id) },
          ]}
        />
      )}

      {createMenu && (
        <CanvasMenu
          x={createMenu.x}
          y={createMenu.y}
          title={
            createMenu.sourceNodeId
              ? "引用该节点生成"
              : createMenu.targetNodeId
                ? "添加上游节点"
                : "添加节点"
          }
          testId="node-create-menu"
          onClose={onCloseCreateMenu}
          items={
            createMenu.sourceNodeId
              ? [
                  { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => onCreateFromConnection("text") },
                  { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => onCreateFromConnection("image") },
                  { type: "item", id: "create-video", label: "视频生成", icon: <Video size={13} />, onSelect: () => onCreateFromConnection("video") },
                ]
              : createMenu.targetNodeId
                ? [
                    { type: "item", id: "create-note", label: "灵感便签", icon: <StickyNote size={13} />, onSelect: () => onCreateFromConnection("note") },
                    { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => onCreateFromConnection("text") },
                    { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => onCreateFromConnection("image") },
                  ]
                : [
                    { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => onAddNode("text", createMenu.flow) },
                    { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => onAddNode("image", createMenu.flow) },
                    { type: "item", id: "create-video", label: "视频生成", icon: <Video size={13} />, onSelect: () => onAddNode("video", createMenu.flow) },
                    { type: "item", id: "create-note", label: "灵感便签", icon: <StickyNote size={13} />, onSelect: () => onAddNode("note", createMenu.flow) },
                    { type: "separator", id: "create-sep" },
                    { type: "item", id: "create-upload", label: "上传图片", icon: <Upload size={13} />, onSelect: () => onTriggerUploadNew(createMenu.flow) },
                  ]
          }
        />
      )}
    </>
  );
}