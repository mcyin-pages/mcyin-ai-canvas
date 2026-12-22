import {
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  collectMirrorSegments,
  indexFromPoint,
  measureAllCaretPositions,
  type OverlayCaret,
} from "./prompt-overlay";

/**
 * Pointer interaction layer for PromptTextarea: custom caret placement, mouse
 * drag selection and touch tap-to-place-caret all measure against the mirror
 * element instead of relying on the native textarea caret hit-testing.
 */
export function usePromptPointer({
  textareaRef,
  mirrorContentRef,
  valueRef,
  syncOverlay,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  mirrorContentRef: RefObject<HTMLDivElement | null>;
  valueRef: RefObject<string>;
  syncOverlay: () => void;
}) {
  const dragRef = useRef<{ anchor: number; positions: OverlayCaret[] } | null>(
    null,
  );

  function syncMirrorScroll() {
    const textarea = textareaRef.current;
    const mirrorContent = mirrorContentRef.current;
    if (!textarea || !mirrorContent) return;
    mirrorContent.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
  }

  function handleTextareaPointerDown(
    event: ReactPointerEvent<HTMLTextAreaElement>,
  ) {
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
        if (
          Math.abs(moveEvent.clientX - startX) > 6 ||
          Math.abs(moveEvent.clientY - startY) > 6
        ) {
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
          const { segments: layoutSegments, total } =
            collectMirrorSegments(currentContent);
          const positions = measureAllCaretPositions(
            currentContent,
            layoutSegments,
            total,
            valueRef.current,
          );
          const index = indexFromPoint(
            currentContent,
            positions,
            finishEvent.clientX,
            finishEvent.clientY,
          );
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
    const positions = measureAllCaretPositions(
      content,
      layoutSegments,
      total,
      valueRef.current,
    );
    const index = indexFromPoint(
      content,
      positions,
      event.clientX,
      event.clientY,
    );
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
      const target = indexFromPoint(
        currentContent,
        drag.positions,
        moveEvent.clientX,
        moveEvent.clientY,
      );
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

  return { dragRef, syncMirrorScroll, handleTextareaPointerDown };
}
