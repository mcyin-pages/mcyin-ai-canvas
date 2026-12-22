import type { Viewport } from "@xyflow/react";
import type { CanvasNode } from "./types";
import { nodeBounds, nodeHeight, nodeWidth } from "./groups";

export type FitPadding = {
  top: string;
  right: string;
  bottom: string;
  left: string;
};

function resolvePadding(value: string, size: number): number {
  return value.endsWith("%")
    ? (parseFloat(value) / 100) * size
    : parseFloat(value) || 0;
}

function hasVisibleNode(
  nodes: CanvasNode[],
  viewport: Viewport,
  width: number,
  height: number,
): boolean {
  const viewLeft = -viewport.x / viewport.zoom;
  const viewTop = -viewport.y / viewport.zoom;
  const viewRight = viewLeft + width / viewport.zoom;
  const viewBottom = viewTop + height / viewport.zoom;
  return nodes.some((node) => {
    if (node.hidden) return false;
    const nodeLeft = node.position.x;
    const nodeTop = node.position.y;
    const overlapX =
      Math.min(nodeLeft + nodeWidth(node), viewRight) -
      Math.max(nodeLeft, viewLeft);
    const overlapY =
      Math.min(nodeTop + nodeHeight(node), viewBottom) -
      Math.max(nodeTop, viewTop);
    // Require a reasonably tappable chunk of the node to be on screen.
    return overlapX * viewport.zoom >= 36 && overlapY * viewport.zoom >= 36;
  });
}

/**
 * A saved viewport belongs to the screen that produced it (e.g. the desktop sample
 * framing, or a project last opened on a wider window). If no node would actually be
 * on screen at that viewport, compute a fitted viewport instead of leaving the user
 * on a blank canvas. Returns null when the current viewport is already usable.
 */
export function resolveVisibleViewport(
  nodes: CanvasNode[],
  viewport: Viewport,
  width: number,
  height: number,
  fitPadding: FitPadding,
): Viewport | null {
  if (!nodes.length || width <= 0 || height <= 0 || !viewport.zoom) return null;
  if (hasVisibleNode(nodes, viewport, width, height)) return null;

  const bounds = nodeBounds(nodes);
  const boundsWidth = Math.max(1, bounds.right - bounds.left);
  const boundsHeight = Math.max(1, bounds.bottom - bounds.top);
  const padTop = resolvePadding(fitPadding.top, height);
  const padRight = resolvePadding(fitPadding.right, width);
  const padBottom = resolvePadding(fitPadding.bottom, height);
  const padLeft = resolvePadding(fitPadding.left, width);
  const availableWidth = Math.max(1, width - padLeft - padRight);
  const availableHeight = Math.max(1, height - padTop - padBottom);
  const zoom = Math.min(
    1,
    Math.max(
      0.05,
      Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight),
    ),
  );
  const x =
    padLeft + (availableWidth - boundsWidth * zoom) / 2 - bounds.left * zoom;
  const y =
    padTop + (availableHeight - boundsHeight * zoom) / 2 - bounds.top * zoom;
  return { x, y, zoom };
}
