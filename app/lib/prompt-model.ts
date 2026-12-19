import type { CanvasEdge, CanvasNode, ImageNodeData, NoteNodeData, TextNodeData } from "./types";
import { getIncomingSources, getNodeTitle } from "./graph";
import { formatMention, type MentionCandidate } from "./mentions";

/**
 * Pure prompt-token model: parsing, mention candidates, trigger detection,
 * insertion and preview validation. Contains no DOM access so it can be reused
 * and reasoned about independently from the renderer/measurement layer.
 */

export const KIND_SUBTITLES: Record<MentionCandidate["kind"], string> = {
  note: "便签内容",
  text: "文本结果",
  image: "图片（作为参考图）",
  group: "分组（聚合组内成员）",
  picture: "参考图片（插入 <Picture N>）",
  audio: "参考音频（插入 <Audio N>）",
};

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

export type MentionTrigger = { start: number; query: string };

export function normalizeRawToken(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

export function mentionKind(node: CanvasNode): MentionCandidate["kind"] | null {
  if (node.type === "note" || node.type === "text" || node.type === "image" || node.type === "group") {
    return node.type;
  }
  return null;
}

export function buildMentionCandidates(input: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  nodeId: string;
  allowMediaMentions: boolean;
  allowedKinds?: MentionCandidate["kind"][];
  extraCandidates?: MentionCandidate[];
}): MentionCandidate[] {
  const { nodes, edges, nodeId, allowMediaMentions, allowedKinds, extraCandidates } = input;
  const sources = getIncomingSources(nodes, edges, nodeId);
  const seen = new Set<string>();
  const list: MentionCandidate[] = [];
  const pushNode = (node: CanvasNode, title?: string) => {
    if (node.id === nodeId) return;
    const kind = mentionKind(node);
    if (!kind || seen.has(node.id)) return;
    if (allowedKinds && !allowedKinds.includes(kind)) return;
    if (!allowMediaMentions && (kind === "image" || kind === "group")) return;
    seen.add(node.id);
    list.push({
      id: node.id,
      title: title || getNodeTitle(node.type ?? "note", node.data),
      kind,
      subtitle: KIND_SUBTITLES[kind],
    });
  };
  const pushGroupMembers = (groupId: string) => {
    for (const member of nodes) {
      if (member.type === "group" || member.type === "video") continue;
      if ((member.data as { groupId?: string }).groupId !== groupId) continue;
      pushNode(member);
    }
  };
  // Explicit reference tokens from the panel (video <Picture N> / <Audio N>)
  // come first so freshly entered URLs are easy to pick.
  for (const extra of extraCandidates ?? []) {
    if (seen.has(extra.id)) continue;
    seen.add(extra.id);
    list.push(extra);
  }
  // Connected upstream nodes stay first so the most relevant candidates win ties.
  for (const source of sources) {
    if (source.kind === "group") {
      if (allowMediaMentions) pushNode(source.node, source.title);
      pushGroupMembers(source.node.id);
    } else {
      pushNode(source.node, source.title);
    }
  }
  return list;
}

export function buildRawTokenCandidateMap(
  extraCandidates: MentionCandidate[] | undefined,
): Map<string, MentionCandidate> {
  const map = new Map<string, MentionCandidate>();
  for (const candidate of extraCandidates ?? []) {
    if (!candidate.insertText) continue;
    map.set(normalizeRawToken(candidate.insertText), candidate);
  }
  return map;
}

export function filterMentionCandidates(
  candidates: MentionCandidate[],
  query: string,
): MentionCandidate[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return candidates;
  return candidates.filter((candidate) =>
    `${candidate.title} ${candidate.subtitle}`.toLowerCase().includes(normalized),
  );
}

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

/** Detects an `@` mention trigger immediately before the caret. */
export function findMentionTrigger(value: string, caret: number | null): MentionTrigger | null {
  if (caret === null) return null;
  const before = value.slice(0, caret);
  const atIndex = before.lastIndexOf("@");
  if (atIndex < 0) return null;
  const query = before.slice(atIndex + 1);
  if (/[\s@]/.test(query)) return null;
  const prev = atIndex > 0 ? before[atIndex - 1] : "";
  if (prev && /[A-Za-z0-9_]/.test(prev)) return null;
  return { start: atIndex, query };
}

/** Replaces the active `@query` with the chosen candidate token plus a space. */
export function insertMentionValue(
  value: string,
  caret: number,
  trigger: MentionTrigger,
  candidate: MentionCandidate,
): { value: string; caret: number } {
  const token = `${candidate.insertText || formatMention(candidate.title, candidate.id)} `;
  const nextValue = `${value.slice(0, trigger.start)}${token}${value.slice(caret)}`;
  return { value: nextValue, caret: trigger.start + token.length };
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