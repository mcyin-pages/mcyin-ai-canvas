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
import type { MentionCandidate } from "../../lib/mentions";
import {
  buildMentionCandidates,
  buildPromptSegments,
  buildRawTokenCandidateMap,
  filterMentionCandidates,
  findMentionTrigger,
  insertMentionValue,
  type PromptSegment,
} from "../../lib/prompt-model";
import { getUpstreamMentionIds } from "../../lib/graph";
import { cx } from "../../lib/utils";
import { useCanvasGraph } from "./CanvasActionsContext";

import {
  collectMirrorSegments,
  measureCaretAt,
  measureAllCaretPositions,
  indexFromPoint,
  measureSelectionBoxes,
  overlayCaretEqual,
  selectionBoxesEqual,
  type OverlayCaret,
  type OverlaySelectionBox,
} from "./prompt-overlay";
import { PromptMentionMenu } from "./PromptMentionMenu";
import { PromptTokenPreviewCard, type HoveredPromptToken } from "./PromptTokenPreviewCard";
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
  const [hoveredToken, setHoveredToken] = useState<HoveredPromptToken | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const candidates = useMemo<MentionCandidate[]>(
    () =>
      buildMentionCandidates({
        nodes,
        edges,
        nodeId,
        allowMediaMentions,
        allowedKinds,
        extraCandidates,
      }),
    [nodes, edges, nodeId, allowMediaMentions, allowedKinds, extraCandidates],
  );

  const rawTokenCandidates = useMemo(
    () => buildRawTokenCandidateMap(extraCandidates),
    [extraCandidates],
  );

  const segments = useMemo<PromptSegment[]>(
    () =>
      buildPromptSegments({
        value,
        nodes,
        allowMediaMentions,
        rawTokenCandidates,
        upstreamMentionIds,
      }),
    [value, nodes, allowMediaMentions, rawTokenCandidates, upstreamMentionIds],
  );

  const filtered = useMemo(
    () => (trigger ? filterMentionCandidates(candidates, trigger.query) : []),
    [candidates, trigger],
  );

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

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    pendingSelectionRef.current = {
      start: event.target.selectionStart ?? next.length,
      end: event.target.selectionEnd ?? next.length,
    };
    onChange(next);
    setTrigger(findMentionTrigger(next, event.target.selectionStart));
  }

  function insertMention(candidate: MentionCandidate) {
    if (!trigger) return;
    const textarea = textareaRef.current;
    const caret = textarea?.selectionStart ?? value.length;
    const inserted = insertMentionValue(value, caret, trigger, candidate);
    pendingSelectionRef.current = { start: inserted.caret, end: inserted.caret };
    onChange(inserted.value);
    setTrigger(null);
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