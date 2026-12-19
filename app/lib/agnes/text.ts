import { AGNES_BASE_URL, MAX_TEXT_OUTPUT_TOKENS, MODELS } from "../constants";
import { AgnesApiError, requestJson, type ChatCompletionResponse } from "./client";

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
