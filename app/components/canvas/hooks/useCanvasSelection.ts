import type { Dispatch, SetStateAction } from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";
import { useCanvasSelectionCommands } from "./useCanvasSelectionCommands";
import { useCanvasTapGestures } from "./useCanvasTapGestures";

/**
 * Selection facade: combines selection/mode commands with touch tap gestures.
 */
export function useCanvasSelection({
  nodesRef,
  setNodes,
  setEdges,
  isNarrowScreen,
  multiSelectMode,
  setMultiSelectMode,
  setContextMenu,
  setCreateMenu,
  setAppearanceOpen,
  setHoveredNodeId,
  clearPanelSuppression,
  suppressPanelNode,
}: {
  nodesRef: { current: CanvasNode[] };
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  isNarrowScreen: boolean;
  multiSelectMode: boolean;
  setMultiSelectMode: Dispatch<SetStateAction<boolean>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
  clearPanelSuppression: () => void;
  suppressPanelNode: (id: string) => void;
}) {
  const commands = useCanvasSelectionCommands({
    nodesRef,
    setNodes,
    setEdges,
    isNarrowScreen,
    multiSelectMode,
    setMultiSelectMode,
    setContextMenu,
    setCreateMenu,
    setAppearanceOpen,
    setHoveredNodeId,
  });

  const gestures = useCanvasTapGestures({
    multiSelectMode,
    toggleNodeSelection: commands.toggleNodeSelection,
    clearPanelSuppression,
    suppressPanelNode,
  });

  return {
    ...commands,
    ...gestures,
  };
}
