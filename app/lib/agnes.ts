import {
  AGNES_BASE_URL,
  AGNES_POLL_URL,
  IMAGE_RATIOS,
  IMAGE_SIZES,
  MAX_TEXT_OUTPUT_TOKENS,
  MAX_VIDEO_REF_AUDIOS,
  MAX_VIDEO_REF_IMAGES,
  MODELS,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
  type ImageRatio,
  type ImageSize,
  type VideoModeKey,
  type VideoRatio,
  type VideoSeconds,
} from "./constants";
import { isPublicMediaUrl } from "./utils";

/* -------------------------------------------------------------------------- */
/*                                   Errors                                   */
/* -------------------------------------------------------------------------- */

export class AgnesApiError extends Error {
  status: number;
  code?: string;
  param?: string;
  retryable: boolean;
  raw?: unknown;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      param?: string;
      retryable?: boolean;
      raw?: unknown;
    } = {},
  ) {
    super(message);
    this.name = "AgnesApiError";
    this.status = options.status ?? 0;
    this.code = options.code;
    this.param = options.param;
    this.retryable = options.retryable ?? false;
    this.raw = options.raw;
  }
}

function cleanServerMessage(message: string): string {
  return message
    .replace(/\s*\(request id:\s*[^)]+\)\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function extractErrorText(data: unknown): string | undefined {
  if (!data) return undefined;
  if (typeof data === "string") return cleanServerMessage(data);
  if (typeof data !== "object") return String(data);
  const record = data as Record<string, unknown>;
  const candidates: unknown[] = [
    (record.error as Record<string, unknown> | undefined)?.message,
    record.message,
    record.detail,
    record.msg,
    record.error,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return cleanServerMessage(candidate);
    }
  }
  return undefined;
}

async function toApiError(response: Response): Promise<AgnesApiError> {
  let data: unknown = null;
  let text = "";
  try {
    const raw = await response.text();
    text = raw;
    data = raw ? JSON.parse(raw) : null;
  } catch {
    // Keep the raw response text for the fallback message.
  }
  const record = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const nested = (record.error && typeof record.error === "object" ? record.error : {}) as Record<string, unknown>;
  const detail = (record.data && typeof record.data === "object" ? record.data : {}) as Record<string, unknown>;
  const code =
    (typeof nested.code === "string" && nested.code) ||
    (typeof record.code === "string" && record.code) ||
    undefined;
  const param =
    (typeof detail.param === "string" && detail.param) ||
    (typeof nested.param === "string" && nested.param) ||
    undefined;
  const serverMessage = extractErrorText(data) || (text.trim() ? cleanServerMessage(text.trim()).slice(0, 240) : "");

  let message = serverMessage || `请求失败（HTTP ${response.status}）`;
  if (response.status === 401 || response.status === 403) {
    message = "API Key 无效、已过期或没有该模型的权限，请重新设置 API Key。";
  } else if (response.status === 429) {
    message = `请求过于频繁：${serverMessage || "已触发免费用户的 API 速率限制"}。请稍后重试。`;
  } else if (response.status === 503 && (code === "video_queue_full" || /队列已满/.test(serverMessage))) {
    message = "视频队列已满，请稍后重试。";
  }

  return new AgnesApiError(message, {
    status: response.status,
    code,
    param,
    retryable: response.status === 429 || response.status >= 500,
    raw: data ?? text,
  });
}

/* -------------------------------------------------------------------------- */
/*                                HTTP transport                              */
/* -------------------------------------------------------------------------- */

interface RequestOptions {
  apiKey: string;
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function requestJson<T>(url: string, options: RequestOptions): Promise<T> {
  const { apiKey, method = "GET", body, signal, timeoutMs = 120_000 } = options;
  if (!apiKey.trim()) {
    throw new AgnesApiError("请先设置 Agnes API Key。", { code: "missing_api_key" });
  }
  if (signal?.aborted) {
    throw new AgnesApiError("已取消生成。", { code: "aborted" });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const handleAbort = () => controller.abort();
  signal?.addEventListener("abort", handleAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw await toApiError(response);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new AgnesApiError("服务返回了无法解析的数据，请稍后重试。", {
        status: response.status,
        code: "invalid_response",
        retryable: true,
      });
    }
  } catch (error) {
    if (error instanceof AgnesApiError) throw error;
    if (signal?.aborted) {
      throw new AgnesApiError("已取消生成。", { code: "aborted" });
    }
    if (timedOut) {
      throw new AgnesApiError("请求超时，请稍后重试。", {
        code: "timeout",
        retryable: true,
      });
    }
    throw new AgnesApiError("网络连接失败，请检查网络后重试。", {
      code: "network",
      retryable: true,
    });
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", handleAbort);
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof AgnesApiError) return error.message;
  if (error instanceof Error) return error.message || "发生未知错误，请重试。";
  return "发生未知错误，请重试。";
}

/* -------------------------------------------------------------------------- */
/*                                   API key                                  */
/* -------------------------------------------------------------------------- */

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export async function validateApiKey(
  apiKey: string,
  options: { signal?: AbortSignal } = {},
): Promise<{ ok: true; warning?: string }> {
  const key = apiKey.trim();
  if (!key) {
    throw new AgnesApiError("请输入 API Key。", { code: "validation" });
  }
  try {
    await requestJson<ChatCompletionResponse>(`${AGNES_BASE_URL}/chat/completions`, {
      apiKey: key,
      method: "POST",
      body: {
        model: MODELS.text,
        messages: [{ role: "user", content: "ping" }],
        max_tokens: 1,
        stream: false,
      },
      timeoutMs: 30_000,
      signal: options.signal,
    });
    return { ok: true };
  } catch (error) {
    // Auth is checked before rate limiting, so a 429 still means the key itself is valid.
    if (error instanceof AgnesApiError && error.status === 429) {
      return { ok: true, warning: "API Key 验证通过，但当前触发速率限制，请稍后再生成。" };
    }
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/*                                    Text                                    */
/* -------------------------------------------------------------------------- */

export interface TextGenerationInput {
  prompt: string;
  contextTexts?: string[];
  imageUrls?: string[];
  thinking?: boolean;
}

export function buildTextPayload(input: TextGenerationInput) {
  const prompt = input.prompt.trim();
  const contextTexts = (input.contextTexts ?? []).map((item) => item.trim()).filter(Boolean);
  const imageUrls = Array.from(new Set((input.imageUrls ?? []).map((item) => item.trim()).filter(Boolean)));

  if (!prompt && contextTexts.length === 0 && imageUrls.length === 0) {
    throw new AgnesApiError("请先输入提示词。", { code: "validation" });
  }

  const fallbackInstruction = contextTexts.length
    ? "请基于以上上游内容继续创作，输出完整、可直接使用的结果。"
    : "请详细描述并分析这张图片的内容。";
  const instruction = prompt || fallbackInstruction;

  const textSections: string[] = [];
  if (contextTexts.length) {
    textSections.push(
      `参考上游内容：\n${contextTexts.map((text, index) => `【${index + 1}】${text}`).join("\n\n")}`,
    );
  }
  textSections.push(instruction);
  const combinedText = textSections.join("\n\n");

  const content = imageUrls.length
    ? [
        { type: "text" as const, text: combinedText },
        ...imageUrls.map((url) => ({ type: "image_url" as const, image_url: { url } })),
      ]
    : combinedText;

  return {
    model: MODELS.text,
    messages: [{ role: "user" as const, content }],
    max_tokens: MAX_TEXT_OUTPUT_TOKENS,
    stream: false,
    ...(input.thinking ? { chat_template_kwargs: { enable_thinking: true } } : {}),
  };
}

export function extractTextResponse(response: ChatCompletionResponse): {
  text: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
} {
  const content = response.choices?.[0]?.message?.content;
  let text = "";
  if (typeof content === "string") {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .join("");
  }
  if (!text.trim()) {
    throw new AgnesApiError("模型没有返回文本内容，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  const usage = response.usage
    ? {
        promptTokens: response.usage.prompt_tokens ?? 0,
        completionTokens: response.usage.completion_tokens ?? 0,
        totalTokens: response.usage.total_tokens ?? 0,
      }
    : undefined;
  return { text: text.trim(), usage };
}

export async function generateText(
  input: TextGenerationInput & { apiKey: string },
  options: { signal?: AbortSignal } = {},
): Promise<{
  text: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  payload: ReturnType<typeof buildTextPayload>;
}> {
  const payload = buildTextPayload(input);
  const response = await requestJson<ChatCompletionResponse>(`${AGNES_BASE_URL}/chat/completions`, {
    apiKey: input.apiKey,
    method: "POST",
    body: payload,
    timeoutMs: 180_000,
    signal: options.signal,
  });
  return { ...extractTextResponse(response), payload };
}

/* -------------------------------------------------------------------------- */
/*                                   Images                                   */
/* -------------------------------------------------------------------------- */

export interface ImageGenerationInput {
  prompt: string;
  size: ImageSize;
  ratio: ImageRatio;
  refImages?: string[];
}

export function buildImagePayload(input: ImageGenerationInput) {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new AgnesApiError("请输入画面描述或图片编辑要求。", { code: "validation" });
  }
  if (!IMAGE_SIZES.includes(input.size)) {
    throw new AgnesApiError("不支持的图片尺寸档位。", { code: "validation" });
  }
  if (!IMAGE_RATIOS.includes(input.ratio)) {
    throw new AgnesApiError("不支持的图片宽高比。", { code: "validation" });
  }
  const refs = Array.from(new Set((input.refImages ?? []).map((item) => item.trim()).filter(Boolean)));
  const extraBody: {
    response_format: "url";
    image?: string[];
  } = { response_format: "url" };
  // Per the Agnes Image 2.5 Flash docs, reference images belong in extra_body.image.
  if (refs.length > 0) extraBody.image = refs;

  return {
    model: MODELS.image,
    prompt,
    size: input.size,
    ratio: input.ratio,
    extra_body: extraBody,
  };
}

interface ImageGenerationResponse {
  data?: Array<{ url?: string | null; b64_json?: string | null }>;
  task_id?: string;
  created?: number;
}

export async function generateImage(
  input: ImageGenerationInput & { apiKey: string },
  options: { signal?: AbortSignal } = {},
): Promise<{ url: string; taskId?: string; payload: ReturnType<typeof buildImagePayload> }> {
  const payload = buildImagePayload(input);
  const response = await requestJson<ImageGenerationResponse>(`${AGNES_BASE_URL}/images/generations`, {
    apiKey: input.apiKey,
    method: "POST",
    body: payload,
    timeoutMs: 300_000,
    signal: options.signal,
  });
  const item = response.data?.[0];
  const url = item?.url || (item?.b64_json ? `data:image/png;base64,${item.b64_json}` : "");
  if (!url) {
    throw new AgnesApiError("图像生成完成，但没有返回图片地址，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  return { url, taskId: response.task_id, payload };
}

/* -------------------------------------------------------------------------- */
/*                                   Videos                                   */
/* -------------------------------------------------------------------------- */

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