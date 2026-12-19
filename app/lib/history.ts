import { useCallback, useEffect, useRef, useState } from "react";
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

const HISTORY_LIMIT = 50;
const COALESCE_WINDOW_MS = 1200;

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

type DataOnlyChange = { key: string } | null;

/**
 * Detects edits that only touch one node's data fields (typing into a prompt,
 * toggling a switch) so consecutive keystrokes collapse into one history step.
 */
function detectDataOnlyChange(previous: GraphSnapshot, next: GraphSnapshot): DataOnlyChange {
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

export function useCanvasHistory(options: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  ready: boolean;
  applySnapshot: (snapshot: GraphSnapshot) => void;
}) {
  const { nodes, edges, ready, applySnapshot } = options;
  const latestRef = useRef({ nodes, edges });
  latestRef.current = { nodes, edges };

  const baselineRef = useRef<{ snapshot: GraphSnapshot; key: string } | null>(null);
  const pastRef = useRef<GraphSnapshot[]>([]);
  const futureRef = useRef<GraphSnapshot[]>([]);
  const suppressRef = useRef(false);
  const coalesceRef = useRef<{ key: string; at: number } | null>(null);
  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });
  const applySnapshotRef = useRef(applySnapshot);
  applySnapshotRef.current = applySnapshot;

  const syncFlags = useCallback(() => {
    const next = { canUndo: pastRef.current.length > 0, canRedo: futureRef.current.length > 0 };
    setFlags((current) => (current.canUndo === next.canUndo && current.canRedo === next.canRedo ? current : next));
  }, []);

  const resetHistory = useCallback(
    (nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => {
      const snapshot = snapshotGraph(nextNodes, nextEdges);
      baselineRef.current = { snapshot, key: graphKey(snapshot) };
      pastRef.current = [];
      futureRef.current = [];
      coalesceRef.current = null;
      suppressRef.current = false;
      syncFlags();
    },
    [syncFlags],
  );

  const commitSnapshot = useCallback(
    (snapshot: GraphSnapshot, key: string) => {
      const baseline = baselineRef.current;
      if (!baseline) {
        baselineRef.current = { snapshot, key };
        return;
      }
      if (baseline.key === key) return;

      const now = Date.now();
      const dataChange = detectDataOnlyChange(baseline.snapshot, snapshot);
      const coalescing =
        dataChange !== null &&
        coalesceRef.current !== null &&
        coalesceRef.current.key === dataChange.key &&
        now - coalesceRef.current.at < COALESCE_WINDOW_MS;

      if (!coalescing) {
        pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), baseline.snapshot];
        futureRef.current = [];
      }
      coalesceRef.current = dataChange ? { key: dataChange.key, at: now } : null;
      baselineRef.current = { snapshot, key };
      syncFlags();
    },
    [syncFlags],
  );

  useEffect(() => {
    if (!ready) return;
    if (suppressRef.current) return;
    const snapshot = snapshotGraph(nodes, edges);
    const key = graphKey(snapshot);
    if (!baselineRef.current) {
      baselineRef.current = { snapshot, key };
      return;
    }
    commitSnapshot(snapshot, key);
  }, [nodes, edges, ready, commitSnapshot]);

  const beginGesture = useCallback(() => {
    suppressRef.current = true;
  }, []);

  const endGesture = useCallback(
    (next?: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
      suppressRef.current = false;
      const currentNodes = next?.nodes ?? latestRef.current.nodes;
      const currentEdges = next?.edges ?? latestRef.current.edges;
      const snapshot = snapshotGraph(currentNodes, currentEdges);
      const key = graphKey(snapshot);
      commitSnapshot(snapshot, key);
    },
    [commitSnapshot],
  );

  const undo = useCallback(() => {
    const target = pastRef.current[pastRef.current.length - 1];
    if (!target) return;
    const current = snapshotGraph(latestRef.current.nodes, latestRef.current.edges);
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current.slice(-(HISTORY_LIMIT - 1)), current];
    const restored = cloneSnapshot(target);
    const key = graphKey(restored);
    baselineRef.current = { snapshot: restored, key };
    coalesceRef.current = null;
    suppressRef.current = false;
    applySnapshotRef.current(restored);
    syncFlags();
  }, [syncFlags]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    if (!target) return;
    const current = snapshotGraph(latestRef.current.nodes, latestRef.current.edges);
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), current];
    const restored = cloneSnapshot(target);
    const key = graphKey(restored);
    baselineRef.current = { snapshot: restored, key };
    coalesceRef.current = null;
    suppressRef.current = false;
    applySnapshotRef.current(restored);
    syncFlags();
  }, [syncFlags]);

  return {
    canUndo: flags.canUndo,
    canRedo: flags.canRedo,
    undo,
    redo,
    resetHistory,
    beginGesture,
    endGesture,
  };
}
