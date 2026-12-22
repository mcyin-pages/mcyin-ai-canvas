import type { CanvasEdge, CanvasNode } from "../types";
import { validateCanvasGraph } from "../graph/connections";
import {
  GROUP_WRAP_PADDING,
  centerInside,
  getGroupWrapRect,
  getGroupId,
  nodeBounds,
  nodeHeight,
  nodeWidth,
} from "./geometry";
import { withGroupId } from "./mutations";

function findGroupDropTarget(movedIds: Set<string>, nodes: CanvasNode[]) {
  if (nodes.some((node) => movedIds.has(node.id) && node.type === "group"))
    return null;
  const movingNodes = nodes.filter(
    (node) => movedIds.has(node.id) && node.type !== "group",
  );
  if (!movingNodes.length) return null;
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const group = nodes[index];
    if (group.type !== "group" || movedIds.has(group.id)) continue;
    if (movingNodes.some((node) => centerInside(group, node))) return group;
  }
  return null;
}

function snapIntoGroup(
  movedIds: Set<string>,
  nodes: CanvasNode[],
  group: CanvasNode,
) {
  const movingNodes = nodes.filter(
    (node) => movedIds.has(node.id) && node.type !== "group",
  );
  if (!movingNodes.length) return nodes;
  const pad = GROUP_WRAP_PADDING;
  const bounds = nodeBounds(movingNodes);
  const left = group.position.x + pad;
  const top = group.position.y + pad;
  const right = group.position.x + nodeWidth(group) - pad;
  const bottom = group.position.y + nodeHeight(group) - pad;
  const oversized =
    bounds.right - bounds.left > right - left ||
    bounds.bottom - bounds.top > bottom - top;
  const wrap = oversized
    ? getGroupWrapRect([
        ...nodes.filter(
          (node) => getGroupId(node) === group.id && !movedIds.has(node.id),
        ),
        ...movingNodes,
      ])
    : null;
  const grown = wrap
    ? {
        x: Math.min(group.position.x, wrap.x),
        y: Math.min(group.position.y, wrap.y),
        right: Math.max(
          group.position.x + nodeWidth(group),
          wrap.x + wrap.width,
        ),
        bottom: Math.max(
          group.position.y + nodeHeight(group),
          wrap.y + wrap.height,
        ),
      }
    : null;
  const dx = oversized
    ? 0
    : bounds.left < left
      ? left - bounds.left
      : bounds.right > right
        ? right - bounds.right
        : 0;
  const dy = oversized
    ? 0
    : bounds.top < top
      ? top - bounds.top
      : bounds.bottom > bottom
        ? bottom - bounds.bottom
        : 0;
  return nodes.map((node) => {
    if (grown && node.id === group.id) {
      return {
        ...node,
        position: { x: grown.x, y: grown.y },
        style: {
          ...node.style,
          width: grown.right - grown.x,
          height: grown.bottom - grown.y,
        },
      };
    }
    if (!movedIds.has(node.id) || node.type === "group") return node;
    return withGroupId(
      {
        ...node,
        position: { x: node.position.x + dx, y: node.position.y + dy },
      },
      group.id,
    );
  });
}

/** After a drag ends: snap moved nodes into a group, or detach when leaving one. */
export function resolveGroupMembership(
  movedIds: Set<string>,
  nodes: CanvasNode[],
  edges: CanvasEdge[] = [],
): CanvasNode[] {
  if (!movedIds.size) return nodes;
  const target = findGroupDropTarget(movedIds, nodes);
  let resolved = nodes;
  if (target) {
    resolved = snapIntoGroup(movedIds, nodes, target);
  } else {
    let changed = false;
    const next = nodes.map((node) => {
      if (!movedIds.has(node.id) || node.type === "group") return node;
      const groupId = getGroupId(node);
      if (!groupId) return node;
      const group = nodes.find(
        (item) => item.id === groupId && item.type === "group",
      );
      if (group && centerInside(group, node)) return node;
      changed = true;
      return withGroupId(node, undefined);
    });
    resolved = changed ? next : nodes;
  }
  if (resolved !== nodes && !validateCanvasGraph(resolved, edges).ok)
    return nodes;
  return resolved;
}
