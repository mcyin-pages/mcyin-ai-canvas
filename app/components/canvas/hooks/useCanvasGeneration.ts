import { useCallback, useRef } from "react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  ImageNodeData,
  TextNodeData,
  VideoNodeData,
} from "../../../lib/types";
import {
  AgnesApiError,
  buildVideoRequest,
  createVideoTask,
  generateImage,
  generateText,
  getErrorMessage,
} from "../../../lib/agnes";
import type { VideoModeKey } from "../../../lib/constants";
import {
  buildImageGenerationInput,
  buildTextGenerationInput,
  buildVideoGenerationInput,
} from "../../../lib/request-inputs";
import { uid } from "../../../lib/utils";

type UpdateNodeData = (
  id: string,
  patch: Record<string, unknown> | ((data: CanvasNodeData) => CanvasNodeData),
) => void;

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

export function useCanvasGeneration({
  nodesRef,
  edgesRef,
  updateNodeData,
  apiKey,
  ensureApiKey,
  toast,
}: {
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  updateNodeData: UpdateNodeData;
  apiKey: string;
  ensureApiKey: (reason?: string) => boolean;
  toast: ToastFn;
}) {
  const abortMapRef = useRef(new Map<string, AbortController>());

  const cancelNodeRun = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
  }, []);

  const abortNode = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
  }, []);

  const abortAll = useCallback(() => {
    abortMapRef.current.forEach((controller) => controller.abort());
    abortMapRef.current.clear();
  }, []);

  const runTextNode = useCallback(
    async (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node || node.type !== "text") return;
      const data = node.data as TextNodeData;
      if (data.status === "running") return;
      if (!ensureApiKey("生成文本前，请先设置你的 Agnes API Key。")) return;

      const input = buildTextGenerationInput(id, nodesRef.current, edgesRef.current, data);
      const controller = new AbortController();
      abortMapRef.current.set(id, controller);
      updateNodeData(id, { status: "running", error: undefined });
      const startedAt = Date.now();
      try {
        const result = await generateText(
          { apiKey, ...input },
          { signal: controller.signal },
        );
        const elapsedMs = Date.now() - startedAt;
        const slot = {
          id: uid("txt"),
          content: result.text,
          createdAt: Date.now(),
          usage: result.usage,
          elapsedMs,
        };
        updateNodeData(id, (current) => {
          const text = current as TextNodeData;
          const previous = text.texts?.length
            ? text.texts
            : text.result
              ? [
                  {
                    id: text.primaryTextId ?? uid("txt"),
                    content: text.result,
                    createdAt: 0,
                    usage: text.usage,
                    elapsedMs: text.elapsedMs,
                  },
                ]
              : [];
          return {
            ...text,
            texts: [...previous, slot],
            primaryTextId: slot.id,
            result: result.text,
            status: "success",
            usage: result.usage,
            elapsedMs,
            error: undefined,
          };
        });
      } catch (error) {
        if (error instanceof AgnesApiError && error.code === "aborted") {
          updateNodeData(id, { status: "idle", error: undefined });
        } else {
          const message = getErrorMessage(error);
          updateNodeData(id, { status: "error", error: message });
          toast(message, "error");
        }
      } finally {
        if (abortMapRef.current.get(id) === controller) abortMapRef.current.delete(id);
      }
    },
    [apiKey, edgesRef, ensureApiKey, nodesRef, toast, updateNodeData],
  );

  const runImageNode = useCallback(
    async (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node || node.type !== "image") return;
      const data = node.data as ImageNodeData;
      if (data.status === "running") return;

      const input = buildImageGenerationInput(id, nodesRef.current, edgesRef.current, data);
      if (!input.prompt.trim()) {
        const message = "请输入画面描述或图片编辑要求（也可以连接一条便签 / 文本节点）。";
        updateNodeData(id, { status: "error", error: message });
        toast(message, "error");
        return;
      }

      if (!ensureApiKey("生成图片前，请先设置你的 Agnes API Key。")) return;

      const refs = input.refImages ?? [];
      const controller = new AbortController();
      abortMapRef.current.set(id, controller);
      updateNodeData(id, { status: "running", error: undefined });
      const startedAt = Date.now();
      try {
        const result = await generateImage(
          { apiKey, ...input },
          { signal: controller.signal },
        );
        const elapsedMs = Date.now() - startedAt;
        const slot = { id: uid("img"), url: result.url, createdAt: Date.now() };
        updateNodeData(id, (current) => {
          const image = current as ImageNodeData;
          const previous = image.images?.length
            ? image.images
            : image.imageUrl
              ? [{ id: image.primaryImageId ?? uid("img"), url: image.imageUrl, createdAt: 0 }]
              : [];
          return {
            ...image,
            images: [...previous, slot],
            primaryImageId: slot.id,
            imageUrl: result.url,
            source: "generated",
            status: "success",
            usedRefs: refs.length,
            elapsedMs,
            error: undefined,
          };
        });
      } catch (error) {
        if (error instanceof AgnesApiError && error.code === "aborted") {
          updateNodeData(id, { status: "idle", error: undefined });
        } else {
          const message = getErrorMessage(error);
          updateNodeData(id, { status: "error", error: message });
          toast(message, "error");
        }
      } finally {
        if (abortMapRef.current.get(id) === controller) abortMapRef.current.delete(id);
      }
    },
    [apiKey, edgesRef, ensureApiKey, nodesRef, toast, updateNodeData],
  );

  const runVideoNode = useCallback(
    async (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node || node.type !== "video") return;
      const data = node.data as VideoNodeData;
      if (data.status === "running" || data.status === "queued" || data.status === "in_progress") return;

      const baseInput = buildVideoGenerationInput(id, nodesRef.current, edgesRef.current, data);

      let submittedMode: VideoModeKey = data.mode;
      try {
        submittedMode = buildVideoRequest(baseInput).payload.mode;
      } catch (error) {
        const message = getErrorMessage(error);
        updateNodeData(id, { status: "error", error: message });
        toast(message, "error");
        return;
      }

      if (!ensureApiKey("生成视频前，请先设置你的 Agnes API Key。")) return;

      const controller = new AbortController();
      abortMapRef.current.set(id, controller);
      updateNodeData(id, { status: "running", error: undefined, progress: 0 });
      try {
        const created = await createVideoTask({ ...baseInput, apiKey }, { signal: controller.signal });
        updateNodeData(id, {
          status: created.status === "in_progress" ? "in_progress" : "queued",
          taskId: created.taskId,
          videoId: created.videoId,
          progress: 0,
          error: undefined,
          startedAt: Date.now(),
          elapsedMs: undefined,
          submittedMode,
          submittedAspectRatio: submittedMode === "keyframe" ? undefined : data.aspectRatio,
          submittedSeconds: data.seconds,
        });
      } catch (error) {
        if (error instanceof AgnesApiError && error.code === "aborted") {
          updateNodeData(id, { status: "idle", error: undefined });
        } else {
          const message = getErrorMessage(error);
          updateNodeData(id, { status: "error", error: message });
          toast(message, "error");
        }
      } finally {
        if (abortMapRef.current.get(id) === controller) abortMapRef.current.delete(id);
      }
    },
    [apiKey, edgesRef, ensureApiKey, nodesRef, toast, updateNodeData],
  );

  const retryNode = useCallback(
    async (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node) return;
      if (node.type === "text") return runTextNode(id);
      if (node.type === "image") return runImageNode(id);
      if (node.type === "video") return runVideoNode(id);
    },
    [nodesRef, runImageNode, runTextNode, runVideoNode],
  );

  return {
    runTextNode,
    runImageNode,
    runVideoNode,
    cancelNodeRun,
    retryNode,
    abortAll,
    abortNode,
  };
}
