export type OverlayCaret = {
  left: number;
  top: number;
  height: number;
};

export type OverlaySelectionBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type MirrorSegmentInfo = {
  el: HTMLElement;
  start: number;
  end: number;
  node: Text | null;
  token: boolean;
};
