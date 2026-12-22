import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
  VideoNodeData,
} from "./types";
import { getNodeTitle } from "./graph";
import {
  buildImageGenerationInput,
  buildTextGenerationInput,
  buildVideoGenerationInput,
} from "./request-inputs";

export interface PromptSaveSnapshot {
  text: string;
  defaultTitle: string;
  sourceHint: string;
}

const GENERIC_NODE_TITLES = new Set([
  "灵感便签",
  "文本生成",
  "图片生成",
  "图片素材",
  "视频生成",
  "组",
]);

/** Prompts that are compiled into plain text before being saved to the shared library. */
export function compileNodePromptText(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): string {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return "";
  if (node.type === "note") return (node.data as NoteNodeData).content.trim();
  if (node.type === "text") {
    return buildTextGenerationInput(
      nodeId,
      nodes,
      edges,
      node.data as TextNodeData,
    ).prompt.trim();
  }
  if (node.type === "image") {
    return buildImageGenerationInput(
      nodeId,
      nodes,
      edges,
      node.data as ImageNodeData,
    ).prompt.trim();
  }
  if (node.type === "video") {
    return buildVideoGenerationInput(
      nodeId,
      nodes,
      edges,
      node.data as VideoNodeData,
    ).prompt.trim();
  }
  return "";
}

function defaultTitleFor(nodeTitle: string, text: string): string {
  const firstLine =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? "";
  const base = GENERIC_NODE_TITLES.has(nodeTitle)
    ? firstLine || nodeTitle || "未命名提示词"
    : nodeTitle;
  const trimmed = base.trim() || "未命名提示词";
  return trimmed.length > 30 ? `${trimmed.slice(0, 30)}…` : trimmed;
}

export function createPromptSaveSnapshot(input: {
  nodeTitle: string;
  kind: "note" | "text" | "image" | "video";
  text: string;
}): PromptSaveSnapshot {
  const text = input.text.trim();
  const nodeTitle = input.nodeTitle.trim() || "未命名节点";
  const sourceHint =
    input.kind === "note"
      ? `来自「${nodeTitle}」便签：保存正文原文，可继续编辑后存入提示词库。`
      : `来自「${nodeTitle}」节点：已按当前请求口径编译为纯文本快照，保存后不再保留节点引用关系。`;
  return {
    text,
    defaultTitle: defaultTitleFor(nodeTitle, text),
    sourceHint,
  };
}

export function buildNodePromptSaveSnapshot(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): PromptSaveSnapshot | null {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return null;
  const kind = node.type ?? "note";
  if (kind === "group") return null;
  const nodeTitle = getNodeTitle(kind, node.data);
  return createPromptSaveSnapshot({
    nodeTitle,
    kind,
    text: compileNodePromptText(nodeId, nodes, edges),
  });
}
