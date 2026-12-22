import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  TextNodeData,
  VideoNodeData,
} from "./types";
import { MAX_TEXT_OUTPUT_TOKENS } from "./constants";
import type {
  ImageGenerationInput,
  TextGenerationInput,
  VideoBuildInput,
} from "./agnes";
import { getPrimaryImageUrl, getUploadedImageUrl } from "./image-data";
import { getIncomingInfo, getUpstreamMentionIds } from "./graph";
import { resolvePromptMentions } from "./mentions";
import { parseUrlLines, resolveMediaSubmissionUrl } from "./utils";

/** Shared input builders so the request preview always matches what generation sends. */

/**
 * Images owned by the image node itself: the current primary image first,
 * then the original uploaded base image when it is different. These are only
 * reference *candidates*; they participate in a request only when the prompt
 * explicitly references their `<Picture N>` token.
 */
export function getImageNodeSelfReferenceUrls(data: ImageNodeData): string[] {
  const urls: string[] = [];
  const mainUrl = getPrimaryImageUrl(data)?.trim() ?? "";
  if (mainUrl) urls.push(mainUrl);
  const uploadedUrl = getUploadedImageUrl(data)?.trim();
  if (uploadedUrl && !urls.includes(uploadedUrl)) urls.push(uploadedUrl);
  return urls;
}

const PICTURE_TOKEN_SOURCE = "<Picture\\s+(\\d+)>";

function uniqueImageUrls(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const url = raw?.trim() ?? "";
    if (!url) continue;
    const key = resolveMediaSubmissionUrl(url);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(url);
  }
  return result;
}

function extractPictureNumbers(prompt: string): Set<number> {
  const numbers = new Set<number>();
  const regex = new RegExp(PICTURE_TOKEN_SOURCE, "gi");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(prompt)) !== null) {
    const number = Number.parseInt(match[1], 10);
    if (Number.isFinite(number)) numbers.add(number);
  }
  return numbers;
}

function remapPictureTokens(
  prompt: string,
  numberMap: Map<number, number>,
): string {
  let changed = false;
  for (const [from, to] of numberMap) {
    if (from !== to) {
      changed = true;
      break;
    }
  }
  if (!changed) return prompt;
  return prompt.replace(
    new RegExp(PICTURE_TOKEN_SOURCE, "gi"),
    (match, raw: string) => {
      const from = Number.parseInt(raw, 10);
      const to = numberMap.get(from);
      return to !== undefined && to !== from ? `<Picture ${to}>` : match;
    },
  );
}

export interface ImageReferenceStructure {
  /** Upstream images that always participate, in submission order. */
  automaticRefs: string[];
  /** Self images that are optional and require an explicit @ reference. */
  selfRefs: string[];
  /** All selectable picture candidates: automatic refs first, then self refs. */
  candidates: string[];
}

export interface ImageReferencePlan extends ImageReferenceStructure {
  /** Self refs explicitly referenced by `<Picture N>` in the prompt. */
  activeSelfRefs: string[];
  /** Ref images actually submitted: automatic refs, then active self refs. */
  activeRefs: string[];
  /** Own prompt with `<Picture N>` tokens renumbered to match `activeRefs`. */
  prompt: string;
}

/** Ref structure depends only on graph images, so prompt edits don't rebuild it. */
export function buildImageReferenceStructure(input: {
  selfImageUrls?: string[];
  automaticImageUrls?: string[];
}): ImageReferenceStructure {
  const automaticRefs = uniqueImageUrls(input.automaticImageUrls ?? []);
  const automaticKeys = new Set(automaticRefs.map(resolveMediaSubmissionUrl));
  const selfRefs = uniqueImageUrls(input.selfImageUrls ?? []).filter(
    (url) => !automaticKeys.has(resolveMediaSubmissionUrl(url)),
  );
  return {
    automaticRefs,
    selfRefs,
    candidates: [...automaticRefs, ...selfRefs],
  };
}

export function applyImageReferencePrompt(
  structure: ImageReferenceStructure,
  prompt: string,
): ImageReferencePlan {
  const { automaticRefs, selfRefs, candidates } = structure;
  const pictureNumbers = extractPictureNumbers(prompt);
  const activeSelfFlags = selfRefs.map((_url, index) =>
    pictureNumbers.has(automaticRefs.length + index + 1),
  );
  const activeSelfRefs = selfRefs.filter(
    (_url, index) => activeSelfFlags[index],
  );
  const activeRefs = [...automaticRefs, ...activeSelfRefs];

  const numberMap = new Map<number, number>();
  automaticRefs.forEach((_url, index) => numberMap.set(index + 1, index + 1));
  let activeSelfIndex = 0;
  selfRefs.forEach((_url, index) => {
    if (!activeSelfFlags[index]) return;
    numberMap.set(
      automaticRefs.length + index + 1,
      automaticRefs.length + activeSelfIndex + 1,
    );
    activeSelfIndex += 1;
  });

  return {
    automaticRefs,
    selfRefs,
    candidates,
    activeSelfRefs,
    activeRefs,
    prompt: remapPictureTokens(prompt, numberMap),
  };
}

export function buildImageReferencePlan(input: {
  prompt: string;
  selfImageUrls?: string[];
  automaticImageUrls?: string[];
}): ImageReferencePlan {
  return applyImageReferencePrompt(
    buildImageReferenceStructure({
      selfImageUrls: input.selfImageUrls,
      automaticImageUrls: input.automaticImageUrls,
    }),
    input.prompt,
  );
}

export function buildTextGenerationInput(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  data: TextNodeData,
): TextGenerationInput {
  const mentions = resolvePromptMentions(data.prompt, nodes, {
    allowedNodeIds: getUpstreamMentionIds(nodes, edges, nodeId),
  });
  const incoming = getIncomingInfo(
    nodes,
    edges,
    nodeId,
    mentions.referencedIds,
  );
  return {
    prompt: mentions.text,
    contextTexts: incoming.contextTexts,
    imageUrls: [
      ...incoming.imageUrls,
      ...mentions.extraImages.map((item) => item.url),
    ],
    thinking: Boolean(data.thinking),
    maxTokens: MAX_TEXT_OUTPUT_TOKENS,
  };
}

export function buildImageGenerationInput(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  data: ImageNodeData,
): ImageGenerationInput {
  const allowedNodeIds = getUpstreamMentionIds(nodes, edges, nodeId);
  const initialMentions = resolvePromptMentions(data.prompt, nodes, {
    allowedNodeIds,
  });
  const incoming = getIncomingInfo(
    nodes,
    edges,
    nodeId,
    initialMentions.referencedIds,
  );
  const plan = buildImageReferencePlan({
    prompt: data.prompt,
    selfImageUrls: getImageNodeSelfReferenceUrls(data),
    automaticImageUrls: [
      ...incoming.imageUrls,
      ...initialMentions.extraImages.map((item) => item.url),
    ],
  });
  // Self references are opt-in via @; filtering them can shift picture numbers,
  // so re-expand mentions with the renumbered own prompt when needed.
  const mentions =
    plan.prompt === data.prompt
      ? initialMentions
      : resolvePromptMentions(plan.prompt, nodes, { allowedNodeIds });
  const ownPrompt = mentions.text.trim();
  const contexts = incoming.contextTexts;
  let prompt = "";
  if (ownPrompt && contexts.length > 0) {
    prompt = `${ownPrompt}\n\n参考上游内容：\n${contexts.join("\n\n")}`;
  } else if (ownPrompt) {
    prompt = ownPrompt;
  } else if (contexts.length > 0) {
    prompt = contexts.join("\n\n");
  }
  return {
    prompt,
    size: data.size,
    ratio: data.ratio,
    refImages: plan.activeRefs,
  };
}

export function buildVideoGenerationInput(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  data: VideoNodeData,
): VideoBuildInput {
  const mentions = resolvePromptMentions(data.prompt, nodes, {
    allowImageMentions: data.mode !== "keyframe",
    allowedNodeIds: getUpstreamMentionIds(nodes, edges, nodeId),
  });
  const incoming = getIncomingInfo(
    nodes,
    edges,
    nodeId,
    mentions.referencedIds,
  );
  const prompt = mentions.text.trim() || incoming.contextTexts.join("\n\n");
  return {
    prompt,
    mode: data.mode,
    seconds: data.seconds,
    aspectRatio: data.aspectRatio,
    firstFrame: data.firstFrame,
    lastFrame: data.lastFrame,
    refImages: parseUrlLines(data.refImageUrlInput),
    refAudios: parseUrlLines(data.refAudioUrlsInput),
    connectedImages: [
      ...incoming.imageUrls,
      ...mentions.extraImages.map((item) => item.url),
    ],
  };
}
