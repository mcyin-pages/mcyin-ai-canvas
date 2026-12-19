import {
  AGNES_BASE_URL,
  AGNES_POLL_URL,
  MAX_VIDEO_REF_AUDIOS,
  MAX_VIDEO_REF_IMAGES,
  MODELS,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
  type VideoModeKey,
  type VideoRatio,
  type VideoSeconds,
} from "../constants";
import { isPublicMediaUrl } from "../utils";
import { AgnesApiError, extractErrorText, requestJson } from "./client";

export interface VideoMediaInput {
  mode: VideoModeKey;
  firstFrame?: string;
  lastFrame?: string;
  refImages?: string[];
  refAudios?: string[];
  /** Image URLs discovered from incoming canvas edges, in connection order. */
  connectedImages?: string[];
}

export interface ResolvedVideoMedia {
  firstFrame?: string;
  lastFrame?: string;
  images: string[];
  audios: string[];
  ignoredNonPublicImages: number;
  usedConnectedImages: number;
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    output.push(trimmed);
  }
  return output;
}

function assertPublicUrl(value: string, label: string): string {
  const url = value.trim();
  if (!url) return "";
  if (!isPublicMediaUrl(url)) {
    throw new AgnesApiError(
      `${label}必须是可公网访问的 http(s) 地址（不支持本地图片、Data URI 或 localhost）。`,
      { code: "validation", param: label },
    );
  }
  return url;
}

/**
 * Resolves media for each video mode.
 *
 * Keyframe mode (important): Agnes rejects `aspect_ratio` in keyframe mode with
 * HTTP 400 — "输出宽高比跟随输入图片". The output ratio is inherited from the
 * first/last frame, so callers must not send aspect_ratio at all.
 */
export function resolveVideoMedia(input: VideoMediaInput): ResolvedVideoMedia {
  const connected = uniqueStrings(input.connectedImages ?? []);
  const connectedPublic = connected.filter(isPublicMediaUrl);
  const ignoredNonPublicImages = connected.length - connectedPublic.length;

  if (input.mode === "text") {
    return {
      images: [],
      audios: [],
      ignoredNonPublicImages: 0,
      usedConnectedImages: 0,
    };
  }

  if (input.mode === "keyframe") {
    const explicitFirst = assertPublicUrl(input.firstFrame ?? "", "首帧图片");
    const explicitLast = assertPublicUrl(input.lastFrame ?? "", "尾帧图片");
    if (explicitFirst && explicitLast && explicitFirst === explicitLast) {
      throw new AgnesApiError("首帧和尾帧不能使用同一张图片。", {
        code: "validation",
        param: "last_frame",
      });
    }
    let firstFrame = explicitFirst;
    let lastFrame = explicitLast;

    if (!firstFrame && !lastFrame) {
      firstFrame = connectedPublic[0] ?? "";
      lastFrame = connectedPublic.find((url) => url !== firstFrame) ?? "";
    } else if (firstFrame && !lastFrame) {
      lastFrame = connectedPublic.find((url) => url !== firstFrame) ?? "";
    } else if (!firstFrame && lastFrame) {
      firstFrame = connectedPublic.find((url) => url !== lastFrame) ?? "";
    }

    const used = new Set([firstFrame, lastFrame].filter(Boolean));
    const usedConnectedImages = connectedPublic.filter((url) => used.has(url)).length;
    return {
      firstFrame: firstFrame || undefined,
      lastFrame: lastFrame || undefined,
      images: [],
      audios: [],
      ignoredNonPublicImages,
      usedConnectedImages,
    };
  }

  // Reference mode: Flash supports up to 5 images and 3 audios, no videos.
  // Connected upstream images come first; manually entered URL images follow them.
  const explicitImages = uniqueStrings(input.refImages ?? []).map((url) => assertPublicUrl(url, "参考图片"));
  const images = uniqueStrings([...connectedPublic, ...explicitImages]);
  if (images.length > MAX_VIDEO_REF_IMAGES) {
    throw new AgnesApiError(`参考图片最多 ${MAX_VIDEO_REF_IMAGES} 张（Agnes Video 2.5 Flash 限制）。`, {
      code: "validation",
      param: "images",
    });
  }

  const explicitAudios = uniqueStrings(input.refAudios ?? []).map((url) => assertPublicUrl(url, "参考音频"));
  if (explicitAudios.length > MAX_VIDEO_REF_AUDIOS) {
    throw new AgnesApiError(`参考音频最多 ${MAX_VIDEO_REF_AUDIOS} 段（Agnes Video 2.5 Flash 限制）。`, {
      code: "validation",
      param: "audios",
    });
  }
  if (images.length === 0 && explicitAudios.length === 0) {
    throw new AgnesApiError("参考生成模式至少需要 1 张公开图片或 1 段公开音频。", {
      code: "validation",
    });
  }

  const usedConnectedImages = connectedPublic.filter((url) => images.includes(url)).length;
  return {
    firstFrame: undefined,
    lastFrame: undefined,
    images,
    audios: explicitAudios,
    ignoredNonPublicImages,
    usedConnectedImages,
  };
}

export interface VideoBuildInput {
  prompt: string;
  mode: VideoModeKey;
  seconds: VideoSeconds | string;
  aspectRatio: VideoRatio | string;
  firstFrame?: string;
  lastFrame?: string;
  refImages?: string[];
  refAudios?: string[];
  connectedImages?: string[];
}

export interface VideoCreatePayload {
  model: string;
  prompt: string;
  seconds: string;
  mode: VideoModeKey;
  size: "720P";
  n: 1;
  aspect_ratio?: string;
  first_frame?: string;
  last_frame?: string;
  images?: string[];
  audios?: string[];
}

export function buildVideoRequest(input: VideoBuildInput): {
  payload: VideoCreatePayload;
  media: ResolvedVideoMedia;
} {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new AgnesApiError("请输入视频提示词（画面、动作、镜头或风格）。", {
      code: "validation",
      param: "prompt",
    });
  }
  const seconds = String(input.seconds);
  if (!(VIDEO_SECONDS as readonly string[]).includes(seconds)) {
    throw new AgnesApiError("视频时长必须是 4–12 秒。", { code: "validation", param: "seconds" });
  }
  if (!(["text", "keyframe", "reference"] as string[]).includes(input.mode)) {
    throw new AgnesApiError("不支持的视频生成模式。", { code: "validation", param: "mode" });
  }

  const base: VideoCreatePayload = {
    model: MODELS.video,
    prompt,
    seconds,
    mode: input.mode,
    size: "720P",
    n: 1,
  };

  if (input.mode === "keyframe") {
    const media = resolveVideoMedia({
      mode: "keyframe",
      firstFrame: input.firstFrame,
      lastFrame: input.lastFrame,
      connectedImages: input.connectedImages,
    });
    // Keyframe mode: NEVER include aspect_ratio. The output ratio follows the input image(s).
    if (!media.firstFrame && !media.lastFrame) {
      throw new AgnesApiError(
        "首尾帧模式至少需要一张可公网访问的图片：请连接已生成的图片节点，或填写公开图片 URL。",
        { code: "validation", param: "first_frame" },
      );
    }
    const payload: VideoCreatePayload = { ...base };
    if (media.firstFrame) payload.first_frame = media.firstFrame;
    if (media.lastFrame) payload.last_frame = media.lastFrame;
    return { payload, media };
  }

  // Merged text / reference mode: decide the API mode automatically from reference media.
  if (!(VIDEO_RATIOS as readonly string[]).includes(input.aspectRatio)) {
    throw new AgnesApiError("不支持的视频画幅比例。", { code: "validation", param: "aspect_ratio" });
  }
  const explicitImages = uniqueStrings(input.refImages ?? []);
  const explicitAudios = uniqueStrings(input.refAudios ?? []);
  const connectedPublic = uniqueStrings(input.connectedImages ?? []).filter(isPublicMediaUrl);
  const hasReferenceMedia =
    explicitImages.length > 0 || explicitAudios.length > 0 || connectedPublic.length > 0;

  if (hasReferenceMedia) {
    const media = resolveVideoMedia({
      mode: "reference",
      refImages: explicitImages,
      refAudios: explicitAudios,
      connectedImages: input.connectedImages,
    });
    const payload: VideoCreatePayload = {
      ...base,
      mode: "reference",
      aspect_ratio: input.aspectRatio,
    };
    if (media.images.length) payload.images = media.images;
    if (media.audios.length) payload.audios = media.audios;
    return { payload, media };
  }

  return {
    payload: { ...base, mode: "text", aspect_ratio: input.aspectRatio },
    media: resolveVideoMedia({ mode: "text" }),
  };
}

interface VideoCreateResponse {
  id?: string;
  task_id?: string;
  video_id?: string;
  status?: string;
  progress?: number;
  error?: unknown;
}

export async function createVideoTask(
  input: VideoBuildInput & { apiKey: string },
  options: { signal?: AbortSignal } = {},
): Promise<{
  taskId: string;
  videoId: string;
  status: VideoTaskStatus;
  payload: VideoCreatePayload;
  media: ResolvedVideoMedia;
}> {
  const { payload, media } = buildVideoRequest(input);
  const response = await requestJson<VideoCreateResponse>(`${AGNES_BASE_URL}/videos`, {
    apiKey: input.apiKey,
    method: "POST",
    body: payload,
    timeoutMs: 60_000,
    signal: options.signal,
  });
  const videoId = response.video_id || response.id || response.task_id || "";
  if (!videoId) {
    throw new AgnesApiError("视频任务创建成功，但没有返回 video_id，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  return {
    taskId: response.task_id || response.id || videoId,
    videoId,
    status: normalizeVideoStatus(response.status, "queued"),
    payload,
    media,
  };
}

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

function normalizeVideoStatus(value: unknown, fallback: VideoTaskStatus): VideoTaskStatus {
  const status = String(value ?? "").toLowerCase();
  if (status === "queued" || status === "pending" || status === "submitted") return "queued";
  if (status === "in_progress" || status === "processing" || status === "running") return "in_progress";
  if (status === "completed" || status === "succeeded" || status === "success") return "completed";
  if (status === "failed" || status === "error" || status === "cancelled" || status === "canceled") return "failed";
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
  const rawProgress = typeof record.progress === "number" ? record.progress : Number(record.progress ?? 0);
  const progress = status === "completed" ? 100 : Math.max(0, Math.min(100, Number.isFinite(rawProgress) ? rawProgress : 0));
  const url =
    (typeof record.url === "string" && record.url) ||
    (typeof (record.video as Record<string, unknown> | undefined)?.url === "string"
      ? ((record.video as Record<string, unknown>).url as string)
      : undefined);
  const errorMessage =
    status === "failed"
      ? extractErrorText(record.error) || "视频生成失败，请调整提示词或素材后重试。"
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
  const response = await requestJson<unknown>(`${AGNES_POLL_URL}?${params.toString()}`, {
    apiKey: options.apiKey,
    method: "GET",
    timeoutMs: 30_000,
    signal: options.signal,
  });
  const state = extractVideoTaskState(response);
  if (state.status === "completed" && !state.url) {
    throw new AgnesApiError("视频任务已完成，但没有返回视频地址，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  return state;
}
