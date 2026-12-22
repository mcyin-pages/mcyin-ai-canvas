import type { VideoNodeData } from "../../../../lib/types";
import {
  AgnesApiError,
  buildVideoRequest,
  createVideoTask,
  getErrorMessage,
} from "../../../../lib/agnes";
import { MODELS, type VideoModeKey } from "../../../../lib/constants";
import { buildVideoGenerationInput } from "../../../../lib/request-inputs";
import { uid } from "../../../../lib/utils";
import type { NodeRunnerContext } from "./types";

export async function runVideoNodeRequest(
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
  if (!node || node.type !== "video") return;
  const data = node.data as VideoNodeData;
  if (
    data.status === "running" ||
    data.status === "queued" ||
    data.status === "in_progress"
  )
    return;

  const baseInput = buildVideoGenerationInput(
    id,
    nodesRef.current,
    edgesRef.current,
    data,
  );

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

  const run = beginNodeRun(id);
  const clientRequestId = data.clientRequestId ?? uid("video-request");
  const submittedAt = Date.now();
  updateNodeData(id, {
    status: "running",
    error: undefined,
    progress: 0,
    clientRequestId,
    submissionUncertain: undefined,
    startedAt: submittedAt,
    submittedPrompt: baseInput.prompt,
    submittedMode,
    submittedAspectRatio:
      submittedMode === "keyframe" ? undefined : data.aspectRatio,
    submittedSeconds: data.seconds,
    submittedModel: MODELS.video,
    submittedRefImages: [...(baseInput.refImages ?? [])],
    submittedFirstFrame: baseInput.firstFrame,
    submittedLastFrame: baseInput.lastFrame,
    submittedAt,
  });
  try {
    const created = await createVideoTask(
      { ...baseInput, apiKey },
      { signal: run.signal },
    );
    if (!run.isCurrent() || run.signal.aborted) return;
    updateNodeData(id, {
      status: created.status === "in_progress" ? "in_progress" : "queued",
      taskId: created.taskId,
      videoId: created.videoId,
      progress: 0,
      error: undefined,
      startedAt: submittedAt,
      elapsedMs: undefined,
      submittedMode,
      submittedAspectRatio:
        submittedMode === "keyframe" ? undefined : data.aspectRatio,
      submittedSeconds: data.seconds,
      submissionUncertain: undefined,
    });
  } catch (error) {
    if (!run.isCurrent()) return;
    if (error instanceof AgnesApiError && error.code === "aborted") {
      updateNodeData(id, { status: "idle", error: undefined });
    } else {
      const message = getErrorMessage(error);
      const uncertain =
        error instanceof AgnesApiError &&
        (error.retryable ||
          error.code === "network" ||
          error.code === "timeout" ||
          error.code === "invalid_response");
      updateNodeData(id, {
        status: "error",
        error: uncertain
          ? `${message}。提交结果未知，可能已创建任务；请先确认状态，再次点击重试才会重新提交。`
          : message,
        submissionUncertain: uncertain || undefined,
      });
      toast(
        uncertain
          ? "提交结果未知，已暂停自动重试，避免重复创建计费任务。"
          : message,
        "error",
      );
    }
  } finally {
    run.finish();
  }
}
