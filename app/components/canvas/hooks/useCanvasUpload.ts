import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { XYPosition } from "@xyflow/react";
import type { CanvasNode, ImageNodeData } from "../../../lib/types";
import {
  appendUploadedImageSlots,
  type UploadedImageInput,
} from "../../../lib/image-data";
import {
  buildUploadedImageNode,
  layoutUploadedNodePositions,
} from "../../../lib/canvas-upload-layout";
import {
  prepareLocalImageUploads,
  saveLocalImageUploadsToLibrary,
  type LocalImageUpload,
} from "../../../lib/local-image-upload";
import { pickImageFiles } from "../../../lib/utils";
import { getErrorMessage } from "../../../lib/agnes";
import type { UpdateNodeData } from "../CanvasActionsContext";
import type { CreateMenuState, ContextMenuState } from "../CanvasContextMenus";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/**
 * Image upload flows: adding uploaded images as new canvas nodes and uploading
 * into an existing image node. Local uploads are also registered in the asset
 * library (with thumbnails) so they can be reused later.
 */
export function useCanvasUpload({
  findPositionForNewNode,
  setContextMenu,
  setCreateMenu,
  setNodes,
  updateNodeData,
  toast,
}: {
  findPositionForNewNode: (
    kind: "image",
    center?: XYPosition | { x: number; y: number },
  ) => { x: number; y: number };
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  updateNodeData: UpdateNodeData;
  toast: ToastFn;
}) {
  const registerAssets = useCallback(
    async (uploads: LocalImageUpload[]): Promise<boolean> => {
      try {
        await saveLocalImageUploadsToLibrary(uploads);
        return true;
      } catch (error) {
        toast(
          `图片已载入，但保存到我的资产失败：${getErrorMessage(error)}`,
          "error",
        );
        return false;
      }
    },
    [toast],
  );

  const addUploadedImage = useCallback(
    (upload: UploadedImageInput, position?: XYPosition): string => {
      const at = findPositionForNewNode("image", position);
      const node = buildUploadedImageNode(at, upload, true);
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        node,
      ]);
      setContextMenu(null);
      setCreateMenu(null);
      return node.id;
    },
    [findPositionForNewNode, setContextMenu, setCreateMenu, setNodes],
  );

  const uploadIntoImageNode = useCallback(
    async (id: string) => {
      const files = await pickImageFiles({ multiple: true });
      if (files.length === 0) return;
      const { uploads, failedCount, firstError } =
        await prepareLocalImageUploads(files);
      if (failedCount > 0) {
        toast(
          uploads.length > 0
            ? `部分图片未载入：${getErrorMessage(firstError)}`
            : getErrorMessage(firstError),
          "error",
        );
      }
      if (uploads.length === 0) return;
      updateNodeData(id, (current) => {
        const image = current as ImageNodeData;
        const next = appendUploadedImageSlots(image.images, uploads);
        if (!next) return image;
        return {
          ...image,
          images: next.images,
          primaryImageId: next.primaryImageId,
          status: "success",
          error: undefined,
        };
      });
      if (!(await registerAssets(uploads))) return;
      toast(
        uploads.length > 1
          ? `已将 ${uploads.length} 张本地图片追加到后续槽位，并保存到我的资产。`
          : "图片已载入节点并保存到我的资产，可直接生成或作为下游参考。",
        "success",
      );
    },
    [registerAssets, toast, updateNodeData],
  );

  const triggerUploadNew = useCallback(
    async (position?: XYPosition) => {
      const files = await pickImageFiles({ multiple: true });
      if (files.length === 0) return;
      const { uploads, failedCount, firstError } =
        await prepareLocalImageUploads(files);
      if (failedCount > 0) {
        toast(
          uploads.length > 0
            ? `部分图片未添加：${getErrorMessage(firstError)}`
            : getErrorMessage(firstError),
          "error",
        );
      }
      if (uploads.length === 0) return;
      const base = findPositionForNewNode("image", position);
      const positions = layoutUploadedNodePositions(base, uploads.length);
      const newNodes = uploads.map((upload, index) =>
        buildUploadedImageNode(
          positions[index],
          upload,
          index === uploads.length - 1,
        ),
      );
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        ...newNodes,
      ]);
      setContextMenu(null);
      setCreateMenu(null);
      if (!(await registerAssets(uploads))) return;
      toast(
        uploads.length > 1
          ? `已将 ${uploads.length} 张图片添加到画布并保存到我的资产。`
          : "图片素材已添加到画布并保存到我的资产。",
        "success",
      );
    },
    [
      findPositionForNewNode,
      registerAssets,
      setContextMenu,
      setCreateMenu,
      setNodes,
      toast,
    ],
  );

  return {
    addUploadedImage,
    uploadIntoImageNode,
    triggerUploadNew,
  };
}
