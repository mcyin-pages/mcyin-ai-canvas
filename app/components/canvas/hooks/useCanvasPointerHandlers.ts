import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";
import type { GraphSnapshot } from "../../../lib/history";
import { resolveGroupMembership } from "../../../lib/groups";
import { useCanvasConnectGesture } from "./useCanvasConnectGesture";
import { useCanvasContextMenuHandlers } from "./useCanvasContextMenuHandlers";

type UseCanvasPointerHandlersOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  beginGesture: () => void;
  endGesture: (snapshot: GraphSnapshot) => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
  setIsDragging: Dispatch<SetStateAction<boolean>>;
  isDragging: boolean;
  multiSelectMode: boolean;
  suppressPanelNode: (nodeId: string) => void;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
};

/**
 * Pointer-driven canvas interactions: node drag lifecycle, hover timers,
 * plus composed context-menu and drag-to-connect gesture hooks.
 */
export function useCanvasPointerHandlers({
  reactFlow,
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  beginGesture,
  endGesture,
  setContextMenu,
  setCreateMenu,
  setAppearanceOpen,
  setHoveredNodeId,
  setIsDragging,
  isDragging,
  multiSelectMode,
  suppressPanelNode,
  toast,
}: UseCanvasPointerHandlersOptions) {
  const dragIdsRef = useRef<Set<string>>(new Set());
  const hoverTimerRef = useRef<number | null>(null);
  const toolbarHoverRef = useRef(false);

  useEffect(
    () => () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    },
    [],
  );

  const handleNodeDragStart = useCallback(
    (_event: MouseEvent | TouchEvent, node: CanvasNode) => {
      beginGesture();
      setIsDragging(true);
      // Dragging a node selects it on touch. Keep the mobile configuration
      // sheet closed so it cannot cover the canvas mid-drag; a completed
      // short tap clears this suppression in useCanvasSelection.
      suppressPanelNode(node.id);
      const selected = new Set(
        nodesRef.current.filter((item) => item.selected).map((item) => item.id),
      );
      if (!selected.has(node.id)) selected.add(node.id);
      dragIdsRef.current = selected;
      setContextMenu(null);
      setCreateMenu(null);
      setHoveredNodeId(null);
    },
    [
      beginGesture,
      nodesRef,
      setContextMenu,
      setCreateMenu,
      setHoveredNodeId,
      setIsDragging,
      suppressPanelNode,
    ],
  );

  const handleNodeDragStop = useCallback(() => {
    setIsDragging(false);
    const movedIds = dragIdsRef.current;
    dragIdsRef.current = new Set();
    const currentNodes = nodesRef.current;
    const resolved = movedIds.size
      ? resolveGroupMembership(movedIds, currentNodes, edgesRef.current)
      : currentNodes;
    if (resolved !== currentNodes) setNodes(resolved);
    endGesture({ nodes: resolved, edges: edgesRef.current });
  }, [endGesture]);

  const handleNodeMouseLeave = useCallback(
    (nodeId: string) => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = window.setTimeout(() => {
        if (toolbarHoverRef.current) return;
        setHoveredNodeId((current) => (current === nodeId ? null : current));
      }, 160);
    },
    [setHoveredNodeId],
  );

  const handleNodeMouseEnter = useCallback(
    (nodeId: string) => {
      if (isDragging) return;
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
      setHoveredNodeId(nodeId);
    },
    [isDragging, setHoveredNodeId],
  );

  const {
    handleNodeContextMenu,
    handleEdgeContextMenu,
    handleCanvasContextMenuCapture,
    handleSelectionContextMenu,
    handleWrapperDoubleClick,
    handlePaneContextMenu,
  } = useCanvasContextMenuHandlers({
    reactFlow,
    nodesRef,
    setNodes,
    setEdges,
    setContextMenu,
    setCreateMenu,
    setAppearanceOpen,
    multiSelectMode,
    suppressPanelNode,
  });

  const { connectStartRef, handleConnectStart, handleConnectEnd } =
    useCanvasConnectGesture({
      reactFlow,
      nodesRef,
      edgesRef,
      setContextMenu,
      setCreateMenu,
      toast,
    });

  return {
    dragIdsRef,
    hoverTimerRef,
    toolbarHoverRef,
    connectStartRef,
    handleNodeDragStart,
    handleNodeDragStop,
    handleNodeMouseEnter,
    handleNodeMouseLeave,
    handleNodeContextMenu,
    handleEdgeContextMenu,
    handleCanvasContextMenuCapture,
    handleSelectionContextMenu,
    handleWrapperDoubleClick,
    handlePaneContextMenu,
    handleConnectStart,
    handleConnectEnd,
  };
}
