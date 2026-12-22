import {
  memo,
  useCallback,
  useMemo,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  type Connection,
  type Edge,
  type OnConnect,
  type OnConnectEnd,
  type OnConnectStart,
  type OnEdgesChange,
  type OnNodesChange,
  type ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasTheme,
  ProjectSettings,
} from "../../lib/types";
import { NoteNode } from "./nodes/NoteNode";
import { TextNode } from "./nodes/TextNode";
import { ImageNode } from "./nodes/ImageNode";
import { VideoNode } from "./nodes/VideoNode";
import { GroupNode } from "./nodes/GroupNode";
import { DisconnectableEdge } from "./edges/DisconnectableEdge";

const nodeTypes = {
  note: NoteNode,
  text: TextNode,
  image: ImageNode,
  video: VideoNode,
  group: GroupNode,
};

const edgeTypes = {
  disconnectable: DisconnectableEdge,
};

const FALLBACK_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 0.9 };
const MULTI_SELECTION_KEYS = ["Meta", "Control", "Shift"];
const SECONDARY_PAN_DRAG = [1];
const PRO_OPTIONS = { hideAttribution: false };
const MINIMAP_STYLE = { width: 188, height: 124 };

function minimapNodeColor(node: CanvasNode): string {
  return node.type === "image"
    ? "#DA8353"
    : node.type === "video"
      ? "#EEA43B"
      : node.type === "text"
        ? "#8FB3CD"
        : node.type === "group"
          ? "#94a3b8"
          : "#FAD551";
}

type PaddingValue = `${number}px` | `${number}%`;
type FitPadding = {
  top: PaddingValue;
  right: PaddingValue;
  bottom: PaddingValue;
  left: PaddingValue;
};

export type CanvasFlowSurfaceProps = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  settings: ProjectSettings;
  theme: CanvasTheme;
  effectiveTool: "select" | "pan";
  multiSelectMode: boolean;
  defaultViewport: Viewport | undefined;
  fitView: boolean;
  fitPadding: FitPadding;
  showMiniMap: boolean;
  onNodesChange: OnNodesChange<CanvasNode>;
  onEdgesChange: OnEdgesChange<CanvasEdge>;
  onConnect: OnConnect;
  onReconnect: (oldEdge: CanvasEdge, connection: Connection) => void;
  isValidConnection: (connection: Edge | Connection) => boolean;
  onConnectStart: OnConnectStart;
  onConnectEnd: OnConnectEnd;
  onNodeDragStart: (event: MouseEvent | TouchEvent, node: CanvasNode) => void;
  onNodeDragStop: () => void;
  onViewportChange: (viewport: Viewport) => void;
  onInit: (instance: ReactFlowInstance<CanvasNode, CanvasEdge>) => void;
  onNodeMouseEnter: (nodeId: string) => void;
  onNodeMouseLeave: (nodeId: string) => void;
  onNodeContextMenu: (event: ReactMouseEvent, node: CanvasNode) => void;
  onEdgeContextMenu: (event: ReactMouseEvent, edge: CanvasEdge) => void;
  onSelectionContextMenu: (
    event: ReactMouseEvent,
    selected: CanvasNode[],
  ) => void;
  onEdgeDelete: (edge: CanvasEdge) => void;
  onPaneContextMenu: (event: ReactMouseEvent | MouseEvent) => void;
};

/** The React Flow canvas itself: themed background, minimap and graph rendering. */
function CanvasFlowSurfaceImpl({
  nodes,
  edges,
  settings,
  theme,
  effectiveTool,
  multiSelectMode,
  defaultViewport,
  fitView,
  fitPadding,
  showMiniMap,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onReconnect,
  isValidConnection,
  onConnectStart,
  onConnectEnd,
  onNodeDragStart,
  onNodeDragStop,
  onViewportChange,
  onInit,
  onNodeMouseEnter,
  onNodeMouseLeave,
  onNodeContextMenu,
  onEdgeContextMenu,
  onSelectionContextMenu,
  onEdgeDelete,
  onPaneContextMenu,
}: CanvasFlowSurfaceProps) {
  const minimapBg = theme === "light" ? "#fffdf9" : "#171314";
  const minimapMask =
    theme === "light" ? "rgba(246,241,233,0.72)" : "rgba(12,10,11,0.74)";
  const backgroundDotColor =
    theme === "light" ? "rgba(180,140,70,0.30)" : "rgba(250,213,81,0.16)";
  const backgroundLineColor =
    theme === "light" ? "rgba(180,140,70,0.18)" : "rgba(250,213,81,0.10)";

  const fitViewOptions = useMemo(
    () => ({ padding: fitPadding, maxZoom: 1 }),
    [fitPadding],
  );

  const handleMoveEnd = useCallback(
    (_event: MouseEvent | TouchEvent | null, nextViewport: Viewport) => {
      onViewportChange(nextViewport);
    },
    [onViewportChange],
  );
  const handleNodeMouseEnter = useCallback(
    (_event: ReactMouseEvent, node: CanvasNode) => onNodeMouseEnter(node.id),
    [onNodeMouseEnter],
  );
  const handleNodeMouseLeave = useCallback(
    (_event: ReactMouseEvent, node: CanvasNode) => onNodeMouseLeave(node.id),
    [onNodeMouseLeave],
  );
  const handleNodeContextMenu = useCallback(
    (event: ReactMouseEvent, node: CanvasNode) =>
      onNodeContextMenu(event, node),
    [onNodeContextMenu],
  );
  const handleEdgeContextMenu = useCallback(
    (event: ReactMouseEvent, edge: CanvasEdge) =>
      onEdgeContextMenu(event, edge),
    [onEdgeContextMenu],
  );
  const handleSelectionContextMenu = useCallback(
    (event: ReactMouseEvent, selected: CanvasNode[]) =>
      onSelectionContextMenu(event, selected),
    [onSelectionContextMenu],
  );
  const handleEdgeDoubleClick = useCallback(
    (event: ReactMouseEvent, edge: CanvasEdge) => {
      event.preventDefault();
      event.stopPropagation();
      onEdgeDelete(edge);
    },
    [onEdgeDelete],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onReconnect={onReconnect}
      edgesReconnectable
      connectionRadius={40}
      isValidConnection={isValidConnection}
      onConnectStart={onConnectStart}
      onConnectEnd={onConnectEnd}
      onNodeDragStart={onNodeDragStart}
      onNodeDragStop={onNodeDragStop}
      onMoveEnd={handleMoveEnd}
      onInit={onInit}
      onNodeMouseEnter={handleNodeMouseEnter}
      onNodeMouseLeave={handleNodeMouseLeave}
      onNodeContextMenu={handleNodeContextMenu}
      onEdgeContextMenu={handleEdgeContextMenu}
      onSelectionContextMenu={handleSelectionContextMenu}
      onEdgeDoubleClick={handleEdgeDoubleClick}
      onPaneContextMenu={onPaneContextMenu}
      defaultViewport={defaultViewport ?? FALLBACK_VIEWPORT}
      fitView={fitView}
      fitViewOptions={fitViewOptions}
      minZoom={0.05}
      maxZoom={5}
      deleteKeyCode={null}
      onlyRenderVisibleElements
      selectionOnDrag={effectiveTool === "select"}
      panOnDrag={effectiveTool === "pan" ? true : SECONDARY_PAN_DRAG}
      nodesDraggable={!multiSelectMode}
      nodesConnectable={!multiSelectMode}
      multiSelectionKeyCode={MULTI_SELECTION_KEYS}
      selectionKeyCode="Shift"
      panActivationKeyCode={null}
      panOnScroll={false}
      zoomOnScroll
      zoomOnPinch
      forceColorMode="dark"
      attributionPosition="bottom-left"
      proOptions={PRO_OPTIONS}
      className="!bg-transparent"
    >
      {settings.backgroundMode === "dots" && (
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.4}
          color={backgroundDotColor}
        />
      )}
      {settings.backgroundMode === "lines" && (
        <Background
          variant={BackgroundVariant.Lines}
          gap={28}
          size={1}
          color={backgroundLineColor}
        />
      )}

      {showMiniMap && (
        <Panel position="bottom-right" className="!m-4 hidden md:block">
          <MiniMap<CanvasNode>
            pannable
            zoomable
            ariaLabel="画布缩略图"
            bgColor={minimapBg}
            maskColor={minimapMask}
            nodeColor={minimapNodeColor}
            nodeStrokeColor={minimapBg}
            nodeStrokeWidth={2}
            nodeBorderRadius={6}
            style={MINIMAP_STYLE}
          />
        </Panel>
      )}
    </ReactFlow>
  );
}

export const CanvasFlowSurface = memo(CanvasFlowSurfaceImpl);
