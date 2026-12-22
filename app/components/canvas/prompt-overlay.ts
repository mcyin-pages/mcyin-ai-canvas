export type {
  MirrorSegmentInfo,
  OverlayCaret,
  OverlaySelectionBox,
} from "./prompt-overlay/types";
export { collectMirrorSegments } from "./prompt-overlay/segments";
export {
  collapsedRangeBox,
  indexFromPoint,
  measureAllCaretPositions,
  measureCaretAt,
  measureDirectCaret,
  overlayCaretEqual,
} from "./prompt-overlay/caret";
export {
  measureSelectionBoxes,
  selectionBoxesEqual,
} from "./prompt-overlay/selection";
