import type { XYPosition } from "@xyflow/react";
import type { CanvasEdge, CanvasNode, LightboxPayload } from "../../lib/types";
import type { CreatableNodeKind } from "./CanvasActionsContext";
import { CreateMenu } from "./menus/CreateMenu";
import { NodeContextMenu } from "./menus/NodeContextMenu";
import {
  EdgeContextMenu,
  PaneContextMenu,
  SelectionContextMenu,
} from "./menus/PaneContextMenu";
import type {
  ContextMenuState,
  CreateMenuState,
} from "./menus/context-menu-state";

export type {
  ContextMenuState,
  CreateMenuState,
} from "./menus/context-menu-state";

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
      ? (nodes.find((node) => node.id === contextMenu.nodeId) ?? null)
      : null;
  const menuEdge =
    contextMenu?.type === "edge"
      ? (edges.find((edge) => edge.id === contextMenu.edgeId) ?? null)
      : null;

  return (
    <>
      {contextMenu?.type === "pane" && (
        <PaneContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          flow={contextMenu.flow}
          onClose={onCloseContextMenu}
          onAddNode={onAddNode}
          onTriggerUploadNew={onTriggerUploadNew}
          onPasteClipboard={onPasteClipboard}
          onSelectAll={onSelectAll}
          onTidyCanvas={onTidyCanvas}
          onFitView={onFitView}
        />
      )}

      {contextMenu?.type === "selection" && selectedCount > 1 && (
        <SelectionContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          selectedCount={selectedCount}
          canGroup={canGroup}
          canUngroup={canUngroup}
          onClose={onCloseContextMenu}
          onGroupSelection={onGroupSelection}
          onUngroupSelection={onUngroupSelection}
          onCopySelection={onCopySelection}
          onDeleteSelection={onDeleteSelection}
        />
      )}

      {contextMenu?.type === "node" && menuNode && (
        <NodeContextMenu
          menuNode={menuNode}
          x={contextMenu.x}
          y={contextMenu.y}
          selectedCount={selectedCount}
          canGroup={canGroup}
          canUngroup={canUngroup}
          onClose={onCloseContextMenu}
          onGroupSelection={onGroupSelection}
          onUngroupSelection={onUngroupSelection}
          onCopySelection={onCopySelection}
          onDeleteSelection={onDeleteSelection}
          onDuplicateNode={onDuplicateNode}
          onOpenLightbox={onOpenLightbox}
          onDownloadUrl={onDownloadUrl}
          onRetryNode={onRetryNode}
          onFocusNode={onFocusNode}
          onOpenNodeInfo={onOpenNodeInfo}
          onDeleteNode={onDeleteNode}
        />
      )}

      {contextMenu?.type === "edge" && menuEdge && (
        <EdgeContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          edgeId={menuEdge.id}
          onClose={onCloseContextMenu}
          onDeleteEdge={onDeleteEdge}
        />
      )}

      {createMenu && (
        <CreateMenu
          createMenu={createMenu}
          onClose={onCloseCreateMenu}
          onAddNode={onAddNode}
          onTriggerUploadNew={onTriggerUploadNew}
          onCreateFromConnection={onCreateFromConnection}
        />
      )}
    </>
  );
}
