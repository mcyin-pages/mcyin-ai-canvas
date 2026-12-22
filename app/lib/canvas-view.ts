import type { ReactFlowInstance } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "./types";

export type CanvasFlowInstance = ReactFlowInstance<CanvasNode, CanvasEdge>;
type PaddingValue = `${number}px` | `${number}%`;
export type FitPadding = {
  top: PaddingValue;
  right: PaddingValue;
  bottom: PaddingValue;
  left: PaddingValue;
};

type FitCanvasViewOptions = {
  reactFlow: CanvasFlowInstance;
  padding: FitPadding;
  duration: number;
};

/** Keeps framing limits consistent between manual and first-open layout. */
export async function fitCanvasView({
  reactFlow,
  padding,
  duration,
}: FitCanvasViewOptions): Promise<void> {
  await reactFlow.fitView({ padding, duration, maxZoom: 1 });
}

type FitCanvasAndFocusOptions = FitCanvasViewOptions & {
  nodes: CanvasNode[];
  isNarrowScreen: boolean;
  focusNode: (id: string) => void;
};

/** Fit first, then focus the first actionable node on phones. */
export async function fitCanvasAndFocusFirstNode({
  nodes,
  isNarrowScreen,
  focusNode,
  ...fitOptions
}: FitCanvasAndFocusOptions): Promise<void> {
  await fitCanvasView(fitOptions);
  if (!isNarrowScreen) return;
  const firstNode = nodes.find((node) => node.type !== "group");
  if (firstNode) focusNode(firstNode.id);
}
