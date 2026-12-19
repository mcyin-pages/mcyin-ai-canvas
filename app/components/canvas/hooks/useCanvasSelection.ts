import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from "react";
import { useReactFlow } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import { nodeHeight, nodeWidth } from "../../../lib/groups";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";

/**
 * Selection state commands and pointer capture handling (including the touch
 * tap-to-toggle multi-select mode used on narrow screens).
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
}) {
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>();
  const multiSelectPointerRef = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);

  const clearSelection = useCallback(() => {
    setNodes((current) =>
      current.some((node) => node.selected)
        ? current.map((node) => ({ ...node, selected: false }))
        : current,
    );
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu(null);
    setCreateMenu(null);
    setAppearanceOpen(false);
  }, [setAppearanceOpen, setContextMenu, setCreateMenu, setEdges, setNodes]);

  const selectAll = useCallback(() => {
    setNodes((current) => current.map((node) => ({ ...node, selected: true })));
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu(null);
  }, [setContextMenu, setEdges, setNodes]);

  const toggleNodeSelection = useCallback(
    (id: string) => {
      setNodes((current) =>
        current.map((node) => (node.id === id ? { ...node, selected: !node.selected } : node)),
      );
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      setContextMenu(null);
      setCreateMenu(null);
    },
    [setContextMenu, setCreateMenu, setEdges, setNodes],
  );

  const toggleMultiSelectMode = useCallback(() => {
    setMultiSelectMode((current) => {
      const next = !current;
      if (next) {
        setContextMenu(null);
        setCreateMenu(null);
        setAppearanceOpen(false);
        setHoveredNodeId(null);
      }
      return next;
    });
  }, [setAppearanceOpen, setContextMenu, setCreateMenu, setHoveredNodeId, setMultiSelectMode]);

  useEffect(() => {
    if (!isNarrowScreen && multiSelectMode) setMultiSelectMode(false);
  }, [isNarrowScreen, multiSelectMode, setMultiSelectMode]);

  // Touch screens cannot hold Shift/Ctrl to add to a selection. In multi-select
  // mode, a tap on a node toggles its selection. We detect taps from pointer
  // events in the capture phase (not `click`) because embedded players / inputs
  // inside nodes can swallow click events; the distance check ignores drags.
  const handleCanvasPointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      multiSelectPointerRef.current = null;
      if (!multiSelectMode || event.button !== 0) return;
      const target = event.target as Element | null;
      if (!target) return;
      const nodeElement = target.closest(".react-flow__node");
      if (!nodeElement || target.closest(".react-flow__resize-control")) return;
      const nodeId = nodeElement.getAttribute("data-id");
      if (!nodeId) return;
      multiSelectPointerRef.current = {
        id: nodeId,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    },
    [multiSelectMode],
  );

  const handleCanvasPointerUpCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!multiSelectMode) return;
      const start = multiSelectPointerRef.current;
      multiSelectPointerRef.current = null;
      if (!start || start.pointerId !== event.pointerId) return;
      const target = event.target as Element | null;
      const nodeElement = target?.closest?.(".react-flow__node");
      if (!nodeElement || nodeElement.getAttribute("data-id") !== start.id) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
      event.preventDefault();
      event.stopPropagation();
      toggleNodeSelection(start.id);
    },
    [multiSelectMode, toggleNodeSelection],
  );

  // Swallow React Flow's default single-select click on nodes and its
  // clear-selection click on the pane after our pointer handlers ran.
  const handleCanvasClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (!multiSelectMode) return;
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest(".react-flow__node") || target.closest(".react-flow__pane")) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [multiSelectMode],
  );

  const focusNode = useCallback(
    (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node) return;
      setNodes((current) =>
        current.map((item) => ({ ...item, selected: item.id === id })),
      );
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      const zoom = Math.max(reactFlow.getZoom(), 0.6);
      const centerX = node.position.x + nodeWidth(node) / 2;
      const centerY = node.position.y + nodeHeight(node) / 2 + 150;
      void reactFlow.setCenter(centerX, centerY, { zoom, duration: 360 });
      setContextMenu(null);
    },
    [nodesRef, reactFlow, setContextMenu, setEdges, setNodes],
  );

  return {
    clearSelection,
    selectAll,
    toggleNodeSelection,
    toggleMultiSelectMode,
    handleCanvasPointerDownCapture,
    handleCanvasPointerUpCapture,
    handleCanvasClickCapture,
    focusNode,
  };
}