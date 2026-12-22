import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { UploadedImageInput } from "../../../lib/image-data";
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
import { getErrorMessage } from "../../../lib/agnes";
import { sanitizeCanvasEdges } from "../../../lib/graph";
import {
  prepareSingleLocalImageUpload,
  saveLocalImageUploadsToLibrary,
} from "../../../lib/local-image-upload";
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
  addUploadedImage: (
    upload: UploadedImageInput,
    position?: { x: number; y: number },
  ) => string;
  toast: ToastFn;
}) {
  const clipboardRef = useRef<CanvasClipboardFragment | null>(null);

  const groupSelection = useCallback(() => {
    const ids = new Set(
      nodesRef.current.filter((node) => node.selected).map((node) => node.id),
    );
    if (!canGroupSelectedNodes(ids, nodesRef.current)) {
      toast("请选择至少两个可打组的节点。", "info");
      return;
    }
    const result = groupNodes(ids, nodesRef.current, edgesRef.current);
    if (!result) {
      toast("当前连线不允许这样打组：会形成循环或超过参考图片上限。", "error");
      return;
    }
    setNodes(result.nodes);
    setEdges(result.edges);
    setContextMenu(null);
    toast("已打组，拖动组即可整体移动。", "success");
  }, [edgesRef, nodesRef, setContextMenu, setEdges, setNodes, toast]);

  const ungroupSelection = useCallback(
    (idsArg?: string[]) => {
      const ids = new Set(
        idsArg ??
          nodesRef.current
            .filter((node) => node.selected)
            .map((node) => node.id),
      );
      if (!canUngroupSelectedNodes(ids, nodesRef.current)) {
        toast("请选择分组或组内节点。", "info");
        return;
      }
      const result = ungroupNodes(ids, nodesRef.current, edgesRef.current);
      if (!result) {
        toast("解组会形成无效连线或超过参考图片上限，请先调整连线。", "error");
        return;
      }
      setNodes(result.nodes);
      setEdges(result.edges);
      setContextMenu(null);
      toast("已解散分组。", "success");
    },
    [edgesRef, nodesRef, setContextMenu, setEdges, setNodes, toast],
  );

  const duplicateNode = useCallback(
    (id: string) => {
      const payload = buildDuplicatePayload(
        id,
        nodesRef.current,
        edgesRef.current,
      );
      if (!payload) return;
      const nextNodes = [
        ...nodesRef.current.map((node) => ({ ...node, selected: false })),
        ...payload.nodes,
      ];
      const sanitized = sanitizeCanvasEdges(nextNodes, [
        ...edgesRef.current,
        ...payload.edges,
      ]);
      setNodes(nextNodes);
      setEdges(sanitized.edges);
      setContextMenu(null);
      if (sanitized.rejected)
        toast(
          `已创建副本，${sanitized.rejected} 条非法或重复连线未复制。`,
          "info",
        );
    },
    [edgesRef, nodesRef, setContextMenu, setEdges, setNodes, toast],
  );

  const copySelection = useCallback(async () => {
    const ids = new Set(
      nodesRef.current.filter((node) => node.selected).map((node) => node.id),
    );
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
      const nextNodes = [
        ...nodesRef.current.map((node) => ({ ...node, selected: false })),
        ...payload.nodes,
      ];
      const sanitized = sanitizeCanvasEdges(nextNodes, [
        ...edgesRef.current,
        ...payload.edges,
      ]);
      setNodes(nextNodes);
      setEdges(sanitized.edges);
      setContextMenu(null);
      toast(
        `已粘贴 ${payload.nodes.length} 个节点。${sanitized.rejected ? ` ${sanitized.rejected} 条非法或重复连线已过滤。` : ""}`,
        "success",
      );
      return;
    }

    const position = getCanvasCenter();
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((type) =>
            type.startsWith("image/"),
          );
          if (!imageType) continue;
          const blob = await item.getType(imageType);
          const extension = imageType.split("/")[1] ?? "png";
          const file = new File([blob], `clipboard.${extension}`, {
            type: imageType,
          });
          const upload = await prepareSingleLocalImageUpload(
            file,
            "剪贴板图片",
          );
          addUploadedImage(upload, position);
          void saveLocalImageUploadsToLibrary([upload]).catch((error) => {
            toast(
              `图片已添加，但保存到我的资产失败：${getErrorMessage(error)}`,
              "error",
            );
          });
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
  }, [
    addUploadedImage,
    edgesRef,
    getCanvasCenter,
    nodesRef,
    setContextMenu,
    setEdges,
    setNodes,
    toast,
  ]);

  return {
    groupSelection,
    ungroupSelection,
    duplicateNode,
    copySelection,
    pasteClipboard,
  };
}
