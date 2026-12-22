import type { CanvasEdge, CanvasNode, CanvasNodeKind } from "./types";
import { cloneNodeData } from "./node-data-clone";
import { cloneDataForDuplicate } from "./graph";
import { getGroupId, groupMembers } from "./groups";
import { uid } from "./utils";

export type CanvasClipboardFragment = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
};

function cloneNode(node: CanvasNode): CanvasNode {
  return {
    ...node,
    position: { ...node.position },
    data: cloneNodeData(node.data),
    style: node.style ? { ...node.style } : undefined,
  };
}

function cloneEdge(edge: CanvasEdge): CanvasEdge {
  return {
    ...edge,
    data: edge.data ? { ...edge.data } : undefined,
  };
}

function appendCopySuffix(node: CanvasNode): string | undefined {
  const data = node.data as Record<string, unknown>;
  const current =
    typeof data.title === "string" && data.title.trim()
      ? data.title
      : node.type === "note"
        ? "灵感便签"
        : undefined;
  if (!current) return undefined;
  return current.endsWith(" 副本") ? current : `${current} 副本`;
}

/** Copies selected nodes with internal edges; selecting a group includes its members. */
export function buildCopyFragment(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  selectedIds: Set<string>,
): CanvasClipboardFragment | null {
  const ids = new Set(selectedIds);
  for (const node of nodes) {
    if (node.type === "group" && ids.has(node.id)) {
      for (const member of groupMembers(node.id, nodes)) ids.add(member.id);
    }
  }
  const copiedNodes = nodes.filter((node) => ids.has(node.id)).map(cloneNode);
  if (!copiedNodes.length) return null;
  const copiedEdges = edges
    .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
    .map(cloneEdge);
  return { nodes: copiedNodes, edges: copiedEdges };
}

/** Pastes a copied fragment with fresh ids, remapped groups and connections. */
export function pasteFragment(
  fragment: CanvasClipboardFragment,
  offset: { x: number; y: number },
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const idMap = new Map<string, string>();
  for (const node of fragment.nodes) {
    idMap.set(node.id, uid(node.type ?? "node"));
  }
  const nodes = fragment.nodes.map((node) => {
    const kind = (node.type ?? "note") as CanvasNodeKind;
    const data = cloneDataForDuplicate(kind, node.data) as Record<
      string,
      unknown
    >;
    const groupId = getGroupId(node);
    if (groupId) {
      const mapped = idMap.get(groupId);
      if (mapped) data.groupId = mapped;
      else delete data.groupId;
    }
    return {
      id: idMap.get(node.id)!,
      type: node.type,
      position: {
        x: node.position.x + offset.x,
        y: node.position.y + offset.y,
      },
      data: data as CanvasNode["data"],
      style: node.style ? { ...node.style } : undefined,
      width: node.width,
      height: node.height,
      selected: true,
    } satisfies CanvasNode;
  });
  const edges = fragment.edges.map((edge) => ({
    ...cloneEdge(edge),
    id: uid("edge"),
    source: idMap.get(edge.source) ?? edge.source,
    target: idMap.get(edge.target) ?? edge.target,
    selected: false,
  }));
  return { nodes, edges };
}

/**
 * Duplicates one node (or a whole group) with fresh ids. A single node also
 * carries copies of its incoming connections so it can reuse upstream inputs.
 */
export function buildDuplicatePayload(
  sourceId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  offset = { x: 36, y: 36 },
): { nodes: CanvasNode[]; edges: CanvasEdge[] } | null {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const source = nodeMap.get(sourceId);
  if (!source) return null;
  const ids = new Set<string>([sourceId]);
  if (source.type === "group") {
    for (const member of groupMembers(sourceId, nodes)) ids.add(member.id);
  }
  const idMap = new Map<string, string>();
  for (const id of ids) {
    const node = nodeMap.get(id);
    if (!node) continue;
    idMap.set(id, uid(node.type ?? "node"));
  }
  const clones = nodes
    .filter((node) => ids.has(node.id))
    .map((node) => {
      const kind = (node.type ?? "note") as CanvasNodeKind;
      const data = cloneDataForDuplicate(kind, node.data) as Record<
        string,
        unknown
      >;
      const groupId = getGroupId(node);
      if (groupId) {
        const mapped = idMap.get(groupId);
        if (mapped) data.groupId = mapped;
        else delete data.groupId;
      }
      const copyTitle = appendCopySuffix(node);
      if (copyTitle) data.title = copyTitle;
      return {
        id: idMap.get(node.id)!,
        type: node.type,
        position: {
          x: node.position.x + offset.x,
          y: node.position.y + offset.y,
        },
        data: data as CanvasNode["data"],
        style: node.style ? { ...node.style } : undefined,
        width: node.width,
        height: node.height,
        selected: true,
      } satisfies CanvasNode;
    });

  const nextEdges: CanvasEdge[] = [];
  const seen = new Set<string>();
  for (const edge of edges) {
    const internal = ids.has(edge.source) && ids.has(edge.target);
    const incoming =
      source.type !== "group" &&
      edge.target === sourceId &&
      !ids.has(edge.source);
    if (!internal && !incoming) continue;
    const nextSource = internal ? idMap.get(edge.source)! : edge.source;
    const nextTarget = internal
      ? idMap.get(edge.target)!
      : idMap.get(sourceId)!;
    const key = `${nextSource}->${nextTarget}`;
    if (seen.has(key)) continue;
    seen.add(key);
    nextEdges.push({
      ...cloneEdge(edge),
      id: uid("edge"),
      source: nextSource,
      target: nextTarget,
      selected: false,
    });
  }

  return { nodes: clones, edges: nextEdges };
}
