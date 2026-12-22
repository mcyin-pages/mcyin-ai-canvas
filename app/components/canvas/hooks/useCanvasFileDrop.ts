import {
  useCallback,
  type Dispatch,
  type DragEvent,
  type SetStateAction,
} from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import type { CanvasEdge, CanvasNode, ImageNodeData } from "../../../lib/types";
import { createNoteNode } from "../../../lib/projects";
import {
  appendUploadedImageSlots,
  type UploadedImageInput,
} from "../../../lib/image-data";
import { layoutUploadedNodePositions } from "../../../lib/canvas-upload-layout";
import {
  prepareLocalImageUploads,
  saveLocalImageUploadsToLibrary,
} from "../../../lib/local-image-upload";
import { fileStem } from "../../../lib/utils";
import { readUtf8TextFile } from "../../../lib/utils/text-file";
import { getErrorMessage } from "../../../lib/agnes";
import type { UpdateNodeData } from "../CanvasActionsContext";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/**
 * Handles files dropped onto the canvas: images become new image nodes (or are
 * appended to an image node under the cursor), while text files become notes.
 * Uploaded images are also registered in the local asset library.
 */
export function useCanvasFileDrop({
  reactFlow,
  nodesRef,
  setNodes,
  updateNodeData,
  addUploadedImage,
  toast,
}: {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: { current: CanvasNode[] };
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  updateNodeData: UpdateNodeData;
  addUploadedImage: (
    upload: UploadedImageInput,
    position?: { x: number; y: number },
  ) => string;
  toast: ToastFn;
}) {
  return useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const files = Array.from(event.dataTransfer.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const targetNodeId =
        (event.target as HTMLElement | null)
          ?.closest(".react-flow__node")
          ?.getAttribute("data-id") ?? null;
      const targetNode = targetNodeId
        ? (nodesRef.current.find((node) => node.id === targetNodeId) ?? null)
        : null;
      const imageFiles = files.filter((file) => file.type.startsWith("image/"));
      const textFiles = files.filter(
        (file) =>
          !file.type.startsWith("image/") &&
          (file.type.startsWith("text/") ||
            /\.(txt|md|markdown)$/i.test(file.name)),
      );

      void (async () => {
        if (imageFiles.length > 0) {
          const { uploads, failedCount, firstError } =
            await prepareLocalImageUploads(imageFiles);
          if (failedCount > 0) {
            toast(
              uploads.length > 0
                ? `部分图片未添加：${getErrorMessage(firstError)}`
                : getErrorMessage(firstError),
              "error",
            );
          }
          if (uploads.length > 0) {
            if (targetNode?.type === "image") {
              updateNodeData(targetNode.id, (current) => {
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
            } else {
              const positions = layoutUploadedNodePositions(
                position,
                uploads.length,
              );
              uploads.forEach((upload, index) => {
                addUploadedImage(upload, positions[index]);
              });
            }
            try {
              await saveLocalImageUploadsToLibrary(uploads);
              toast(
                uploads.length > 1
                  ? `${uploads.length} 张图片已${targetNode?.type === "image" ? "载入节点" : "添加到画布"}并保存到我的资产。`
                  : `图片已${targetNode?.type === "image" ? "载入节点" : "添加到画布"}并保存到我的资产。`,
                "success",
              );
            } catch (error) {
              toast(
                `图片已添加，但保存到我的资产失败：${getErrorMessage(error)}`,
                "error",
              );
            }
          }
        }

        let textIndex = 0;
        for (const file of textFiles) {
          try {
            const text = await readUtf8TextFile(
              file,
              2 * 1024 * 1024,
              "文本文件",
            );
            if (!text.trim()) continue;
            const at = {
              x: position.x + imageFiles.length * 24 + textIndex * 24,
              y: position.y + textIndex * 120,
            };
            textIndex += 1;
            const node = createNoteNode(at, {
              title: fileStem(file.name) || "文本便签",
              content: text.slice(0, 20000),
            });
            setNodes((current) => [
              ...current.map((item) => ({ ...item, selected: false })),
              { ...node, selected: true },
            ]);
            toast(
              text.length > 20000
                ? `已导入 ${file.name}；内容超过 20,000 字符，便签仅保留前 20,000 字符。`
                : `已导入 ${file.name}。`,
              text.length > 20000 ? "info" : "success",
            );
          } catch (error) {
            toast(
              `读取文件 ${file.name} 失败：${getErrorMessage(error)}`,
              "error",
            );
          }
        }
      })();
    },
    [addUploadedImage, nodesRef, reactFlow, setNodes, toast, updateNodeData],
  );
}
