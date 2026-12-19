import { useCallback, useMemo, type Dispatch, type SetStateAction } from "react";
import type {
  CanvasCommandsValue,
  UpdateNodeData,
} from "../CanvasActionsContext";
import type { CanvasToolbarMedia } from "../CanvasToolbarLayers";
import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  VideoNodeData,
} from "../../../lib/types";
import { getIncomingInfo as computeIncomingInfo, type IncomingInfo } from "../../../lib/graph";
import { canGroupSelectedNodes, canUngroupSelectedNodes, nodeBounds, nodeWidth } from "../../../lib/groups";
import type { GraphSnapshot } from "../../../lib/history";
import { canvasGraphViewSignature } from "../../../lib/canvas-commands";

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
  hoveredNodeId: string | null;
  viewportLive: { x: number; y: number; zoom: number };
  infoNodeId: string | null;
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
export function useCanvasEditorView({
  nodes,
  edges,
  nodesRef,
  edgesRef,
  tool,
  spaceHeld,
  ctrlHeld,
  multiSelectMode,
  isNarrowScreen,
  isDragging,
  hoveredNodeId,
  viewportLive,
  infoNodeId,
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
}: EditorViewOptions) {
  const selectedNodes = useMemo(() => nodes.filter((node) => node.selected), [nodes]);
  const selectedIds = useMemo(() => new Set(selectedNodes.map((node) => node.id)), [selectedNodes]);
  const panelNodeId = useMemo(() => {
    // In touch multi-select mode tapping nodes toggles selection only — never
    // pop the configuration drawer mid-selection.
    if (multiSelectMode) return null;
    if (selectedNodes.length !== 1) return null;
    const node = selectedNodes[0];
    return node.type === "text" || node.type === "image" || node.type === "video" ? node.id : null;
  }, [multiSelectMode, selectedNodes]);

  const getIncoming = useCallback(
    (nodeId: string): IncomingInfo => computeIncomingInfo(nodesRef.current, edgesRef.current, nodeId),
    [nodesRef, edgesRef],
  );

  const openNodeInfo = useCallback((id: string) => setInfoNodeId(id), [setInfoNodeId]);
  const openRequestPreview = useCallback((id: string) => setPreviewNodeId(id), [setPreviewNodeId]);

  // Consumers (prompt token validation, panel upstream lists, group counts) only
  // care about graph data/topology, never selection or drag positions. Keeping
  // this snapshot stable avoids invalidating them on every pointer move.
  const graphSignature = canvasGraphViewSignature(nodes, edges);
  const graphValue = useMemo(
    () => ({ nodes, edges }),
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

  const effectiveTool = isNarrowScreen
    ? "pan"
    : multiSelectMode
      ? "pan"
      : spaceHeld || ctrlHeld
        ? tool === "select"
          ? "pan"
          : "select"
        : tool;

  const hoveredNode = hoveredNodeId
    ? nodes.find((node) => node.id === hoveredNodeId) ?? null
    : null;
  const singleSelected = selectedNodes.length === 1 ? selectedNodes[0] : null;
  // Touch screens have no real hover: a tap can leave `hoveredNodeId` stuck, which
  // would pin the hover toolbar on screen after the node is dismissed. On narrow
  // screens only show the toolbar for the single selected node (and never while
  // multi-selecting, where the selection toolbar takes over).
  const toolbarNode =
    isDragging || multiSelectMode
      ? null
      : isNarrowScreen
        ? singleSelected
        : hoveredNode ?? singleSelected;
  const toolbarPosition = toolbarNode
    ? {
        left: viewportLive.x + (toolbarNode.position.x + nodeWidth(toolbarNode) / 2) * viewportLive.zoom,
        top: viewportLive.y + toolbarNode.position.y * viewportLive.zoom - 12,
      }
    : null;
  const toolbarMedia: CanvasToolbarMedia = (() => {
    if (!toolbarNode) return null;
    if (toolbarNode.type === "image") {
      const data = toolbarNode.data as ImageNodeData;
      return data.imageUrl
        ? {
            type: "image" as const,
            url: data.imageUrl,
            title: data.prompt || "图片预览",
            filename: `mcyin-image-${toolbarNode.id}.png`,
          }
        : null;
    }
    if (toolbarNode.type === "video") {
      const data = toolbarNode.data as VideoNodeData;
      return data.videoUrl
        ? {
            type: "video" as const,
            url: data.videoUrl,
            title: data.prompt || "视频预览",
            filename: `mcyin-video-${toolbarNode.id}.mp4`,
          }
        : null;
    }
    return null;
  })();

  const selectionBounds =
    selectedNodes.length >= 2 && !isDragging
      ? (() => {
          const bounds = nodeBounds(selectedNodes);
          return {
            left: viewportLive.x + ((bounds.left + bounds.right) / 2) * viewportLive.zoom,
            top: viewportLive.y + bounds.top * viewportLive.zoom - 14,
          };
        })()
      : null;

  const infoNode = infoNodeId ? nodes.find((node) => node.id === infoNodeId) ?? null : null;
  const canGroup = canGroupSelectedNodes(selectedIds, nodes);
  const canUngroup = canUngroupSelectedNodes(selectedIds, nodes);
  const hasDeletableSelection = selectedNodes.length > 0 || edges.some((edge) => edge.selected);

  return {
    selectedNodes,
    selectedIds,
    panelNodeId,
    commandsValue,
    graphValue,
    effectiveTool,
    singleSelected,
    toolbarNode,
    toolbarPosition,
    toolbarMedia,
    selectionBounds,
    infoNode,
    canGroup,
    canUngroup,
    hasDeletableSelection,
    openNodeInfo,
  };
}