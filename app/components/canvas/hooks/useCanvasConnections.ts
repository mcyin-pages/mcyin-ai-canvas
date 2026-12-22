import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { Connection, Edge, OnConnect } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { CreateMenuState } from "../CanvasContextMenus";
import { makeEdge } from "../../../lib/projects";
import { validateConnection } from "../../../lib/graph";

export function useCanvasConnections({
  nodesRef,
  edgesRef,
  setEdges,
  setCreateMenu,
  toast,
}: {
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const onConnect: OnConnect = useCallback(
    (connection) => {
      const check = validateConnection(
        nodesRef.current,
        edgesRef.current,
        connection,
      );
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
    [edgesRef, nodesRef, setCreateMenu, setEdges, toast],
  );

  const onReconnect = useCallback(
    (oldEdge: CanvasEdge, connection: Connection) => {
      const remaining = edgesRef.current.filter(
        (edge) => edge.id !== oldEdge.id,
      );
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
    [edgesRef, nodesRef, setEdges, toast],
  );

  const isValidConnection = useCallback(
    (connection: Edge | Connection) => {
      const candidate: Connection = {
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? null,
        targetHandle: connection.targetHandle ?? null,
      };
      return validateConnection(nodesRef.current, edgesRef.current, candidate)
        .ok;
    },
    [edgesRef, nodesRef],
  );

  return {
    onConnect,
    onReconnect,
    isValidConnection,
  };
}
