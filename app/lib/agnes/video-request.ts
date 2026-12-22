import {
  AGNES_BASE_URL,
  MODELS,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
  type VideoModeKey,
  type VideoRatio,
  type VideoSeconds,
} from "../constants";
import { isPublicMediaUrl } from "../utils";
import { AgnesApiError } from "./errors";
import { requestJson } from "./http";
import {
  resolveVideoMedia,
  uniqueStrings,
  type ResolvedVideoMedia,
} from "./video-media";
import { normalizeVideoStatus, type VideoTaskStatus } from "./video-task";

export type { ResolvedVideoMedia, VideoMediaInput } from "./video-media";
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
    throw new AgnesApiError("视频时长必须是 4–12 秒。", {
      code: "validation",
      param: "seconds",
    });
  }
  if (!(["text", "keyframe", "reference"] as string[]).includes(input.mode)) {
    throw new AgnesApiError("不支持的视频生成模式。", {
      code: "validation",
      param: "mode",
    });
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
    throw new AgnesApiError("不支持的视频画幅比例。", {
      code: "validation",
      param: "aspect_ratio",
    });
  }
  const explicitImages = uniqueStrings(input.refImages ?? []);
  const explicitAudios = uniqueStrings(input.refAudios ?? []);
  const connectedPublic = uniqueStrings(input.connectedImages ?? []).filter(
    isPublicMediaUrl,
  );
  const hasReferenceMedia =
    explicitImages.length > 0 ||
    explicitAudios.length > 0 ||
    connectedPublic.length > 0;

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
  const response = await requestJson<VideoCreateResponse>(
    `${AGNES_BASE_URL}/videos`,
    {
      apiKey: input.apiKey,
      method: "POST",
      body: payload,
      timeoutMs: 60_000,
      signal: options.signal,
    },
  );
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
