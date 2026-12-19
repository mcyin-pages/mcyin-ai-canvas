import type { CanvasNode, ImageNodeData, NoteNodeData, TextNodeData } from "../../lib/types";
import { getNodeTitle } from "../../lib/graph";
import type { MentionCandidate } from "../../lib/mentions";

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

export type OverlayCaret = {
  left: number;
  top: number;
  height: number;
};

export type OverlaySelectionBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type MirrorSegmentInfo = {
  el: HTMLElement;
  start: number;
  end: number;
  node: Text | null;
  token: boolean;
};

export function collectMirrorSegments(root: HTMLElement) {
  const elements = root.querySelectorAll<HTMLElement>("[data-prompt-seg]");
  let offset = 0;
  const segments: MirrorSegmentInfo[] = [];
  elements.forEach((el) => {
    const text = el.textContent ?? "";
    const first = el.firstChild;
    segments.push({
      el,
      start: offset,
      end: offset + text.length,
      node: first && first.nodeType === Node.TEXT_NODE ? (first as Text) : null,
      token: el.dataset.promptSeg !== "text",
    });
    offset += text.length;
  });
  return { segments, total: offset };
}

export function collapsedRangeBox(node: Text, offset: number, origin: DOMRect): OverlaySelectionBox | null {
  const safeOffset = Math.max(0, Math.min(offset, node.length));
  const range = document.createRange();
  range.setStart(node, safeOffset);
  range.setEnd(node, safeOffset);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    left: rect.left - origin.left,
    top: rect.top - origin.top,
    width: rect.width,
    height: rect.height,
  };
}

export function measureDirectCaret(
  origin: DOMRect,
  segments: MirrorSegmentInfo[],
  total: number,
  rawIndex: number,
  fallbackHeight: number,
): OverlayCaret | null {
  if (total === 0) return null;
  const index = Math.max(0, Math.min(rawIndex, total));
  for (const segment of segments) {
    if (index < segment.start || index > segment.end) continue;
    if (segment.token) {
      const rect = segment.el.getBoundingClientRect();
      const localLeft = rect.left - origin.left;
      const localTop = rect.top - origin.top;
      const glyph = segment.node
        ? collapsedRangeBox(
            segment.node,
            Math.max(0, Math.min(index - segment.start, segment.node.length)),
            origin,
          )
        : null;
      const top = glyph?.top ?? localTop;
      const height = glyph?.height || fallbackHeight;
      if (index === segment.start) {
        return { left: localLeft - 1, top, height };
      }
      if (index === segment.end) {
        return { left: localLeft + rect.width + 1, top, height };
      }
      if (glyph) {
        return { left: glyph.left, top: glyph.top, height: glyph.height || fallbackHeight };
      }
      return { left: localLeft, top: localTop, height: fallbackHeight };
    }
    if (segment.node) {
      const box = collapsedRangeBox(segment.node, index - segment.start, origin);
      if (box) {
        return { left: box.left, top: box.top, height: box.height || fallbackHeight };
      }
    }
    return null;
  }
  return null;
}

export function measureCaretAt(
  root: HTMLElement,
  segments: MirrorSegmentInfo[],
  total: number,
  rawIndex: number,
  value: string,
): OverlayCaret | null {
  const origin = root.getBoundingClientRect();
  const lineHeight = Number.parseFloat(window.getComputedStyle(root).lineHeight) || 20;
  const caretHeight = Math.min(16, lineHeight);
  const index = Math.max(0, Math.min(rawIndex, total));
  if (total === 0) {
    return { left: 0, top: Math.max(0, (lineHeight - caretHeight) / 2), height: caretHeight };
  }
  const direct = measureDirectCaret(origin, segments, total, index, caretHeight);
  if (direct && direct.height > 0) return direct;
  // Chrome returns an empty rect for offsets sitting on an empty line between newlines.
  for (let probe = index - 1; probe >= 0; probe -= 1) {
    const previous = measureDirectCaret(origin, segments, total, probe, caretHeight);
    if (previous && previous.height > 0) {
      const breaks = (value.slice(probe, index).match(/\n/g) || []).length;
      return {
        left: 0,
        top: previous.top + lineHeight * Math.max(1, breaks),
        height: caretHeight,
      };
    }
  }
  for (let probe = index + 1; probe <= total; probe += 1) {
    const next = measureDirectCaret(origin, segments, total, probe, caretHeight);
    if (next && next.height > 0) {
      const breaks = (value.slice(index, probe).match(/\n/g) || []).length;
      return {
        left: 0,
        top: Math.max(0, next.top - lineHeight * Math.max(1, breaks)),
        height: caretHeight,
      };
    }
  }
  return { left: 0, top: Math.max(0, (lineHeight - caretHeight) / 2), height: caretHeight };
}

export function measureAllCaretPositions(
  root: HTMLElement,
  segments: MirrorSegmentInfo[],
  total: number,
  value: string,
) {
  const origin = root.getBoundingClientRect();
  const lineHeight = Number.parseFloat(window.getComputedStyle(root).lineHeight) || 20;
  const caretHeight = Math.min(16, lineHeight);
  const positions: OverlayCaret[] = [];
  for (let index = 0; index <= total; index += 1) {
    const direct = measureDirectCaret(origin, segments, total, index, caretHeight);
    if (direct && direct.height > 0) {
      positions.push(direct);
      continue;
    }
    let resolved: OverlayCaret | null = null;
    for (let probe = index - 1; probe >= 0; probe -= 1) {
      const previous = positions[probe];
      if (previous) {
        const breaks = (value.slice(probe, index).match(/\n/g) || []).length;
        resolved = {
          left: 0,
          top: previous.top + lineHeight * Math.max(1, breaks),
          height: caretHeight,
        };
        break;
      }
    }
    if (!resolved) {
      const fallback = measureCaretAt(root, segments, total, index, value);
      resolved = fallback ?? {
        left: 0,
        top: Math.max(0, (lineHeight - caretHeight) / 2),
        height: caretHeight,
      };
    }
    positions.push(resolved);
  }
  return positions;
}

export function indexFromPoint(
  root: HTMLElement,
  positions: OverlayCaret[],
  clientX: number,
  clientY: number,
) {
  const origin = root.getBoundingClientRect();
  const x = clientX - origin.left;
  const y = clientY - origin.top;
  let bestIndex = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  positions.forEach((rect, index) => {
    const vertical =
      y < rect.top ? rect.top - y : y > rect.top + rect.height ? y - (rect.top + rect.height) : 0;
    const score = vertical * 80 + Math.abs(x - rect.left);
    if (score < bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
}

export function measureSelectionBoxes(
  root: HTMLElement,
  segments: MirrorSegmentInfo[],
  start: number,
  end: number,
) {
  if (start >= end) return [];
  const origin = root.getBoundingClientRect();
  const boxes: OverlaySelectionBox[] = [];
  for (const segment of segments) {
    const segmentStart = Math.max(start, segment.start);
    const segmentEnd = Math.min(end, segment.end);
    if (segmentStart >= segmentEnd || !segment.node) continue;
    const range = document.createRange();
    range.setStart(segment.node, segmentStart - segment.start);
    range.setEnd(segment.node, segmentEnd - segment.start);
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width <= 0 || rect.height <= 0) continue;
      boxes.push({
        left: rect.left - origin.left,
        top: rect.top - origin.top,
        width: rect.width,
        height: rect.height,
      });
    }
  }
  return boxes;
}

export function overlayCaretEqual(a: OverlayCaret | null, b: OverlayCaret | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.left - b.left) < 0.1 &&
    Math.abs(a.top - b.top) < 0.1 &&
    Math.abs(a.height - b.height) < 0.1
  );
}

export function selectionBoxesEqual(a: OverlaySelectionBox[], b: OverlaySelectionBox[]) {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (
      Math.abs(left.left - right.left) >= 0.1 ||
      Math.abs(left.top - right.top) >= 0.1 ||
      Math.abs(left.width - right.width) >= 0.1 ||
      Math.abs(left.height - right.height) >= 0.1
    ) {
      return false;
    }
  }
  return true;
}

export function normalizeRawToken(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

export function mentionKind(node: CanvasNode): MentionCandidate["kind"] | null {
  if (node.type === "note" || node.type === "text" || node.type === "image" || node.type === "group") {
    return node.type;
  }
  return null;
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

