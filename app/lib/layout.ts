import type { CanvasEdge, CanvasNode } from "./types";
import {
  GROUP_WRAP_PADDING,
  GROUP_WRAP_TOP_PADDING,
  getGroupId,
  nodeHeight,
  nodeWidth,
} from "./groups";
import { layoutFlow, type TidyDirection } from "./layout/layered-flow";

export type { TidyDirection } from "./layout/layered-flow";

type LayoutUnit = {
  id: string;
  width: number;
  height: number;
  order: number;
  group?: CanvasNode;
  members: Array<{ node: CanvasNode; x: number; y: number }>;
};

/** Arranges nodes in flow order (left-to-right on desktop, top-to-bottom on phones); groups wrap their members. */
export function tidyCanvasLayout(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  options: { direction?: TidyDirection } = {},
): CanvasNode[] {
  const direction = options.direction ?? "horizontal";
  const innerGap =
    direction === "vertical" ? { h: 56, v: 56 } : { h: 90, v: 56 };
  const outerGap =
    direction === "vertical" ? { h: 56, v: 88 } : { h: 160, v: 90 };
  if (!nodes.length) return nodes;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const groupNodes = nodes.filter((node) => node.type === "group");
  const groupIds = new Set(groupNodes.map((node) => node.id));
  const flowNodes = nodes.filter((node) => node.type !== "group");

  const membersByGroup = new Map<string, CanvasNode[]>();
  for (const group of groupNodes) membersByGroup.set(group.id, []);
  for (const node of flowNodes) {
    const groupId = getGroupId(node);
    if (groupId && groupIds.has(groupId))
      membersByGroup.get(groupId)!.push(node);
  }

  const internalEdges = new Map<string, Array<[string, string]>>();
  for (const group of groupNodes) internalEdges.set(group.id, []);
  for (const edge of edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (
      !source ||
      !target ||
      source.type === "group" ||
      target.type === "group"
    )
      continue;
    const sourceGroup = getGroupId(source);
    const targetGroup = getGroupId(target);
    if (
      sourceGroup &&
      sourceGroup === targetGroup &&
      groupIds.has(sourceGroup)
    ) {
      internalEdges.get(sourceGroup)!.push([source.id, target.id]);
    }
  }

  const units: LayoutUnit[] = [];

  for (const group of groupNodes) {
    const members = membersByGroup.get(group.id) ?? [];
    if (!members.length) {
      units.push({
        id: group.id,
        width: nodeWidth(group),
        height: nodeHeight(group),
        order: group.position.y,
        group,
        members: [],
      });
      continue;
    }
    const inner = layoutFlow(
      members.map((member) => ({
        id: member.id,
        width: nodeWidth(member),
        height: nodeHeight(member),
        order: member.position.y,
      })),
      internalEdges.get(group.id) ?? [],
      innerGap.h,
      innerGap.v,
      direction,
    );
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const member of members) {
      const pos = inner.get(member.id) ?? { x: 0, y: 0 };
      left = Math.min(left, pos.x);
      top = Math.min(top, pos.y);
      right = Math.max(right, pos.x + nodeWidth(member));
      bottom = Math.max(bottom, pos.y + nodeHeight(member));
    }
    const groupLocalX = left - GROUP_WRAP_PADDING;
    const groupLocalY = top - GROUP_WRAP_TOP_PADDING;
    const width = right - left + GROUP_WRAP_PADDING * 2;
    const height = bottom - top + GROUP_WRAP_TOP_PADDING + GROUP_WRAP_PADDING;
    units.push({
      id: group.id,
      width,
      height,
      order: Math.min(...members.map((member) => member.position.y)),
      group,
      members: members.map((member) => {
        const pos = inner.get(member.id) ?? { x: 0, y: 0 };
        return { node: member, x: pos.x - groupLocalX, y: pos.y - groupLocalY };
      }),
    });
  }

  for (const node of flowNodes) {
    const groupId = getGroupId(node);
    if (groupId && groupIds.has(groupId)) continue;
    units.push({
      id: node.id,
      width: nodeWidth(node),
      height: nodeHeight(node),
      order: node.position.y,
      members: [],
    });
  }

  const unitOf = (node: CanvasNode): string => {
    const groupId = getGroupId(node);
    return groupId && groupIds.has(groupId) ? groupId : node.id;
  };

  const unitEdges: Array<[string, string]> = [];
  for (const edge of edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target || target.type === "group") continue;
    const from = source.type === "group" ? source.id : unitOf(source);
    const to = unitOf(target);
    if (from !== to) unitEdges.push([from, to]);
  }

  const unitLayout = layoutFlow(
    units.map((unit) => ({
      id: unit.id,
      width: unit.width,
      height: unit.height,
      order: unit.order,
    })),
    unitEdges,
    outerGap.h,
    outerGap.v,
    direction,
  );

  const placements = new Map<
    string,
    { x: number; y: number; width?: number; height?: number }
  >();
  for (const unit of units) {
    const pos = unitLayout.get(unit.id) ?? { x: 0, y: 0 };
    if (unit.group) {
      placements.set(unit.group.id, {
        x: pos.x,
        y: pos.y,
        width: unit.width,
        height: unit.height,
      });
      for (const member of unit.members) {
        placements.set(member.node.id, {
          x: pos.x + member.x,
          y: pos.y + member.y,
        });
      }
    } else {
      placements.set(unit.id, { x: pos.x, y: pos.y });
    }
  }

  return nodes.map((node) => {
    const pos = placements.get(node.id);
    if (!pos) return node;
    if (node.type === "group") {
      const width = pos.width ?? nodeWidth(node);
      const height = pos.height ?? nodeHeight(node);
      return {
        ...node,
        position: { x: pos.x, y: pos.y },
        style: { ...node.style, width, height },
        width,
        height,
      };
    }
    return { ...node, position: { x: pos.x, y: pos.y } };
  });
}
