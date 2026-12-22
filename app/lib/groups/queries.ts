import type { CanvasNode } from "../types";
import { getGroupId } from "./geometry";

export function groupMembers(
  groupId: string,
  nodes: CanvasNode[],
): CanvasNode[] {
  return nodes.filter(
    (node) => node.type !== "group" && getGroupId(node) === groupId,
  );
}

export function selectedGroupIds(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
) {
  return new Set(
    nodes
      .filter((node) => selectedIds.has(node.id) && node.type === "group")
      .map((node) => node.id),
  );
}

export function collectGroupMemberNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
) {
  const groups = selectedGroupIds(selectedIds, nodes);
  return nodes.filter(
    (node) =>
      node.type !== "group" &&
      (selectedIds.has(node.id) ||
        (getGroupId(node) != null && groups.has(getGroupId(node)!))),
  );
}

export function canGroupSelectedNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
) {
  if (selectedIds.size < 2) return false;
  const members = collectGroupMemberNodes(selectedIds, nodes);
  if (members.length < 2) return false;
  const groupId = getGroupId(members[0]);
  return !groupId || members.some((node) => getGroupId(node) !== groupId);
}

export function canUngroupSelectedNodes(
  selectedIds: Set<string>,
  nodes: CanvasNode[],
) {
  if (selectedIds.size === 0) return false;
  return nodes.some(
    (node) =>
      selectedIds.has(node.id) &&
      (node.type === "group" || Boolean(getGroupId(node))),
  );
}
