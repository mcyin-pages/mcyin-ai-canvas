import type { CanvasNode, ImageNodeData, NoteNodeData, TextNodeData } from "../types";
import { getNodeTitle } from "../graph";
import type { MentionCandidate } from "../mentions";

/**
 * Prompt token parsing, segmentation and preview validation (pure, no DOM).
 */

export const TOKEN_REGEX = /@\[([^\]\n]*)\]\(([^)\n]+)\)|<Picture\s+(\d+)>|<Audio\s+(\d+)>/gi;

export type TokenPreview = {
  valid: boolean;
  kind: "note" | "text" | "image" | "group" | "picture" | "audio" | "invalid";
  title: string;
  subtitle?: string;
  text?: string;
  imageUrl?: string;
  reason?: string;
};

export type PromptSegment =
  | { type: "text"; value: string; start: number; end: number }
  | {
      type: "token";
      raw: string;
      tokenKind: "mention" | "picture" | "audio";
      start: number;
      end: number;
      preview: TokenPreview;
    };

export function buildPromptSegments(input: {
  value: string;
  nodes: CanvasNode[];
  allowMediaMentions: boolean;
  rawTokenCandidates: Map<string, MentionCandidate>;
  upstreamMentionIds: Set<string>;
}): PromptSegment[] {
  const { value, nodes, allowMediaMentions, rawTokenCandidates, upstreamMentionIds } = input;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const result: PromptSegment[] = [];
  let lastIndex = 0;
  const regex = new RegExp(TOKEN_REGEX.source, TOKEN_REGEX.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(value)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      result.push({ type: "text", value: value.slice(lastIndex, start), start: lastIndex, end: start });
    }
    const raw = match[0];
    const end = start + raw.length;
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const referencedId = match[2];
      result.push({
        type: "token",
        raw,
        tokenKind: "mention",
        start,
        end,
        preview: buildMentionPreview(
          nodeById.get(referencedId),
          label,
          allowMediaMentions,
          nodes,
          upstreamMentionIds,
        ),
      });
    } else if (match[3] !== undefined) {
      const number = Number.parseInt(match[3], 10);
      const candidate = rawTokenCandidates.get(`<picture${number}>`);
      result.push({
        type: "token",
        raw,
        tokenKind: "picture",
        start,
        end,
        preview: buildRawTokenPreview("picture", number, candidate),
      });
    } else if (match[4] !== undefined) {
      const number = Number.parseInt(match[4], 10);
      const candidate = rawTokenCandidates.get(`<audio${number}>`);
      result.push({
        type: "token",
        raw,
        tokenKind: "audio",
        start,
        end,
        preview: buildRawTokenPreview("audio", number, candidate),
      });
    }
    lastIndex = end;
  }
  if (lastIndex < value.length) {
    result.push({ type: "text", value: value.slice(lastIndex), start: lastIndex, end: value.length });
  }
  return result;
}

export function buildMentionPreview(
  node: CanvasNode | undefined,
  label: string,
  allowMediaMentions: boolean,
  nodes: CanvasNode[],
  upstreamMentionIds: Set<string>,
): TokenPreview {
  if (!node) {
    return {
      valid: false,
      kind: "invalid",
      title: `@${label || "引用节点"}`,
      subtitle: "节点引用已失效",
      reason: "引用的节点不存在或已被删除，发送时会退化为普通文本。",
    };
  }
  const title = getNodeTitle(node.type ?? "note", node.data) || label || "引用节点";
  if (!upstreamMentionIds.has(node.id)) {
    return {
      valid: false,
      kind: "invalid",
      title,
      subtitle: "非上游连接",
      reason: "仅支持引用上游连接的节点；该节点当前未连接到本节点，发送时会退化为普通文本。",
    };
  }
  if (node.type === "note") {
    const data = node.data as NoteNodeData;
    return {
      valid: true,
      kind: "note",
      title,
      subtitle: "便签内容",
      text: data.content.trim() || "（暂无内容）",
    };
  }
  if (node.type === "text") {
    const data = node.data as TextNodeData;
    return {
      valid: true,
      kind: "text",
      title,
      subtitle: "文本结果",
      text: data.result.trim() || "（暂无内容）",
    };
  }
  if (node.type === "image") {
    if (!allowMediaMentions) {
      return {
        valid: false,
        kind: "invalid",
        title,
        subtitle: "图片引用已失效",
        reason: "当前模式不支持引用图片节点（首尾帧模式仅支持引用便签或文本）。",
      };
    }
    const data = node.data as ImageNodeData;
    const url = data.imageUrl?.trim();
    return {
      valid: true,
      kind: "image",
      title,
      subtitle: "图片参考",
      imageUrl: url || undefined,
      text: url ? undefined : "（暂无图片内容）",
    };
  }
  if (node.type === "group") {
    if (!allowMediaMentions) {
      return {
        valid: false,
        kind: "invalid",
        title,
        subtitle: "分组引用已失效",
        reason: "当前模式不支持引用分组（首尾帧模式仅支持引用便签或文本）。",
      };
    }
    const members = nodes.filter(
      (item) =>
        item.type !== "group" &&
        (item.data as { groupId?: string }).groupId === node.id,
    );
    const textParts: string[] = [];
    let imageUrl: string | undefined;
    let imageCount = 0;
    for (const member of members) {
      if (member.type === "note") {
        const content = (member.data as NoteNodeData).content.trim();
        if (content) textParts.push(content);
      } else if (member.type === "text") {
        const content = (member.data as TextNodeData).result.trim();
        if (content) textParts.push(content);
      } else if (member.type === "image") {
        const url = (member.data as ImageNodeData).imageUrl?.trim();
        if (url) {
          imageCount += 1;
          if (!imageUrl) imageUrl = url;
        }
      }
    }
    return {
      valid: true,
      kind: "group",
      title,
      subtitle: `分组 · ${members.length} 个节点${imageCount ? ` · ${imageCount} 张图片` : ""}`,
      imageUrl,
      text: textParts.length
        ? textParts.join("\n\n")
        : imageUrl
          ? undefined
          : "（暂无内容）",
    };
  }
  if (node.type === "video") {
    return {
      valid: false,
      kind: "invalid",
      title,
      subtitle: "视频节点引用已失效",
      reason: "视频节点不能作为引用输入，发送时会退化为普通文本。",
    };
  }
  return {
    valid: false,
    kind: "invalid",
    title,
    subtitle: "引用已失效",
    reason: "该节点类型不支持引用，发送时会退化为普通文本。",
  };
}

export function buildRawTokenPreview(
  tokenKind: "picture" | "audio",
  number: number,
  candidate: MentionCandidate | undefined,
): TokenPreview {
  const token = tokenKind === "picture" ? `<Picture ${number}>` : `<Audio ${number}>`;
  const label = tokenKind === "picture" ? "参考图片" : "参考音频";
  if (!candidate) {
    return {
      valid: false,
      kind: "invalid",
      title: token,
      subtitle: `${label}引用已失效`,
      reason:
        tokenKind === "picture"
          ? `未找到 ${token}，当前没有对应编号的参考图片（编号超出范围或参考图片已移除）。`
          : `未找到 ${token}，当前没有对应编号的参考音频（编号超出范围或参考音频已移除）。`,
    };
  }
  if (tokenKind === "picture") {
    return {
      valid: true,
      kind: "picture",
      title: candidate.title,
      subtitle: candidate.subtitle,
      imageUrl: candidate.previewUrl,
      text: candidate.previewUrl ? undefined : "（暂无图片内容）",
    };
  }
  return {
    valid: true,
    kind: "audio",
    title: candidate.title,
    subtitle: candidate.subtitle,
    text: candidate.previewUrl || candidate.subtitle,
  };
}