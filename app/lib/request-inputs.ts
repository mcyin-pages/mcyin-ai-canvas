import type { CanvasEdge, CanvasNode, ImageNodeData, TextNodeData, VideoNodeData } from "./types";
import type { ImageGenerationInput, TextGenerationInput, VideoBuildInput } from "./agnes";
import { getIncomingInfo, getUpstreamMentionIds } from "./graph";
import { resolvePromptMentions } from "./mentions";
import { parseUrlLines } from "./utils";

/** Shared input builders so the request preview always matches what generation sends. */

/**
 * Reference images contributed by the image node itself. The current primary
 * image is always first (so it becomes <Picture 1>); the original uploaded
 * base image follows when it is different so inline editing keeps working.
 */
export function getImageNodeSelfReferenceUrls(data: ImageNodeData): string[] {
  const urls: string[] = [];
  const mainUrl =
    data.imageUrl?.trim() ||
    (data.images?.find((slot) => slot.id === data.primaryImageId) ?? data.images?.[0])?.url?.trim() ||
    "";
  if (mainUrl) urls.push(mainUrl);
  const uploadedUrl = data.uploadedUrl?.trim();
  if (uploadedUrl && !urls.includes(uploadedUrl)) urls.push(uploadedUrl);
  return urls;
}

/** Ordered image references for an image node: self primary, uploaded base, upstream, mentions. */
export function collectImageReferenceUrls(
  data: ImageNodeData,
  incomingImageUrls: string[] = [],
  extraUrls: string[] = [],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of [...getImageNodeSelfReferenceUrls(data), ...incomingImageUrls, ...extraUrls]) {
    const url = raw?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    result.push(url);
  }
  return result;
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
  const incoming = getIncomingInfo(nodes, edges, nodeId, mentions.referencedIds);
  return {
    prompt: mentions.text,
    contextTexts: incoming.contextTexts,
    imageUrls: [...incoming.imageUrls, ...mentions.extraImages.map((item) => item.url)],
    thinking: Boolean(data.thinking),
  };
}

export function buildImageGenerationInput(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  data: ImageNodeData,
): ImageGenerationInput {
  const mentions = resolvePromptMentions(data.prompt, nodes, {
    allowedNodeIds: getUpstreamMentionIds(nodes, edges, nodeId),
  });
  const incoming = getIncomingInfo(nodes, edges, nodeId, mentions.referencedIds);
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
  const refImages = collectImageReferenceUrls(
    data,
    incoming.imageUrls,
    mentions.extraImages.map((item) => item.url),
  );
  return { prompt, size: data.size, ratio: data.ratio, refImages };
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
  const incoming = getIncomingInfo(nodes, edges, nodeId, mentions.referencedIds);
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
    connectedImages: [...incoming.imageUrls, ...mentions.extraImages.map((item) => item.url)],
  };
}
