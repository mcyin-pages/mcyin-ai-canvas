import type { OnNodesChange, XYPosition } from "@xyflow/react";
import type { CanvasEdge, CanvasNode, CanvasNodeKind } from "./types";
import {
  NODE_ESTIMATES,
  defaultImageData,
  defaultTextData,
  defaultVideoData,
  createImageNode,
  createNoteNode,
  createTextNode,
  createVideoNode,
} from "./projects";
import { getGroupId, nodeHeight, nodeWidth } from "./groups";

export type CreatableNodeKind = Exclude<CanvasNodeKind, "group">;

export function createCanvasNodeByKind(
  kind: CreatableNodeKind,
  at: XYPosition,
): CanvasNode {
  if (kind === "text") return createTextNode(at, defaultTextData(""));
  if (kind === "image")
    return createImageNode(at, defaultImageData("", { ratio: "16:9" }));
  if (kind === "video") return createVideoNode(at, defaultVideoData());
  return createNoteNode(at, { title: "灵感便签", content: "" });
}

/**
 * Finds a non-overlapping position for a new node around the given canvas
 * center, scanning outward in a fixed spiral. Pure so placement behavior is
 * deterministic and independent of React Flow state.
 */
export function findNonOverlappingPosition(
  kind: CanvasNodeKind,
  center: XYPosition,
  nodes: CanvasNode[],
): XYPosition {
  const size = NODE_ESTIMATES[kind];
  const start = { x: center.x - size.w / 2, y: center.y - size.h / 2 };
  const gap = 40;
  const existing = nodes.map((node) => ({
    x: node.position.x,
    y: node.position.y,
    w: nodeWidth(node),
    h: nodeHeight(node),
  }));
  const overlaps = (x: number, y: number) =>
    existing.some(
      (box) =>
        !(
          x + size.w + gap <= box.x ||
          x >= box.x + box.w + gap ||
          y + size.h + gap <= box.y ||
          y >= box.y + box.h + gap
        ),
    );

  const stepX = size.w + 56;
  const stepY = size.h + 56;
  const offsets: Array<[number, number]> = [
    [0, 0],
    [stepX, 0],
    [-stepX, 0],
    [0, stepY],
    [0, -stepY],
    [stepX, stepY],
    [-stepX, stepY],
    [stepX, -stepY],
    [-stepX, -stepY],
    [stepX * 2, 0],
    [-stepX * 2, 0],
    [0, stepY * 2],
    [0, -stepY * 2],
  ];

  for (const [dx, dy] of offsets) {
    const candidate = { x: start.x + dx, y: start.y + dy };
    if (!overlaps(candidate.x, candidate.y)) return candidate;
  }
  return start;
}

/**
 * Applies React Flow node changes while moving grouped members along with a
 * dragged group node.
 */
export function applyNodeChangesWithGroups(
  current: CanvasNode[],
  changes: Parameters<OnNodesChange<CanvasNode>>[0],
): CanvasNode[] {
  let next = changes.applyTo(current);
  const movedIds = new Set<string>();
  for (const change of changes) {
    if (change.type === "position" && change.position) movedIds.add(change.id);
  }
  for (const change of changes) {
    if (change.type !== "position" || !change.position) continue;
    const original = current.find((node) => node.id === change.id);
    if (!original || original.type !== "group") continue;
    const dx = change.position.x - original.position.x;
    const dy = change.position.y - original.position.y;
    if (!dx && !dy) continue;
    next = next.map((node) => {
      if (node.id === change.id || movedIds.has(node.id)) return node;
      if (getGroupId(node) !== change.id) return node;
      return {
        ...node,
        position: { x: node.position.x + dx, y: node.position.y + dy },
      };
    });
  }
  return next;
}

const objectIds = new WeakMap<object, number>();
let nextObjectId = 1;

function identityOf(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const key = value as object;
  let id = objectIds.get(key);
  if (!id) {
    id = nextObjectId;
    nextObjectId += 1;
    objectIds.set(key, id);
  }
  return id;
}

const nodeSignatureCache = new WeakMap<CanvasNode, string>();
const edgeSignatureCache = new WeakMap<CanvasEdge, string>();

function nodeSignatureChunk(node: CanvasNode): string {
  const cached = nodeSignatureCache.get(node);
  if (cached !== undefined) return cached;
  const chunk = `n:${node.id}:${node.type ?? ""}:${identityOf(node.data)}:${node.hidden ? 1 : 0}`;
  nodeSignatureCache.set(node, chunk);
  return chunk;
}

function edgeSignatureChunk(edge: CanvasEdge): string {
  const cached = edgeSignatureCache.get(edge);
  if (cached !== undefined) return cached;
  const chunk = `e:${edge.id}:${edge.source}:${edge.target}:${edge.sourceHandle ?? ""}:${
    edge.targetHandle ?? ""
  }:${edge.type ?? ""}:${identityOf(edge.data)}`;
  edgeSignatureCache.set(edge, chunk);
  return chunk;
}

/**
 * Change detector for the graph consumed by prompts/panels: node data object
 * identity + topology, ignoring position/selection/measurement churn so the
 * graph context stays stable while dragging or multi-selecting. Per-object
 * chunks are cached so dragging one node does not rebuild the whole graph key.
 */
export function canvasGraphViewSignature(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): string {
  const chunks: string[] = [];
  for (const node of nodes) chunks.push(nodeSignatureChunk(node));
  for (const edge of edges) chunks.push(edgeSignatureChunk(edge));
  return chunks.join("|");
}
