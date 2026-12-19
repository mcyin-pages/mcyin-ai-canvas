import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type {
  Connection,
  Edge,
  OnConnect,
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
import { makeEdge } from "../../../lib/projects";
import { validateConnection } from "../../../lib/graph";
import { getGroupId } from "../../../lib/groups";
import { tidyCanvasLayout } from "../../../lib/layout";
import { applyNodeChangesWithGroups } from "../../../lib/canvas-commands";
import type { UpdateNodeData } from "../CanvasActionsContext";

type PaddingValue = `${number}px` | `${number}%`;
type FitPadding = { top: PaddingValue; right: PaddingValue; bottom: PaddingValue; left: PaddingValue };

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
  const onNodesChange: OnNodesChange<CanvasNode> = useCallback((changes) => {
    setNodes((current) => applyNodeChangesWithGroups(current, changes));
  }, []);

  const onEdgesChange: OnEdgesChange<CanvasEdge> = useCallback((changes) => {
    setEdges((current) => changes.applyTo(current));
  }, []);

  const onConnect: OnConnect = useCallback(
    (connection) => {
      const check = validateConnection(nodesRef.current, edgesRef.current, connection);
      if (!check.ok) {
        toast(check.reason ?? "无法建立这条连线。", "info");
        return;
      }
      const edge = makeEdge(connection.source, connection.target);
      edge.sourceHandle = connection.sourceHandle ?? "out";
      edge.targetHandle = connection.targetHandle ?? "in";
      setEdges((current) => [...current, edge]);
      setCreateMenu(null);
    },
    [toast],
  );

  const onReconnect = useCallback(
    (oldEdge: CanvasEdge, connection: Connection) => {
      const remaining = edgesRef.current.filter((edge) => edge.id !== oldEdge.id);
      const check = validateConnection(nodesRef.current, remaining, connection);
      if (!check.ok) {
        toast(check.reason ?? "无法连接到该节点。", "info");
        return;
      }
      setEdges((current) =>
        current.map((edge) =>
          edge.id === oldEdge.id
            ? {
                ...edge,
                source: connection.source,
                target: connection.target,
                sourceHandle: connection.sourceHandle ?? "out",
                targetHandle: connection.targetHandle ?? "in",
              }
            : edge,
        ),
      );
      toast("已更新连线。", "success");
    },
    [toast],
  );

  const isValidConnection = useCallback((connection: Edge | Connection) => {
    const candidate: Connection = {
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? null,
      targetHandle: connection.targetHandle ?? null,
    };
    return validateConnection(nodesRef.current, edgesRef.current, candidate).ok;
  }, []);

  const deleteNodes = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const set = new Set(ids);
      ids.forEach((id) => abortNode(id));
      setNodes((current) =>
        current
          .filter((node) => !set.has(node.id))
          .map((node) => {
            const groupId = getGroupId(node);
            if (groupId && set.has(groupId)) {
              const data = { ...(node.data as Record<string, unknown>) };
              delete data.groupId;
              return { ...node, data: data as CanvasNodeData };
            }
            return node;
          }),
      );
      setEdges((current) => current.filter((edge) => !set.has(edge.source) && !set.has(edge.target)));
      setContextMenu(null);
      setHoveredNodeId((current) => (current && set.has(current) ? null : current));
    },
    [abortNode],
  );

  const deleteNode = useCallback(
    (id: string) => {
      deleteNodes([id]);
    },
    [deleteNodes],
  );

  const deleteEdge = useCallback(
    (id: string) => {
      setEdges((current) => current.filter((edge) => edge.id !== id));
      setContextMenu(null);
      toast("已断开连线。", "success");
    },
    [toast],
  );

  const deleteSelection = useCallback(() => {
    const nodeIds = nodesRef.current.filter((node) => node.selected).map((node) => node.id);
    const edgeIds = new Set(edgesRef.current.filter((edge) => edge.selected).map((edge) => edge.id));
    if (nodeIds.length) deleteNodes(nodeIds);
    if (edgeIds.size) {
      setEdges((current) => current.filter((edge) => !edgeIds.has(edge.id)));
    }
  }, [deleteNodes]);

  const renameNode = useCallback(
    (id: string, title: string) => {
      updateNodeData(id, (data) => ({ ...(data as Record<string, unknown>), title }) as CanvasNodeData);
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
    [setTheme],
  );

  const moveIncomingEdge = useCallback((targetId: string, edgeId: string, direction: -1 | 1) => {
    setEdges((current) => {
      const incoming = current.filter((edge) => edge.target === targetId);
      const index = incoming.findIndex((edge) => edge.id === edgeId);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= incoming.length) return current;
      const otherId = incoming[swapIndex].id;
      const firstIndex = current.findIndex((edge) => edge.id === edgeId);
      const secondIndex = current.findIndex((edge) => edge.id === otherId);
      if (firstIndex < 0 || secondIndex < 0) return current;
      const next = [...current];
      [next[firstIndex], next[secondIndex]] = [next[secondIndex], next[firstIndex]];
      return next;
    });
  }, []);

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
        void reactFlow.fitView({ padding: fitPadding, duration: 420, maxZoom: 1 });
      });
    });
  }, [fitPadding, isNarrowScreen, reactFlow, toast]);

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