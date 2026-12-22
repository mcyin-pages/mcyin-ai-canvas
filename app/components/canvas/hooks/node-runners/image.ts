import type { ImageNodeData, ImageResultSlot } from "../../../../lib/types";
import {
  AgnesApiError,
  generateImage,
  getErrorMessage,
} from "../../../../lib/agnes";
import { buildImageGenerationInput } from "../../../../lib/request-inputs";
import { MODELS } from "../../../../lib/constants";
import { createImagePreview, uid } from "../../../../lib/utils";
import type { NodeRunnerContext } from "./types";

export async function runImageNodeRequest(
  id: string,
  ctx: NodeRunnerContext,
): Promise<void> {
  const {
    nodesRef,
    edgesRef,
    updateNodeData,
    apiKey,
    ensureApiKey,
    toast,
    beginNodeRun,
  } = ctx;
  const node = nodesRef.current.find((item) => item.id === id);
  if (!node || node.type !== "image") return;
  const data = node.data as ImageNodeData;
  if (data.status === "running") return;

  const input = buildImageGenerationInput(
    id,
    nodesRef.current,
    edgesRef.current,
    data,
  );
  if (!input.prompt.trim()) {
    const message =
      "请输入画面描述或图片编辑要求（也可以连接一条便签 / 文本节点）。";
    updateNodeData(id, { status: "error", error: message });
    toast(message, "error");
    return;
  }
  if (!ensureApiKey("生成图片前，请先设置你的 Agnes API Key。")) return;

  const refs = input.refImages ?? [];
  const run = beginNodeRun(id);
  const startedAt = Date.now();
  updateNodeData(id, {
    status: "running",
    error: undefined,
    submittedPrompt: input.prompt,
    submittedSize: input.size,
    submittedRatio: input.ratio,
    submittedModel: MODELS.image,
    submittedRefImages: [...refs],
    submittedAt: startedAt,
  });
  const patchSlot = (slotId: string, patch: Partial<ImageResultSlot>) => {
    if (!run.isCurrent() || run.signal.aborted) return;
    updateNodeData(id, (current) => {
      const image = current as ImageNodeData;
      let changed = false;
      const images = (image.images ?? []).map((slot) => {
        if (slot.id !== slotId) return slot;
        changed = true;
        return { ...slot, ...patch };
      });
      return changed ? { ...image, images } : image;
    });
  };

  try {
    const result = await generateImage(
      { apiKey, ...input },
      { signal: run.signal },
    );
    if (!run.isCurrent() || run.signal.aborted) return;
    const elapsedMs = Date.now() - startedAt;
    const slot: ImageResultSlot = {
      id: uid("img"),
      url: result.url,
      remoteUrl: result.url.startsWith("data:") ? undefined : result.url,
      createdAt: Date.now(),
      origin: "generated",
      prompt: input.prompt,
      size: input.size,
      ratio: input.ratio,
      model: MODELS.image,
      refImages: [...refs],
      submittedAt: startedAt,
    };
    updateNodeData(id, (current) => {
      const image = current as ImageNodeData;
      return {
        ...image,
        images: [...(image.images ?? []), slot],
        primaryImageId: slot.id,
        status: "success",
        usedRefs: refs.length,
        elapsedMs,
        error: undefined,
      };
    });

    // Remote generation results stay as URLs; only an optional lightweight
    // thumbnail is derived for canvas display. No automatic local byte backup.
    try {
      const preview = await createImagePreview(result.url, run.signal);
      if (!run.isCurrent() || run.signal.aborted) return;
      patchSlot(slot.id, {
        previewUrl: preview.previewUrl,
        naturalWidth: preview.naturalWidth,
        naturalHeight: preview.naturalHeight,
      });
    } catch {
      // A thumbnail is optional; the generated remote result is already usable.
    }
  } catch (error) {
    if (!run.isCurrent()) return;
    if (error instanceof AgnesApiError && error.code === "aborted") {
      updateNodeData(id, { status: "idle", error: undefined });
    } else {
      const message = getErrorMessage(error);
      updateNodeData(id, { status: "error", error: message });
      toast(message, "error");
    }
  } finally {
    run.finish();
  }
}
