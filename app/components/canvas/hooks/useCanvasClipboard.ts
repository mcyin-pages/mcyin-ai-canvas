import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import {
  canGroupSelectedNodes,
  canUngroupSelectedNodes,
  groupNodes,
  ungroupNodes,
} from "../../../lib/groups";
import {
  buildCopyFragment,
  buildDuplicatePayload,
  pasteFragment,
  type CanvasClipboardFragment,
} from "../../../lib/clipboard";
import { createNoteNode } from "../../../lib/projects";
import { fileToLosslessDataUrl } from "../../../lib/utils";
import type { ContextMenuState } from "../CanvasContextMenus";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/** Grouping and clipboard operations (internal fragment copy, image/text paste, duplicate). */
export function useCanvasClipboard({
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  setContextMenu,
  getCanvasCenter,
  addUploadedImage,
  toast,
}: {
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  getCanvasCenter: () => { x: number; y: number };
  addUploadedImage: (url: string, position?: { x: number; y: number }) => string;
  toast: ToastFn;
}) {
  const clipboardRef = useRef<CanvasClipboardFragment | null>(null);

  const groupSelection = useCallback(() => {
    const ids = new Set(nodesRef.current.filter((node) => node.selected).map((node) => node.id));
    if (!canGroupSelectedNodes(ids, nodesRef.current)) {
      toast("请选择至少两个可打组的节点。", "info");
      return;
    }
    const result = groupNodes(ids, nodesRef.current, edgesRef.current);
    if (!result) return;
    setNodes(result.nodes);
    setEdges(result.edges);
    setContextMenu(null);
    toast("已打组，拖动组即可整体移动。", "success");
  }, [edgesRef, nodesRef, setContextMenu, setEdges, setNodes, toast]);

  const ungroupSelection = useCallback(
    (idsArg?: string[]) => {
      const ids = new Set(idsArg ?? nodesRef.current.filter((node) => node.selected).map((node) => node.id));
      if (!canUngroupSelectedNodes(ids, nodesRef.current)) {
        toast("请选择分组或组内节点。", "info");
        return;
      }
      const result = ungroupNodes(ids, nodesRef.current);
      const remainingIds = new Set(result.nodes.map((node) => node.id));
      setNodes(result.nodes);
      setEdges((current) => current.filter((edge) => remainingIds.has(edge.source) && remainingIds.has(edge.target)));
      setContextMenu(null);
      toast("已解散分组。", "success");
    },
    [nodesRef, setContextMenu, setEdges, setNodes, toast],
  );

  const duplicateNode = useCallback(
    (id: string) => {
      const payload = buildDuplicatePayload(id, nodesRef.current, edgesRef.current);
      if (!payload) return;
      setNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        ...payload.nodes,
      ]);
      if (payload.edges.length) setEdges((current) => [...current, ...payload.edges]);
      setContextMenu(null);
    },
    [edgesRef, nodesRef, setContextMenu, setEdges, setNodes],
  );

  const copySelection = useCallback(async () => {
    const ids = new Set(nodesRef.current.filter((node) => node.selected).map((node) => node.id));
    if (!ids.size) return;
    const fragment = buildCopyFragment(nodesRef.current, edgesRef.current, ids);
    if (!fragment) return;
    clipboardRef.current = fragment;
    toast(`已复制 ${fragment.nodes.length} 个节点。`, "success");
  }, [edgesRef, nodesRef, toast]);

  const pasteClipboard = useCallback(async () => {
    const fragment = clipboardRef.current;
    if (fragment) {
      const payload = pasteFragment(fragment, { x: 40, y: 40 });
      setNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        ...payload.nodes,
      ]);
      if (payload.edges.length) setEdges((current) => [...current, ...payload.edges]);
      setContextMenu(null);
      toast(`已粘贴 ${payload.nodes.length} 个节点。`, "success");
      return;
    }

    const position = getCanvasCenter();
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((type) => type.startsWith("image/"));
          if (!imageType) continue;
          const blob = await item.getType(imageType);
          const extension = imageType.split("/")[1] ?? "png";
          const file = new File([blob], `clipboard.${extension}`, { type: imageType });
          const dataUrl = await fileToLosslessDataUrl(file);
          addUploadedImage(dataUrl, position);
          toast("已从剪贴板添加图片。", "success");
          return;
        }
      }
    } catch {
      // Clipboard image permission may be denied; fall through to text.
    }
    try {
      const text = await navigator.clipboard?.readText?.();
      if (text && text.trim()) {
        const node = createNoteNode(position, {
          title: "剪贴板文本",
          content: text.trim().slice(0, 20000),
        });
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...node, selected: true },
        ]);
        toast("已从剪贴板添加便签。", "success");
        return;
      }
    } catch {
      // Ignore clipboard access errors.
    }
    toast("剪贴板为空或没有访问权限。", "info");
  }, [addUploadedImage, getCanvasCenter, setContextMenu, setEdges, setNodes, toast]);

  return { groupSelection, ungroupSelection, duplicateNode, copySelection, pasteClipboard };
}