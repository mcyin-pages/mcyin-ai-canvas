import type { CanvasEdge, CanvasNode, ImageNodeData, TextNodeData, VideoNodeData } from "./types";
import type { ImageGenerationInput, TextGenerationInput, VideoBuildInput } from "./agnes";
import { getIncomingInfo, getUpstreamMentionIds } from "./graph";
import { resolvePromptMentions } from "./mentions";
import { parseUrlLines } from "./utils";

/** Shared input builders so the request preview always matches what generation sends. */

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
  const refImages = Array.from(
    new Set(
      [
        data.uploadedUrl,
        ...incoming.imageUrls,
        ...mentions.extraImages.map((item) => item.url),
      ].filter((value): value is string => Boolean(value)),
    ),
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
