import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { FileText, Group, Image as ImageIcon, Music, StickyNote } from "lucide-react";
import type { CanvasNode, ImageNodeData, NoteNodeData, TextNodeData } from "../../lib/types";
import { getIncomingSources, getNodeTitle, getUpstreamMentionIds } from "../../lib/graph";
import { formatMention, type MentionCandidate } from "../../lib/mentions";
import { cx } from "../../lib/utils";
import { useCanvasGraph } from "./CanvasActionsContext";

const KIND_SUBTITLES: Record<MentionCandidate["kind"], string> = {
  note: "便签内容",
  text: "文本结果",
  image: "图片（作为参考图）",
  group: "分组（聚合组内成员）",
  picture: "参考图片（插入 <Picture N>）",
  audio: "参考音频（插入 <Audio N>）",
};

const TOKEN_REGEX = /@\[([^\]\n]*)\]\(([^)\n]+)\)|<Picture\s+(\d+)>|<Audio\s+(\d+)>/gi;

type TokenPreview = {
  valid: boolean;
  kind: "note" | "text" | "image" | "group" | "picture" | "audio" | "invalid";
  title: string;
  subtitle?: string;
  text?: string;
  imageUrl?: string;
  reason?: string;
};

type PromptSegment =
  | { type: "text"; value: string; start: number; end: number }
  | {
      type: "token";
      raw: string;
      tokenKind: "mention" | "picture" | "audio";
      start: number;
      end: number;
      preview: TokenPreview;
    };

type OverlayCaret = {
  left: number;
  top: number;
  height: number;
};

type OverlaySelectionBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type MirrorSegmentInfo = {
  el: HTMLElement;
  start: number;
  end: number;
  node: Text | null;
  token: boolean;
};

function collectMirrorSegments(root: HTMLElement) {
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

function collapsedRangeBox(node: Text, offset: number, origin: DOMRect): OverlaySelectionBox | null {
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

function measureDirectCaret(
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

function measureCaretAt(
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

function measureAllCaretPositions(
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

function indexFromPoint(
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

function measureSelectionBoxes(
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

function overlayCaretEqual(a: OverlayCaret | null, b: OverlayCaret | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.left - b.left) < 0.1 &&
    Math.abs(a.top - b.top) < 0.1 &&
    Math.abs(a.height - b.height) < 0.1
  );
}

function selectionBoxesEqual(a: OverlaySelectionBox[], b: OverlaySelectionBox[]) {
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

function normalizeRawToken(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

function mentionKind(node: CanvasNode): MentionCandidate["kind"] | null {
  if (node.type === "note" || node.type === "text" || node.type === "image" || node.type === "group") {
    return node.type;
  }
  return null;
}

function buildMentionPreview(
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

function buildRawTokenPreview(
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

export function PromptTextarea({
  nodeId,
  value,
  onChange,
  placeholder,
  ariaLabel,
  testId,
  rows = 3,
  allowMediaMentions = true,
  allowedKinds,
  extraCandidates,
}: {
  nodeId: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  testId?: string;
  rows?: number;
  /** When false, image/group mentions are hidden (e.g. video keyframe mode). */
  allowMediaMentions?: boolean;
  /** Restrict which upstream node kinds appear as candidates (defaults to all node kinds). */
  allowedKinds?: MentionCandidate["kind"][];
  /** Extra raw-token candidates (e.g. video reference <Picture N> / <Audio N>). */
  extraCandidates?: MentionCandidate[];
}) {
  const { nodes, edges } = useCanvasGraph();
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, nodeId),
    [nodes, edges, nodeId],
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorContentRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ anchor: number; positions: OverlayCaret[] } | null>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [caret, setCaret] = useState<OverlayCaret | null>(null);
  const [selectionBoxes, setSelectionBoxes] = useState<OverlaySelectionBox[]>([]);
  const [trigger, setTrigger] = useState<{ start: number; query: string } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredToken, setHoveredToken] = useState<{
    preview: TokenPreview;
    rect: { left: number; top: number; bottom: number; right: number };
  } | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const candidates = useMemo<MentionCandidate[]>(() => {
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
  }, [nodes, edges, nodeId, allowMediaMentions, allowedKinds, extraCandidates]);

  const rawTokenCandidates = useMemo(() => {
    const map = new Map<string, MentionCandidate>();
    for (const candidate of extraCandidates ?? []) {
      if (!candidate.insertText) continue;
      map.set(normalizeRawToken(candidate.insertText), candidate);
    }
    return map;
  }, [extraCandidates]);

  const segments = useMemo<PromptSegment[]>(() => {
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
  }, [value, nodes, allowMediaMentions, rawTokenCandidates, upstreamMentionIds]);

  const filtered = useMemo(() => {
    if (!trigger) return [];
    const query = trigger.query.trim().toLowerCase();
    if (!query) return candidates;
    return candidates.filter((candidate) =>
      `${candidate.title} ${candidate.subtitle}`.toLowerCase().includes(query),
    );
  }, [candidates, trigger]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trigger?.query, trigger?.start]);

  const syncOverlay = useCallback(() => {
    const textarea = textareaRef.current;
    const content = mirrorContentRef.current;
    if (!textarea || !content || document.activeElement !== textarea) {
      setCaret(null);
      setSelectionBoxes((previous) => (previous.length ? [] : previous));
      return;
    }
    const { segments: layoutSegments, total } = collectMirrorSegments(content);
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const nextBoxes = measureSelectionBoxes(content, layoutSegments, start, end);
    setSelectionBoxes((previous) =>
      selectionBoxesEqual(previous, nextBoxes) ? previous : nextBoxes,
    );
    if (start === end) {
      const nextCaret = measureCaretAt(content, layoutSegments, total, start, valueRef.current);
      setCaret((previous) => (overlayCaretEqual(previous, nextCaret) ? previous : nextCaret));
    } else {
      setCaret(null);
    }
  }, []);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const pending = pendingSelectionRef.current;
    if (!textarea || !pending) return;
    pendingSelectionRef.current = null;
    if (textarea.selectionStart !== pending.start || textarea.selectionEnd !== pending.end) {
      textarea.setSelectionRange(pending.start, pending.end);
    }
  }, [value]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => syncOverlay());
    return () => window.cancelAnimationFrame(frame);
  }, [value, isFocused, syncOverlay]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        syncOverlay();
      });
    };
    const handleSelectionChange = () => {
      if (document.activeElement === textarea) schedule();
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    textarea.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => schedule()) : null;
    observer?.observe(textarea);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      textarea.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [syncOverlay]);

  useEffect(() => {
    const textarea = textareaRef.current;
    const mirrorContent = mirrorContentRef.current;
    if (!textarea || !mirrorContent) return;
    mirrorContent.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
  }, [value, isFocused]);

  useEffect(() => {
    if (!hoveredToken) return;
    const hidePreview = () => setHoveredToken(null);
    window.addEventListener("scroll", hidePreview, true);
    window.addEventListener("resize", hidePreview);
    return () => {
      window.removeEventListener("scroll", hidePreview, true);
      window.removeEventListener("resize", hidePreview);
    };
  }, [hoveredToken]);

  const open = trigger !== null;

  function syncMirrorScroll() {
    const textarea = textareaRef.current;
    const mirrorContent = mirrorContentRef.current;
    if (!textarea || !mirrorContent) return;
    mirrorContent.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
  }

  function handleTextareaPointerDown(event: ReactPointerEvent<HTMLTextAreaElement>) {
    if (event.button !== 0) return;
    const textarea = event.currentTarget;
    const content = mirrorContentRef.current;
    if (event.pointerType === "touch") {
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      let moved = false;
      const handleTouchMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        if (Math.abs(moveEvent.clientX - startX) > 6 || Math.abs(moveEvent.clientY - startY) > 6) {
          moved = true;
        }
      };
      const finishTouch = (finishEvent: PointerEvent) => {
        if (finishEvent.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", handleTouchMove);
        window.removeEventListener("pointerup", finishTouch);
        window.removeEventListener("pointercancel", finishTouch);
        if (moved) return;
        window.requestAnimationFrame(() => {
          const currentTextarea = textareaRef.current;
          const currentContent = mirrorContentRef.current;
          if (!currentTextarea || !currentContent) return;
          currentTextarea.focus();
          const { segments: layoutSegments, total } = collectMirrorSegments(currentContent);
          const positions = measureAllCaretPositions(
            currentContent,
            layoutSegments,
            total,
            valueRef.current,
          );
          const index = indexFromPoint(currentContent, positions, finishEvent.clientX, finishEvent.clientY);
          currentTextarea.setSelectionRange(index, index);
          syncOverlay();
        });
      };
      window.addEventListener("pointermove", handleTouchMove);
      window.addEventListener("pointerup", finishTouch);
      window.addEventListener("pointercancel", finishTouch);
      return;
    }
    if (!content) return;
    event.preventDefault();
    textarea.focus();
    const { segments: layoutSegments, total } = collectMirrorSegments(content);
    const positions = measureAllCaretPositions(content, layoutSegments, total, valueRef.current);
    const index = indexFromPoint(content, positions, event.clientX, event.clientY);
    if (event.shiftKey) {
      const anchor = textarea.selectionStart ?? index;
      textarea.setSelectionRange(
        Math.min(anchor, index),
        Math.max(anchor, index),
        index >= anchor ? "forward" : "backward",
      );
      syncOverlay();
      return;
    }
    textarea.setSelectionRange(index, index);
    syncOverlay();
    dragRef.current = { anchor: index, positions };
    const pointerId = event.pointerId;
    const handleMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || moveEvent.pointerId !== pointerId) return;
      if (moveEvent.pointerType === "mouse" && !(moveEvent.buttons & 1)) return;
      const currentContent = mirrorContentRef.current;
      if (!currentContent) return;
      const target = indexFromPoint(currentContent, drag.positions, moveEvent.clientX, moveEvent.clientY);
      textarea.setSelectionRange(
        Math.min(drag.anchor, target),
        Math.max(drag.anchor, target),
        target >= drag.anchor ? "forward" : "backward",
      );
      syncOverlay();
    };
    const finishDrag = (finishEvent: PointerEvent) => {
      if (finishEvent.pointerId !== pointerId) return;
      dragRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      syncOverlay();
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
  }

  function updateTrigger(nextValue: string, caret: number | null) {
    if (caret === null) {
      setTrigger(null);
      return;
    }
    const before = nextValue.slice(0, caret);
    const atIndex = before.lastIndexOf("@");
    if (atIndex < 0) {
      setTrigger(null);
      return;
    }
    const query = before.slice(atIndex + 1);
    if (/[\s@]/.test(query)) {
      setTrigger(null);
      return;
    }
    const prev = atIndex > 0 ? before[atIndex - 1] : "";
    if (prev && /[A-Za-z0-9_]/.test(prev)) {
      setTrigger(null);
      return;
    }
    setTrigger({ start: atIndex, query });
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    pendingSelectionRef.current = {
      start: event.target.selectionStart ?? next.length,
      end: event.target.selectionEnd ?? next.length,
    };
    onChange(next);
    updateTrigger(next, event.target.selectionStart);
  }

  function insertMention(candidate: MentionCandidate) {
    if (!trigger) return;
    const textarea = textareaRef.current;
    const caret = textarea?.selectionStart ?? value.length;
    const token = `${candidate.insertText || formatMention(candidate.title, candidate.id)} `;
    const nextValue = `${value.slice(0, trigger.start)}${token}${value.slice(caret)}`;
    const position = trigger.start + token.length;
    pendingSelectionRef.current = { start: position, end: position };
    onChange(nextValue);
    setTrigger(null);
    window.requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(position, position);
      syncOverlay();
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length ? (index + 1) % filtered.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        filtered.length ? (index - 1 + filtered.length) % filtered.length : 0,
      );
      return;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      if (filtered.length) {
        event.preventDefault();
        insertMention(filtered[Math.min(activeIndex, filtered.length - 1)]);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setTrigger(null);
    }
  }

  const tooltipStyle = (() => {
    if (!hoveredToken) return undefined;
    const viewportWidth = typeof window === "undefined" ? 1024 : window.innerWidth;
    const viewportHeight = typeof window === "undefined" ? 768 : window.innerHeight;
    const width = Math.min(292, viewportWidth - 16);
    const left = Math.max(8, Math.min(hoveredToken.rect.left, viewportWidth - width - 8));
    const placeAbove =
      viewportHeight - hoveredToken.rect.bottom < 230 && hoveredToken.rect.top > 230;
    return placeAbove
      ? { left, bottom: viewportHeight - hoveredToken.rect.top + 8, width, maxWidth: viewportWidth - 16 }
      : { left, top: hoveredToken.rect.bottom + 8, width, maxWidth: viewportWidth - 16 };
  })();

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPointerDown={handleTextareaPointerDown}
        onScroll={syncMirrorScroll}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          setTrigger(null);
          dragRef.current = null;
          pendingSelectionRef.current = null;
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        data-testid={testId}
        rows={rows}
        spellCheck={false}
        className="node-textarea prompt-token-textarea"
      />
      {value || isFocused ? (
        <div aria-hidden="true" className="prompt-token-mirror">
          <div ref={mirrorContentRef} className="prompt-token-mirror-content">
            {selectionBoxes.length > 0 ? (
              <div className="prompt-selection-layer">
                {selectionBoxes.map((box, index) => (
                  <span
                    key={`selection-${index}`}
                    className="prompt-selection-rect"
                    style={{
                      left: box.left,
                      top: box.top,
                      width: box.width,
                      height: box.height,
                    }}
                  />
                ))}
              </div>
            ) : null}
            {segments.map((segment, index) => {
              if (segment.type === "text") {
                return (
                  <span key={`text-${index}`} data-prompt-seg="text">
                    {segment.value}
                  </span>
                );
              }
              return (
                <span
                  key={`token-${index}`}
                  data-prompt-seg={segment.tokenKind}
                  data-prompt-start={segment.start}
                  data-testid={`prompt-token-${nodeId}-${index}`}
                  data-token-kind={segment.tokenKind}
                  data-token-valid={segment.preview.valid ? "true" : "false"}
                  className={cx(
                    "prompt-token pointer-events-auto cursor-help",
                    segment.preview.valid ? "prompt-token-valid" : "prompt-token-invalid",
                  )}
                  onMouseEnter={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setHoveredToken({
                      preview: segment.preview,
                      rect: { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right },
                    });
                  }}
                  onMouseLeave={() => setHoveredToken(null)}
                  onMouseDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const textarea = textareaRef.current;
                    if (!textarea) return;
                    textarea.focus();
                    const start = event.shiftKey
                      ? textarea.selectionStart ?? segment.end
                      : segment.end;
                    textarea.setSelectionRange(start, segment.end);
                    setTrigger(null);
                    window.requestAnimationFrame(() => syncOverlay());
                  }}
                >
                  {segment.raw}
                </span>
              );
            })}
            {isFocused && caret ? (
              <span
                className="prompt-caret"
                style={{ left: caret.left, top: caret.top, height: caret.height }}
              />
            ) : null}
          </div>
        </div>
      ) : null}
      {open && (
        <div
          className="absolute left-0 top-full z-[90] mt-1 w-full overflow-hidden rounded-xl border border-ink-600/90 bg-ink-850/95 p-1 shadow-[0_18px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl"
          role="listbox"
          data-testid={`mention-menu-${nodeId}`}
          onMouseDown={(event) => event.preventDefault()}
        >
          {filtered.length === 0 ? (
            <div className="px-2 py-1.5 text-[10.5px] text-sand-500">
              {candidates.length === 0 ? "没有可引用的候选节点" : "没有匹配的候选节点"}
            </div>
          ) : (
            <div className="max-h-44 overflow-y-auto">
              {filtered.map((candidate, index) => (
                <button
                  key={candidate.id}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  data-testid={`mention-option-${nodeId}-${candidate.id}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => insertMention(candidate)}
                  className={cx(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition",
                    index === activeIndex
                      ? "bg-brand-300/12 text-brand-100"
                      : "text-sand-300 hover:bg-white/[0.05]",
                  )}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-ink-600 bg-ink-900/70 text-sand-400">
                    {candidate.kind === "image" || candidate.kind === "picture" ? (
                      <ImageIcon size={11} />
                    ) : candidate.kind === "audio" ? (
                      <Music size={11} />
                    ) : candidate.kind === "note" ? (
                      <StickyNote size={11} />
                    ) : candidate.kind === "group" ? (
                      <Group size={11} />
                    ) : (
                      <FileText size={11} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-medium">{candidate.title}</span>
                    <span className="block truncate text-[9.5px] text-sand-500">{candidate.subtitle}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {hoveredToken && tooltipStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              data-testid={`prompt-token-preview-${nodeId}`}
              className="pointer-events-none fixed z-[400] rounded-xl border border-ink-600/90 bg-ink-850/95 p-2.5 text-left text-sand-200 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              style={tooltipStyle}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-sand-100">
                    {hoveredToken.preview.title}
                  </div>
                  {hoveredToken.preview.subtitle ? (
                    <div className="mt-0.5 truncate text-[9.5px] text-sand-500">
                      {hoveredToken.preview.subtitle}
                    </div>
                  ) : null}
                </div>
                <span
                  className={cx(
                    "prompt-token-status shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-medium",
                    hoveredToken.preview.valid
                      ? "prompt-token-status-valid"
                      : "prompt-token-status-invalid",
                  )}
                >
                  {hoveredToken.preview.valid ? "生效" : "失效"}
                </span>
              </div>
              {hoveredToken.preview.valid ? (
                <>
                  {hoveredToken.preview.imageUrl ? (
                    <div className="mt-2 max-h-[170px] overflow-hidden rounded-lg border border-ink-700 bg-ink-950/70">
                      <img
                        src={hoveredToken.preview.imageUrl}
                        alt={hoveredToken.preview.title}
                        className="max-h-[168px] w-full object-contain"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    </div>
                  ) : null}
                  {hoveredToken.preview.text ? (
                    <div className="mt-2 max-h-[150px] overflow-y-auto whitespace-pre-wrap break-words text-[10.5px] leading-relaxed text-sand-300">
                      {hoveredToken.preview.text}
                    </div>
                  ) : null}
                  {!hoveredToken.preview.imageUrl && !hoveredToken.preview.text ? (
                    <p className="mt-2 text-[10.5px] text-sand-500">（暂无内容）</p>
                  ) : null}
                </>
              ) : (
                <p className="prompt-token-invalid-reason mt-2 text-[10.5px] leading-relaxed">
                  {hoveredToken.preview.reason || "该引用当前不会生效。"}
                </p>
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}