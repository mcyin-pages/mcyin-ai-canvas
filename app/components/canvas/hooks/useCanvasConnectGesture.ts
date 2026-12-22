import {
  useCallback,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  Connection,
  OnConnectEnd,
  OnConnectStart,
  ReactFlowInstance,
} from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";
import { validateConnection } from "../../../lib/graph";

type UseCanvasConnectGestureOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
};

/**
 * Drag-to-connect gesture: remembers where the drag started and either explains
 * an invalid connection or opens the create-node menu at the drop location.
 */
export function useCanvasConnectGesture({
  reactFlow,
  nodesRef,
  edgesRef,
  setContextMenu,
  setCreateMenu,
  toast,
}: UseCanvasConnectGestureOptions) {
  const connectStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleConnectStart: OnConnectStart = useCallback((event) => {
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    if (!point) return;
    connectStartRef.current = {
      x: "clientX" in point ? point.clientX : 0,
      y: "clientY" in point ? point.clientY : 0,
    };
  }, []);

  const handleConnectEnd: OnConnectEnd = useCallback(
    (event, connectionState) => {
      const start = connectStartRef.current;
      connectStartRef.current = null;
      if (connectionState.toNode) {
        if (
          connectionState.isValid === false &&
          connectionState.fromNode &&
          connectionState.fromHandle
        ) {
          const fromNode = connectionState.fromNode;
          const toNode = connectionState.toNode;
          const fromHandle = connectionState.fromHandle;
          const toHandle = connectionState.toHandle;
          const forward = fromHandle.type === "source";
          const candidate: Connection = forward
            ? {
                source: fromNode.id,
                target: toNode.id,
                sourceHandle: fromHandle.id ?? null,
                targetHandle: toHandle?.id ?? null,
              }
            : {
                source: toNode.id,
                target: fromNode.id,
                sourceHandle: toHandle?.id ?? null,
                targetHandle: fromHandle.id ?? null,
              };
          const check = validateConnection(
            nodesRef.current,
            edgesRef.current,
            candidate,
          );
          if (!check.ok && check.reason) toast(check.reason, "info");
        }
        return;
      }
      const fromNode = connectionState.fromNode;
      if (!fromNode) return;
      const sourceNode = nodesRef.current.find(
        (node) => node.id === fromNode.id,
      );
      if (!sourceNode) return;
      const point = "changedTouches" in event ? event.changedTouches[0] : event;
      if (!point) return;
      const clientX = "clientX" in point ? point.clientX : 0;
      const clientY = "clientY" in point ? point.clientY : 0;
      if (start && Math.hypot(clientX - start.x, clientY - start.y) < 6) return;
      const flow = reactFlow.screenToFlowPosition({ x: clientX, y: clientY });
      setContextMenu(null);
      if (connectionState.fromHandle?.type === "target") {
        if (sourceNode.type === "note" || sourceNode.type === "group") return;
        setCreateMenu({
          x: clientX,
          y: clientY,
          flow,
          targetNodeId: sourceNode.id,
        });
        return;
      }
      if (sourceNode.type === "video") return;
      setCreateMenu({
        x: clientX,
        y: clientY,
        flow,
        sourceNodeId: sourceNode.id,
      });
    },
    [reactFlow, toast],
  );

  return {
    connectStartRef,
    handleConnectStart,
    handleConnectEnd,
  };
}
