import { createContext, useContext } from "react";
import type { XYPosition } from "@xyflow/react";
import type { IncomingInfo } from "../../lib/graph";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  LightboxPayload,
  ProjectSettings,
} from "../../lib/types";

export type CreatableNodeKind = "text" | "image" | "video" | "note";

export interface CanvasActionsValue {
  settings: Required<ProjectSettings>;
  /** Node whose configuration panel is currently open below the node. */
  panelNodeId: string | null;
  updateNodeData: (
    id: string,
    patch: Record<string, unknown> | ((data: CanvasNodeData) => CanvasNodeData),
  ) => void;
  deleteNode: (id: string) => void;
  deleteNodes: (ids: string[]) => void;
  /** Clears node/edge selection (also closes the node config panel / mobile sheet). */
  clearSelection: () => void;
  duplicateNode: (id: string) => void;
  deleteEdge: (id: string) => void;
  runTextNode: (id: string) => Promise<void>;
  runImageNode: (id: string) => Promise<void>;
  runVideoNode: (id: string) => Promise<void>;
  cancelNodeRun: (id: string) => void;
  retryNode: (id: string) => Promise<void>;
  uploadIntoImageNode: (id: string) => Promise<void>;
  addNode: (kind: CreatableNodeKind, position?: XYPosition) => string | null;
  addUploadedImage: (url: string, position?: XYPosition) => string;
  openLightbox: (payload: LightboxPayload) => void;
  getIncomingInfo: (nodeId: string) => IncomingInfo;
  renameNode: (id: string, title: string) => void;
  focusNode: (id: string) => void;
  openNodeInfo: (id: string) => void;
  openRequestPreview: (id: string) => void;
  beginHistoryGesture: () => void;
  endHistoryGesture: () => void;
  updateSettings: (patch: Partial<ProjectSettings>) => void;
  /** Reorders incoming edges of a node so upstream content order changes. */
  moveIncomingEdge: (targetId: string, edgeId: string, direction: -1 | 1) => void;
}

export const CanvasActionsContext = createContext<CanvasActionsValue | null>(null);

export function useCanvasActions(): CanvasActionsValue {
  const context = useContext(CanvasActionsContext);
  if (!context) throw new Error("useCanvasActions must be used inside CanvasActionsContext");
  return context;
}

/** Graph snapshot context kept separate so node components only subscribe when needed. */
export const CanvasGraphContext = createContext<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>({
  nodes: [],
  edges: [],
});

export function useCanvasGraph(): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  return useContext(CanvasGraphContext);
}
