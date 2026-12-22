import { AgnesApiError, toApiError } from "./errors";

interface RequestOptions {
  apiKey: string;
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function requestJson<T>(
  url: string,
  options: RequestOptions,
): Promise<T> {
  const { apiKey, method = "GET", body, signal, timeoutMs = 120_000 } = options;
  if (!apiKey.trim()) {
    throw new AgnesApiError("请先设置 Agnes API Key。", {
      code: "missing_api_key",
    });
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
