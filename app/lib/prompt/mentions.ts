import type { CanvasEdge, CanvasNode } from "../types";
import { getIncomingSources, getNodeTitle } from "../graph";
import { formatMention, type MentionCandidate } from "../mentions";

/**
 * Mention candidates, `@` trigger detection, filtering and insertion.
 */

export const KIND_SUBTITLES: Record<MentionCandidate["kind"], string> = {
  note: "便签内容",
  text: "文本结果",
  image: "图片（作为参考图）",
  group: "分组（聚合组内成员）",
  picture: "参考图片（插入 <Picture N>）",
  audio: "参考音频（插入 <Audio N>）",
};

export type MentionTrigger = { start: number; query: string };

export function normalizeRawToken(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

export function mentionKind(node: CanvasNode): MentionCandidate["kind"] | null {
  if (
    node.type === "note" ||
    node.type === "text" ||
    node.type === "image" ||
    node.type === "group"
  ) {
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
  const {
    nodes,
    edges,
    nodeId,
    allowMediaMentions,
    allowedKinds,
    extraCandidates,
  } = input;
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
    `${candidate.title} ${candidate.subtitle}`
      .toLowerCase()
      .includes(normalized),
  );
}

/** Detects an `@` mention trigger immediately before the caret. */
export function findMentionTrigger(
  value: string,
  caret: number | null,
): MentionTrigger | null {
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
