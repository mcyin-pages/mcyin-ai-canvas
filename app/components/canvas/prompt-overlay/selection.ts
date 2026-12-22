import type { MirrorSegmentInfo, OverlaySelectionBox } from "./types";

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

export function selectionBoxesEqual(
  a: OverlaySelectionBox[],
  b: OverlaySelectionBox[],
) {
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
