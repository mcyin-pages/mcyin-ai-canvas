import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { FileText, Group, Image as ImageIcon, Music, StickyNote } from "lucide-react";
import type { CanvasNode } from "../../lib/types";
import { getIncomingSources, getNodeTitle } from "../../lib/graph";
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

function mentionKind(node: CanvasNode): MentionCandidate["kind"] | null {
  if (node.type === "note" || node.type === "text" || node.type === "image" || node.type === "group") {
    return node.type;
  }
  return null;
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
  /** Extra raw-token candidates (e.g. video reference <Picture N> / <Audio N>). */
  extraCandidates?: MentionCandidate[];
}) {
  const { nodes, edges } = useCanvasGraph();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [trigger, setTrigger] = useState<{ start: number; query: string } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const candidates = useMemo<MentionCandidate[]>(() => {
    const sources = getIncomingSources(nodes, edges, nodeId);
    const seen = new Set<string>();
    const list: MentionCandidate[] = [];
    const pushNode = (node: CanvasNode, title?: string) => {
      if (node.id === nodeId) return;
      const kind = mentionKind(node);
      if (!kind || seen.has(node.id)) return;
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
    // `@` lists all eligible nodes on the canvas, not only connected upstream ones.
    for (const node of nodes) {
      if (node.type === "group") {
        if (!allowMediaMentions) continue;
        pushNode(node);
        pushGroupMembers(node.id);
      } else {
        pushNode(node);
      }
    }
    return list;
  }, [nodes, edges, nodeId, allowMediaMentions, extraCandidates]);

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

  const open = trigger !== null;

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
    onChange(next);
    updateTrigger(next, event.target.selectionStart);
  }

  function insertMention(candidate: MentionCandidate) {
    if (!trigger) return;
    const textarea = textareaRef.current;
    const caret = textarea?.selectionStart ?? value.length;
    const token = `${candidate.insertText || formatMention(candidate.title, candidate.id)} `;
    const nextValue = `${value.slice(0, trigger.start)}${token}${value.slice(caret)}`;
    onChange(nextValue);
    setTrigger(null);
    window.requestAnimationFrame(() => {
      const position = trigger.start + token.length;
      textarea?.focus();
      textarea?.setSelectionRange(position, position);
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

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => setTrigger(null)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        data-testid={testId}
        rows={rows}
        className="node-textarea"
      />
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
      {candidates.length > 0 && (
        <p className="mt-1 text-[10px] text-sand-500">输入 @ 可选择所有候选节点与参考素材</p>
      )}
    </div>
  );
}
