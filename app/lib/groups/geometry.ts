import type { CanvasNode, CanvasNodeKind } from "../types";
import { NODE_ESTIMATES } from "../projects";

export const GROUP_WRAP_PADDING = 24;
export const GROUP_WRAP_TOP_PADDING = 52;

export function getGroupId(node: CanvasNode): string | undefined {
  return (node.data as { groupId?: string }).groupId;
}

export function nodeWidth(node: CanvasNode): number {
  const styleWidth =
    typeof node.style?.width === "number" ? node.style.width : undefined;
  return (
    node.measured?.width ??
    node.width ??
    styleWidth ??
    NODE_ESTIMATES[(node.type ?? "note") as CanvasNodeKind].w
  );
}

export function nodeHeight(node: CanvasNode): number {
  const styleHeight =
    typeof node.style?.height === "number" ? node.style.height : undefined;
  return (
    node.measured?.height ??
    node.height ??
    styleHeight ??
    NODE_ESTIMATES[(node.type ?? "note") as CanvasNodeKind].h
  );
}

export function nodeBounds(nodes: CanvasNode[]) {
  return nodes.reduce(
    (acc, node) => ({
      left: Math.min(acc.left, node.position.x),
      top: Math.min(acc.top, node.position.y),
      right: Math.max(acc.right, node.position.x + nodeWidth(node)),
      bottom: Math.max(acc.bottom, node.position.y + nodeHeight(node)),
    }),
    { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
  );
}

export function centerInside(outer: CanvasNode, inner: CanvasNode) {
  const centerX = inner.position.x + nodeWidth(inner) / 2;
  const centerY = inner.position.y + nodeHeight(inner) / 2;
  return (
    centerX >= outer.position.x &&
    centerX <= outer.position.x + nodeWidth(outer) &&
    centerY >= outer.position.y &&
    centerY <= outer.position.y + nodeHeight(outer)
  );
}

export function getGroupWrapRect(members: CanvasNode[]) {
  const bounds = nodeBounds(members);
  return {
    x: bounds.left - GROUP_WRAP_PADDING,
    y: bounds.top - GROUP_WRAP_TOP_PADDING,
    width: bounds.right - bounds.left + GROUP_WRAP_PADDING * 2,
    height:
      bounds.bottom - bounds.top + GROUP_WRAP_TOP_PADDING + GROUP_WRAP_PADDING,
  };
}
