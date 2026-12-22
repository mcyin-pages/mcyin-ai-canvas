import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  collectMirrorSegments,
  measureCaretAt,
  measureSelectionBoxes,
  overlayCaretEqual,
  selectionBoxesEqual,
  type OverlayCaret,
  type OverlaySelectionBox,
} from "./prompt-overlay";

/**
 * Owns the prompt mirror/caret/selection overlay: textarea + mirror refs,
 * selection restoration after value updates, caret/selection measurement and
 * scroll/resize/selectionchange synchronization.
 */
export function usePromptOverlay({
  value,
  isFocused,
}: {
  value: string;
  isFocused: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorContentRef = useRef<HTMLDivElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(
    null,
  );
  const valueRef = useRef(value);
  valueRef.current = value;
  const [caret, setCaret] = useState<OverlayCaret | null>(null);
  const [selectionBoxes, setSelectionBoxes] = useState<OverlaySelectionBox[]>(
    [],
  );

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
    const nextBoxes = measureSelectionBoxes(
      content,
      layoutSegments,
      start,
      end,
    );
    setSelectionBoxes((previous) =>
      selectionBoxesEqual(previous, nextBoxes) ? previous : nextBoxes,
    );
    if (start === end) {
      const nextCaret = measureCaretAt(
        content,
        layoutSegments,
        total,
        start,
        valueRef.current,
      );
      setCaret((previous) =>
        overlayCaretEqual(previous, nextCaret) ? previous : nextCaret,
      );
    } else {
      setCaret(null);
    }
  }, []);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const pending = pendingSelectionRef.current;
    if (!textarea || !pending) return;
    pendingSelectionRef.current = null;
    if (
      textarea.selectionStart !== pending.start ||
      textarea.selectionEnd !== pending.end
    ) {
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
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => schedule())
        : null;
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

  return {
    textareaRef,
    mirrorContentRef,
    pendingSelectionRef,
    valueRef,
    caret,
    selectionBoxes,
    syncOverlay,
  };
}
