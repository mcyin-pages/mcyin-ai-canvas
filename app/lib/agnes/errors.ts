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

export async function toApiError(response: Response): Promise<AgnesApiError> {
  let data: unknown = null;
  let text = "";
  try {
    const raw = await response.text();
    text = raw;
    data = raw ? JSON.parse(raw) : null;
  } catch {
    // Keep the raw response text for the fallback message.
  }
  const record = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const nested = (
    record.error && typeof record.error === "object" ? record.error : {}
  ) as Record<string, unknown>;
  const detail = (
    record.data && typeof record.data === "object" ? record.data : {}
  ) as Record<string, unknown>;
  const code =
    (typeof nested.code === "string" && nested.code) ||
    (typeof record.code === "string" && record.code) ||
    undefined;
  const param =
    (typeof detail.param === "string" && detail.param) ||
    (typeof nested.param === "string" && nested.param) ||
    undefined;
  const serverMessage =
    extractErrorText(data) ||
    (text.trim() ? cleanServerMessage(text.trim()).slice(0, 240) : "");

  let message = serverMessage || `请求失败（HTTP ${response.status}）`;
  if (response.status === 401 || response.status === 403) {
    message = "API Key 无效、已过期或没有该模型的权限，请重新设置 API Key。";
  } else if (response.status === 429) {
    message = `请求过于频繁：${serverMessage || "已触发免费用户的 API 速率限制"}。请稍后重试。`;
  } else if (
    response.status === 503 &&
    (code === "video_queue_full" || /队列已满/.test(serverMessage))
  ) {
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

export function getErrorMessage(error: unknown): string {
  if (error instanceof AgnesApiError) return error.message;
  if (error instanceof Error) return error.message || "发生未知错误，请重试。";
  return "发生未知错误，请重试。";
}
