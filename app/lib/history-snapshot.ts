import type { CanvasEdge, CanvasNode, CanvasNodeData } from "./types";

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
  if (source && typeof source === "object") sanitizedDataCache.set(source, sanitized);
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

function dataSignature(data: CanvasNodeData): string {
  const source = data as unknown as object;
  if (source && typeof source === "object") {
    const cached = dataSignatureCache.get(source);
    if (cached !== undefined) return cached;
  }
  const text = JSON.stringify(data) ?? "";
  const signature = hashString(text);
  if (source && typeof source === "object") dataSignatureCache.set(source, signature);
  return signature;
}

export function snapshotGraph(nodes: CanvasNode[], edges: CanvasEdge[]): GraphSnapshot {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { x: node.position.x, y: node.position.y },
      data: sanitizeData(node.data),
      style: node.style ? { ...node.style } : undefined,
      width: node.width,
      height: node.height,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: edge.type,
      data: edge.data ? { ...edge.data } : undefined,
    })),
  };
}

export function cloneSnapshot(snapshot: GraphSnapshot): GraphSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as GraphSnapshot;
}

export function graphKey(snapshot: GraphSnapshot): string {
  const parts: string[] = ["v2"];
  for (const node of snapshot.nodes) {
    parts.push(
      [
        node.id,
        node.type ?? "",
        node.position.x,
        node.position.y,
        node.width ?? "",
        node.height ?? "",
        node.style ? JSON.stringify(node.style) : "",
        dataSignature(node.data),
      ].join("\u0001"),
    );
  }
  parts.push("\u0002");
  for (const edge of snapshot.edges) {
    parts.push(
      [
        edge.id,
        edge.source,
        edge.target,
        edge.sourceHandle ?? "",
        edge.targetHandle ?? "",
        edge.type ?? "",
        edge.data ? JSON.stringify(edge.data) : "",
      ].join("\u0001"),
    );
  }
  return parts.join("\u0002");
}

export type DataOnlyChange = { key: string } | null;

/**
 * Detects edits that only touch one node's data fields (typing into a prompt,
 * toggling a switch) so consecutive keystrokes collapse into one history step.
 */
export function detectDataOnlyChange(previous: GraphSnapshot, next: GraphSnapshot): DataOnlyChange {
  if (previous.nodes.length !== next.nodes.length) return null;
  if (previous.edges.length !== next.edges.length) return null;
  for (let index = 0; index < previous.edges.length; index += 1) {
    const a = previous.edges[index];
    const b = next.edges[index];
    if (a.id !== b.id || a.source !== b.source || a.target !== b.target) return null;
  }
  let changedNodeId: string | null = null;
  for (let index = 0; index < previous.nodes.length; index += 1) {
    const a = previous.nodes[index];
    const b = next.nodes[index];
    if (a.id !== b.id || a.type !== b.type) return null;
    if (a.position.x !== b.position.x || a.position.y !== b.position.y) return null;
    if (JSON.stringify(a.style) !== JSON.stringify(b.style)) return null;
    if (dataSignature(a.data) !== dataSignature(b.data)) {
      if (changedNodeId !== null) return null;
      changedNodeId = a.id;
    }
  }
  return changedNodeId ? { key: `data:${changedNodeId}` } : null;
}