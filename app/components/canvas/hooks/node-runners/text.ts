import type { TextNodeData } from "../../../../lib/types";
import {
  AgnesApiError,
  generateText,
  getErrorMessage,
} from "../../../../lib/agnes";
import { buildTextGenerationInput } from "../../../../lib/request-inputs";
import { MODELS } from "../../../../lib/constants";
import { uid } from "../../../../lib/utils";
import type { NodeRunnerContext } from "./types";

export async function runTextNodeRequest(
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
  if (!node || node.type !== "text") return;
  const data = node.data as TextNodeData;
  if (data.status === "running") return;
  if (!ensureApiKey("生成文本前，请先设置你的 Agnes API Key。")) return;

  const input = buildTextGenerationInput(
    id,
    nodesRef.current,
    edgesRef.current,
    data,
  );
  const run = beginNodeRun(id);
  const startedAt = Date.now();
  updateNodeData(id, {
    status: "running",
    error: undefined,
    submittedPrompt: input.prompt,
    submittedThinking: Boolean(input.thinking),
    submittedMaxTokens: input.maxTokens,
    submittedModel: MODELS.text,
    submittedContextTexts: [...(input.contextTexts ?? [])],
    submittedImageUrls: [...(input.imageUrls ?? [])],
    submittedAt: startedAt,
  });
  let partial = "";
  let frame = 0;
  const flushPartial = () => {
    frame = 0;
    if (!run.isCurrent() || run.signal.aborted || !partial) return;
    updateNodeData(id, { result: partial });
  };
  try {
    const result = await generateText(
      { apiKey, ...input },
      {
        signal: run.signal,
        onDelta: (_delta, accumulated) => {
          partial = accumulated;
          if (!frame) frame = requestAnimationFrame(flushPartial);
        },
      },
    );
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!run.isCurrent() || run.signal.aborted) return;
    const elapsedMs = Date.now() - startedAt;
    const slot = {
      id: uid("txt"),
      content: result.text,
      createdAt: Date.now(),
      usage: result.usage,
      elapsedMs,
      prompt: input.prompt,
      thinking: Boolean(input.thinking),
      maxTokens: input.maxTokens,
      model: MODELS.text,
      contextTexts: [...(input.contextTexts ?? [])],
      imageUrls: [...(input.imageUrls ?? [])],
    };
    updateNodeData(id, (current) => {
      const text = current as TextNodeData;
      const previous = text.texts ?? [];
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
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (partial && run.isCurrent()) updateNodeData(id, { result: partial });
    if (!run.isCurrent()) return;
    if (error instanceof AgnesApiError && error.code === "aborted") {
      updateNodeData(id, { status: "idle", error: undefined });
    } else {
      const message = getErrorMessage(error);
      updateNodeData(id, { status: "error", error: message });
      toast(message, "error");
    }
  } finally {
    if (frame) cancelAnimationFrame(frame);
    run.finish();
  }
}
