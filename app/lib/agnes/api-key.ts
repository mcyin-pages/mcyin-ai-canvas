import { AGNES_BASE_URL, MODELS } from "../constants";
import { AgnesApiError } from "./errors";
import { requestJson } from "./http";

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
    await requestJson<ChatCompletionResponse>(
      `${AGNES_BASE_URL}/chat/completions`,
      {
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
      },
    );
    return { ok: true };
  } catch (error) {
    // Auth is checked before rate limiting, so a 429 still means the key itself is valid.
    if (error instanceof AgnesApiError && error.status === 429) {
      return {
        ok: true,
        warning: "API Key 验证通过，但当前触发速率限制，请稍后再生成。",
      };
    }
    throw error;
  }
}
