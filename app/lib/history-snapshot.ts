import type { CanvasEdge, CanvasNode, CanvasNodeData } from "./types";
import { cloneNodeData } from "./node-data-clone";

export type GraphSnapshot = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
};

/** Runtime-only fields that must never create history entries. */
const VOLATILE_KEYS = new Set([
  "status",
  "error",
  "progress",
  "taskId",
  "videoId",
  "startedAt",
  "elapsedMs",
  "submittedMode",
  "submittedAspectRatio",
  "submittedSeconds",
  "usage",
  "naturalWidth",
  "naturalHeight",
]);

const sanitizedDataCache = new WeakMap<object, CanvasNodeData>();
const dataSignatureCache = new WeakMap<object, string>();
const largeFieldSignatureCache = new WeakMap<object, string>();
const largeArraySignatureCache = new WeakMap<object, string>();
const styleSignatureCache = new WeakMap<object, string>();

function sanitizeData(data: CanvasNodeData): CanvasNodeData {
  const source = data as Record<string, unknown>;
  if (source && typeof source === "object") {
    const cached = sanitizedDataCache.get(source);
    if (cached) return cached;
  }
  const copy: Record<string, unknown> = { ...source };
  const status = source.status;
  for (const key of VOLATILE_KEYS) delete copy[key];
  if (status === "success") copy.status = "success";
  const sanitized = copy as CanvasNodeData;
  if (source && typeof source === "object")
    sanitizedDataCache.set(source, sanitized);
  return sanitized;
}

/**
 * Node data can contain multi-megabyte base64 images. Serializing it on every
 * drag frame or keystroke was a major bottleneck, so signatures are computed
 * once per immutable data object and reused while only position/selection changes.
 */
function hashString(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return `${text.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
}

function largeValueSignature(value: unknown): string {
  if (!value || typeof value !== "object")
    return hashString(String(value ?? ""));
  const cached = largeFieldSignatureCache.get(value);
  if (cached !== undefined) return cached;
  const signature = hashString(JSON.stringify(value) ?? "");
  largeFieldSignatureCache.set(value, signature);
  return signature;
}

/**
 * Arrays such as `images` and `texts` hold multi-megabyte inline strings.
 * Cache per slot object and per array reference so editing unrelated fields
 * (prompt, ratio, title) never re-serializes or re-hashes the same pictures.
 */
function largeArraySignature(value: unknown): string {
  if (!Array.isArray(value)) return "";
  const cached = largeArraySignatureCache.get(value);
  if (cached !== undefined) return cached;
  const slotSignatures = value.map((item) => largeValueSignature(item));
  const signature = hashString(slotSignatures.join("\u0001"));
  largeArraySignatureCache.set(value, signature);
  return signature;
}

function dataSignature(data: CanvasNodeData): string {
  const source = data as unknown as object;
  if (source && typeof source === "object") {
    const cached = dataSignatureCache.get(source);
    if (cached !== undefined) return cached;
  }
  let text: string;
  if (data && typeof data === "object") {
    const record = data as unknown as Record<string, unknown>;
    const hasImages = Array.isArray(record.images);
    const hasTexts = Array.isArray(record.texts);
    if (hasImages || hasTexts) {
      const copy: Record<string, unknown> = { ...record };
      if (hasImages) copy.images = largeArraySignature(record.images);
      if (hasTexts) copy.texts = largeArraySignature(record.texts);
      text = JSON.stringify(copy) ?? "";
    } else {
      text = JSON.stringify(data) ?? "";
    }
  } else {
    text = JSON.stringify(data) ?? "";
  }
  const signature = hashString(text);
  if (source && typeof source === "object")
    dataSignatureCache.set(source, signature);
  return signature;
}

function styleSignature(style: CanvasNode["style"] | undefined): string {
  if (style && typeof style === "object") {
    const cached = styleSignatureCache.get(style);
    if (cached !== undefined) return cached;
  }
  const text = style ? JSON.stringify(style) : "";
  if (style && typeof style === "object") styleSignatureCache.set(style, text);
  return text;
}

const snapshotNodeCache = new WeakMap<
  CanvasNode,
  GraphSnapshot["nodes"][number]
>();
const snapshotEdgeCache = new WeakMap<
  CanvasEdge,
  GraphSnapshot["edges"][number]
>();

function snapshotNode(node: CanvasNode): GraphSnapshot["nodes"][number] {
  const cached = snapshotNodeCache.get(node);
  if (cached) return cached;
  const snapshot = {
    id: node.id,
    type: node.type,
    position: { x: node.position.x, y: node.position.y },
    data: sanitizeData(node.data),
    style: node.style ? { ...node.style } : undefined,
    width: node.width,
    height: node.height,
  };
  snapshotNodeCache.set(node, snapshot);
  return snapshot;
}

function snapshotEdge(edge: CanvasEdge): GraphSnapshot["edges"][number] {
  const cached = snapshotEdgeCache.get(edge);
  if (cached) return cached;
  const snapshot = {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type,
    data: edge.data ? { ...edge.data } : undefined,
  };
  snapshotEdgeCache.set(edge, snapshot);
  return snapshot;
}

export function snapshotGraph(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): GraphSnapshot {
  return {
    nodes: nodes.map(snapshotNode),
    edges: edges.map(snapshotEdge),
  };
}

export function cloneSnapshot(snapshot: GraphSnapshot): GraphSnapshot {
  return {
    nodes: snapshot.nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: cloneNodeData(node.data),
      style: node.style ? { ...node.style } : undefined,
    })),
    edges: snapshot.edges.map((edge) => ({
      ...edge,
      data: edge.data ? { ...edge.data } : undefined,
    })),
  };
}

const snapshotNodeKeyCache = new WeakMap<
  GraphSnapshot["nodes"][number],
  string
>();
const snapshotEdgeKeyCache = new WeakMap<
  GraphSnapshot["edges"][number],
  string
>();

function snapshotNodeKey(node: GraphSnapshot["nodes"][number]): string {
  const cached = snapshotNodeKeyCache.get(node);
  if (cached !== undefined) return cached;
  const chunk = [
    node.id,
    node.type ?? "",
    node.position.x,
    node.position.y,
    node.width ?? "",
    node.height ?? "",
    styleSignature(node.style),
    dataSignature(node.data),
  ].join("\u0001");
  snapshotNodeKeyCache.set(node, chunk);
  return chunk;
}

function snapshotEdgeKey(edge: GraphSnapshot["edges"][number]): string {
  const cached = snapshotEdgeKeyCache.get(edge);
  if (cached !== undefined) return cached;
  const chunk = [
    edge.id,
    edge.source,
    edge.target,
    edge.sourceHandle ?? "",
    edge.targetHandle ?? "",
    edge.type ?? "",
    edge.data ? JSON.stringify(edge.data) : "",
  ].join("\u0001");
  snapshotEdgeKeyCache.set(edge, chunk);
  return chunk;
}

export function graphKey(snapshot: GraphSnapshot): string {
  const parts: string[] = ["v2"];
  for (const node of snapshot.nodes) parts.push(snapshotNodeKey(node));
  parts.push("\u0002");
  for (const edge of snapshot.edges) parts.push(snapshotEdgeKey(edge));
  return parts.join("\u0002");
}

export type DataOnlyChange = { key: string } | null;

/**
 * Detects edits that only touch one node's data fields (typing into a prompt,
 * toggling a switch) so consecutive keystrokes collapse into one history step.
 */
export function detectDataOnlyChange(
  previous: GraphSnapshot,
  next: GraphSnapshot,
): DataOnlyChange {
  if (previous.nodes.length !== next.nodes.length) return null;
  if (previous.edges.length !== next.edges.length) return null;
  for (let index = 0; index < previous.edges.length; index += 1) {
    const a = previous.edges[index];
    const b = next.edges[index];
    if (a.id !== b.id || a.source !== b.source || a.target !== b.target)
      return null;
  }
  let changedNodeId: string | null = null;
  for (let index = 0; index < previous.nodes.length; index += 1) {
    const a = previous.nodes[index];
    const b = next.nodes[index];
    if (a.id !== b.id || a.type !== b.type) return null;
    if (a.position.x !== b.position.x || a.position.y !== b.position.y)
      return null;
    if (styleSignature(a.style) !== styleSignature(b.style)) return null;
    if (dataSignature(a.data) !== dataSignature(b.data)) {
      if (changedNodeId !== null) return null;
      changedNodeId = a.id;
    }
  }
  return changedNodeId ? { key: `data:${changedNodeId}` } : null;
}
