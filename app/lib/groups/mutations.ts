import type { CanvasEdge, CanvasNode } from "../types";
import { createGroupNode } from "../projects";
import { uid } from "../utils";
import { getGroupId, getGroupWrapRect } from "./geometry";
import { validateCanvasGraph } from "../graph/connections";
import { collectGroupMemberNodes, selectedGroupIds } from "./queries";

export function withGroupId(
  node: CanvasNode,
  groupId: string | undefined,
): CanvasNode {
  const data = { ...(node.data as Record<string, unknown>) };
  if (groupId) data.groupId = groupId;
  else delete data.groupId;
  return { ...node, data: data as CanvasNode["data"] };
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
  const group = createGroupNode(
    { x: rect.x, y: rect.y },
    { title: "组" },
    groupId,
  );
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

  if (!validateCanvasGraph(withGroup, nextEdges).ok) return null;
  return { nodes: withGroup, edges: nextEdges, groupId };
}

/** Removes selected groups and detaches selected members from their groups. */
export function ungroupNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
  edges: CanvasEdge[] = [],
): { nodes: CanvasNode[]; edges: CanvasEdge[]; selection: string[] } | null {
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
      if (node.type !== "group")
        return { ...node, selected: nextSelection.has(node.id) };
      const hasMembers = next.some(
        (item) => item.type !== "group" && getGroupId(item) === node.id,
      );
      return hasMembers ? node : null;
    })
    .filter((node): node is CanvasNode => Boolean(node));

  const nextEdges: CanvasEdge[] = [];
  const seenEdges = new Set<string>();
  const remainingIds = nodeIdsAfterUngroup(next);
  for (const edge of edges) {
    if (!flattenedGroupIds.has(edge.source)) {
      if (remainingIds.has(edge.source) && remainingIds.has(edge.target)) {
        const key = `${edge.source}->${edge.target}`;
        if (!seenEdges.has(key)) {
          seenEdges.add(key);
          nextEdges.push(edge);
        }
      }
      continue;
    }
    // A group source is an alias for all current members. Expand it before the
    // group disappears so group -> external edges are not silently discarded.
    const members = nodes.filter(
      (node) => node.type !== "group" && getGroupId(node) === edge.source,
    );
    for (const member of members) {
      if (!remainingIds.has(member.id) || !remainingIds.has(edge.target))
        continue;
      if (member.id === edge.target) continue;
      const key = `${member.id}->${edge.target}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      nextEdges.push({
        ...edge,
        id: `${edge.id}:${member.id}`,
        source: member.id,
      });
    }
  }
  if (!validateCanvasGraph(next, nextEdges).ok) return null;
  const selection = [...nextSelection];
  return { nodes: next, edges: nextEdges, selection };
}

function nodeIdsAfterUngroup(nodes: CanvasNode[]): Set<string> {
  return new Set(nodes.map((node) => node.id));
}
