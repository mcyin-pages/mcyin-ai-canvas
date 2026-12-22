import {
  useCallback,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import type {
  CanvasCommandsValue,
  UpdateNodeData,
} from "../CanvasActionsContext";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import {
  getIncomingInfo as computeIncomingInfo,
  type IncomingInfo,
} from "../../../lib/graph";
import type { GraphSnapshot } from "../../../lib/history";
import { canvasGraphViewSignature } from "../../../lib/canvas-commands";

type CommandsValueOptions = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  isDragging: boolean;
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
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

/** Builds the stable graph and command context values consumed by canvas nodes and panels. */
export function useCanvasCommandsValue({
  nodes,
  edges,
  isDragging,
  nodesRef,
  edgesRef,
  setInfoNodeId,
  setPreviewNodeId,
  updateNodeData,
  deleteNode,
  deleteNodes,
  clearSelection,
  duplicateNode,
  deleteEdge,
  runTextNode,
  runImageNode,
  runVideoNode,
  cancelNodeRun,
  retryNode,
  uploadIntoImageNode,
  addNode,
  addUploadedImage,
  openLightbox,
  renameNode,
  focusNode,
  updateSettings,
  moveIncomingEdge,
  beginGesture,
  endGesture,
}: CommandsValueOptions) {
  const incomingCacheRef = useRef<{
    nodes: CanvasNode[];
    edges: CanvasEdge[];
    values: Map<string, IncomingInfo>;
  } | null>(null);
  const getIncoming = useCallback(
    (nodeId: string): IncomingInfo => {
      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      let cache = incomingCacheRef.current;
      if (!cache || cache.nodes !== nodes || cache.edges !== edges) {
        cache = { nodes, edges, values: new Map() };
        incomingCacheRef.current = cache;
      }
      const cached = cache.values.get(nodeId);
      if (cached) return cached;
      const computed = computeIncomingInfo(nodes, edges, nodeId);
      cache.values.set(nodeId, computed);
      return computed;
    },
    [nodesRef, edgesRef],
  );

  const openNodeInfo = useCallback(
    (id: string) => setInfoNodeId(id),
    [setInfoNodeId],
  );
  const openRequestPreview = useCallback(
    (id: string) => setPreviewNodeId(id),
    [setPreviewNodeId],
  );

  // Consumers (prompt token validation, panel upstream lists, group counts) only
  // care about graph data/topology, never selection or drag positions. Keeping
  // this snapshot stable avoids invalidating them on every pointer move. During
  // a drag only positions change, so reuse the last signature instead of
  // rebuilding the graph key on every pointer-move render.
  const graphSignatureRef = useRef("");
  if (!isDragging) {
    graphSignatureRef.current = canvasGraphViewSignature(nodes, edges);
  }
  const graphSignature = graphSignatureRef.current;
  const graphValue = useMemo(
    () => {
      const groupMemberCounts = new Map<string, number>();
      for (const node of nodes) {
        if (node.type === "group") continue;
        const groupId = (node.data as { groupId?: string }).groupId;
        if (groupId)
          groupMemberCounts.set(
            groupId,
            (groupMemberCounts.get(groupId) ?? 0) + 1,
          );
      }
      return { nodes, edges, groupMemberCounts };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed by content signature
    [graphSignature],
  );

  const commandsValue = useMemo<CanvasCommandsValue>(
    () => ({
      updateNodeData,
      deleteNode,
      deleteNodes,
      clearSelection,
      duplicateNode,
      deleteEdge,
      runTextNode,
      runImageNode,
      runVideoNode,
      cancelNodeRun,
      retryNode,
      uploadIntoImageNode,
      addNode,
      addUploadedImage,
      openLightbox,
      getIncomingInfo: getIncoming,
      renameNode,
      focusNode,
      openNodeInfo,
      openRequestPreview,
      beginHistoryGesture: beginGesture,
      endHistoryGesture: endGesture,
      updateSettings,
      moveIncomingEdge,
    }),
    [
      updateNodeData,
      deleteNode,
      deleteNodes,
      clearSelection,
      duplicateNode,
      deleteEdge,
      runTextNode,
      runImageNode,
      runVideoNode,
      cancelNodeRun,
      retryNode,
      uploadIntoImageNode,
      addNode,
      addUploadedImage,
      openLightbox,
      getIncoming,
      renameNode,
      focusNode,
      openNodeInfo,
      openRequestPreview,
      beginGesture,
      endGesture,
      updateSettings,
      moveIncomingEdge,
    ],
  );

  return { commandsValue, graphValue, openNodeInfo };
}
