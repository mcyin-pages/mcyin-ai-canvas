import { AGNES_BASE_URL, MAX_TEXT_OUTPUT_TOKENS, MODELS } from "../constants";
import {
  resolveMediaSubmissionUrl,
  resolveMediaSubmissionUrls,
} from "../utils";
import type { ChatCompletionResponse } from "./api-key";
import { AgnesApiError, toApiError } from "./errors";
import { requestJson } from "./http";

export interface TextGenerationInput {
  prompt: string;
  contextTexts?: string[];
  imageUrls?: string[];
  thinking?: boolean;
  maxTokens?: number;
}

type TextUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export function buildTextPayload(input: TextGenerationInput, stream = false) {
  const prompt = input.prompt.trim();
  const contextTexts = (input.contextTexts ?? [])
    .map((item) => item.trim())
    .filter(Boolean);
  const imageUrls = Array.from(
    new Set(
      (input.imageUrls ?? [])
        .map((item) => resolveMediaSubmissionUrl(item))
        .filter(Boolean),
    ),
  );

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
        ...imageUrls.map((url) => ({
          type: "image_url" as const,
          image_url: { url },
        })),
      ]
    : combinedText;

  return {
    model: MODELS.text,
    messages: [{ role: "user" as const, content }],
    max_tokens: input.maxTokens ?? MAX_TEXT_OUTPUT_TOKENS,
    stream,
    ...(input.thinking
      ? { chat_template_kwargs: { enable_thinking: true } }
      : {}),
  };
}

export function extractTextResponse(response: ChatCompletionResponse): {
  text: string;
  usage?: TextUsage;
} {
  const content = response.choices?.[0]?.message?.content;
  let text = "";
  if (typeof content === "string") {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (typeof part === "string" ? part : (part?.text ?? "")))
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

function normalizeUsage(raw: unknown): TextUsage | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const usage = raw as Record<string, unknown>;
  return {
    promptTokens:
      typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : 0,
    completionTokens:
      typeof usage.completion_tokens === "number" ? usage.completion_tokens : 0,
    totalTokens:
      typeof usage.total_tokens === "number" ? usage.total_tokens : 0,
  };
}

function streamDelta(chunk: unknown): { delta: string; usage?: TextUsage } {
  if (!chunk || typeof chunk !== "object") return { delta: "" };
  const record = chunk as {
    choices?: Array<{ delta?: { content?: unknown } }>;
    usage?: unknown;
  };
  const content = record.choices?.[0]?.delta?.content;
  let delta = "";
  if (typeof content === "string") delta = content;
  else if (Array.isArray(content)) {
    delta = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part)
          return String((part as { text?: unknown }).text ?? "");
        return "";
      })
      .join("");
  }
  return { delta, usage: normalizeUsage(record.usage) };
}

async function generateTextStream(
  input: TextGenerationInput & { apiKey: string },
  payload: ReturnType<typeof buildTextPayload>,
  options: {
    signal?: AbortSignal;
    onDelta: (delta: string, accumulated: string) => void;
  },
): Promise<{ text: string; usage?: TextUsage }> {
  if (!input.apiKey.trim())
    throw new AgnesApiError("请先设置 Agnes API Key。", {
      code: "missing_api_key",
    });
  if (options.signal?.aborted)
    throw new AgnesApiError("已取消生成。", { code: "aborted" });
  const controller = new AbortController();
  let timedOut = false;
  let timer = 0;
  const touchTimeout = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 180_000);
  };
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  touchTimeout();
  try {
    const response = await fetch(`${AGNES_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey.trim()}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream, application/json",
      },
      body: JSON.stringify({
        ...payload,
        stream_options: { include_usage: true },
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw await toApiError(response);
    touchTimeout();

    // Some OpenAI-compatible gateways ignore stream=true and return ordinary JSON.
    if (response.headers.get("content-type")?.includes("application/json")) {
      const result = extractTextResponse(
        (await response.json()) as ChatCompletionResponse,
      );
      options.onDelta(result.text, result.text);
      return result;
    }
    if (!response.body) {
      throw new AgnesApiError("服务未返回可读取的流式响应。", {
        code: "invalid_response",
        retryable: true,
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let dataLines: string[] = [];
    let accumulated = "";
    let usage: TextUsage | undefined;
    let finished = false;
    const dispatchEvent = (): boolean => {
      const raw = dataLines.join("\n");
      dataLines = [];
      if (!raw.trim()) return false;
      if (raw.trim() === "[DONE]") return true;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new AgnesApiError("流式响应包含无法解析的 SSE 数据。", {
          code: "invalid_response",
          retryable: true,
        });
      }
      const part = streamDelta(parsed);
      if (part.usage) usage = part.usage;
      if (part.delta) {
        accumulated += part.delta;
        options.onDelta(part.delta, accumulated);
      }
      return false;
    };
    const consumeLine = (line: string): boolean => {
      const normalized = line.endsWith("\r") ? line.slice(0, -1) : line;
      if (!normalized) return dispatchEvent();
      if (normalized.startsWith("data:"))
        dataLines.push(normalized.slice(5).trimStart());
      return false;
    };

    while (!finished) {
      const { done, value } = await reader.read();
      touchTimeout();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (consumeLine(line)) {
          finished = true;
          break;
        }
        newline = buffer.indexOf("\n");
      }
    }
    if (!finished) {
      buffer += decoder.decode();
      if (buffer) finished = consumeLine(buffer);
      if (!finished) finished = dispatchEvent();
    }
    reader.releaseLock();
    if (!accumulated.trim()) {
      throw new AgnesApiError("模型没有返回文本内容，请重试。", {
        code: "empty_response",
        retryable: true,
      });
    }
    return { text: accumulated.trim(), usage };
  } catch (error) {
    if (error instanceof AgnesApiError) throw error;
    if (options.signal?.aborted)
      throw new AgnesApiError("已取消本地等待；服务端任务状态未确认。", {
        code: "aborted",
      });
    if (timedOut) {
      throw new AgnesApiError("流式响应超过 180 秒没有新数据，请重试。", {
        code: "timeout",
        retryable: true,
      });
    }
    throw new AgnesApiError("网络连接失败或流式响应中断，请检查网络后重试。", {
      code: "network",
      retryable: true,
    });
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

export async function generateText(
  input: TextGenerationInput & { apiKey: string },
  options: {
    signal?: AbortSignal;
    onDelta?: (delta: string, accumulated: string) => void;
  } = {},
): Promise<{
  text: string;
  usage?: TextUsage;
  payload: ReturnType<typeof buildTextPayload>;
}> {
  const imageUrls = await resolveMediaSubmissionUrls(input.imageUrls);
  if (options.signal?.aborted)
    throw new AgnesApiError("已取消生成。", { code: "aborted" });
  const preparedInput = { ...input, imageUrls };
  const payload = buildTextPayload(preparedInput, Boolean(options.onDelta));
  if (options.onDelta) {
    const result = await generateTextStream(preparedInput, payload, {
      signal: options.signal,
      onDelta: options.onDelta,
    });
    return { ...result, payload };
  }
  const response = await requestJson<ChatCompletionResponse>(
    `${AGNES_BASE_URL}/chat/completions`,
    {
      apiKey: preparedInput.apiKey,
      method: "POST",
      body: payload,
      timeoutMs: 180_000,
      signal: options.signal,
    },
  );
  return { ...extractTextResponse(response), payload };
}

/* -------------------------------------------------------------------------- */
