import type { XYPosition } from "@xyflow/react";

export type ContextMenuState =
  | { type: "pane"; x: number; y: number; flow: XYPosition }
  | { type: "node"; x: number; y: number; nodeId: string }
  | { type: "edge"; x: number; y: number; edgeId: string }
  | { type: "selection"; x: number; y: number; count: number };

export type CreateMenuState = {
  x: number;
  y: number;
  flow: XYPosition;
  sourceNodeId?: string;
  targetNodeId?: string;
};
