import { useCallback, useMemo, useRef, useState } from "react";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { useNavigate } from "react-router";

import type { UpdateNodeData } from "./CanvasActionsContext";
import {
  createCanvasHoverStore,
  type CanvasHoverContextValue,
  type CanvasHoverStore,
} from "./CanvasHoverContext";
import { CanvasLoadState } from "./CanvasLoadState";
import { CanvasEditorView } from "./CanvasEditorView";
import { useCanvasClipboard } from "./hooks/useCanvasClipboard";
import { useCanvasEditorView } from "./hooks/useCanvasEditorView";
import { useCanvasEditorPageModel } from "./hooks/useCanvasEditorPageModel";
import { useCanvasGraphActions } from "./hooks/useCanvasGraphActions";
import { useCanvasInitialAutoLayout } from "./hooks/useCanvasInitialAutoLayout";
import { useCanvasNodeCreation } from "./hooks/useCanvasNodeCreation";
import { useCanvasNodePanel } from "./hooks/useCanvasNodePanel";
import { useCanvasOverlayState } from "./hooks/useCanvasOverlayState";
import { useCanvasPointerHandlers } from "./hooks/useCanvasPointerHandlers";
import { useCanvasSelection } from "./hooks/useCanvasSelection";
import { useCanvasVideoPolling } from "./hooks/useCanvasVideoPolling";
import { useCanvasGeneration } from "./hooks/useCanvasGeneration";
import { useCanvasPersistence } from "./hooks/useCanvasPersistence";
import { useCanvasPlacement } from "./hooks/useCanvasPlacement";
import { useCanvasKeyboard } from "./hooks/useCanvasKeyboard";
import { useCanvasToolbarActions } from "./hooks/useCanvasToolbarActions";

import { useApiKey } from "../../context/ApiKeyContext";
import { useProjectsActions } from "../../context/ProjectsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeDataPatch,
} from "../../lib/types";
import { useCanvasHistory, type GraphSnapshot } from "../../lib/history";
import { useIsNarrow } from "../../lib/useIsNarrow";
import { downloadUrl } from "../../lib/utils";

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

  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [tool, setTool] = useState<"select" | "pan">("pan");
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const {
    contextMenu,
    setContextMenu,
    createMenu,
    setCreateMenu,
    lightbox,
    openLightbox,
    closeLightbox,
    helpOpen,
    setHelpOpen,
    showMiniMap,
    setShowMiniMap,
    appearanceOpen,
    setAppearanceOpen,
    sidePanelOpen,
    setSidePanelOpen,
    infoNodeId,
    setInfoNodeId,
    previewNodeId,
    setPreviewNodeId,
    confirmClearOpen,
    setConfirmClearOpen,
    closeTransientOverlays,
  } = useCanvasOverlayState(nodes);

  const isNarrowScreen = useIsNarrow();
  const fitPadding = useMemo(
    () =>
      isNarrowScreen
        ? ({
            top: "76px",
            right: "20px",
            bottom: "136px",
            left: "20px",
          } as const)
        : ({ top: "10%", right: "6%", bottom: "12%", left: "96px" } as const),
    [isNarrowScreen],
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);

  nodesRef.current = nodes;
  edgesRef.current = edges;

  // Hover lives in an external store so moving the pointer between nodes only
  // re-renders the hover toolbar leaf, never the whole editor tree.
  const hoverStoreRef = useRef<CanvasHoverStore | null>(null);
  if (!hoverStoreRef.current) hoverStoreRef.current = createCanvasHoverStore();
  const hoverStore = hoverStoreRef.current;
  const setHoveredNodeId = hoverStore.setHoveredNodeId;
  const hoverContext = useMemo<CanvasHoverContextValue>(
    () => ({ store: hoverStore, getNodes: () => nodesRef.current }),
    [hoverStore, nodesRef],
  );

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

  // Polling lives at canvas level so busy video nodes keep tracking progress
  // even when React Flow unmounts them offscreen or the tab is hidden.
  useCanvasVideoPolling({ nodes, apiKey, updateNodeData, toast, isDragging });

  const applySnapshot = useCallback(
    (snapshot: GraphSnapshot) => {
      for (const node of nodesRef.current) {
        // History restoration supersedes every in-flight request, not only nodes
        // absent from the snapshot. Otherwise an old response can mutate the
        // restored version of the same node.
        abortNode(node.id);
      }
      setNodes(snapshot.nodes.map((node) => ({ ...node, selected: false })));
      setEdges(snapshot.edges);
      setContextMenu(null);
      setCreateMenu(null);
    },
    [abortNode],
  );

  const historyResetRef = useRef<
    (nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => void
  >(() => {});
  const resetHistoryBridge = useCallback(
    (nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => {
      historyResetRef.current(nextNodes, nextEdges);
    },
    [],
  );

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
    initialAutoLayoutPending,
    completeInitialAutoLayout,
  } = useCanvasPersistence({
    projectId,
    nodes,
    edges,
    isDragging,
    nodesRef,
    edgesRef,
    setNodes,
    setEdges,
    getProject,
    saveProject,
    resetHistory: resetHistoryBridge,
    abortAll,
  });

  const {
    canUndo,
    canRedo,
    undo,
    redo,
    resetHistory,
    beginGesture,
    endGesture,
  } = useCanvasHistory({
    nodes,
    edges,
    ready: loadState === "ready",
    applySnapshot,
  });
  historyResetRef.current = resetHistory;

  const { getCanvasCenter, findPositionForNewNode, handleFlowInit } =
    useCanvasPlacement({
      reactFlow,
      wrapperRef,
      nodesRef,
      needsViewportCheckRef,
      fitPadding,
    });

  const {
    panelNodeId: controlledPanelNodeId,
    clearPanelSuppression,
    suppressPanelNode,
  } = useCanvasNodePanel({
    nodes,
    isNarrowScreen,
    isDragging,
    multiSelectMode,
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
    clearPanelSuppression: clearPanelSuppression,
    suppressPanelNode: suppressPanelNode,
  });

  useCanvasInitialAutoLayout({
    enabled: loadState === "ready" && initialAutoLayoutPending,
    isNarrowScreen,
    fitPadding,
    reactFlow,
    nodesRef,
    edgesRef,
    setNodes,
    resetHistory,
    focusNode,
    closeOverlays: closeTransientOverlays,
    onComplete: completeInitialAutoLayout,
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

  const {
    groupSelection,
    ungroupSelection,
    duplicateNode,
    copySelection,
    pasteClipboard,
  } = useCanvasClipboard({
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
    suppressPanelNode,
    toast,
  });

  const {
    selectedNodes,
    selectedIds,
    panelNodeId,
    commandsValue,
    graphValue,
    effectiveTool,
    singleSelected,
    selectionAnchor,
    infoNode,
    canGroup,
    canUngroup,
    hasDeletableSelection,
    openNodeInfo,
  } = useCanvasEditorView({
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
    infoNodeId,
    panelNodeId: controlledPanelNodeId,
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
  });

  const toolbarActions = useCanvasToolbarActions({
    reactFlow,
    fitPadding,
    toggleMultiSelectMode,
    setMultiSelectMode,
    setTool,
    undo,
    redo,
    focusNode,
    singleSelectedId: singleSelected?.id ?? null,
    groupSelection,
    ungroupSelection,
    deleteSelection,
    tidyCanvas,
    setAppearanceOpen,
    updateSettings,
    setConfirmClearOpen,
    setShowMiniMap,
    setHelpOpen,
    selectAll,
    clearSelection,
    toolbarHoverRef,
    hoverTimerRef,
    setHoveredNodeId,
    selectedIds,
    openNodeInfo,
    openLightbox,
    retryNode,
    duplicateNode,
    deleteNode,
    copySelection,
  });

  const handleEdgeDelete = useCallback(
    (edge: CanvasEdge) => deleteEdge(edge.id),
    [deleteEdge],
  );

  /* ------------------------------- Page model ------------------------------ */
  const {
    creatingBlank,
    handleCreateBlankFromMissing,
    clearCanvas,
    sidePanel,
    chrome,
  } = useCanvasEditorPageModel({
    sidePanelOpen,
    setSidePanelOpen,
    name,
    setName,
    saveState,
    lastSavedAt,
    theme,
    setTheme,
    hasKey,
    openKeyDialog,
    buildSnapshot,
    toast,
    createProject,
    navigate,
    abortAll,
    setNodes,
    setEdges,
    setContextMenu,
    setCreateMenu,
    setConfirmClearOpen,
    setAppearanceOpen,
    nodes: graphValue.nodes,
    isNarrowScreen,
    addNode,
    addUploadedImage,
    focusNode,
    findPositionForNewNode,
    onDragStart,
    triggerUploadNew,
  });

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

  /* -------------------------------- Render --------------------------------- */
  if (
    loadState === "loading" ||
    loadState === "missing" ||
    loadState === "error"
  ) {
    return (
      <CanvasLoadState
        loadState={loadState}
        creatingBlank={creatingBlank}
        onCreateBlank={() => void handleCreateBlankFromMissing()}
      />
    );
  }

  return (
    <CanvasEditorView
      commandsValue={commandsValue}
      settings={settings}
      panelNodeId={panelNodeId}
      graphValue={graphValue}
      wrapperRef={wrapperRef}
      hoverContext={hoverContext}
      effectiveTool={effectiveTool}
      onContextMenuCapture={handleCanvasContextMenuCapture}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDoubleClick={handleWrapperDoubleClick}
      onPointerDownCapture={handleCanvasPointerDownCapture}
      onPointerUpCapture={handleCanvasPointerUpCapture}
      onClickCapture={handleCanvasClickCapture}
      sidePanel={sidePanel}
      chrome={chrome}
      flowLayer={{
        isEmpty: nodes.length === 0,
        onAddNode: addNode,
        flow: {
          nodes,
          edges,
          settings,
          theme,
          effectiveTool,
          multiSelectMode,
          defaultViewport: initialViewport,
          fitView: shouldFitView,
          fitPadding,
          showMiniMap,
          onNodesChange,
          onEdgesChange,
          onConnect,
          onReconnect,
          isValidConnection,
          onConnectStart: handleConnectStart,
          onConnectEnd: handleConnectEnd,
          onNodeDragStart: handleNodeDragStart,
          onNodeDragStop: handleNodeDragStop,
          onViewportChange: setViewport,
          onInit: handleFlowInit,
          onNodeMouseEnter: handleNodeMouseEnter,
          onNodeMouseLeave: handleNodeMouseLeave,
          onNodeContextMenu: handleNodeContextMenu,
          onEdgeContextMenu: handleEdgeContextMenu,
          onSelectionContextMenu: handleSelectionContextMenu,
          onEdgeDelete: handleEdgeDelete,
          onPaneContextMenu: handlePaneContextMenu,
        },
        toolbar: {
          isNarrowScreen,
          isDragging,
          multiSelectMode,
          tool,
          effectiveTool,
          canUndo,
          canRedo,
          hasSingleSelected: Boolean(singleSelected),
          singleSelectedId: singleSelected?.id ?? null,
          canGroup,
          canUngroup,
          hasDeletableSelection,
          appearanceOpen,
          settings,
          theme,
          showMiniMap,
          selectedCount: selectedNodes.length,
          totalCount: nodes.length,
          selectionAnchor,
          actions: toolbarActions,
        },
      }}
      overlays={{
        menus: {
          contextMenu,
          createMenu,
          nodes,
          edges,
          selectedCount: selectedNodes.length,
          canGroup,
          canUngroup,
          onCloseContextMenu: () => setContextMenu(null),
          onCloseCreateMenu: () => setCreateMenu(null),
          onAddNode: (kind, position) => addNode(kind, position),
          onTriggerUploadNew: (position) => void triggerUploadNew(position),
          onPasteClipboard: () => void pasteClipboard(),
          onSelectAll: selectAll,
          onTidyCanvas: tidyCanvas,
          onFitView: () =>
            void reactFlow.fitView({
              padding: fitPadding,
              duration: 300,
              maxZoom: 1,
            }),
          onGroupSelection: groupSelection,
          onUngroupSelection: (ids) => ungroupSelection(ids),
          onCopySelection: () => void copySelection(),
          onDeleteSelection: deleteSelection,
          onDuplicateNode: duplicateNode,
          onOpenLightbox: openLightbox,
          onDownloadUrl: downloadUrl,
          onRetryNode: (id) => void retryNode(id),
          onFocusNode: focusNode,
          onOpenNodeInfo: openNodeInfo,
          onDeleteNode: deleteNode,
          onDeleteEdge: deleteEdge,
          onCreateFromConnection: handleCreateFromConnection,
        },
        modals: {
          lightbox,
          onCloseLightbox: closeLightbox,
          helpOpen,
          onCloseHelp: () => setHelpOpen(false),
          infoNode,
          onCloseInfo: () => setInfoNodeId(null),
          previewNodeId,
          onClosePreview: () => setPreviewNodeId(null),
          confirmClearOpen,
          onConfirmClear: clearCanvas,
          onCloseConfirmClear: () => setConfirmClearOpen(false),
        },
      }}
    />
  );
}
