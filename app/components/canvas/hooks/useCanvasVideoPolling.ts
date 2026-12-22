import { useEffect, useRef } from "react";
import type { CanvasNode, VideoNodeData } from "../../../lib/types";
import type { UpdateNodeData } from "../CanvasActionsContext";
import type { ToastFn } from "./node-runners/types";
import {
  CanvasVideoPoller,
  type PollerContext,
  type VideoPollInput,
} from "./canvas-video-poller";

function collectVideoPollInputs(nodes: CanvasNode[]): VideoPollInput[] {
  const list: VideoPollInput[] = [];
  for (const node of nodes) {
    if (node.type !== "video") continue;
    const video = node.data as VideoNodeData;
    if (video.status !== "queued" && video.status !== "in_progress") continue;
    const videoId = video.videoId?.trim();
    if (!videoId) continue;
    list.push({ nodeId: node.id, videoId, startedAt: video.startedAt });
  }
  return list;
}

function videoTaskSignature(tasks: VideoPollInput[]): string {
  return tasks
    .map((task) => `${task.nodeId}:${task.videoId}:${task.startedAt ?? 0}`)
    .join("|");
}

/**
 * Owns video task polling for the whole canvas instead of a visible node
 * component, so panning a busy node offscreen (React Flow unmounts it) or
 * hiding the tab never stops progress tracking. Requests are capped at two at
 * a time and slow down while the document is hidden.
 *
 * While the user drags nodes, syncing is skipped because node positions change
 * every frame without changing pending video tasks; the latest nodes are
 * reconciled once the drag ends.
 */
export function useCanvasVideoPolling({
  nodes,
  apiKey,
  updateNodeData,
  toast,
  isDragging = false,
}: {
  nodes: CanvasNode[];
  apiKey: string;
  updateNodeData: UpdateNodeData;
  toast: ToastFn;
  isDragging?: boolean;
}): void {
  const contextRef = useRef<PollerContext>({ apiKey, updateNodeData, toast });
  contextRef.current = { apiKey, updateNodeData, toast };
  const pollerRef = useRef<CanvasVideoPoller | null>(null);
  const lastSignatureRef = useRef("");

  const syncFromNodes = (
    candidateNodes: CanvasNode[],
    poller: CanvasVideoPoller | null,
  ) => {
    if (!poller) return;
    const tasks = collectVideoPollInputs(candidateNodes);
    const signature = videoTaskSignature(tasks);
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    poller.sync(tasks);
  };

  useEffect(() => {
    const poller = new CanvasVideoPoller(contextRef.current);
    pollerRef.current = poller;
    lastSignatureRef.current = "";
    poller.start();
    const handleVisibility = () => poller.handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      poller.dispose();
      if (pollerRef.current === poller) pollerRef.current = null;
      lastSignatureRef.current = "";
    };
  }, []);

  useEffect(() => {
    pollerRef.current?.setContext(contextRef.current);
  }, [apiKey, updateNodeData, toast]);

  useEffect(() => {
    if (isDragging) return;
    syncFromNodes(nodes, pollerRef.current);
    // syncFromNodes only reads refs and the poller instance; nodes/isDragging drive it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, isDragging]);
}
