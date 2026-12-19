import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ReactFlowProvider,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { useNavigate } from "react-router";

import {
  CanvasCommandsContext,
  CanvasGraphContext,
  CanvasPanelContext,
  CanvasSettingsContext,
  type CanvasCommandsValue,
  type UpdateNodeData,
} from "./CanvasActionsContext";
import { CanvasContextMenus, type ContextMenuState, type CreateMenuState } from "./CanvasContextMenus";
import { CanvasEmptyState, CanvasModals, CanvasSidePanelOverlay } from "./CanvasOverlays";
import { CanvasFlowSurface } from "./CanvasFlowSurface";
import { CanvasLoadState } from "./CanvasLoadState";
import { CanvasToolbarLayers, type CanvasToolbarMedia } from "./CanvasToolbarLayers";
import { useCanvasClipboard } from "./hooks/useCanvasClipboard";
import { useCanvasGraphActions } from "./hooks/useCanvasGraphActions";
import { useCanvasNodeCreation } from "./hooks/useCanvasNodeCreation";
import { useCanvasPointerHandlers } from "./hooks/useCanvasPointerHandlers";
import { useCanvasSelection } from "./hooks/useCanvasSelection";
import { useCanvasGeneration } from "./hooks/useCanvasGeneration";
import { useCanvasPersistence } from "./hooks/useCanvasPersistence";
import { useCanvasPlacement } from "./hooks/useCanvasPlacement";
import { useCanvasKeyboard } from "./hooks/useCanvasKeyboard";

import { useApiKey } from "../../context/ApiKeyContext";
import { useProjectsActions } from "../../context/ProjectsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeDataPatch,
  ImageNodeData,
  LightboxPayload,
  VideoNodeData,
} from "../../lib/types";
import { getErrorMessage } from "../../lib/agnes";
import { createTextNode, defaultTextData } from "../../lib/projects";
import { getIncomingInfo as computeIncomingInfo } from "../../lib/graph";
import {
  canGroupSelectedNodes,
  canUngroupSelectedNodes,
  nodeBounds,
  nodeWidth,
} from "../../lib/groups";
import { useCanvasHistory, type GraphSnapshot } from "../../lib/history";
import { useIsNarrow } from "../../lib/useIsNarrow";
import { downloadProjectJson } from "../../lib/storage";
import { canvasGraphViewSignature } from "../../lib/canvas-commands";
import { CanvasTopBar, CanvasToolPalette } from "./CanvasChrome";
import { downloadUrl } from "../../lib/utils";
import type { IncomingInfo } from "../../lib/graph";

export function CanvasEditor({ projectId }: { projectId: string }) {
  return (
    <ReactFlowProvider key={projectId}>
      <CanvasEditorInner projectId={projectId} />
    </ReactFlowProvider>
  );
}

function CanvasEditorInner({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { getProject, saveProject, createProject } = useProjectsActions();
  const { apiKey, hasKey, ensureApiKey, openKeyDialog } = useApiKey();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>();
  const viewportLive = useViewport();

  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [tool, setTool] = useState<"select" | "pan">("pan");
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [createMenu, setCreateMenu] = useState<CreateMenuState | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [infoNodeId, setInfoNodeId] = useState<string | null>(null);
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const isNarrowScreen = useIsNarrow();
  const fitPadding = useMemo(
    () =>
      isNarrowScreen
        ? ({ top: "76px", right: "20px", bottom: "136px", left: "20px" } as const)
        : ({ top: "10%", right: "6%", bottom: "12%", left: "96px" } as const),
    [isNarrowScreen],
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);

  nodesRef.current = nodes;
  edgesRef.current = edges;

  const updateNodeData: UpdateNodeData = useCallback(
    (
      id: string,
      patch: CanvasNodeDataPatch | ((data: CanvasNodeData) => CanvasNodeData),
    ) => {
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== id) return node;
          const nextData =
            typeof patch === "function"
              ? patch(node.data)
              : { ...(node.data as Record<string, unknown>), ...patch };
          return { ...node, data: nextData as CanvasNodeData };
        }),
      );
    },
    [],
  );

  const {
    runTextNode,
    runImageNode,
    runVideoNode,
    cancelNodeRun,
    retryNode,
    abortAll,
    abortNode,
  } = useCanvasGeneration({
    nodesRef,
    edgesRef,
    updateNodeData,
    apiKey,
    ensureApiKey,
    toast,
  });

  const applySnapshot = useCallback(
    (snapshot: GraphSnapshot) => {
      const nextIds = new Set(snapshot.nodes.map((node) => node.id));
      for (const node of nodesRef.current) {
        if (!nextIds.has(node.id)) abortNode(node.id);
      }
      setNodes(snapshot.nodes.map((node) => ({ ...node, selected: false })));
      setEdges(snapshot.edges);
      setContextMenu(null);
      setCreateMenu(null);
    },
    [abortNode],
  );

  const historyResetRef = useRef<(nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => void>(() => {});
  const resetHistoryBridge = useCallback((nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => {
    historyResetRef.current(nextNodes, nextEdges);
  }, []);

  const {
    loadState,
    name,
    setName,
    setViewport,
    initialViewport,
    shouldFitView,
    settings,
    setSettings,
    saveState,
    lastSavedAt,
    buildSnapshot,
    needsViewportCheckRef,
  } = useCanvasPersistence({
    projectId,
    nodes,
    edges,
    nodesRef,
    edgesRef,
    setNodes,
    setEdges,
    getProject,
    saveProject,
    resetHistory: resetHistoryBridge,
    abortAll,
  });

  const { canUndo, canRedo, undo, redo, resetHistory, beginGesture, endGesture } =
    useCanvasHistory({
      nodes,
      edges,
      ready: loadState === "ready",
      applySnapshot,
    });
  historyResetRef.current = resetHistory;

  const { getCanvasCenter, findPositionForNewNode, handleFlowInit } = useCanvasPlacement({
    reactFlow,
    wrapperRef,
    nodesRef,
    needsViewportCheckRef,
    fitPadding,
  });

  const {
    clearSelection,
    selectAll,
    toggleMultiSelectMode,
    handleCanvasPointerDownCapture,
    handleCanvasPointerUpCapture,
    handleCanvasClickCapture,
    focusNode,
  } = useCanvasSelection({
    nodesRef,
    setNodes,
    setEdges,
    isNarrowScreen,
    multiSelectMode,
    setMultiSelectMode,
    setContextMenu,
    setCreateMenu,
    setAppearanceOpen,
    setHoveredNodeId,
  });

  const {
    addNode,
    addUploadedImage,
    uploadIntoImageNode,
    triggerUploadNew,
    onDragStart,
    onDragOver,
    onDrop,
    handleCreateFromConnection,
  } = useCanvasNodeCreation({
    reactFlow,
    nodesRef,
    edgesRef,
    findPositionForNewNode,
    createMenu,
    setCreateMenu,
    setContextMenu,
    setNodes,
    setEdges,
    updateNodeData,
    toast,
  });

  const { groupSelection, ungroupSelection, duplicateNode, copySelection, pasteClipboard } =
    useCanvasClipboard({
      nodesRef,
      edgesRef,
      setNodes,
      setEdges,
      setContextMenu,
      getCanvasCenter,
      addUploadedImage,
      toast,
    });

  const {
    onNodesChange,
    onEdgesChange,
    onConnect,
    onReconnect,
    isValidConnection,
    deleteNodes,
    deleteNode,
    deleteEdge,
    deleteSelection,
    renameNode,
    updateSettings,
    moveIncomingEdge,
    tidyCanvas,
  } = useCanvasGraphActions({
    reactFlow,
    nodesRef,
    edgesRef,
    setNodes,
    setEdges,
    abortNode,
    updateNodeData,
    toast,
    setTheme,
    setSettings,
    setContextMenu,
    setCreateMenu,
    setHoveredNodeId,
    setAppearanceOpen,
    isNarrowScreen,
    fitPadding,
  });

  const {
    hoverTimerRef,
    toolbarHoverRef,
    handleNodeDragStart,
    handleNodeDragStop,
    handleNodeMouseEnter,
    handleNodeMouseLeave,
    handleNodeContextMenu,
    handleEdgeContextMenu,
    handleCanvasContextMenuCapture,
    handleSelectionContextMenu,
    handleWrapperDoubleClick,
    handlePaneContextMenu,
    handleConnectStart,
    handleConnectEnd,
  } = useCanvasPointerHandlers({
    reactFlow,
    nodesRef,
    edgesRef,
    setNodes,
    setEdges,
    beginGesture,
    endGesture,
    setContextMenu,
    setCreateMenu,
    setAppearanceOpen,
    setHoveredNodeId,
    setIsDragging,
    isDragging,
    multiSelectMode,
    toast,
  });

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
    [],
  );

  /* ------------------------------- View actions ---------------------------- */
  function handleExport() {
    downloadProjectJson({ ...buildSnapshot(), updatedAt: Date.now() });
    toast("已导出项目 JSON（不包含 API Key）。", "success");
  }

  async function handleCreateBlankFromMissing() {
    setCreatingBlank(true);
    try {
      const project = await createProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建画布失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCreatingBlank(false);
    }
  }

  const clearCanvas = useCallback(() => {
    abortAll();
    setNodes([]);
    setEdges([]);
    setContextMenu(null);
    setCreateMenu(null);
    setConfirmClearOpen(false);
    setAppearanceOpen(false);
    toast("画布已清空。", "info");
  }, [abortAll, toast]);

  const openLightbox = useCallback((payload: LightboxPayload) => setLightbox(payload), []);

  /* -------------------------------- Keyboard ------------------------------- */
  useCanvasKeyboard({
    setSpaceHeld,
    setCtrlHeld,
    undo,
    redo,
    selectAll,
    groupSelection,
    ungroupSelection,
    copySelection,
    pasteClipboard,
    deleteSelection,
    clearSelection,
  });

  // Close the appearance popover when clicking outside of it.
  useEffect(() => {
    if (!appearanceOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest("[data-canvas-appearance]") || target.closest("[data-appearance-toggle]")) return;
      setAppearanceOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => window.removeEventListener("pointerdown", handlePointerDown, true);
  }, [appearanceOpen]);

  useEffect(() => {
    if (infoNodeId && !nodes.some((node) => node.id === infoNodeId)) {
      setInfoNodeId(null);
    }
    if (previewNodeId && !nodes.some((node) => node.id === previewNodeId)) {
      setPreviewNodeId(null);
    }
  }, [infoNodeId, previewNodeId, nodes]);

  /* ------------------------------- Context data ---------------------------- */
  const openNodeInfo = useCallback((id: string) => setInfoNodeId(id), []);
  const openRequestPreview = useCallback((id: string) => setPreviewNodeId(id), []);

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

  /* -------------------------------- Render --------------------------------- */
  if (loadState === "loading" || loadState === "missing" || loadState === "error") {
    return (
      <CanvasLoadState
        loadState={loadState}
        creatingBlank={creatingBlank}
        onCreateBlank={() => void handleCreateBlankFromMissing()}
      />
    );
  }

  const saveLabel =
    saveState === "saved"
      ? "已保存"
      : saveState === "saving"
        ? "保存中…"
        : saveState === "dirty"
          ? "待保存"
          : "保存失败";

  const saveTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
    : "";

  // On narrow screens the desktop select/box tool cannot marquee-select with
  // touch (and touch drags would just pan), so selection on mobile is the
  // tap-to-toggle multi-select mode instead. The canvas always pans there and
  // node taps are handled by the multi-select pointer handlers below.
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

  return (
    <CanvasCommandsContext.Provider value={commandsValue}>
      <CanvasSettingsContext.Provider value={settings}>
        <CanvasPanelContext.Provider value={panelNodeId}>
          <CanvasGraphContext.Provider value={graphValue}>
      <div
        className="canvas-shell flex h-dvh w-screen overflow-hidden"
        data-testid="canvas-page"
        onContextMenuCapture={handleCanvasContextMenuCapture}
      >
        {sidePanelOpen && (
          <CanvasSidePanelOverlay
            nodes={nodes}
            onClose={() => setSidePanelOpen(false)}
            onAddNode={(kind) => {
              addNode(kind);
              // On mobile the side panel is a full-height drawer that covers
              // the canvas, so dismiss it after creating a node.
              if (isNarrowScreen) setSidePanelOpen(false);
            }}
            onAddImage={(dataUrl) => {
              addUploadedImage(dataUrl);
              toast("图片素材已添加到画布。", "success");
              if (isNarrowScreen) setSidePanelOpen(false);
            }}
            onFocusNode={(id) => {
              focusNode(id);
              if (isNarrowScreen) setSidePanelOpen(false);
            }}
            onCreatePromptNode={(prompt) => {
              const node = createTextNode(findPositionForNewNode("text"), defaultTextData(prompt));
              setNodes((current) => [
                ...current.map((item) => ({ ...item, selected: false })),
                { ...node, selected: true },
              ]);
              toast("已创建带提示词的文本节点。", "success");
              if (isNarrowScreen) setSidePanelOpen(false);
            }}
          />
        )}

        <div
          ref={wrapperRef}
          className={`relative min-w-0 flex-1 overflow-hidden ${effectiveTool === "pan" ? "canvas-tool-pan" : "canvas-tool-select"}`}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDoubleClick={handleWrapperDoubleClick}
          onPointerDownCapture={handleCanvasPointerDownCapture}
          onPointerUpCapture={handleCanvasPointerUpCapture}
          onClickCapture={handleCanvasClickCapture}
          data-testid="canvas-surface"
        >
          {/* Top bar */}
          <CanvasTopBar
            sidePanelOpen={sidePanelOpen}
            onToggleSidePanel={() => setSidePanelOpen((value) => !value)}
            name={name}
            onNameChange={setName}
            onNameBlur={() => {
              if (!name.trim()) setName("未命名画布");
            }}
            saveState={saveState}
            saveLabel={saveLabel}
            saveTime={saveTime}
            theme={theme}
            onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
            onExport={handleExport}
            hasKey={hasKey}
            onOpenKeyDialog={() => openKeyDialog()}
          />

          {/* Left tool palette */}
          <CanvasToolPalette
            onAddNode={addNode}
            onDragStart={(event, kind) => onDragStart(event, kind)}
            onUpload={() => void triggerUploadNew()}
          />

          {/* React Flow canvas */}
          <CanvasFlowSurface
            nodes={nodes}
            edges={edges}
            settings={settings}
            theme={theme}
            effectiveTool={effectiveTool}
            multiSelectMode={multiSelectMode}
            defaultViewport={initialViewport}
            fitView={shouldFitView}
            fitPadding={fitPadding}
            showMiniMap={showMiniMap}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            isValidConnection={isValidConnection}
            onConnectStart={handleConnectStart}
            onConnectEnd={handleConnectEnd}
            onNodeDragStart={handleNodeDragStart}
            onNodeDragStop={handleNodeDragStop}
            onViewportChange={setViewport}
            onInit={handleFlowInit}
            onNodeMouseEnter={handleNodeMouseEnter}
            onNodeMouseLeave={handleNodeMouseLeave}
            onNodeContextMenu={handleNodeContextMenu}
            onEdgeContextMenu={handleEdgeContextMenu}
            onSelectionContextMenu={handleSelectionContextMenu}
            onEdgeDelete={(edge) => deleteEdge(edge.id)}
            onPaneContextMenu={handlePaneContextMenu}
          />

          {/* Empty-canvas helper */}
          {nodes.length === 0 && <CanvasEmptyState onAddNode={addNode} />}

          <CanvasToolbarLayers
            isNarrowScreen={isNarrowScreen}
            multiSelectMode={multiSelectMode}
            tool={tool}
            effectiveTool={effectiveTool}
            canUndo={canUndo}
            canRedo={canRedo}
            hasSingleSelected={Boolean(singleSelected)}
            canGroup={canGroup}
            canUngroup={canUngroup}
            hasDeletableSelection={hasDeletableSelection}
            appearanceOpen={appearanceOpen}
            settings={settings}
            theme={theme}
            zoomPercent={Math.round(viewportLive.zoom * 100)}
            showMiniMap={showMiniMap}
            selectedCount={selectedNodes.length}
            totalCount={nodes.length}
            toolbarNode={toolbarNode}
            toolbarPosition={toolbarPosition}
            toolbarMedia={toolbarMedia}
            selectionBounds={selectionBounds}
            actions={{
              onToggleMultiSelectMode: toggleMultiSelectMode,
              onToggleTool: () => {
                setMultiSelectMode(false);
                setTool((current) => (current === "select" ? "pan" : "select"));
              },
              onUndo: undo,
              onRedo: redo,
              onFocusSelected: () => {
                if (singleSelected) focusNode(singleSelected.id);
              },
              onGroup: groupSelection,
              onUngroup: () => ungroupSelection(),
              onDeleteSelection: deleteSelection,
              onTidy: tidyCanvas,
              onToggleAppearance: () => setAppearanceOpen((value) => !value),
              onUpdateSettings: updateSettings,
              onRequestClearCanvas: () => {
                setAppearanceOpen(false);
                setConfirmClearOpen(true);
              },
              onZoomOut: () => void reactFlow.zoomOut({ duration: 160 }),
              onZoomReset: () => void reactFlow.zoomTo(1, { duration: 200 }),
              onZoomIn: () => void reactFlow.zoomIn({ duration: 160 }),
              onZoomChange: (percent) => void reactFlow.zoomTo(percent / 100, { duration: 0 }),
              onFitView: () =>
                void reactFlow.fitView({ padding: fitPadding, duration: 300, maxZoom: 1 }),
              onToggleMiniMap: () => setShowMiniMap((value) => !value),
              onOpenHelp: () => setHelpOpen(true),
              onSelectAll: selectAll,
              onClearSelection: clearSelection,
              onDoneMultiSelect: () => setMultiSelectMode(false),
              onToolbarEnter: (nodeId) => {
                toolbarHoverRef.current = true;
                if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
                setHoveredNodeId(nodeId);
              },
              onToolbarLeave: (nodeId) => {
                toolbarHoverRef.current = false;
                setHoveredNodeId((current) =>
                  current === nodeId && !selectedIds.has(nodeId) ? null : current,
                );
              },
              onOpenInfo: openNodeInfo,
              onDownloadMedia: (media) => downloadUrl(media.url, media.filename),
              onViewMedia: (media) =>
                openLightbox({ type: media.type, url: media.url, title: media.title }),
              onRetryNode: (id) => void retryNode(id),
              onDuplicateNode: duplicateNode,
              onDeleteNode: deleteNode,
              onFocusNode: focusNode,
              onUngroupNodes: (ids) => ungroupSelection(ids),
              onCopySelection: () => void copySelection(),
            }}
          />

          <CanvasContextMenus
            contextMenu={contextMenu}
            createMenu={createMenu}
            nodes={nodes}
            edges={edges}
            selectedCount={selectedNodes.length}
            canGroup={canGroup}
            canUngroup={canUngroup}
            onCloseContextMenu={() => setContextMenu(null)}
            onCloseCreateMenu={() => setCreateMenu(null)}
            onAddNode={(kind, position) => addNode(kind, position)}
            onTriggerUploadNew={(position) => void triggerUploadNew(position)}
            onPasteClipboard={() => void pasteClipboard()}
            onSelectAll={selectAll}
            onTidyCanvas={tidyCanvas}
            onFitView={() => void reactFlow.fitView({ padding: fitPadding, duration: 300, maxZoom: 1 })}
            onGroupSelection={groupSelection}
            onUngroupSelection={(ids) => ungroupSelection(ids)}
            onCopySelection={() => void copySelection()}
            onDeleteSelection={deleteSelection}
            onDuplicateNode={duplicateNode}
            onOpenLightbox={openLightbox}
            onDownloadUrl={downloadUrl}
            onRetryNode={(id) => void retryNode(id)}
            onFocusNode={focusNode}
            onOpenNodeInfo={openNodeInfo}
            onDeleteNode={deleteNode}
            onDeleteEdge={deleteEdge}
            onCreateFromConnection={handleCreateFromConnection}
          />
          <CanvasModals
            lightbox={lightbox}
            onCloseLightbox={() => setLightbox(null)}
            helpOpen={helpOpen}
            onCloseHelp={() => setHelpOpen(false)}
            infoNode={infoNode}
            onCloseInfo={() => setInfoNodeId(null)}
            previewNodeId={previewNodeId}
            onClosePreview={() => setPreviewNodeId(null)}
            confirmClearOpen={confirmClearOpen}
            onConfirmClear={clearCanvas}
            onCloseConfirmClear={() => setConfirmClearOpen(false)}
          />
        </div>
      </div>
          </CanvasGraphContext.Provider>
        </CanvasPanelContext.Provider>
      </CanvasSettingsContext.Provider>
    </CanvasCommandsContext.Provider>
  );
}
