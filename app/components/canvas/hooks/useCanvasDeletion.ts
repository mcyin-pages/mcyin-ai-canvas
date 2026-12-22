import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
} from "../../../lib/types";
import type { ContextMenuState } from "../CanvasContextMenus";
import { getGroupId } from "../../../lib/groups";

export function useCanvasDeletion({
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  abortNode,
  toast,
  setContextMenu,
  setHoveredNodeId,
}: {
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  abortNode: (id: string) => void;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
}) {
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
      setEdges((current) =>
        current.filter(
          (edge) => !set.has(edge.source) && !set.has(edge.target),
        ),
      );
      setContextMenu(null);
      setHoveredNodeId((current) =>
        current && set.has(current) ? null : current,
      );
    },
    [abortNode, setContextMenu, setEdges, setHoveredNodeId, setNodes],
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
    [setContextMenu, setEdges, toast],
  );

  const deleteSelection = useCallback(() => {
    const nodeIds = nodesRef.current
      .filter((node) => node.selected)
      .map((node) => node.id);
    const edgeIds = new Set(
      edgesRef.current.filter((edge) => edge.selected).map((edge) => edge.id),
    );
    if (nodeIds.length) deleteNodes(nodeIds);
    if (edgeIds.size) {
      setEdges((current) => current.filter((edge) => !edgeIds.has(edge.id)));
    }
  }, [deleteNodes, edgesRef, nodesRef, setEdges]);

  return {
    deleteNodes,
    deleteNode,
    deleteEdge,
    deleteSelection,
  };
}
