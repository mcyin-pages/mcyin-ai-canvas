import {
  useCallback,
  type Dispatch,
  type DragEvent,
  type SetStateAction,
} from "react";
import type { ReactFlowInstance, XYPosition } from "@xyflow/react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeKind,
} from "../../../lib/types";
import { makeEdge } from "../../../lib/projects";
import { validateConnection } from "../../../lib/graph";
import { createCanvasNodeByKind } from "../../../lib/canvas-commands";
import type { Connection } from "@xyflow/react";
import type {
  CreatableNodeKind,
  UpdateNodeData,
} from "../CanvasActionsContext";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";
import { useCanvasFileDrop } from "./useCanvasFileDrop";
import { useCanvasUpload } from "./useCanvasUpload";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/** Node creation: toolbar/add-menu factory, drag/drop import and connection-created nodes. */
export function useCanvasNodeCreation({
  reactFlow,
  nodesRef,
  edgesRef,
  findPositionForNewNode,
  createMenu,
  setCreateMenu,
  setContextMenu,
  setNodes,
  setEdges,
  updateNodeData,
  toast,
}: {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  findPositionForNewNode: (
    kind: CreatableNodeKind,
    center?: XYPosition | { x: number; y: number },
  ) => { x: number; y: number };
  createMenu: CreateMenuState | null;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  updateNodeData: UpdateNodeData;
  toast: ToastFn;
}) {
  const { addUploadedImage, uploadIntoImageNode, triggerUploadNew } =
    useCanvasUpload({
      findPositionForNewNode,
      setContextMenu,
      setCreateMenu,
      setNodes,
      updateNodeData,
      toast,
    });

  const handleFileDrop = useCanvasFileDrop({
    reactFlow,
    nodesRef,
    setNodes,
    updateNodeData,
    addUploadedImage,
    toast,
  });

  const addNode = useCallback(
    (kind: CreatableNodeKind, position?: XYPosition): string | null => {
      const at = findPositionForNewNode(kind, position);
      const node = createCanvasNodeByKind(kind, at);
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      setContextMenu(null);
      setCreateMenu(null);
      return node.id;
    },
    [findPositionForNewNode, setContextMenu, setCreateMenu, setEdges, setNodes],
  );

  const onDragStart = useCallback(
    (event: DragEvent<HTMLButtonElement>, kind: string) => {
      event.dataTransfer.setData("application/x-mcyin-node", kind);
      event.dataTransfer.effectAllowed = "copy";
    },
    [],
  );

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    const types = event.dataTransfer.types;
    if (types.includes("application/x-mcyin-node") || types.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const raw = event.dataTransfer.getData("application/x-mcyin-node");
      if (!raw) {
        handleFileDrop(event);
        return;
      }
      event.preventDefault();
      const kind = raw as CanvasNodeKind;
      if (!["text", "image", "video", "note"].includes(kind)) return;
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      addNode(kind as CreatableNodeKind, position);
    },
    [addNode, handleFileDrop, reactFlow],
  );

  const createConnectedNode = useCallback(
    (
      kind: CreatableNodeKind,
      existingNode: CanvasNode,
      existingRole: "source" | "target",
    ) => {
      if (!createMenu) return;
      const at = findPositionForNewNode(kind, createMenu.flow);
      const node = createCanvasNodeByKind(kind, at);
      const sourceId = existingRole === "source" ? existingNode.id : node.id;
      const targetId = existingRole === "source" ? node.id : existingNode.id;
      const connection: Connection = {
        source: sourceId,
        target: targetId,
        sourceHandle: "out",
        targetHandle: "in",
      };
      const check = validateConnection(
        [...nodesRef.current, node],
        edgesRef.current,
        connection,
      );
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      if (check.ok) {
        const edge = makeEdge(sourceId, targetId);
        edge.sourceHandle = "out";
        edge.targetHandle = "in";
        setEdges((current) => [...current, edge]);
      } else if (check.reason) {
        toast(check.reason, "info");
      }
      setCreateMenu(null);
    },
    [
      createMenu,
      edgesRef,
      findPositionForNewNode,
      nodesRef,
      setCreateMenu,
      setEdges,
      setNodes,
      toast,
    ],
  );

  const handleCreateFromConnection = useCallback(
    (kind: CreatableNodeKind) => {
      if (!createMenu) return;
      const targetId = createMenu.targetNodeId;
      if (targetId) {
        const target = nodesRef.current.find((node) => node.id === targetId);
        if (!target || kind === "video") return;
        createConnectedNode(kind, target, "target");
        return;
      }
      const sourceNodeId = createMenu.sourceNodeId;
      if (!sourceNodeId) return;
      const source = nodesRef.current.find((node) => node.id === sourceNodeId);
      if (!source || kind === "note") return;
      createConnectedNode(kind, source, "source");
    },
    [createConnectedNode, createMenu, nodesRef],
  );

  return {
    addNode,
    addUploadedImage,
    uploadIntoImageNode,
    triggerUploadNew,
    onDragStart,
    onDragOver,
    onDrop,
    handleCreateFromConnection,
  };
}
