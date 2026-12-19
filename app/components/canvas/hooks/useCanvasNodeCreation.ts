import { useCallback, type Dispatch, type DragEvent, type SetStateAction } from "react";
import type { ReactFlowInstance, XYPosition } from "@xyflow/react";
import type {
  CanvasAssetRecord,
  CanvasEdge,
  CanvasNode,
  CanvasNodeKind,
  ImageNodeData,
} from "../../../lib/types";
import {
  createImageNode,
  createNoteNode,
  defaultImageData,
  makeEdge,
} from "../../../lib/projects";
import { validateConnection } from "../../../lib/graph";
import { createCanvasNodeByKind } from "../../../lib/canvas-commands";
import { putAsset } from "../../../lib/storage";
import {
  fileStem,
  fileToLosslessDataUrl,
  pickImageFile,
  uid,
} from "../../../lib/utils";
import { getErrorMessage } from "../../../lib/agnes";
import type { Connection } from "@xyflow/react";
import type { CreatableNodeKind, UpdateNodeData } from "../CanvasActionsContext";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/** Node creation: toolbar/add-menu factory, image uploads, drag/drop import and connection-created nodes. */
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
  findPositionForNewNode: (kind: CreatableNodeKind, center?: XYPosition | { x: number; y: number }) => { x: number; y: number };
  createMenu: CreateMenuState | null;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  updateNodeData: UpdateNodeData;
  toast: ToastFn;
}) {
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

  const addUploadedImage = useCallback(
    (url: string, position?: XYPosition): string => {
      const at = findPositionForNewNode("image", position);
      const slotId = uid("img");
      const node = createImageNode(
        at,
        defaultImageData("", {
          ratio: "1:1",
          uploadedUrl: url,
          imageUrl: url,
          images: [{ id: slotId, url, createdAt: Date.now() }],
          primaryImageId: slotId,
          source: "upload",
          status: "success",
        }),
        uid("image"),
      );
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      setContextMenu(null);
      setCreateMenu(null);
      return node.id;
    },
    [findPositionForNewNode, setContextMenu, setCreateMenu, setNodes],
  );

  const rememberAsset = useCallback(async (assetName: string, dataUrl: string) => {
    try {
      const asset: CanvasAssetRecord = {
        id: uid("asset"),
        name: assetName || "上传图片",
        dataUrl,
        createdAt: Date.now(),
      };
      await putAsset(asset);
    } catch {
      // Saving to the asset library is best-effort.
    }
  }, []);

  const uploadIntoImageNode = useCallback(
    async (id: string) => {
      const file = await pickImageFile();
      if (!file) return;
      try {
        const dataUrl = await fileToLosslessDataUrl(file);
        updateNodeData(id, (current) => {
          const image = current as ImageNodeData;
          const previous = image.images?.length ? image.images : [];
          const slot = { id: uid("img"), url: dataUrl, createdAt: Date.now() };
          return {
            ...image,
            uploadedUrl: dataUrl,
            imageUrl: dataUrl,
            images: [...previous, slot],
            primaryImageId: slot.id,
            source: "upload",
            status: "success",
            error: undefined,
          };
        });
        void rememberAsset(fileStem(file.name), dataUrl);
        toast("图片已载入节点，可直接生成或作为下游参考。", "success");
      } catch (error) {
        toast(getErrorMessage(error), "error");
      }
    },
    [rememberAsset, toast, updateNodeData],
  );

  const triggerUploadNew = useCallback(
    async (position?: XYPosition) => {
      const file = await pickImageFile();
      if (!file) return;
      try {
        const dataUrl = await fileToLosslessDataUrl(file);
        addUploadedImage(dataUrl, position);
        void rememberAsset(fileStem(file.name), dataUrl);
        toast("图片素材已添加到画布。", "success");
      } catch (error) {
        toast(getErrorMessage(error), "error");
      }
    },
    [addUploadedImage, rememberAsset, toast],
  );

  const onDragStart = useCallback((event: DragEvent<HTMLButtonElement>, kind: string) => {
    event.dataTransfer.setData("application/x-mcyin-node", kind);
    event.dataTransfer.effectAllowed = "copy";
  }, []);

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
      if (raw) {
        event.preventDefault();
        const kind = raw as CanvasNodeKind;
        if (!["text", "image", "video", "note"].includes(kind)) return;
        const position = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
        addNode(kind as CreatableNodeKind, position);
        return;
      }

      const files = Array.from(event.dataTransfer.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      const position = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const targetNodeId =
        (event.target as HTMLElement | null)?.closest(".react-flow__node")?.getAttribute("data-id") ?? null;
      const targetNode = targetNodeId
        ? nodesRef.current.find((node) => node.id === targetNodeId) ?? null
        : null;

      void (async () => {
        for (const file of files) {
          if (file.type.startsWith("image/")) {
            try {
              const dataUrl = await fileToLosslessDataUrl(file);
              if (targetNode?.type === "image") {
                updateNodeData(targetNode.id, (current) => {
                  const image = current as ImageNodeData;
                  const previous = image.images?.length ? image.images : [];
                  const slot = { id: uid("img"), url: dataUrl, createdAt: Date.now() };
                  return {
                    ...image,
                    uploadedUrl: dataUrl,
                    imageUrl: dataUrl,
                    images: [...previous, slot],
                    primaryImageId: slot.id,
                    source: "upload",
                    status: "success",
                    error: undefined,
                  };
                });
                toast("图片已载入节点。", "success");
              } else {
                addUploadedImage(dataUrl, position);
                toast("图片已添加到画布。", "success");
              }
              void rememberAsset(fileStem(file.name), dataUrl);
            } catch (error) {
              toast(getErrorMessage(error), "error");
            }
          } else if (file.type.startsWith("text/") || /\.(txt|md|markdown)$/i.test(file.name)) {
            try {
              const text = await file.text();
              if (!text.trim()) continue;
              const node = createNoteNode(position, {
                title: fileStem(file.name) || "文本便签",
                content: text.slice(0, 20000),
              });
              setNodes((current) => [
                ...current.map((item) => ({ ...item, selected: false })),
                { ...node, selected: true },
              ]);
              toast(`已导入 ${file.name}。`, "success");
            } catch {
              toast(`读取文件 ${file.name} 失败。`, "error");
            }
          }
        }
      })();
    },
    [addNode, addUploadedImage, nodesRef, reactFlow, rememberAsset, setNodes, toast, updateNodeData],
  );

  const handleCreateFromConnection = useCallback(
    (kind: CreatableNodeKind) => {
      if (!createMenu) return;
      const targetId = createMenu.targetNodeId;
      if (targetId) {
        const target = nodesRef.current.find((node) => node.id === targetId);
        if (!target || kind === "video") return;
        const at = findPositionForNewNode(kind, createMenu.flow);
        const node = createCanvasNodeByKind(kind, at);
        const connection: Connection = {
          source: node.id,
          target: target.id,
          sourceHandle: "out",
          targetHandle: "in",
        };
        const check = validateConnection([...nodesRef.current, node], edgesRef.current, connection);
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...node, selected: true },
        ]);
        if (check.ok) {
          const edge = makeEdge(node.id, target.id);
          edge.sourceHandle = "out";
          edge.targetHandle = "in";
          setEdges((current) => [...current, edge]);
        } else if (check.reason) {
          toast(check.reason, "info");
        }
        setCreateMenu(null);
        return;
      }
      const sourceNodeId = createMenu.sourceNodeId;
      if (!sourceNodeId) return;
      const source = nodesRef.current.find((node) => node.id === sourceNodeId);
      if (!source || kind === "note") return;
      const at = findPositionForNewNode(kind, createMenu.flow);
      const node = createCanvasNodeByKind(kind, at);
      const connection: Connection = {
        source: source.id,
        target: node.id,
        sourceHandle: "out",
        targetHandle: "in",
      };
      const check = validateConnection([...nodesRef.current, node], edgesRef.current, connection);
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      if (check.ok) {
        const edge = makeEdge(source.id, node.id);
        edge.sourceHandle = "out";
        edge.targetHandle = "in";
        setEdges((current) => [...current, edge]);
      } else if (check.reason) {
        toast(check.reason, "info");
      }
      setCreateMenu(null);
    },
    [createMenu, edgesRef, findPositionForNewNode, nodesRef, setCreateMenu, setEdges, setNodes, toast],
  );

  return {
    addNode,
    addUploadedImage,
    rememberAsset,
    uploadIntoImageNode,
    triggerUploadNew,
    onDragStart,
    onDragOver,
    onDrop,
    handleCreateFromConnection,
  };
}