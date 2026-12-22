import { AGNES_POLL_URL, MODELS } from "../constants";
import { AgnesApiError, extractErrorText } from "./errors";
import { requestJson } from "./http";
export type VideoTaskStatus = "queued" | "in_progress" | "completed" | "failed";

export interface VideoTaskState {
  videoId: string;
  status: VideoTaskStatus;
  progress: number;
  url?: string;
  seconds?: string;
  size?: string;
  error?: string;
  raw?: unknown;
}

export function normalizeVideoStatus(
  value: unknown,
  fallback: VideoTaskStatus,
): VideoTaskStatus {
  const status = String(value ?? "").toLowerCase();
  if (status === "queued" || status === "pending" || status === "submitted")
    return "queued";
  if (
    status === "in_progress" ||
    status === "processing" ||
    status === "running"
  )
    return "in_progress";
  if (status === "completed" || status === "succeeded" || status === "success")
    return "completed";
  if (
    status === "failed" ||
    status === "error" ||
    status === "cancelled" ||
    status === "canceled"
  )
    return "failed";
  return fallback;
}

export function extractVideoTaskState(data: unknown): VideoTaskState {
  if (!data || typeof data !== "object") {
    throw new AgnesApiError("视频任务查询返回了空数据，请稍后重试。", {
      code: "invalid_response",
      retryable: true,
    });
  }
  const record = data as Record<string, unknown>;
  const status = normalizeVideoStatus(record.status, "in_progress");
  const rawProgress =
    typeof record.progress === "number"
      ? record.progress
      : Number(record.progress ?? 0);
  const progress =
    status === "completed"
      ? 100
      : Math.max(
          0,
          Math.min(100, Number.isFinite(rawProgress) ? rawProgress : 0),
        );
  const url =
    (typeof record.url === "string" && record.url) ||
    (typeof (record.video as Record<string, unknown> | undefined)?.url ===
    "string"
      ? ((record.video as Record<string, unknown>).url as string)
      : undefined);
  const errorMessage =
    status === "failed"
      ? extractErrorText(record.error) ||
        "视频生成失败，请调整提示词或素材后重试。"
      : undefined;

  return {
    videoId: String(record.video_id || record.id || ""),
    status,
    progress,
    url: url || undefined,
    seconds: record.seconds !== undefined ? String(record.seconds) : undefined,
    size: typeof record.size === "string" ? record.size : undefined,
    error: errorMessage,
    raw: data,
  };
}

export async function pollVideoTask(
  videoId: string,
  options: { apiKey: string; signal?: AbortSignal },
): Promise<VideoTaskState> {
  const params = new URLSearchParams({
    video_id: videoId,
    model_name: MODELS.video,
  });
  const response = await requestJson<unknown>(
    `${AGNES_POLL_URL}?${params.toString()}`,
    {
      apiKey: options.apiKey,
      method: "GET",
      timeoutMs: 30_000,
      signal: options.signal,
    },
  );
  const state = extractVideoTaskState(response);
  if (state.status === "completed" && !state.url) {
    throw new AgnesApiError("视频任务已完成，但没有返回视频地址，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  return state;
}
