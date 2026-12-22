import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  OnEdgesChange,
  OnNodesChange,
  ReactFlowInstance,
} from "@xyflow/react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasTheme,
  ProjectSettings,
} from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";
import { tidyCanvasLayout } from "../../../lib/layout";
import { fitCanvasView, type FitPadding } from "../../../lib/canvas-view";
import { applyNodeChangesWithGroups } from "../../../lib/canvas-commands";
import type { UpdateNodeData } from "../CanvasActionsContext";
import { useCanvasConnections } from "./useCanvasConnections";
import { useCanvasDeletion } from "./useCanvasDeletion";

type UseCanvasGraphActionsOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  abortNode: (id: string) => void;
  updateNodeData: UpdateNodeData;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
  setTheme: (theme: CanvasTheme) => void;
  setSettings: Dispatch<SetStateAction<Required<ProjectSettings>>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  isNarrowScreen: boolean;
  fitPadding: FitPadding;
};

/**
 * Graph mutations and canvas-level editing actions: node/edge changes,
 * connection validation, deletion, rename, settings, incoming-edge ordering
 * and auto-layout.
 */
export function useCanvasGraphActions({
  reactFlow,
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  abortNode,
  updateNodeData,
  toast,
  setTheme,
  setSettings,
  setContextMenu,
  setCreateMenu,
  setHoveredNodeId,
  setAppearanceOpen,
  isNarrowScreen,
  fitPadding,
}: UseCanvasGraphActionsOptions) {
  const onNodesChange: OnNodesChange<CanvasNode> = useCallback(
    (changes) => {
      setNodes((current) => applyNodeChangesWithGroups(current, changes));
    },
    [setNodes],
  );

  const onEdgesChange: OnEdgesChange<CanvasEdge> = useCallback(
    (changes) => {
      setEdges((current) => changes.applyTo(current));
    },
    [setEdges],
  );

  const { onConnect, onReconnect, isValidConnection } = useCanvasConnections({
    nodesRef,
    edgesRef,
    setEdges,
    setCreateMenu,
    toast,
  });

  const { deleteNodes, deleteNode, deleteEdge, deleteSelection } =
    useCanvasDeletion({
      nodesRef,
      edgesRef,
      setNodes,
      setEdges,
      abortNode,
      toast,
      setContextMenu,
      setHoveredNodeId,
    });

  const renameNode = useCallback(
    (id: string, title: string) => {
      updateNodeData(
        id,
        (data) =>
          ({ ...(data as Record<string, unknown>), title }) as CanvasNodeData,
      );
    },
    [updateNodeData],
  );

  const updateSettings = useCallback(
    (patch: Partial<ProjectSettings>) => {
      if (patch.theme) {
        setTheme(patch.theme);
        const { theme: _theme, ...rest } = patch;
        if (Object.keys(rest).length === 0) return;
        setSettings((current) => ({ ...current, ...rest }));
        return;
      }
      setSettings((current) => ({ ...current, ...patch }));
    },
    [setSettings, setTheme],
  );

  const moveIncomingEdge = useCallback(
    (targetId: string, edgeId: string, direction: -1 | 1) => {
      setEdges((current) => {
        const incoming = current.filter((edge) => edge.target === targetId);
        const index = incoming.findIndex((edge) => edge.id === edgeId);
        const swapIndex = index + direction;
        if (index < 0 || swapIndex < 0 || swapIndex >= incoming.length)
          return current;
        const otherId = incoming[swapIndex].id;
        const firstIndex = current.findIndex((edge) => edge.id === edgeId);
        const secondIndex = current.findIndex((edge) => edge.id === otherId);
        if (firstIndex < 0 || secondIndex < 0) return current;
        const next = [...current];
        [next[firstIndex], next[secondIndex]] = [
          next[secondIndex],
          next[firstIndex],
        ];
        return next;
      });
    },
    [setEdges],
  );

  const tidyCanvas = useCallback(() => {
    if (!nodesRef.current.length) {
      toast("画布上还没有节点。", "info");
      return;
    }
    const nextNodes = tidyCanvasLayout(nodesRef.current, edgesRef.current, {
      direction: isNarrowScreen ? "vertical" : "horizontal",
    });
    setNodes(nextNodes);
    setContextMenu(null);
    setCreateMenu(null);
    setAppearanceOpen(false);
    toast("已整理画布。", "success");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void fitCanvasView({ reactFlow, padding: fitPadding, duration: 420 });
      });
    });
  }, [
    edgesRef,
    fitPadding,
    isNarrowScreen,
    nodesRef,
    reactFlow,
    setAppearanceOpen,
    setContextMenu,
    setCreateMenu,
    setNodes,
    toast,
  ]);

  return {
    onNodesChange,
    onEdgesChange,
    onConnect,
    onReconnect,
    isValidConnection,
    deleteNodes,
    deleteNode,
    deleteEdge,
    deleteSelection,
    renameNode,
    updateSettings,
    moveIncomingEdge,
    tidyCanvas,
  };
}
