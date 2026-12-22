import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasEdge, CanvasNode } from "./types";
import {
  cloneSnapshot,
  detectDataOnlyChange,
  graphKey,
  snapshotGraph,
  type GraphSnapshot,
} from "./history-snapshot";

export type { GraphSnapshot } from "./history-snapshot";

const HISTORY_LIMIT = 50;
const COALESCE_WINDOW_MS = 1200;

export function useCanvasHistory(options: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  ready: boolean;
  applySnapshot: (snapshot: GraphSnapshot) => void;
}) {
  const { nodes, edges, ready, applySnapshot } = options;
  const latestRef = useRef({ nodes, edges });
  latestRef.current = { nodes, edges };

  const baselineRef = useRef<{ snapshot: GraphSnapshot; key: string } | null>(
    null,
  );
  const pastRef = useRef<GraphSnapshot[]>([]);
  const futureRef = useRef<GraphSnapshot[]>([]);
  const suppressRef = useRef(false);
  const coalesceRef = useRef<{ key: string; at: number } | null>(null);
  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });
  const applySnapshotRef = useRef(applySnapshot);
  applySnapshotRef.current = applySnapshot;

  const syncFlags = useCallback(() => {
    const next = {
      canUndo: pastRef.current.length > 0,
      canRedo: futureRef.current.length > 0,
    };
    setFlags((current) =>
      current.canUndo === next.canUndo && current.canRedo === next.canRedo
        ? current
        : next,
    );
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
        pastRef.current = [
          ...pastRef.current.slice(-(HISTORY_LIMIT - 1)),
          baseline.snapshot,
        ];
        futureRef.current = [];
      }
      coalesceRef.current = dataChange
        ? { key: dataChange.key, at: now }
        : null;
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
    const current = snapshotGraph(
      latestRef.current.nodes,
      latestRef.current.edges,
    );
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [
      ...futureRef.current.slice(-(HISTORY_LIMIT - 1)),
      current,
    ];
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
    const current = snapshotGraph(
      latestRef.current.nodes,
      latestRef.current.edges,
    );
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
