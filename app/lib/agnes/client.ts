import { AGNES_BASE_URL, MODELS } from "../constants";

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

export function extractErrorText(data: unknown): string | undefined {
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

export async function requestJson<T>(url: string, options: RequestOptions): Promise<T> {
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

export interface ChatCompletionResponse {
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
