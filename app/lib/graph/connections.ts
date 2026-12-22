import type { Connection } from "@xyflow/react";
import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  VideoNodeData,
} from "../types";
import { MAX_VIDEO_REF_IMAGES } from "../constants";
import { getPrimaryImageUrl } from "../image-data";
import { isPublicMediaUrl, parseUrlLines } from "../utils";

type GraphIndex = {
  nodeMap: Map<string, CanvasNode>;
  groupMembers: Map<string, CanvasNode[]>;
};

function buildGraphIndex(nodes: CanvasNode[]): GraphIndex {
  const nodeMap = new Map<string, CanvasNode>();
  const groupMembers = new Map<string, CanvasNode[]>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
    if (node.type === "group") continue;
    const groupId = (node.data as { groupId?: string }).groupId;
    if (!groupId) continue;
    const members = groupMembers.get(groupId);
    if (members) {
      members.push(node);
    } else {
      groupMembers.set(groupId, [node]);
    }
  }
  return { nodeMap, groupMembers };
}

function publicImageUrlsFromSource(
  source: CanvasNode,
  index: GraphIndex,
): string[] {
  if (source.type === "image") {
    const url = getPrimaryImageUrl(source.data as ImageNodeData)?.trim();
    return url && isPublicMediaUrl(url) ? [url] : [];
  }
  if (source.type === "group") {
    const urls: string[] = [];
    for (const member of index.groupMembers.get(source.id) ?? []) {
      if (member.type !== "image") continue;
      const url = getPrimaryImageUrl(member.data as ImageNodeData)?.trim();
      if (url && isPublicMediaUrl(url)) urls.push(url);
    }
    return urls;
  }
  return [];
}

/** Counts public reference images that would be sent for a video node, including a pending source. */
function countVideoReferenceImages(
  targetNode: CanvasNode,
  edges: CanvasEdge[],
  index: GraphIndex,
  extraSource: CanvasNode,
): number {
  const urls = new Set<string>();
  for (const edge of edges) {
    if (edge.target !== targetNode.id) continue;
    const source = index.nodeMap.get(edge.source);
    if (!source) continue;
    for (const url of publicImageUrlsFromSource(source, index)) urls.add(url);
  }
  const explicit = parseUrlLines(
    (targetNode.data as Partial<VideoNodeData>).refImageUrlInput ?? "",
  );
  for (const url of explicit) {
    if (isPublicMediaUrl(url)) urls.add(url);
  }
  for (const url of publicImageUrlsFromSource(extraSource, index))
    urls.add(url);
  return urls.size;
}

function isReachable(
  index: GraphIndex,
  edges: CanvasEdge[],
  start: string,
  goals: Set<string>,
): boolean {
  if (goals.has(start)) return true;
  const outgoing = new Map<string, string[]>();
  const add = (from: string, to: string) => {
    const list = outgoing.get(from);
    if (list) {
      list.push(to);
    } else {
      outgoing.set(from, [to]);
    }
  };
  for (const edge of edges) {
    const sourceNode = index.nodeMap.get(edge.source);
    if (sourceNode?.type === "group") {
      // A group source behaves like each member pointing at the target.
      for (const member of index.groupMembers.get(sourceNode.id) ?? [])
        add(member.id, edge.target);
    } else {
      add(edge.source, edge.target);
    }
  }
  const queue = [start];
  const visited = new Set<string>();
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (goals.has(current)) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of outgoing.get(current) ?? []) queue.push(next);
  }
  return false;
}

export function validateConnection(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  connection: Connection,
): { ok: boolean; reason?: string } {
  const { source, target } = connection;
  if (!source || !target) return { ok: false, reason: "连线不完整。" };
  if (source === target) return { ok: false, reason: "不能把节点连接到自身。" };
  const index = buildGraphIndex(nodes);
  const sourceNode = index.nodeMap.get(source);
  const targetNode = index.nodeMap.get(target);
  if (!sourceNode || !targetNode) return { ok: false, reason: "节点不存在。" };
  if (sourceNode.type === "video") {
    return {
      ok: false,
      reason:
        "视频节点不能作为上游输入（Agnes Video 2.5 Flash 不支持参考视频）。",
    };
  }
  if (targetNode.type === "note") {
    return { ok: false, reason: "便签节点只作为灵感输入，不能接收上游连线。" };
  }
  if (targetNode.type === "group") {
    return { ok: false, reason: "组只能作为连线的起点，不能接收上游连线。" };
  }
  if (
    sourceNode.type === "group" &&
    (targetNode.data as { groupId?: string }).groupId === sourceNode.id
  ) {
    return { ok: false, reason: "组不能连接到自己的组内成员。" };
  }
  const sourceGoals =
    sourceNode.type === "group"
      ? new Set(
          (index.groupMembers.get(source) ?? []).map((member) => member.id),
        )
      : new Set([source]);
  if (isReachable(index, edges, target, sourceGoals)) {
    return { ok: false, reason: "不能形成循环连线：目标节点已经是上游来源。" };
  }
  if (targetNode.type === "video") {
    const imageCount = countVideoReferenceImages(
      targetNode,
      edges,
      index,
      sourceNode,
    );
    if (imageCount > MAX_VIDEO_REF_IMAGES) {
      return {
        ok: false,
        reason: `参考生成最多 ${MAX_VIDEO_REF_IMAGES} 张参考图片（Agnes Video 2.5 Flash 限制），当前连接会超过上限。`,
      };
    }
  }
  // Normalise missing handle ids to the single default port pair.
  const duplicate = edges.some(
    (edge) =>
      edge.source === source &&
      edge.target === target &&
      (edge.sourceHandle ?? "out") === (connection.sourceHandle ?? "out") &&
      (edge.targetHandle ?? "in") === (connection.targetHandle ?? "in"),
  );
  if (duplicate) return { ok: false, reason: "这两个节点已经连接。" };
  return { ok: true };
}

/** Deterministically drops invalid edges after clipboard/subgraph composition. */
export function sanitizeCanvasEdges(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): { edges: CanvasEdge[]; rejected: number } {
  const accepted: CanvasEdge[] = [];
  let rejected = 0;
  for (const edge of edges) {
    const verdict = validateConnection(nodes, accepted, {
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    });
    if (verdict.ok) accepted.push(edge);
    else rejected += 1;
  }
  return { edges: accepted, rejected };
}

/** Revalidates every edge after membership/group structure changes. */
export function validateCanvasGraph(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): { ok: boolean; reason?: string } {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const groupIds = new Set(
    nodes.filter((node) => node.type === "group").map((node) => node.id),
  );
  for (const node of nodes) {
    if (node.type === "group") continue;
    const groupId = (node.data as { groupId?: string }).groupId;
    if (groupId && !groupIds.has(groupId))
      return { ok: false, reason: "节点引用了不存在的分组。" };
  }
  const accepted: CanvasEdge[] = [];
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      return { ok: false, reason: "连线引用了不存在的节点。" };
    }
    const verdict = validateConnection(nodes, accepted, {
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    });
    if (!verdict.ok) return verdict;
    accepted.push(edge);
  }
  return { ok: true };
}
