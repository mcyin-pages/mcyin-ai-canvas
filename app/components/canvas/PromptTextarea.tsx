import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { MentionCandidate } from "../../lib/mentions";
import {
  insertMentionValue,
  type PromptSegment,
} from "../../lib/prompt-model";
import { useCanvasGraph } from "./CanvasActionsContext";

import {
  collectMirrorSegments,
  measureCaretAt,
  measureSelectionBoxes,
  overlayCaretEqual,
  selectionBoxesEqual,
  type OverlayCaret,
  type OverlaySelectionBox,
} from "./prompt-overlay";
import { PromptMentionMenu } from "./PromptMentionMenu";
import { PromptMirror } from "./PromptMirror";
import { PromptTokenPreviewCard, type HoveredPromptToken } from "./PromptTokenPreviewCard";
import { usePromptMention } from "./usePromptMention";
import { usePromptPointer } from "./usePromptPointer";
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorContentRef = useRef<HTMLDivElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [caret, setCaret] = useState<OverlayCaret | null>(null);
  const [selectionBoxes, setSelectionBoxes] = useState<OverlaySelectionBox[]>([]);
  const [hoveredToken, setHoveredToken] = useState<HoveredPromptToken | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const {
    trigger,
    activeIndex,
    setActiveIndex,
    candidates,
    filtered,
    segments,
    syncTrigger,
    clearTrigger,
  } = usePromptMention({
    nodeId,
    value,
    nodes,
    edges,
    allowMediaMentions,
    allowedKinds,
    extraCandidates,
  });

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

  const { dragRef, syncMirrorScroll, handleTextareaPointerDown } = usePromptPointer({
    textareaRef,
    mirrorContentRef,
    valueRef,
    syncOverlay,
  });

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

  function handleTokenMouseDown(
    segment: Extract<PromptSegment, { type: "token" }>,
    event: ReactMouseEvent<HTMLSpanElement>,
  ) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    const start = event.shiftKey ? textarea.selectionStart ?? segment.end : segment.end;
    textarea.setSelectionRange(start, segment.end);
    clearTrigger();
    window.requestAnimationFrame(() => syncOverlay());
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    pendingSelectionRef.current = {
      start: event.target.selectionStart ?? next.length,
      end: event.target.selectionEnd ?? next.length,
    };
    onChange(next);
    syncTrigger(next, event.target.selectionStart);
  }

  function insertMention(candidate: MentionCandidate) {
    if (!trigger) return;
    const textarea = textareaRef.current;
    const caret = textarea?.selectionStart ?? value.length;
    const inserted = insertMentionValue(value, caret, trigger, candidate);
    pendingSelectionRef.current = { start: inserted.caret, end: inserted.caret };
    onChange(inserted.value);
    clearTrigger();
    window.requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(inserted.caret, inserted.caret);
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
      clearTrigger();
    }
  }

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
          clearTrigger();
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
      <PromptMirror
        nodeId={nodeId}
        visible={Boolean(value || isFocused)}
        mirrorContentRef={mirrorContentRef}
        segments={segments}
        selectionBoxes={selectionBoxes}
        isFocused={isFocused}
        caret={caret}
        onHoverToken={setHoveredToken}
        onTokenMouseDown={handleTokenMouseDown}
      />
      {open && (
        <PromptMentionMenu
          nodeId={nodeId}
          candidatesCount={candidates.length}
          filtered={filtered}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onSelect={insertMention}
        />
      )}
      {hoveredToken ? <PromptTokenPreviewCard nodeId={nodeId} token={hoveredToken} /> : null}
    </div>
  );
}