import type { MirrorSegmentInfo } from "./types";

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
