import type { CanvasEdge, CanvasNode } from "./types";
import {
  GROUP_WRAP_PADDING,
  GROUP_WRAP_TOP_PADDING,
  getGroupId,
  nodeHeight,
  nodeWidth,
} from "./groups";

type FlowItem = { id: string; width: number; height: number; order: number };

export type TidyDirection = "horizontal" | "vertical";

/**
 * Layered layout: left-to-right columns on desktop, top-to-bottom rows on phones
 * (a portrait screen has no room for a wide horizontal pipeline).
 */
function layoutFlow(
  items: FlowItem[],
  edges: Array<[string, string]>,
  hGap: number,
  vGap: number,
  direction: TidyDirection = "horizontal",
): Map<string, { x: number; y: number }> {
  const ids = new Set(items.map((item) => item.id));
  const byId = new Map(items.map((item) => [item.id, item]));
  const preds = new Map<string, Set<string>>();
  const succs = new Map<string, Set<string>>();
  for (const item of items) {
    preds.set(item.id, new Set());
    succs.set(item.id, new Set());
  }
  for (const [from, to] of edges) {
    if (!ids.has(from) || !ids.has(to) || from === to) continue;
    succs.get(from)!.add(to);
    preds.get(to)!.add(from);
  }

  const indegree = new Map(items.map((item) => [item.id, preds.get(item.id)!.size]));
  const layer = new Map(items.map((item) => [item.id, 0]));
  const queue = items
    .filter((item) => indegree.get(item.id) === 0)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.id);
  const processed = new Set<string>();

  while (queue.length) {
    const id = queue.shift()!;
    processed.add(id);
    for (const succ of succs.get(id) ?? []) {
      layer.set(succ, Math.max(layer.get(succ) ?? 0, (layer.get(id) ?? 0) + 1));
      const next = (indegree.get(succ) ?? 0) - 1;
      indegree.set(succ, next);
      if (next === 0) queue.push(succ);
    }
  }
  const remaining = items.filter((item) => !processed.has(item.id));
  if (remaining.length) {
    const maxLayer = Math.max(0, ...layer.values());
    for (const item of remaining) layer.set(item.id, maxLayer + 1);
  }

  const byLayer = new Map<number, string[]>();
  for (const item of items) {
    const index = layer.get(item.id) ?? 0;
    const list = byLayer.get(index) ?? [];
    list.push(item.id);
    byLayer.set(index, list);
  }
  const layerKeys = [...byLayer.keys()].sort((a, b) => a - b);
  const positions = new Map<string, { x: number; y: number }>();

  if (direction === "vertical") {
    const rows = layerKeys.map((key) => {
      const layerIds = [...byLayer.get(key)!].sort(
        (a, b) => byId.get(a)!.order - byId.get(b)!.order || a.localeCompare(b),
      );
      let cursorX = 0;
      const placed = layerIds.map((id) => {
        const item = byId.get(id)!;
        const entry = { id, offsetX: cursorX, offsetY: 0 };
        cursorX += item.width + hGap;
        return entry;
      });
      const width = Math.max(0, cursorX - hGap);
      const height = Math.max(0, ...layerIds.map((id) => byId.get(id)!.height));
      return { width, height, placed };
    });
    const maxWidth = Math.max(0, ...rows.map((row) => row.width));
    let cursorY = 0;
    for (const row of rows) {
      const startX = Math.round((maxWidth - row.width) / 2);
      for (const item of row.placed) {
        const itemHeight = byId.get(item.id)!.height;
        positions.set(item.id, {
          x: startX + item.offsetX,
          y: cursorY + Math.round((row.height - itemHeight) / 2),
        });
      }
      cursorY += row.height + vGap;
    }
    return positions;
  }

  const columns: Array<{
    width: number;
    height: number;
    placed: Array<{ id: string; offsetX: number; offsetY: number }>;
  }> = [];
  for (const key of layerKeys) {
    const layerIds = [...byLayer.get(key)!].sort(
      (a, b) => byId.get(a)!.order - byId.get(b)!.order || a.localeCompare(b),
    );
    const width = Math.max(...layerIds.map((id) => byId.get(id)!.width));
    let offsetY = 0;
    const placed = layerIds.map((id) => {
      const item = byId.get(id)!;
      const entry = {
        id,
        offsetX: Math.round((width - item.width) / 2),
        offsetY,
      };
      offsetY += item.height + vGap;
      return entry;
    });
    columns.push({ width, height: Math.max(0, offsetY - vGap), placed });
  }

  const maxHeight = Math.max(0, ...columns.map((column) => column.height));
  let cursorX = 0;
  for (const column of columns) {
    const startY = Math.round((maxHeight - column.height) / 2);
    for (const item of column.placed) {
      positions.set(item.id, { x: cursorX + item.offsetX, y: startY + item.offsetY });
    }
    cursorX += column.width + hGap;
  }
  return positions;
}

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
  const innerGap = direction === "vertical" ? { h: 56, v: 56 } : { h: 90, v: 56 };
  const outerGap = direction === "vertical" ? { h: 56, v: 88 } : { h: 160, v: 90 };
  if (!nodes.length) return nodes;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const groupNodes = nodes.filter((node) => node.type === "group");
  const groupIds = new Set(groupNodes.map((node) => node.id));
  const flowNodes = nodes.filter((node) => node.type !== "group");

  const membersByGroup = new Map<string, CanvasNode[]>();
  for (const group of groupNodes) membersByGroup.set(group.id, []);
  for (const node of flowNodes) {
    const groupId = getGroupId(node);
    if (groupId && groupIds.has(groupId)) membersByGroup.get(groupId)!.push(node);
  }

  const internalEdges = new Map<string, Array<[string, string]>>();
  for (const group of groupNodes) internalEdges.set(group.id, []);
  for (const edge of edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target || source.type === "group" || target.type === "group") continue;
    const sourceGroup = getGroupId(source);
    const targetGroup = getGroupId(target);
    if (sourceGroup && sourceGroup === targetGroup && groupIds.has(sourceGroup)) {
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

  const placements = new Map<string, { x: number; y: number; width?: number; height?: number }>();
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
        placements.set(member.node.id, { x: pos.x + member.x, y: pos.y + member.y });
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
