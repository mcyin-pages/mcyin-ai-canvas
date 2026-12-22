import {
  useCallback,
  useEffect,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useReactFlow } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import { nodeHeight, nodeWidth } from "../../../lib/groups";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";

export function useCanvasSelectionCommands({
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
        current.map((node) =>
          node.id === id ? { ...node, selected: !node.selected } : node,
        ),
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
  }, [
    setAppearanceOpen,
    setContextMenu,
    setCreateMenu,
    setHoveredNodeId,
    setMultiSelectMode,
  ]);

  useEffect(() => {
    if (!isNarrowScreen && multiSelectMode) setMultiSelectMode(false);
  }, [isNarrowScreen, multiSelectMode, setMultiSelectMode]);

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
    focusNode,
  };
}
