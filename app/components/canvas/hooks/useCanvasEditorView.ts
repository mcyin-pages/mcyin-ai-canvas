import type { Dispatch, SetStateAction } from "react";
import type {
  CanvasCommandsValue,
  UpdateNodeData,
} from "../CanvasActionsContext";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { GraphSnapshot } from "../../../lib/history";
import { useCanvasCommandsValue } from "./useCanvasCommandsValue";
import { useCanvasToolbarViewModel } from "./useCanvasToolbarViewModel";

type EditorViewOptions = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  tool: "select" | "pan";
  spaceHeld: boolean;
  ctrlHeld: boolean;
  multiSelectMode: boolean;
  isNarrowScreen: boolean;
  isDragging: boolean;
  infoNodeId: string | null;
  panelNodeId: string | null;
  setInfoNodeId: Dispatch<SetStateAction<string | null>>;
  setPreviewNodeId: Dispatch<SetStateAction<string | null>>;
  updateNodeData: UpdateNodeData;
  deleteNode: CanvasCommandsValue["deleteNode"];
  deleteNodes: CanvasCommandsValue["deleteNodes"];
  clearSelection: CanvasCommandsValue["clearSelection"];
  duplicateNode: CanvasCommandsValue["duplicateNode"];
  deleteEdge: CanvasCommandsValue["deleteEdge"];
  runTextNode: CanvasCommandsValue["runTextNode"];
  runImageNode: CanvasCommandsValue["runImageNode"];
  runVideoNode: CanvasCommandsValue["runVideoNode"];
  cancelNodeRun: CanvasCommandsValue["cancelNodeRun"];
  retryNode: CanvasCommandsValue["retryNode"];
  uploadIntoImageNode: CanvasCommandsValue["uploadIntoImageNode"];
  addNode: CanvasCommandsValue["addNode"];
  addUploadedImage: CanvasCommandsValue["addUploadedImage"];
  openLightbox: CanvasCommandsValue["openLightbox"];
  renameNode: CanvasCommandsValue["renameNode"];
  focusNode: CanvasCommandsValue["focusNode"];
  updateSettings: CanvasCommandsValue["updateSettings"];
  moveIncomingEdge: CanvasCommandsValue["moveIncomingEdge"];
  beginGesture: () => void;
  endGesture: (snapshot?: GraphSnapshot) => void;
};

/**
 * Derives selection/toolbar view models and the stable context values for the
 * canvas editor. Keeps CanvasEditor focused on orchestration and rendering.
 */
export function useCanvasEditorView(options: EditorViewOptions) {
  const { commandsValue, graphValue, openNodeInfo } =
    useCanvasCommandsValue(options);
  const view = useCanvasToolbarViewModel(options);

  return {
    ...view,
    panelNodeId: options.panelNodeId,
    commandsValue,
    graphValue,
    openNodeInfo,
  };
}
