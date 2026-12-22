import { createContext, useContext } from "react";
import type { XYPosition } from "@xyflow/react";
import type { IncomingInfo } from "../../lib/graph";
import type { UploadedImageInput } from "../../lib/image-data";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeDataPatch,
  LightboxPayload,
  ProjectSettings,
} from "../../lib/types";

export type CreatableNodeKind = "text" | "image" | "video" | "note";

export type UpdateNodeData = (
  id: string,
  patch: CanvasNodeDataPatch | ((data: CanvasNodeData) => CanvasNodeData),
) => void;

/**
 * Stable command surface. Every function here is referentially stable for the
 * lifetime of an editor instance, so consumers never re-render on selection,
 * settings or panel changes just to keep their callbacks fresh.
 */
export interface CanvasCommandsValue {
  updateNodeData: UpdateNodeData;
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
  addUploadedImage: (
    upload: UploadedImageInput,
    position?: XYPosition,
  ) => string;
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
  moveIncomingEdge: (
    targetId: string,
    edgeId: string,
    direction: -1 | 1,
  ) => void;
}

export const CanvasCommandsContext = createContext<CanvasCommandsValue | null>(
  null,
);

export function useCanvasCommands(): CanvasCommandsValue {
  const context = useContext(CanvasCommandsContext);
  if (!context)
    throw new Error(
      "useCanvasCommands must be used inside CanvasCommandsContext",
    );
  return context;
}

/** Reactive appearance settings (background mode, image info, theme). */
export const CanvasSettingsContext =
  createContext<Required<ProjectSettings> | null>(null);

export function useCanvasSettings(): Required<ProjectSettings> {
  const context = useContext(CanvasSettingsContext);
  if (!context)
    throw new Error(
      "useCanvasSettings must be used inside CanvasSettingsContext",
    );
  return context;
}

/** Id of the node whose config panel is open; separate so only shell nodes subscribe. */
export const CanvasPanelContext = createContext<string | null>(null);

export function useCanvasPanelNodeId(): string | null {
  return useContext(CanvasPanelContext);
}

export type CanvasGraphContextValue = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  groupMemberCounts: ReadonlyMap<string, number>;
};

/** Graph snapshot context kept separate so node components only subscribe when needed. */
export const CanvasGraphContext = createContext<CanvasGraphContextValue>({
  nodes: [],
  edges: [],
  groupMemberCounts: new Map(),
});

export function useCanvasGraph(): CanvasGraphContextValue {
  return useContext(CanvasGraphContext);
}
