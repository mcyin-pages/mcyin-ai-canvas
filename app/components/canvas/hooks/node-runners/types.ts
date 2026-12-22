import type { CanvasEdge, CanvasNode } from "../../../../lib/types";
import type { UpdateNodeData } from "../../CanvasActionsContext";

export type ToastFn = (
  message: string,
  kind?: "success" | "error" | "info",
) => void;

export type NodeRunSession = {
  runId: number;
  signal: AbortSignal;
  isCurrent: () => boolean;
  finish: () => void;
};

export type NodeRunnerContext = {
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  updateNodeData: UpdateNodeData;
  apiKey: string;
  ensureApiKey: (reason?: string) => boolean;
  toast: ToastFn;
  beginNodeRun: (id: string) => NodeRunSession;
};
