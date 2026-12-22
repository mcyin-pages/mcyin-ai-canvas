import {
  AGNES_BASE_URL,
  IMAGE_RATIOS,
  IMAGE_SIZES,
  MODELS,
  type ImageRatio,
  type ImageSize,
} from "../constants";
import {
  resolveMediaSubmissionUrl,
  resolveMediaSubmissionUrls,
} from "../utils";
import { AgnesApiError } from "./errors";
import { requestJson } from "./http";

export interface ImageGenerationInput {
  prompt: string;
  size: ImageSize;
  ratio: ImageRatio;
  refImages?: string[];
}

export function buildImagePayload(input: ImageGenerationInput) {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new AgnesApiError("请输入画面描述或图片编辑要求。", {
      code: "validation",
    });
  }
  if (!IMAGE_SIZES.includes(input.size)) {
    throw new AgnesApiError("不支持的图片尺寸档位。", { code: "validation" });
  }
  if (!IMAGE_RATIOS.includes(input.ratio)) {
    throw new AgnesApiError("不支持的图片宽高比。", { code: "validation" });
  }
  const refs = Array.from(
    new Set(
      (input.refImages ?? [])
        .map((item) => resolveMediaSubmissionUrl(item))
        .filter(Boolean),
    ),
  );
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
): Promise<{
  url: string;
  taskId?: string;
  payload: ReturnType<typeof buildImagePayload>;
}> {
  const refImages = await resolveMediaSubmissionUrls(input.refImages);
  if (options.signal?.aborted)
    throw new AgnesApiError("已取消生成。", { code: "aborted" });
  const preparedInput = { ...input, refImages };
  const payload = buildImagePayload(preparedInput);
  const response = await requestJson<ImageGenerationResponse>(
    `${AGNES_BASE_URL}/images/generations`,
    {
      apiKey: preparedInput.apiKey,
      method: "POST",
      body: payload,
      timeoutMs: 300_000,
      signal: options.signal,
    },
  );
  const item = response.data?.[0];
  const url =
    item?.url ||
    (item?.b64_json ? `data:image/png;base64,${item.b64_json}` : "");
  if (!url) {
    throw new AgnesApiError("图像生成完成，但没有返回图片地址，请重试。", {
      code: "empty_response",
      retryable: true,
    });
  }
  return { url, taskId: response.task_id, payload };
}

/* -------------------------------------------------------------------------- */
