import {
  useState,
  useId,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { MentionCandidate } from "../../lib/mentions";
import { buildNodePromptSaveSnapshot } from "../../lib/prompt-compile";
import { insertMentionValue, type PromptSegment } from "../../lib/prompt-model";
import { useCanvasGraph } from "./CanvasActionsContext";
import { PromptFieldActions } from "../prompts/PromptFieldActions";

import { PromptMentionMenu } from "./PromptMentionMenu";
import { PromptMirror } from "./PromptMirror";
import { PromptPreviewPopover } from "./PromptPreviewPopover";
import type { HoveredPromptToken } from "./PromptTokenPreviewCard";
import { usePromptMention } from "./usePromptMention";
import { usePromptOverlay } from "./usePromptOverlay";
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
  const [isFocused, setIsFocused] = useState(false);
  const [hoveredToken, setHoveredToken] = useState<HoveredPromptToken | null>(
    null,
  );
  const {
    textareaRef,
    mirrorContentRef,
    pendingSelectionRef,
    valueRef,
    caret,
    selectionBoxes,
    syncOverlay,
  } = usePromptOverlay({ value, isFocused });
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

  const { dragRef, syncMirrorScroll, handleTextareaPointerDown } =
    usePromptPointer({
      textareaRef,
      mirrorContentRef,
      valueRef,
      syncOverlay,
    });

  const open = trigger !== null;
  const mentionListId = useId();
  const activeOptionId =
    open && filtered.length
      ? `${mentionListId}-option-${Math.min(activeIndex, filtered.length - 1)}`
      : undefined;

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
    const start = event.shiftKey
      ? (textarea.selectionStart ?? segment.end)
      : segment.end;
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
    pendingSelectionRef.current = {
      start: inserted.caret,
      end: inserted.caret,
    };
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
      setActiveIndex((index) =>
        filtered.length ? (index + 1) % filtered.length : 0,
      );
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
    <div className="space-y-1.5">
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
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? mentionListId : undefined}
          aria-activedescendant={activeOptionId}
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
            listboxId={mentionListId}
            nodeId={nodeId}
            candidatesCount={candidates.length}
            filtered={filtered}
            activeIndex={activeIndex}
            onActiveIndexChange={setActiveIndex}
            onSelect={insertMention}
          />
        )}
        <PromptPreviewPopover
          nodeId={nodeId}
          token={hoveredToken}
          setToken={setHoveredToken}
        />
      </div>
      <PromptFieldActions
        nodeId={nodeId}
        value={value}
        onChange={onChange}
        getSaveSnapshot={() =>
          buildNodePromptSaveSnapshot(nodeId, nodes, edges)
        }
      />
    </div>
  );
}
