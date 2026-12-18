import type { CanvasEdge, CanvasNode, CanvasNodeKind } from "./types";
import { NODE_ESTIMATES, createGroupNode } from "./projects";
import { uid } from "./utils";

export const GROUP_WRAP_PADDING = 24;
export const GROUP_WRAP_TOP_PADDING = 52;

export function getGroupId(node: CanvasNode): string | undefined {
  return (node.data as { groupId?: string }).groupId;
}

export function nodeWidth(node: CanvasNode): number {
  const styleWidth = typeof node.style?.width === "number" ? node.style.width : undefined;
  return (
    node.measured?.width ??
    node.width ??
    styleWidth ??
    NODE_ESTIMATES[(node.type ?? "note") as CanvasNodeKind].w
  );
}

export function nodeHeight(node: CanvasNode): number {
  const styleHeight = typeof node.style?.height === "number" ? node.style.height : undefined;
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

export function groupMembers(groupId: string, nodes: CanvasNode[]): CanvasNode[] {
  return nodes.filter((node) => node.type !== "group" && getGroupId(node) === groupId);
}

function withGroupId(node: CanvasNode, groupId: string | undefined): CanvasNode {
  const data = { ...(node.data as Record<string, unknown>) };
  if (groupId) data.groupId = groupId;
  else delete data.groupId;
  return { ...node, data: data as CanvasNode["data"] };
}

function centerInside(outer: CanvasNode, inner: CanvasNode) {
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
    height: bounds.bottom - bounds.top + GROUP_WRAP_TOP_PADDING + GROUP_WRAP_PADDING,
  };
}

function selectedGroupIds(selectedIds: Set<string>, nodes: CanvasNode[]) {
  return new Set(
    nodes
      .filter((node) => selectedIds.has(node.id) && node.type === "group")
      .map((node) => node.id),
  );
}

export function collectGroupMemberNodes(selectedIds: Set<string>, nodes: CanvasNode[]) {
  const groups = selectedGroupIds(selectedIds, nodes);
  return nodes.filter(
    (node) =>
      node.type !== "group" &&
      (selectedIds.has(node.id) || (getGroupId(node) != null && groups.has(getGroupId(node)!))),
  );
}

export function canGroupSelectedNodes(selectedIds: Set<string>, nodes: CanvasNode[]) {
  const members = collectGroupMemberNodes(selectedIds, nodes);
  if (members.length < 2) return false;
  const groupId = getGroupId(members[0]);
  return !groupId || members.some((node) => getGroupId(node) !== groupId);
}

export function canUngroupSelectedNodes(selectedIds: Set<string>, nodes: CanvasNode[]) {
  return nodes.some(
    (node) =>
      selectedIds.has(node.id) && (node.type === "group" || Boolean(getGroupId(node))),
  );
}

/** Creates a dashed group container wrapping the selected nodes. */
export function groupNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  groupId: string = uid("group"),
): { nodes: CanvasNode[]; edges: CanvasEdge[]; groupId: string } | null {
  const members = collectGroupMemberNodes(selectedIds, nodes);
  if (members.length < 2) return null;
  const memberIds = new Set(members.map((node) => node.id));
  const flattenedGroupIds = selectedGroupIds(selectedIds, nodes);
  const rect = getGroupWrapRect(members);
  const group = createGroupNode({ x: rect.x, y: rect.y }, { title: "组" }, groupId);
  group.style = { width: rect.width, height: rect.height };
  group.width = rect.width;
  group.height = rect.height;
  group.selected = true;

  const updated = nodes
    .filter((node) => !flattenedGroupIds.has(node.id))
    .map((node) => {
      const next = memberIds.has(node.id) ? withGroupId(node, groupId) : node;
      return { ...next, selected: false };
    });
  const insertAt = updated.findIndex((node) => memberIds.has(node.id));
  const withGroup =
    insertAt < 0
      ? [...updated, group]
      : [...updated.slice(0, insertAt), group, ...updated.slice(insertAt)];

  const seen = new Set<string>();
  const nextEdges: CanvasEdge[] = [];
  for (const edge of edges) {
    const source = flattenedGroupIds.has(edge.source) ? groupId : edge.source;
    const key = `${source}->${edge.target}`;
    if (flattenedGroupIds.has(edge.source) && seen.has(key)) continue;
    seen.add(key);
    nextEdges.push(source === edge.source ? edge : { ...edge, source });
  }

  return { nodes: withGroup, edges: nextEdges, groupId };
}

/** Removes selected groups and detaches selected members from their groups. */
export function ungroupNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
): { nodes: CanvasNode[]; selection: string[] } {
  const flattenedGroupIds = selectedGroupIds(selectedIds, nodes);
  const nextSelection = new Set<string>();
  let next = nodes.map((node) => {
    if (flattenedGroupIds.has(node.id)) return node;
    const groupId = getGroupId(node);
    if (node.type === "group") return node;
    if (selectedIds.has(node.id) && groupId) {
      nextSelection.add(node.id);
      return withGroupId(node, undefined);
    }
    if (groupId && flattenedGroupIds.has(groupId)) {
      nextSelection.add(node.id);
      return withGroupId(node, undefined);
    }
    return node;
  });
  next = next
    .filter((node) => !flattenedGroupIds.has(node.id))
    .map((node) => {
      if (node.type !== "group") return { ...node, selected: nextSelection.has(node.id) };
      const hasMembers = next.some((item) => item.type !== "group" && getGroupId(item) === node.id);
      return hasMembers ? node : null;
    })
    .filter((node): node is CanvasNode => Boolean(node));

  const selection = [...nextSelection];
  return { nodes: next, selection };
}

export function findGroupDropTarget(movedIds: Set<string>, nodes: CanvasNode[]) {
  if (nodes.some((node) => movedIds.has(node.id) && node.type === "group")) return null;
  const movingNodes = nodes.filter((node) => movedIds.has(node.id) && node.type !== "group");
  if (!movingNodes.length) return null;
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const group = nodes[index];
    if (group.type !== "group" || movedIds.has(group.id)) continue;
    if (movingNodes.some((node) => centerInside(group, node))) return group;
  }
  return null;
}

function snapIntoGroup(movedIds: Set<string>, nodes: CanvasNode[], group: CanvasNode) {
  const movingNodes = nodes.filter((node) => movedIds.has(node.id) && node.type !== "group");
  if (!movingNodes.length) return nodes;
  const pad = GROUP_WRAP_PADDING;
  const bounds = nodeBounds(movingNodes);
  const left = group.position.x + pad;
  const top = group.position.y + pad;
  const right = group.position.x + nodeWidth(group) - pad;
  const bottom = group.position.y + nodeHeight(group) - pad;
  const oversized =
    bounds.right - bounds.left > right - left || bounds.bottom - bounds.top > bottom - top;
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
        right: Math.max(group.position.x + nodeWidth(group), wrap.x + wrap.width),
        bottom: Math.max(group.position.y + nodeHeight(group), wrap.y + wrap.height),
      }
    : null;
  const dx = oversized ? 0 : bounds.left < left ? left - bounds.left : bounds.right > right ? right - bounds.right : 0;
  const dy = oversized ? 0 : bounds.top < top ? top - bounds.top : bounds.bottom > bottom ? bottom - bounds.bottom : 0;
  return nodes.map((node) => {
    if (grown && node.id === group.id) {
      return {
        ...node,
        position: { x: grown.x, y: grown.y },
        style: { ...node.style, width: grown.right - grown.x, height: grown.bottom - grown.y },
      };
    }
    if (!movedIds.has(node.id) || node.type === "group") return node;
    return withGroupId(
      { ...node, position: { x: node.position.x + dx, y: node.position.y + dy } },
      group.id,
    );
  });
}

/** After a drag ends: snap moved nodes into a group, or detach when leaving one. */
export function resolveGroupMembership(movedIds: Set<string>, nodes: CanvasNode[]): CanvasNode[] {
  if (!movedIds.size) return nodes;
  const target = findGroupDropTarget(movedIds, nodes);
  if (target) return snapIntoGroup(movedIds, nodes, target);
  let changed = false;
  const next = nodes.map((node) => {
    if (!movedIds.has(node.id) || node.type === "group") return node;
    const groupId = getGroupId(node);
    if (!groupId) return node;
    const group = nodes.find((item) => item.id === groupId && item.type === "group");
    if (group && centerInside(group, node)) return node;
    changed = true;
    return withGroupId(node, undefined);
  });
  return changed ? next : nodes;
}

/** Removes a group node while keeping its members on the canvas. */
export function removeNodesWithGroupCleanup(
  ids: Set<string>,
  nodes: CanvasNode[],
): { nodes: CanvasNode[]; removedIds: string[] } {
  const next = nodes
    .filter((node) => !ids.has(node.id))
    .map((node) => {
      const groupId = getGroupId(node);
      if (groupId && ids.has(groupId)) return withGroupId(node, undefined);
      return node;
    });
  return { nodes: next, removedIds: [...ids] };
}
