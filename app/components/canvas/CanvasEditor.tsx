import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type Connection,
  type Edge,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
  type ReactFlowInstance,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Link, useNavigate } from "react-router";
import { Plus, Sparkles, Type } from "lucide-react";

import { LogoMark } from "../Logo";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Lightbox } from "./modals/Lightbox";
import { HelpModal } from "./modals/HelpModal";
import {
  CanvasCommandsContext,
  CanvasGraphContext,
  CanvasPanelContext,
  CanvasSettingsContext,
  type CanvasCommandsValue,
  type CreatableNodeKind,
  type UpdateNodeData,
} from "./CanvasActionsContext";
import { NoteNode } from "./nodes/NoteNode";
import { TextNode } from "./nodes/TextNode";
import { ImageNode } from "./nodes/ImageNode";
import { VideoNode } from "./nodes/VideoNode";
import { GroupNode } from "./nodes/GroupNode";
import { DisconnectableEdge } from "./edges/DisconnectableEdge";
import { CanvasContextMenus, type ContextMenuState, type CreateMenuState } from "./CanvasContextMenus";
import { NodeHoverToolbar } from "./NodeHoverToolbar";
import { SelectionToolbar } from "./SelectionToolbar";
import { SidePanel } from "./SidePanel";
import { NodeInfoModal } from "./panels/NodeInfoModal";
import { RequestPreviewModal } from "./panels/RequestPreviewModal";
import { CanvasAppearancePanel } from "./panels/CanvasAppearancePanel";
import { useCanvasGeneration } from "./hooks/useCanvasGeneration";
import { useCanvasPersistence } from "./hooks/useCanvasPersistence";
import { useCanvasPlacement } from "./hooks/useCanvasPlacement";
import { useCanvasKeyboard } from "./hooks/useCanvasKeyboard";

import { useApiKey } from "../../context/ApiKeyContext";
import { useProjectsActions } from "../../context/ProjectsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import type {
  CanvasAssetRecord,
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeDataPatch,
  CanvasNodeKind,
  ImageNodeData,
  LightboxPayload,
  Project,
  ProjectSettings,
  VideoNodeData,
} from "../../lib/types";
import { getErrorMessage } from "../../lib/agnes";
import {
  createImageNode,
  createNoteNode,
  createTextNode,
  defaultImageData,
  defaultTextData,
  makeEdge,
} from "../../lib/projects";
import {
  getIncomingInfo as computeIncomingInfo,
  getNodeTitle,
  validateConnection,
} from "../../lib/graph";
import {
  canGroupSelectedNodes,
  canUngroupSelectedNodes,
  getGroupId,
  groupNodes,
  nodeBounds,
  nodeHeight,
  nodeWidth,
  resolveGroupMembership,
  ungroupNodes,
} from "../../lib/groups";
import {
  buildCopyFragment,
  buildDuplicatePayload,
  pasteFragment,
  type CanvasClipboardFragment,
} from "../../lib/clipboard";
import { useCanvasHistory, type GraphSnapshot } from "../../lib/history";
import { tidyCanvasLayout } from "../../lib/layout";
import { useIsNarrow } from "../../lib/useIsNarrow";
import { downloadProjectJson, putAsset } from "../../lib/storage";
import {
  applyNodeChangesWithGroups,
  canvasGraphViewSignature,
  createCanvasNodeByKind,
} from "../../lib/canvas-commands";
import {
  CanvasMainToolbar,
  CanvasMultiSelectBar,
  CanvasTopBar,
  CanvasToolPalette,
  CanvasViewControls,
} from "./CanvasChrome";
import {
  downloadUrl,
  fileStem,
  fileToLosslessDataUrl,
  pickImageFile,
  uid,
} from "../../lib/utils";
import type { IncomingInfo } from "../../lib/graph";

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
  const clipboardRef = useRef<CanvasClipboardFragment | null>(null);
  const dragIdsRef = useRef<Set<string>>(new Set());
  const hoverTimerRef = useRef<number | null>(null);
  const toolbarHoverRef = useRef(false);
  const connectStartRef = useRef<{ x: number; y: number } | null>(null);
  const multiSelectPointerRef = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);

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
    viewport,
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

  /* ----------------------------- Node/edge changes ------------------------- */
  const onNodesChange: OnNodesChange<CanvasNode> = useCallback((changes) => {
    setNodes((current) => applyNodeChangesWithGroups(current, changes));
  }, []);

  const onEdgesChange: OnEdgesChange<CanvasEdge> = useCallback((changes) => {
    setEdges((current) => changes.applyTo(current));
  }, []);

  const onConnect: OnConnect = useCallback(
    (connection) => {
      const check = validateConnection(nodesRef.current, edgesRef.current, connection);
      if (!check.ok) {
        toast(check.reason ?? "无法建立这条连线。", "info");
        return;
      }
      const edge = makeEdge(connection.source, connection.target);
      edge.sourceHandle = connection.sourceHandle ?? "out";
      edge.targetHandle = connection.targetHandle ?? "in";
      setEdges((current) => [...current, edge]);
      setCreateMenu(null);
    },
    [toast],
  );

  const onReconnect = useCallback(
    (oldEdge: CanvasEdge, connection: Connection) => {
      const remaining = edgesRef.current.filter((edge) => edge.id !== oldEdge.id);
      const check = validateConnection(nodesRef.current, remaining, connection);
      if (!check.ok) {
        toast(check.reason ?? "无法连接到该节点。", "info");
        return;
      }
      setEdges((current) =>
        current.map((edge) =>
          edge.id === oldEdge.id
            ? {
                ...edge,
                source: connection.source,
                target: connection.target,
                sourceHandle: connection.sourceHandle ?? "out",
                targetHandle: connection.targetHandle ?? "in",
              }
            : edge,
        ),
      );
      toast("已更新连线。", "success");
    },
    [toast],
  );

  const isValidConnection = useCallback((connection: Edge | Connection) => {
    const candidate: Connection = {
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? null,
      targetHandle: connection.targetHandle ?? null,
    };
    return validateConnection(nodesRef.current, edgesRef.current, candidate).ok;
  }, []);

  /* ------------------------------- Selections ------------------------------ */
  const clearSelection = useCallback(() => {
    setNodes((current) =>
      current.some((node) => node.selected)
        ? current.map((node) => ({ ...node, selected: false }))
        : current,
    );
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu(null);
    setCreateMenu(null);
    setAppearanceOpen(false);
  }, []);

  const selectAll = useCallback(() => {
    setNodes((current) => current.map((node) => ({ ...node, selected: true })));
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu(null);
  }, []);

  const toggleNodeSelection = useCallback((id: string) => {
    setNodes((current) =>
      current.map((node) => (node.id === id ? { ...node, selected: !node.selected } : node)),
    );
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu(null);
    setCreateMenu(null);
  }, []);

  const toggleMultiSelectMode = useCallback(() => {
    setMultiSelectMode((current) => {
      const next = !current;
      if (next) {
        setContextMenu(null);
        setCreateMenu(null);
        setAppearanceOpen(false);
        setHoveredNodeId(null);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isNarrowScreen && multiSelectMode) setMultiSelectMode(false);
  }, [isNarrowScreen, multiSelectMode]);

  // Touch screens cannot hold Shift/Ctrl to add to a selection. In multi-select
  // mode, a tap on a node toggles its selection. We detect taps from pointer
  // events in the capture phase (not `click`) because embedded players / inputs
  // inside nodes can swallow click events; the distance check ignores drags.
  const handleCanvasPointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      multiSelectPointerRef.current = null;
      if (!multiSelectMode || event.button !== 0) return;
      const target = event.target as Element | null;
      if (!target) return;
      const nodeElement = target.closest(".react-flow__node");
      if (!nodeElement || target.closest(".react-flow__resize-control")) return;
      const nodeId = nodeElement.getAttribute("data-id");
      if (!nodeId) return;
      multiSelectPointerRef.current = {
        id: nodeId,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    },
    [multiSelectMode],
  );

  const handleCanvasPointerUpCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!multiSelectMode) return;
      const start = multiSelectPointerRef.current;
      multiSelectPointerRef.current = null;
      if (!start || start.pointerId !== event.pointerId) return;
      const target = event.target as Element | null;
      const nodeElement = target?.closest?.(".react-flow__node");
      if (!nodeElement || nodeElement.getAttribute("data-id") !== start.id) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
      event.preventDefault();
      event.stopPropagation();
      toggleNodeSelection(start.id);
    },
    [multiSelectMode, toggleNodeSelection],
  );

  // Swallow React Flow's default single-select click on nodes and its
  // clear-selection click on the pane after our pointer handlers ran.
  const handleCanvasClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (!multiSelectMode) return;
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest(".react-flow__node") || target.closest(".react-flow__pane")) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [multiSelectMode],
  );

  const focusNode = useCallback(
    (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node) return;
      setNodes((current) =>
        current.map((item) => ({ ...item, selected: item.id === id })),
      );
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      const zoom = Math.max(reactFlow.getZoom(), 0.6);
      const centerX = node.position.x + nodeWidth(node) / 2;
      const centerY = node.position.y + nodeHeight(node) / 2 + 150;
      void reactFlow.setCenter(centerX, centerY, { zoom, duration: 360 });
      setContextMenu(null);
    },
    [reactFlow],
  );

  /* -------------------------------- Deletion ------------------------------- */
  const deleteNodes = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const set = new Set(ids);
      ids.forEach((id) => abortNode(id));
      setNodes((current) =>
        current
          .filter((node) => !set.has(node.id))
          .map((node) => {
            const groupId = getGroupId(node);
            if (groupId && set.has(groupId)) {
              const data = { ...(node.data as Record<string, unknown>) };
              delete data.groupId;
              return { ...node, data: data as CanvasNodeData };
            }
            return node;
          }),
      );
      setEdges((current) => current.filter((edge) => !set.has(edge.source) && !set.has(edge.target)));
      setContextMenu(null);
      setHoveredNodeId((current) => (current && set.has(current) ? null : current));
    },
    [abortNode],
  );

  const deleteNode = useCallback(
    (id: string) => {
      deleteNodes([id]);
    },
    [deleteNodes],
  );

  const deleteEdge = useCallback(
    (id: string) => {
      setEdges((current) => current.filter((edge) => edge.id !== id));
      setContextMenu(null);
      toast("已断开连线。", "success");
    },
    [toast],
  );

  const deleteSelection = useCallback(() => {
    const nodeIds = nodesRef.current.filter((node) => node.selected).map((node) => node.id);
    const edgeIds = new Set(edgesRef.current.filter((edge) => edge.selected).map((edge) => edge.id));
    if (nodeIds.length) deleteNodes(nodeIds);
    if (edgeIds.size) {
      setEdges((current) => current.filter((edge) => !edgeIds.has(edge.id)));
    }
  }, [deleteNodes]);

  /* ------------------------------ Node creation ---------------------------- */

  const addNode = useCallback(
    (kind: CreatableNodeKind, position?: XYPosition): string | null => {
      const at = findPositionForNewNode(kind, position);
      const node = createCanvasNodeByKind(kind, at);
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      setContextMenu(null);
      setCreateMenu(null);
      return node.id;
    },
    [findPositionForNewNode],
  );

  const addUploadedImage = useCallback(
    (url: string, position?: XYPosition): string => {
      const at = findPositionForNewNode("image", position);
      const slotId = uid("img");
      const node = createImageNode(
        at,
        defaultImageData("", {
          ratio: "1:1",
          uploadedUrl: url,
          imageUrl: url,
          images: [{ id: slotId, url, createdAt: Date.now() }],
          primaryImageId: slotId,
          source: "upload",
          status: "success",
        }),
        uid("image"),
      );
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      setContextMenu(null);
      setCreateMenu(null);
      return node.id;
    },
    [findPositionForNewNode],
  );

  const rememberAsset = useCallback(async (assetName: string, dataUrl: string) => {
    try {
      const asset: CanvasAssetRecord = {
        id: uid("asset"),
        name: assetName || "上传图片",
        dataUrl,
        createdAt: Date.now(),
      };
      await putAsset(asset);
    } catch {
      // Saving to the asset library is best-effort.
    }
  }, []);

  const uploadIntoImageNode = useCallback(
    async (id: string) => {
      const file = await pickImageFile();
      if (!file) return;
      try {
        const dataUrl = await fileToLosslessDataUrl(file);
        updateNodeData(id, (current) => {
          const image = current as ImageNodeData;
          const previous = image.images?.length ? image.images : [];
          const slot = { id: uid("img"), url: dataUrl, createdAt: Date.now() };
          return {
            ...image,
            uploadedUrl: dataUrl,
            imageUrl: dataUrl,
            images: [...previous, slot],
            primaryImageId: slot.id,
            source: "upload",
            status: "success",
            error: undefined,
          };
        });
        void rememberAsset(fileStem(file.name), dataUrl);
        toast("图片已载入节点，可直接生成或作为下游参考。", "success");
      } catch (error) {
        toast(getErrorMessage(error), "error");
      }
    },
    [rememberAsset, toast, updateNodeData],
  );

  const triggerUploadNew = useCallback(
    async (position?: XYPosition) => {
      const file = await pickImageFile();
      if (!file) return;
      try {
        const dataUrl = await fileToLosslessDataUrl(file);
        addUploadedImage(dataUrl, position);
        void rememberAsset(fileStem(file.name), dataUrl);
        toast("图片素材已添加到画布。", "success");
      } catch (error) {
        toast(getErrorMessage(error), "error");
      }
    },
    [addUploadedImage, rememberAsset, toast],
  );

  /* ------------------------------ Groups / copy ---------------------------- */
  const groupSelection = useCallback(() => {
    const ids = new Set(nodesRef.current.filter((node) => node.selected).map((node) => node.id));
    if (!canGroupSelectedNodes(ids, nodesRef.current)) {
      toast("请选择至少两个可打组的节点。", "info");
      return;
    }
    const result = groupNodes(ids, nodesRef.current, edgesRef.current);
    if (!result) return;
    setNodes(result.nodes);
    setEdges(result.edges);
    setContextMenu(null);
    toast("已打组，拖动组即可整体移动。", "success");
  }, [toast]);

  const ungroupSelection = useCallback(
    (idsArg?: string[]) => {
      const ids = new Set(idsArg ?? nodesRef.current.filter((node) => node.selected).map((node) => node.id));
      if (!canUngroupSelectedNodes(ids, nodesRef.current)) {
        toast("请选择分组或组内节点。", "info");
        return;
      }
      const result = ungroupNodes(ids, nodesRef.current);
      const remainingIds = new Set(result.nodes.map((node) => node.id));
      setNodes(result.nodes);
      setEdges((current) => current.filter((edge) => remainingIds.has(edge.source) && remainingIds.has(edge.target)));
      setContextMenu(null);
      toast("已解散分组。", "success");
    },
    [toast],
  );

  const duplicateNode = useCallback((id: string) => {
    const payload = buildDuplicatePayload(id, nodesRef.current, edgesRef.current);
    if (!payload) return;
    setNodes((current) => [
      ...current.map((node) => ({ ...node, selected: false })),
      ...payload.nodes,
    ]);
    if (payload.edges.length) setEdges((current) => [...current, ...payload.edges]);
    setContextMenu(null);
  }, []);

  const copySelection = useCallback(async () => {
    const ids = new Set(nodesRef.current.filter((node) => node.selected).map((node) => node.id));
    if (!ids.size) return;
    const fragment = buildCopyFragment(nodesRef.current, edgesRef.current, ids);
    if (!fragment) return;
    clipboardRef.current = fragment;
    toast(`已复制 ${fragment.nodes.length} 个节点。`, "success");
  }, [toast]);

  const pasteClipboard = useCallback(async () => {
    const fragment = clipboardRef.current;
    if (fragment) {
      const payload = pasteFragment(fragment, { x: 40, y: 40 });
      setNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        ...payload.nodes,
      ]);
      if (payload.edges.length) setEdges((current) => [...current, ...payload.edges]);
      setContextMenu(null);
      toast(`已粘贴 ${payload.nodes.length} 个节点。`, "success");
      return;
    }

    const position = getCanvasCenter();
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((type) => type.startsWith("image/"));
          if (!imageType) continue;
          const blob = await item.getType(imageType);
          const extension = imageType.split("/")[1] ?? "png";
          const file = new File([blob], `clipboard.${extension}`, { type: imageType });
          const dataUrl = await fileToLosslessDataUrl(file);
          addUploadedImage(dataUrl, position);
          toast("已从剪贴板添加图片。", "success");
          return;
        }
      }
    } catch {
      // Clipboard image permission may be denied; fall through to text.
    }
    try {
      const text = await navigator.clipboard?.readText?.();
      if (text && text.trim()) {
        const node = createNoteNode(position, {
          title: "剪贴板文本",
          content: text.trim().slice(0, 20000),
        });
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...node, selected: true },
        ]);
        toast("已从剪贴板添加便签。", "success");
        return;
      }
    } catch {
      // Ignore clipboard access errors.
    }
    toast("剪贴板为空或没有访问权限。", "info");
  }, [addUploadedImage, getCanvasCenter, toast]);

  const renameNode = useCallback(
    (id: string, title: string) => {
      updateNodeData(id, (data) => ({ ...(data as Record<string, unknown>), title }) as CanvasNodeData);
    },
    [updateNodeData],
  );

  const updateSettings = useCallback((patch: Partial<ProjectSettings>) => {
    if (patch.theme) {
      setTheme(patch.theme);
      const { theme: _theme, ...rest } = patch;
      if (Object.keys(rest).length === 0) return;
      setSettings((current) => ({ ...current, ...rest }));
      return;
    }
    setSettings((current) => ({ ...current, ...patch }));
  }, [setTheme]);

  const openRequestPreview = useCallback((id: string) => setPreviewNodeId(id), []);

  const moveIncomingEdge = useCallback((targetId: string, edgeId: string, direction: -1 | 1) => {
    setEdges((current) => {
      const incoming = current.filter((edge) => edge.target === targetId);
      const index = incoming.findIndex((edge) => edge.id === edgeId);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= incoming.length) return current;
      const otherId = incoming[swapIndex].id;
      const firstIndex = current.findIndex((edge) => edge.id === edgeId);
      const secondIndex = current.findIndex((edge) => edge.id === otherId);
      if (firstIndex < 0 || secondIndex < 0) return current;
      const next = [...current];
      [next[firstIndex], next[secondIndex]] = [next[secondIndex], next[firstIndex]];
      return next;
    });
  }, []);

  const tidyCanvas = useCallback(() => {
    if (!nodesRef.current.length) {
      toast("画布上还没有节点。", "info");
      return;
    }
    const nextNodes = tidyCanvasLayout(nodesRef.current, edgesRef.current, {
      direction: isNarrowScreen ? "vertical" : "horizontal",
    });
    setNodes(nextNodes);
    setContextMenu(null);
    setCreateMenu(null);
    setAppearanceOpen(false);
    toast("已整理画布。", "success");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void reactFlow.fitView({ padding: fitPadding, duration: 420, maxZoom: 1 });
      });
    });
  }, [fitPadding, isNarrowScreen, reactFlow, toast]);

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

  /* ------------------------------- Drag & drop ----------------------------- */
  const onDragStart = useCallback((event: DragEvent<HTMLButtonElement>, kind: string) => {
    event.dataTransfer.setData("application/x-mcyin-node", kind);
    event.dataTransfer.effectAllowed = "copy";
  }, []);

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    const types = event.dataTransfer.types;
    if (types.includes("application/x-mcyin-node") || types.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const raw = event.dataTransfer.getData("application/x-mcyin-node");
      if (raw) {
        event.preventDefault();
        const kind = raw as CanvasNodeKind;
        if (!["text", "image", "video", "note"].includes(kind)) return;
        const position = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
        addNode(kind as CreatableNodeKind, position);
        return;
      }

      const files = Array.from(event.dataTransfer.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      const position = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const targetNodeId =
        (event.target as HTMLElement | null)?.closest(".react-flow__node")?.getAttribute("data-id") ?? null;
      const targetNode = targetNodeId
        ? nodesRef.current.find((node) => node.id === targetNodeId) ?? null
        : null;

      void (async () => {
        for (const file of files) {
          if (file.type.startsWith("image/")) {
            try {
              const dataUrl = await fileToLosslessDataUrl(file);
              if (targetNode?.type === "image") {
                updateNodeData(targetNode.id, (current) => {
                  const image = current as ImageNodeData;
                  const previous = image.images?.length ? image.images : [];
                  const slot = { id: uid("img"), url: dataUrl, createdAt: Date.now() };
                  return {
                    ...image,
                    uploadedUrl: dataUrl,
                    imageUrl: dataUrl,
                    images: [...previous, slot],
                    primaryImageId: slot.id,
                    source: "upload",
                    status: "success",
                    error: undefined,
                  };
                });
                toast("图片已载入节点。", "success");
              } else {
                addUploadedImage(dataUrl, position);
                toast("图片已添加到画布。", "success");
              }
              void rememberAsset(fileStem(file.name), dataUrl);
            } catch (error) {
              toast(getErrorMessage(error), "error");
            }
          } else if (file.type.startsWith("text/") || /\.(txt|md|markdown)$/i.test(file.name)) {
            try {
              const text = await file.text();
              if (!text.trim()) continue;
              const node = createNoteNode(position, {
                title: fileStem(file.name) || "文本便签",
                content: text.slice(0, 20000),
              });
              setNodes((current) => [
                ...current.map((item) => ({ ...item, selected: false })),
                { ...node, selected: true },
              ]);
              toast(`已导入 ${file.name}。`, "success");
            } catch {
              toast(`读取文件 ${file.name} 失败。`, "error");
            }
          }
        }
      })();
    },
    [addNode, addUploadedImage, reactFlow, rememberAsset, toast, updateNodeData],
  );

  /* ------------------------------ Pointer actions -------------------------- */
  const handleNodeDragStart = useCallback(
    (_event: MouseEvent | TouchEvent, node: CanvasNode) => {
      beginGesture();
      setIsDragging(true);
      const selected = new Set(nodesRef.current.filter((item) => item.selected).map((item) => item.id));
      if (!selected.has(node.id)) selected.add(node.id);
      dragIdsRef.current = selected;
      setContextMenu(null);
      setCreateMenu(null);
      setHoveredNodeId(null);
    },
    [beginGesture],
  );

  const handleNodeDragStop = useCallback(() => {
    setIsDragging(false);
    const movedIds = dragIdsRef.current;
    dragIdsRef.current = new Set();
    const currentNodes = nodesRef.current;
    const resolved = movedIds.size ? resolveGroupMembership(movedIds, currentNodes) : currentNodes;
    if (resolved !== currentNodes) setNodes(resolved);
    endGesture({ nodes: resolved, edges: edgesRef.current });
  }, [endGesture]);

  const handleNodeMouseLeave = useCallback((nodeId: string) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      if (toolbarHoverRef.current) return;
      setHoveredNodeId((current) => (current === nodeId ? null : current));
    }, 160);
  }, []);

  const handleNodeContextMenu = useCallback((event: ReactMouseEvent, node: CanvasNode) => {
    const target = event.target instanceof Element ? event.target : null;
    const selectedCount = nodesRef.current.filter((item) => item.selected).length;
    const nodeSelected = nodesRef.current.some((item) => item.id === node.id && item.selected);
    if (
      target?.closest(
        "input, textarea, select, [contenteditable='true'], [data-canvas-text-result], [data-canvas-video-result]",
      ) &&
      !(nodeSelected && selectedCount > 1)
    ) {
      // Text fields, generated text results and video results keep the browser's native
      // context menu (copy / paste / save video / picture-in-picture). When multiple
      // nodes are box-selected, right-click on a selected node opens the canvas node
      // menu for the selection instead.
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setCreateMenu(null);
    setAppearanceOpen(false);
    setNodes((current) => {
      const isSelected = current.some((item) => item.id === node.id && item.selected);
      if (isSelected) return current;
      return current.map((item) => ({ ...item, selected: item.id === node.id }));
    });
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu({ type: "node", x: event.clientX, y: event.clientY, nodeId: node.id });
  }, []);

  const handleEdgeContextMenu = useCallback((event: ReactMouseEvent, edge: CanvasEdge) => {
    event.preventDefault();
    event.stopPropagation();
    setCreateMenu(null);
    setAppearanceOpen(false);
    setEdges((current) => current.map((item) => ({ ...item, selected: item.id === edge.id })));
    setNodes((current) =>
      current.some((node) => node.selected)
        ? current.map((node) => ({ ...node, selected: false }))
        : current,
    );
    setContextMenu({ type: "edge", x: event.clientX, y: event.clientY, edgeId: edge.id });
  }, []);

  const handleCanvasContextMenuCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const selectionActive =
      (event.buttons & 1) === 1 || Boolean(target?.closest(".react-flow__selection"));
    if (selectionActive) {
      // Right-clicking while dragging a marquee selection must not open a browser or
      // canvas context menu, nor interrupt the ongoing box selection. The pane keeps
      // its `.selection` tool class after the drag ends, so only the live selection
      // rectangle / held primary button counts as an active drag.
      event.preventDefault();
      event.stopPropagation();
      setContextMenu(null);
      setCreateMenu(null);
      return;
    }
    // Keep the browser context menu only where native actions make sense
    // (copy / paste / spellcheck in inputs, editable text and generated text results;
    // save video / picture-in-picture in video results).
    // Everything else inside the canvas shell—selection overlay, group container,
    // toolbars and non-input panel areas—must never fall back to the browser menu.
    if (
      !target ||
      target.closest(
        "input, textarea, select, [contenteditable='true'], [data-canvas-text-result], [data-canvas-video-result], [role='dialog'], [aria-modal='true']",
      )
    ) {
      return;
    }
    event.preventDefault();
  }, []);

  const handleSelectionContextMenu = useCallback(
    (event: ReactMouseEvent, selected: Array<{ id: string }>) => {
      event.preventDefault();
      event.stopPropagation();
      setCreateMenu(null);
      setAppearanceOpen(false);
      if (selected.length > 1) {
        setContextMenu({
          type: "selection",
          x: event.clientX,
          y: event.clientY,
          count: selected.length,
        });
        return;
      }
      const only = selected[0];
      if (!only || !nodesRef.current.some((node) => node.id === only.id)) {
        setContextMenu(null);
        return;
      }
      // Box-selecting a single node, or grouping a box selection, leaves React Flow's
      // nodes-selection overlay wrapped around one selected node (e.g. the new group).
      // Right-clicking that overlay must open the single node/group menu, not the
      // browser menu.
      setNodes((current) => {
        const onlySelected =
          current.some((node) => node.id === only.id && node.selected) &&
          current.every((node) => node.id === only.id || !node.selected);
        if (onlySelected) return current;
        return current.map((node) => ({ ...node, selected: node.id === only.id }));
      });
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      setContextMenu({
        type: "node",
        x: event.clientX,
        y: event.clientY,
        nodeId: only.id,
      });
    },
    [],
  );

  const handleWrapperDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (multiSelectMode) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          ".react-flow__node, .react-flow__edge, .react-flow__panel, [role='menu'], [data-node-panel], [data-node-toolbar], button, input, textarea, select, a",
        )
      ) {
        return;
      }
      if (!target.closest(".react-flow__pane")) return;
      const flow = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu(null);
      setAppearanceOpen(false);
      setCreateMenu({ x: event.clientX, y: event.clientY, flow });
    },
    [multiSelectMode, reactFlow],
  );

  const handleCreateFromConnection = useCallback(
    (kind: CreatableNodeKind) => {
      if (!createMenu) return;
      const targetId = createMenu.targetNodeId;
      if (targetId) {
        const target = nodesRef.current.find((node) => node.id === targetId);
        if (!target || kind === "video") return;
        const at = findPositionForNewNode(kind, createMenu.flow);
        const node = createCanvasNodeByKind(kind, at);
        const connection: Connection = {
          source: node.id,
          target: target.id,
          sourceHandle: "out",
          targetHandle: "in",
        };
        const check = validateConnection([...nodesRef.current, node], edgesRef.current, connection);
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...node, selected: true },
        ]);
        if (check.ok) {
          const edge = makeEdge(node.id, target.id);
          edge.sourceHandle = "out";
          edge.targetHandle = "in";
          setEdges((current) => [...current, edge]);
        } else if (check.reason) {
          toast(check.reason, "info");
        }
        setCreateMenu(null);
        return;
      }
      const sourceNodeId = createMenu.sourceNodeId;
      if (!sourceNodeId) return;
      const source = nodesRef.current.find((node) => node.id === sourceNodeId);
      if (!source || kind === "note") return;
      const at = findPositionForNewNode(kind, createMenu.flow);
      const node = createCanvasNodeByKind(kind, at);
      const connection: Connection = {
        source: source.id,
        target: node.id,
        sourceHandle: "out",
        targetHandle: "in",
      };
      const check = validateConnection([...nodesRef.current, node], edgesRef.current, connection);
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
      if (check.ok) {
        const edge = makeEdge(source.id, node.id);
        edge.sourceHandle = "out";
        edge.targetHandle = "in";
        setEdges((current) => [...current, edge]);
      } else if (check.reason) {
        toast(check.reason, "info");
      }
      setCreateMenu(null);
    },
    [createMenu, findPositionForNewNode, toast],
  );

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

  useEffect(
    () => () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    },
    [],
  );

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
  if (loadState === "loading") {
    return (
      <div className="canvas-shell flex h-dvh w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <LogoMark size={54} className="animate-pulse" />
          <div className="text-sm text-sand-400">正在载入画布…</div>
        </div>
      </div>
    );
  }

  if (loadState === "missing" || loadState === "error") {
    return (
      <div className="canvas-shell relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4">
        <div className="hero-grid pointer-events-none absolute inset-0" />
        <div className="relative w-full max-w-md rounded-2xl border border-ink-700 bg-ink-850/95 p-7 text-center shadow-2xl backdrop-blur-xl">
          <LogoMark size={50} className="mx-auto" />
          <h1 className="mt-4 font-display text-xl font-semibold text-cream">
            {loadState === "missing" ? "没有找到这张画布" : "载入画布时出了点问题"}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-sand-400">
            {loadState === "missing"
              ? "它可能已被删除，或者链接里的画布编号不正确。"
              : "本地存储暂时不可用，请刷新页面重试，或先返回我的画布。"}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="primary"
              leftIcon={<Plus size={15} />}
              loading={creatingBlank}
              onClick={() => void handleCreateBlankFromMissing()}
              data-testid="missing-create-blank"
            >
              新建空白画布
            </Button>
            <Link to="/projects">
              <Button variant="secondary">返回我的画布</Button>
            </Link>
          </div>
        </div>
      </div>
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
  const toolbarMedia = (() => {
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

  const minimapBg = theme === "light" ? "#fffdf9" : "#171314";
  const minimapMask = theme === "light" ? "rgba(246,241,233,0.72)" : "rgba(12,10,11,0.74)";
  const backgroundDotColor =
    theme === "light" ? "rgba(180,140,70,0.30)" : "rgba(250,213,81,0.16)";
  const backgroundLineColor =
    theme === "light" ? "rgba(180,140,70,0.18)" : "rgba(250,213,81,0.10)";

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
          <>
            <div
              className="fixed inset-0 z-[140] bg-black/55 backdrop-blur-[1px] sm:hidden"
              aria-hidden="true"
              data-testid="side-panel-backdrop"
              onClick={() => setSidePanelOpen(false)}
            />
            <SidePanel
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
          </>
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
            onConnectStart={(event) => {
              const point = "changedTouches" in event ? event.changedTouches[0] : event;
              if (!point) return;
              connectStartRef.current = {
                x: "clientX" in point ? point.clientX : 0,
                y: "clientY" in point ? point.clientY : 0,
              };
            }}
            onConnectEnd={(event, connectionState) => {
              const start = connectStartRef.current;
              connectStartRef.current = null;
              if (connectionState.toNode) {
                if (
                  connectionState.isValid === false &&
                  connectionState.fromNode &&
                  connectionState.fromHandle
                ) {
                  const fromNode = connectionState.fromNode;
                  const toNode = connectionState.toNode;
                  const fromHandle = connectionState.fromHandle;
                  const toHandle = connectionState.toHandle;
                  const forward = fromHandle.type === "source";
                  const candidate: Connection = forward
                    ? {
                        source: fromNode.id,
                        target: toNode.id,
                        sourceHandle: fromHandle.id ?? null,
                        targetHandle: toHandle?.id ?? null,
                      }
                    : {
                        source: toNode.id,
                        target: fromNode.id,
                        sourceHandle: toHandle?.id ?? null,
                        targetHandle: fromHandle.id ?? null,
                      };
                  const check = validateConnection(nodesRef.current, edgesRef.current, candidate);
                  if (!check.ok && check.reason) toast(check.reason, "info");
                }
                return;
              }
              const fromNode = connectionState.fromNode;
              if (!fromNode) return;
              const sourceNode = nodesRef.current.find((node) => node.id === fromNode.id);
              if (!sourceNode) return;
              const point =
                "changedTouches" in event ? event.changedTouches[0] : event;
              if (!point) return;
              const clientX = "clientX" in point ? point.clientX : 0;
              const clientY = "clientY" in point ? point.clientY : 0;
              if (start && Math.hypot(clientX - start.x, clientY - start.y) < 6) return;
              const flow = reactFlow.screenToFlowPosition({ x: clientX, y: clientY });
              setContextMenu(null);
              if (connectionState.fromHandle?.type === "target") {
                if (sourceNode.type === "note" || sourceNode.type === "group") return;
                setCreateMenu({ x: clientX, y: clientY, flow, targetNodeId: sourceNode.id });
                return;
              }
              if (sourceNode.type === "video") return;
              setCreateMenu({ x: clientX, y: clientY, flow, sourceNodeId: sourceNode.id });
            }}
            onNodeDragStart={handleNodeDragStart}
            onNodeDragStop={handleNodeDragStop}
            onMoveEnd={(_, nextViewport) => setViewport(nextViewport)}
            onInit={handleFlowInit}
            onNodeMouseEnter={(_, node) => {
              if (isDragging) return;
              if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
              setHoveredNodeId(node.id);
            }}
            onNodeMouseLeave={(_, node) => handleNodeMouseLeave(node.id)}
            onNodeContextMenu={(event, node) => handleNodeContextMenu(event, node)}
            onEdgeContextMenu={(event, edge) => handleEdgeContextMenu(event, edge)}
            onSelectionContextMenu={handleSelectionContextMenu}
            onEdgeDoubleClick={(event, edge) => {
              event.preventDefault();
              event.stopPropagation();
              deleteEdge(edge.id);
            }}
            onPaneContextMenu={(event) => {
              event.preventDefault();
              setCreateMenu(null);
              setAppearanceOpen(false);
              const flow = reactFlow.screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
              });
              setContextMenu({ type: "pane", x: event.clientX, y: event.clientY, flow });
            }}
            defaultViewport={initialViewport ?? { x: 0, y: 0, zoom: 0.9 }}
            fitView={shouldFitView}
            fitViewOptions={{ padding: fitPadding, maxZoom: 1 }}
            minZoom={0.05}
            maxZoom={5}
            deleteKeyCode={null}
            onlyRenderVisibleElements
            selectionOnDrag={effectiveTool === "select"}
            panOnDrag={effectiveTool === "pan" ? true : [1]}
            nodesDraggable={!multiSelectMode}
            nodesConnectable={!multiSelectMode}
            multiSelectionKeyCode={["Meta", "Control", "Shift"]}
            selectionKeyCode="Shift"
            panActivationKeyCode={null}
            panOnScroll={false}
            zoomOnScroll
            zoomOnPinch
            forceColorMode="dark"
            attributionPosition="bottom-left"
            proOptions={{ hideAttribution: false }}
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
                  nodeColor={(node) =>
                    node.type === "image"
                      ? "#DA8353"
                      : node.type === "video"
                        ? "#EEA43B"
                        : node.type === "text"
                          ? "#8FB3CD"
                          : node.type === "group"
                            ? "#94a3b8"
                            : "#FAD551"
                  }
                  nodeStrokeColor={minimapBg}
                  nodeStrokeWidth={2}
                  nodeBorderRadius={6}
                  style={{ width: 188, height: 124 }}
                />
              </Panel>
            )}
          </ReactFlow>

          {/* Empty-canvas helper */}
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
              <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-ink-700/80 bg-ink-850/90 p-6 text-center shadow-2xl backdrop-blur-xl">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                  <Sparkles size={20} />
                </div>
                <h2 className="mt-3.5 font-display text-base font-semibold text-cream">画布空空如也</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-sand-400">
                  从左侧工具栏添加文本、图片、视频或便签节点，双击空白也能快速创建。
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button size="sm" leftIcon={<Type size={14} />} onClick={() => addNode("text")}>
                    添加文本节点
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-center main toolbar */}
          <CanvasMainToolbar
            isNarrowScreen={isNarrowScreen}
            multiSelectMode={multiSelectMode}
            onToggleMultiSelectMode={toggleMultiSelectMode}
            tool={tool}
            effectiveTool={effectiveTool}
            onToggleTool={() => {
              setMultiSelectMode(false);
              setTool((current) => (current === "select" ? "pan" : "select"));
            }}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            hasSingleSelected={Boolean(singleSelected)}
            onFocusSelected={() => {
              if (singleSelected) focusNode(singleSelected.id);
            }}
            canGroup={canGroup}
            canUngroup={canUngroup}
            onGroup={groupSelection}
            onUngroup={() => ungroupSelection()}
            hasDeletableSelection={hasDeletableSelection}
            onDeleteSelection={deleteSelection}
            onTidy={tidyCanvas}
            appearanceOpen={appearanceOpen}
            onToggleAppearance={() => setAppearanceOpen((value) => !value)}
          />

          {appearanceOpen && (
            <div className="absolute bottom-[calc(68px_+_env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2">
              <CanvasAppearancePanel
                settings={{ ...settings, theme }}
                onUpdate={updateSettings}
                onClearCanvas={() => {
                  setAppearanceOpen(false);
                  setConfirmClearOpen(true);
                }}
              />
            </div>
          )}

          {/* Zoom / view controls */}
          <CanvasViewControls
            zoomPercent={Math.round(viewportLive.zoom * 100)}
            onZoomOut={() => void reactFlow.zoomOut({ duration: 160 })}
            onZoomReset={() => void reactFlow.zoomTo(1, { duration: 200 })}
            onZoomIn={() => void reactFlow.zoomIn({ duration: 160 })}
            onZoomChange={(percent) => void reactFlow.zoomTo(percent / 100, { duration: 0 })}
            onFitView={() => void reactFlow.fitView({ padding: fitPadding, duration: 300, maxZoom: 1 })}
            showMiniMap={showMiniMap}
            onToggleMiniMap={() => setShowMiniMap((value) => !value)}
            onOpenHelp={() => setHelpOpen(true)}
          />

          {/* Touch multi-select hint / actions */}
          {multiSelectMode && (
            <CanvasMultiSelectBar
              selectedCount={selectedNodes.length}
              totalCount={nodes.length}
              onToggleAll={() => {
                if (nodes.length > 0 && selectedNodes.length === nodes.length) clearSelection();
                else selectAll();
              }}
              onDone={() => setMultiSelectMode(false)}
            />
          )}

          {/* Center-bottom hint */}
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-ink-700/70 bg-ink-900/70 px-3.5 py-1.5 text-[11px] text-sand-500 backdrop-blur-md lg:flex">
            <span className="h-1 w-1 rounded-full bg-brand-300/80" />
            拖拽空白框选 · 滚轮缩放 · 右键菜单 · 双击空白创建节点
          </div>

          {/* Hover / selection toolbars */}
          {toolbarNode && toolbarPosition && (
            <NodeHoverToolbar
              node={toolbarNode}
              left={toolbarPosition.left}
              top={toolbarPosition.top}
              onMouseEnter={() => {
                toolbarHoverRef.current = true;
                if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
                setHoveredNodeId(toolbarNode.id);
              }}
              onMouseLeave={() => {
                toolbarHoverRef.current = false;
                setHoveredNodeId((current) => (current === toolbarNode.id && !selectedIds.has(toolbarNode.id) ? null : current));
              }}
              actions={{
                onInfo: () => setInfoNodeId(toolbarNode.id),
                onDownload: toolbarMedia
                  ? () => downloadUrl(toolbarMedia.url, toolbarMedia.filename)
                  : undefined,
                onView: toolbarMedia
                  ? () =>
                      openLightbox({
                        type: toolbarMedia.type,
                        url: toolbarMedia.url,
                        title: toolbarMedia.title,
                      })
                  : undefined,
                onRetry:
                  (toolbarNode.data as { status?: string }).status === "error"
                    ? () => void retryNode(toolbarNode.id)
                    : undefined,
                onDuplicate: () => duplicateNode(toolbarNode.id),
                onDelete: () => deleteNode(toolbarNode.id),
                onFocus: () => focusNode(toolbarNode.id),
                onUngroup:
                  toolbarNode.type === "group" || getGroupId(toolbarNode)
                    ? () => ungroupSelection([toolbarNode.id])
                    : undefined,
              }}
            />
          )}

          {selectionBounds && (
            <SelectionToolbar
              count={selectedNodes.length}
              left={selectionBounds.left}
              top={selectionBounds.top}
              minTop={multiSelectMode ? 118 : 68}
              canGroup={canGroup}
              canUngroup={canUngroup}
              onGroup={groupSelection}
              onUngroup={() => ungroupSelection()}
              onCopy={() => void copySelection()}
              onDelete={deleteSelection}
            />
          )}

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
          <Lightbox payload={lightbox} onClose={() => setLightbox(null)} />
          <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
          <NodeInfoModal node={infoNode} onClose={() => setInfoNodeId(null)} />
          <RequestPreviewModal nodeId={previewNodeId} onClose={() => setPreviewNodeId(null)} />
          <ConfirmDialog
            open={confirmClearOpen}
            title="清空画布"
            description="将移除画布上的全部节点与连线，且无法通过撤销恢复。确定继续吗？"
            confirmLabel="清空画布"
            danger
            onConfirm={clearCanvas}
            onClose={() => setConfirmClearOpen(false)}
            testId="clear-canvas-confirm"
          />
        </div>
      </div>
          </CanvasGraphContext.Provider>
        </CanvasPanelContext.Provider>
      </CanvasSettingsContext.Provider>
    </CanvasCommandsContext.Provider>
  );
}