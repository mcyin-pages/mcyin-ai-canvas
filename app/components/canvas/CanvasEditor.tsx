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
  type Viewport,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Link, useNavigate } from "react-router";
import {
  Copy,
  Download,
  Eraser,
  Group,
  Hand,
  Image as ImageIcon,
  Keyboard,
  KeyRound,
  LayoutGrid,
  ListChecks,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  Package,
  Palette,
  PanelLeft,
  Plus,
  Redo2,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Sun,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
  Video,
} from "lucide-react";

import { Brand, GithubMark, LogoMark } from "../Logo";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Lightbox } from "./modals/Lightbox";
import { HelpModal } from "./modals/HelpModal";
import {
  CanvasActionsContext,
  CanvasGraphContext,
  type CanvasActionsValue,
  type CreatableNodeKind,
} from "./CanvasActionsContext";
import { NoteNode } from "./nodes/NoteNode";
import { TextNode } from "./nodes/TextNode";
import { ImageNode } from "./nodes/ImageNode";
import { VideoNode } from "./nodes/VideoNode";
import { GroupNode } from "./nodes/GroupNode";
import { DisconnectableEdge } from "./edges/DisconnectableEdge";
import { CanvasMenu } from "./menus/CanvasMenu";
import { NodeHoverToolbar } from "./NodeHoverToolbar";
import { SelectionToolbar } from "./SelectionToolbar";
import { SidePanel } from "./SidePanel";
import { NodeInfoModal } from "./panels/NodeInfoModal";
import { RequestPreviewModal } from "./panels/RequestPreviewModal";
import { CanvasAppearancePanel } from "./panels/CanvasAppearancePanel";
import { useCanvasGeneration } from "./hooks/useCanvasGeneration";

import { useApiKey } from "../../context/ApiKeyContext";
import { useProjects } from "../../context/ProjectsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import type {
  CanvasAssetRecord,
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeKind,
  ImageNodeData,
  LightboxPayload,
  Project,
  ProjectSettings,
  VideoNodeData,
} from "../../lib/types";
import { getErrorMessage } from "../../lib/agnes";
import { GITHUB_REPO_URL } from "../../lib/constants";
import {
  NODE_ESTIMATES,
  compactEdges,
  compactNode,
  createImageNode,
  createNoteNode,
  createTextNode,
  createVideoNode,
  defaultImageData,
  defaultTextData,
  defaultVideoData,
  makeEdge,
  resetInterruptedTasks,
  DEFAULT_SETTINGS,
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
import { isEditableTarget } from "../../lib/shortcuts";
import { downloadProjectJson, putAsset } from "../../lib/storage";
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

const nodeDataObjectIds = new WeakMap<object, number>();
let nextNodeDataObjectId = 1;

function objectIdentity(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const key = value as object;
  let id = nodeDataObjectIds.get(key);
  if (!id) {
    id = nextNodeDataObjectId;
    nextNodeDataObjectId += 1;
    nodeDataObjectIds.set(key, id);
  }
  return id;
}

/**
 * Cheap change detector for auto-save: ignores selection/measurement-only
 * updates and uses data object identity instead of re-serializing embedded images.
 */
function autoSaveSignature(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  name: string,
  viewport: Viewport | undefined,
  settings: ProjectSettings,
): string {
  const chunks: string[] = [
    name.trim(),
    `${viewport?.x ?? ""},${viewport?.y ?? ""},${viewport?.zoom ?? ""}`,
    `${settings.backgroundMode ?? ""},${settings.showImageInfo ? 1 : 0},${settings.theme ?? ""}`,
  ];
  for (const node of nodes) {
    chunks.push(
      `n:${node.id}:${node.type}:${node.position.x},${node.position.y}:${node.width ?? ""}:${
        node.height ?? ""
      }:${node.hidden ? 1 : 0}:${node.zIndex ?? ""}:${node.style ? JSON.stringify(node.style) : ""}:${objectIdentity(
        node.data,
      )}`,
    );
  }
  for (const edge of edges) {
    chunks.push(
      `e:${edge.id}:${edge.source}:${edge.target}:${edge.sourceHandle ?? ""}:${edge.targetHandle ?? ""}:${
        edge.type ?? ""
      }:${objectIdentity(edge.data)}`,
    );
  }
  return chunks.join("|");
}

type SaveState = "saved" | "dirty" | "saving" | "error";

type ContextMenuState =
  | { type: "pane"; x: number; y: number; flow: XYPosition }
  | { type: "node"; x: number; y: number; nodeId: string }
  | { type: "edge"; x: number; y: number; edgeId: string }
  | { type: "selection"; x: number; y: number; count: number };

type CreateMenuState = {
  x: number;
  y: number;
  flow: XYPosition;
  sourceNodeId?: string;
  targetNodeId?: string;
};

const TOOL_ITEMS: Array<{
  kind: CreatableNodeKind;
  label: string;
  icon: typeof Type;
  testId: string;
  draggable: boolean;
}> = [
  { kind: "text", label: "文本生成", icon: Type, testId: "tool-text", draggable: true },
  { kind: "image", label: "图片生成", icon: ImageIcon, testId: "tool-image", draggable: true },
  { kind: "video", label: "视频生成", icon: Video, testId: "tool-video", draggable: true },
  { kind: "note", label: "灵感便签", icon: StickyNote, testId: "tool-note", draggable: true },
];

export function CanvasEditor({ projectId }: { projectId: string }) {
  return (
    <ReactFlowProvider key={projectId}>
      <CanvasEditorInner projectId={projectId} />
    </ReactFlowProvider>
  );
}

function CanvasEditorInner({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { getProject, saveProject, createProject } = useProjects();
  const { apiKey, hasKey, ensureApiKey, openKeyDialog } = useApiKey();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>();
  const viewportLive = useViewport();

  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [name, setName] = useState("");
  const [viewport, setViewport] = useState<Project["viewport"]>(undefined);
  const [initialViewport, setInitialViewport] = useState<Project["viewport"]>(undefined);
  const [shouldFitView, setShouldFitView] = useState(false);
  const [settings, setSettings] = useState<Required<ProjectSettings>>(DEFAULT_SETTINGS);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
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
  const nameRef = useRef(name);
  const viewportRef = useRef(viewport);
  const settingsRef = useRef(settings);
  const baseRef = useRef<Pick<Project, "createdAt" | "template" | "forkedFrom">>({
    createdAt: Date.now(),
  });
  const loadedRef = useRef(false);
  const skipNextDirtyRef = useRef(false);
  const lastAutoSaveSignatureRef = useRef<string>("");
  const needsViewportCheckRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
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
  nameRef.current = name;
  viewportRef.current = viewport;
  settingsRef.current = settings;

  const updateNodeData = useCallback(
    (
      id: string,
      patch: Record<string, unknown> | ((data: CanvasNodeData) => CanvasNodeData),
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

  const { canUndo, canRedo, undo, redo, resetHistory, beginGesture, endGesture } =
    useCanvasHistory({
      nodes,
      edges,
      ready: loadState === "ready",
      applySnapshot,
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

  /* ------------------------------ Load project ----------------------------- */
  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    setLoadState("loading");
    getProject(projectId)
      .then((project) => {
        if (cancelled) return;
        if (!project) {
          setLoadState("missing");
          return;
        }
        baseRef.current = {
          createdAt: project.createdAt,
          template: project.template,
          forkedFrom: project.forkedFrom,
        };
        const restoredNodes = resetInterruptedTasks(project.nodes);
        skipNextDirtyRef.current = true;
        setNodes(restoredNodes);
        setEdges(project.edges);
        setName(project.name);
        setViewport(project.viewport);
        setInitialViewport(project.viewport);
        setShouldFitView(!project.viewport);
        needsViewportCheckRef.current = Boolean(project.viewport);
        setSettings({ ...DEFAULT_SETTINGS, ...(project.settings ?? {}) });
        setLastSavedAt(project.updatedAt);
        setSaveState("saved");
        loadedRef.current = true;
        resetHistory(restoredNodes, project.edges);
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, getProject, resetHistory]);

  useEffect(() => {
    if (loadState === "ready") {
      document.title = `${name.trim() || "未命名画布"} · 小殷AI画布`;
    }
    return () => {
      document.title = "小殷AI画布 · mcyin-ai-canvas";
    };
  }, [name, loadState]);

  /**
   * A saved viewport belongs to the screen that produced it (e.g. the desktop sample
   * framing, or a project last opened on a wider window). If no node would actually be
   * on screen at that viewport, fit the flow instead of leaving the user on a blank canvas.
   */
  const handleFlowInit = useCallback(
    (instance: ReactFlowInstance<CanvasNode, CanvasEdge>) => {
      if (!needsViewportCheckRef.current) return;
      needsViewportCheckRef.current = false;
      const currentNodes = nodesRef.current;
      const wrapper = wrapperRef.current;
      if (!currentNodes.length || !wrapper) return;
      const viewport = instance.getViewport();
      const width = wrapper.clientWidth;
      const height = wrapper.clientHeight;
      if (!viewport.zoom || width <= 0 || height <= 0) return;

      const viewLeft = -viewport.x / viewport.zoom;
      const viewTop = -viewport.y / viewport.zoom;
      const viewRight = viewLeft + width / viewport.zoom;
      const viewBottom = viewTop + height / viewport.zoom;
      const hasVisibleNode = currentNodes.some((node) => {
        if (node.hidden) return false;
        const nodeLeft = node.position.x;
        const nodeTop = node.position.y;
        const overlapX =
          Math.min(nodeLeft + nodeWidth(node), viewRight) - Math.max(nodeLeft, viewLeft);
        const overlapY =
          Math.min(nodeTop + nodeHeight(node), viewBottom) - Math.max(nodeTop, viewTop);
        // Require a reasonably tappable chunk of the node to be on screen.
        return overlapX * viewport.zoom >= 36 && overlapY * viewport.zoom >= 36;
      });
      if (hasVisibleNode) return;

      const bounds = nodeBounds(currentNodes);
      const boundsWidth = Math.max(1, bounds.right - bounds.left);
      const boundsHeight = Math.max(1, bounds.bottom - bounds.top);
      const resolvePadding = (value: string, size: number) =>
        value.endsWith("%") ? (parseFloat(value) / 100) * size : parseFloat(value) || 0;
      const padTop = resolvePadding(fitPadding.top, height);
      const padRight = resolvePadding(fitPadding.right, width);
      const padBottom = resolvePadding(fitPadding.bottom, height);
      const padLeft = resolvePadding(fitPadding.left, width);
      const availableWidth = Math.max(1, width - padLeft - padRight);
      const availableHeight = Math.max(1, height - padTop - padBottom);
      const zoom = Math.min(
        1,
        Math.max(0.05, Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight)),
      );
      const x = padLeft + (availableWidth - boundsWidth * zoom) / 2 - bounds.left * zoom;
      const y = padTop + (availableHeight - boundsHeight * zoom) / 2 - bounds.top * zoom;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          void instance.setViewport({ x, y, zoom }, { duration: 0 });
        });
      });
    },
    [fitPadding],
  );

  /* ------------------------------ Persistence ------------------------------ */
  const buildSnapshot = useCallback((): Project => {
    return {
      id: projectId,
      name: nameRef.current.trim() || "未命名画布",
      createdAt: baseRef.current.createdAt,
      updatedAt: Date.now(),
      nodes: nodesRef.current.map(compactNode),
      edges: compactEdges(edgesRef.current),
      viewport: viewportRef.current,
      template: baseRef.current.template,
      forkedFrom: baseRef.current.forkedFrom,
      settings: settingsRef.current,
    };
  }, [projectId]);

  const flushSaveRef = useRef<() => Promise<void>>(async () => {});

  const flushSave = useCallback(async () => {
    if (!loadedRef.current) return;
    if (savingRef.current) {
      pendingSaveRef.current = true;
      return;
    }
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    savingRef.current = true;
    pendingSaveRef.current = false;
    setSaveState("saving");
    const snapshot = buildSnapshot();
    try {
      await saveProject(snapshot);
      if (loadedRef.current) {
        setLastSavedAt(snapshot.updatedAt);
        setSaveState(pendingSaveRef.current ? "dirty" : "saved");
      }
    } catch (error) {
      if (loadedRef.current) {
        setSaveState("error");
        toast(`保存失败：${getErrorMessage(error)}`, "error");
      }
    } finally {
      savingRef.current = false;
      if (pendingSaveRef.current && loadedRef.current) {
        pendingSaveRef.current = false;
        window.setTimeout(() => void flushSaveRef.current(), 60);
      }
    }
  }, [buildSnapshot, saveProject, toast]);

  flushSaveRef.current = flushSave;

  const scheduleSave = useCallback(() => {
    if (!loadedRef.current) return;
    setSaveState("dirty");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSaveRef.current();
    }, 650);
  }, []);

  useEffect(() => {
    if (loadState !== "ready" || !loadedRef.current) return;
    const signature = autoSaveSignature(nodes, edges, name, viewport, settings);
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      lastAutoSaveSignatureRef.current = signature;
      return;
    }
    if (signature === lastAutoSaveSignatureRef.current) return;
    lastAutoSaveSignatureRef.current = signature;
    scheduleSave();
  }, [nodes, edges, name, viewport, settings, loadState, scheduleSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      abortAll();
      if (loadedRef.current) {
        loadedRef.current = false;
        const snapshot = buildSnapshot();
        void saveProject(snapshot).catch(() => undefined);
      }
    };
  }, [abortAll, buildSnapshot, saveProject]);

  /* ----------------------------- Node/edge changes ------------------------- */
  const onNodesChange: OnNodesChange<CanvasNode> = useCallback((changes) => {
    setNodes((current) => {
      let next = changes.applyTo(current);
      const movedIds = new Set<string>();
      for (const change of changes) {
        if (change.type === "position" && change.position) movedIds.add(change.id);
      }
      for (const change of changes) {
        if (change.type !== "position" || !change.position) continue;
        const original = current.find((node) => node.id === change.id);
        if (!original || original.type !== "group") continue;
        const dx = change.position.x - original.position.x;
        const dy = change.position.y - original.position.y;
        if (!dx && !dy) continue;
        next = next.map((node) => {
          if (node.id === change.id || movedIds.has(node.id)) return node;
          if (getGroupId(node) !== change.id) return node;
          return { ...node, position: { x: node.position.x + dx, y: node.position.y + dy } };
        });
      }
      return next;
    });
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
  const getCanvasCenter = useCallback((): XYPosition => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const centerY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    return reactFlow.screenToFlowPosition({ x: centerX, y: centerY });
  }, [reactFlow]);

  const findPositionForNewNode = useCallback(
    (kind: CanvasNodeKind, preferred?: XYPosition): XYPosition => {
      const size = NODE_ESTIMATES[kind];
      if (preferred) return preferred;

      const rect = wrapperRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const centerY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const center = reactFlow.screenToFlowPosition({ x: centerX, y: centerY });
      const start = { x: center.x - size.w / 2, y: center.y - size.h / 2 };

      const gap = 40;
      const existing = nodesRef.current.map((node) => ({
        x: node.position.x,
        y: node.position.y,
        w: nodeWidth(node),
        h: nodeHeight(node),
      }));
      const overlaps = (x: number, y: number) =>
        existing.some(
          (box) =>
            !(
              x + size.w + gap <= box.x ||
              x >= box.x + box.w + gap ||
              y + size.h + gap <= box.y ||
              y >= box.y + box.h + gap
            ),
        );

      const stepX = size.w + 56;
      const stepY = size.h + 56;
      const offsets: Array<[number, number]> = [
        [0, 0],
        [stepX, 0],
        [-stepX, 0],
        [0, stepY],
        [0, -stepY],
        [stepX, stepY],
        [-stepX, stepY],
        [stepX, -stepY],
        [-stepX, -stepY],
        [stepX * 2, 0],
        [-stepX * 2, 0],
        [0, stepY * 2],
        [0, -stepY * 2],
      ];

      let position = start;
      for (const [dx, dy] of offsets) {
        const candidate = { x: start.x + dx, y: start.y + dy };
        if (!overlaps(candidate.x, candidate.y)) {
          position = candidate;
          break;
        }
      }

      if (rect && nodesRef.current.length > 0) {
        const vp = reactFlow.getViewport();
        const left = -vp.x / vp.zoom;
        const top = -vp.y / vp.zoom;
        const right = (rect.width - vp.x) / vp.zoom;
        const bottom = (rect.height - vp.y) / vp.zoom;
        const padLeft = 78 / vp.zoom;
        const padTop = 76 / vp.zoom;
        const padRight = 28 / vp.zoom;
        const padBottom = 88 / vp.zoom;
        const fullyVisible =
          position.x >= left + padLeft &&
          position.y >= top + padTop &&
          position.x + size.w <= right - padRight &&
          position.y + size.h <= bottom - padBottom;
        if (!fullyVisible) {
          const targetX = position.x + size.w / 2;
          const targetY = position.y + size.h / 2;
          window.setTimeout(() => {
            void reactFlow.setCenter(targetX, targetY, { zoom: vp.zoom, duration: 260 });
          }, 20);
        }
      }
      return position;
    },
    [reactFlow],
  );

  const createNodeByKind = useCallback(
    (kind: CreatableNodeKind, at: XYPosition): CanvasNode => {
      if (kind === "text") return createTextNode(at, defaultTextData(""));
      if (kind === "image") return createImageNode(at, defaultImageData("", { ratio: "16:9" }));
      if (kind === "video") return createVideoNode(at, defaultVideoData());
      return createNoteNode(at, { title: "灵感便签", content: "" });
    },
    [],
  );

  const addNode = useCallback(
    (kind: CreatableNodeKind, position?: XYPosition): string | null => {
      const at = findPositionForNewNode(kind, position);
      const node = createNodeByKind(kind, at);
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
    [createNodeByKind, findPositionForNewNode],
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
      target?.closest("input, textarea, select, [contenteditable='true'], [data-canvas-text-result]") &&
      !(nodeSelected && selectedCount > 1)
    ) {
      // Text fields and generated text results keep the browser's native context menu
      // (copy / paste / spellcheck). When multiple nodes are box-selected, right-click
      // on a selected node opens the canvas node menu for the selection instead.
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
    // Keep the browser context menu only where native text actions make sense
    // (copy / paste / spellcheck in inputs, editable text and generated text results).
    // Everything else inside the canvas shell—selection overlay, group container,
    // toolbars and non-input panel areas—must never fall back to the browser menu.
    if (
      !target ||
      target.closest(
        "input, textarea, select, [contenteditable='true'], [data-canvas-text-result], [role='dialog'], [aria-modal='true']",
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
        const node = createNodeByKind(kind, at);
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
      const node = createNodeByKind(kind, at);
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
    [createMenu, createNodeByKind, findPositionForNewNode, toast],
  );

  /* -------------------------------- Keyboard ------------------------------- */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("[role='dialog']")) return;
      if (document.querySelector("[role='menu']")) return;
      const target = event.target instanceof Element ? event.target : null;
      if (event.key === "Control") {
        if (!isEditableTarget(event.target)) setCtrlHeld(true);
        return;
      }
      if (event.code === "Space") {
        if (target?.closest("button, input, textarea, select, a, [contenteditable='true']")) return;
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if (isEditableTarget(event.target)) return;
      if (target?.closest("[role='menu']")) return;

      const key = event.key.toLowerCase();
      const mod = event.metaKey || event.ctrlKey;

      if (mod && !event.altKey && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && !event.altKey && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && !event.altKey && key === "a") {
        event.preventDefault();
        selectAll();
        return;
      }
      if (mod && !event.altKey && key === "g") {
        event.preventDefault();
        if (event.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }
      if (mod && !event.altKey && key === "c") {
        if (window.getSelection()?.toString()) return;
        event.preventDefault();
        void copySelection();
        return;
      }
      if (mod && !event.altKey && key === "v") {
        event.preventDefault();
        void pasteClipboard();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelection();
        return;
      }
      if (event.key === "Escape") {
        clearSelection();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control") setCtrlHeld(false);
      if (event.code === "Space") setSpaceHeld(false);
    };

    const handleBlur = () => {
      setSpaceHeld(false);
      setCtrlHeld(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [
    clearSelection,
    copySelection,
    deleteSelection,
    groupSelection,
    pasteClipboard,
    redo,
    selectAll,
    undo,
    ungroupSelection,
  ]);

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
  const graphValue = useMemo(() => ({ nodes, edges }), [nodes, edges]);

  const actionsValue = useMemo<CanvasActionsValue>(
    () => ({
      settings,
      panelNodeId,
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
      openNodeInfo: (id: string) => setInfoNodeId(id),
      openRequestPreview,
      beginHistoryGesture: beginGesture,
      endHistoryGesture: endGesture,
      updateSettings,
      moveIncomingEdge,
    }),
    [
      settings,
      panelNodeId,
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

  const menuNode =
    contextMenu?.type === "node"
      ? nodes.find((node) => node.id === contextMenu.nodeId) ?? null
      : null;
  const menuEdge =
    contextMenu?.type === "edge"
      ? edges.find((edge) => edge.id === contextMenu.edgeId) ?? null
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
    <CanvasActionsContext.Provider value={actionsValue}>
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
          <header className="absolute inset-x-0 top-0 z-30 flex h-[60px] items-center gap-2 border-b border-white/[0.06] bg-ink-950/72 px-3 backdrop-blur-xl sm:px-4">
            <button
              type="button"
              onClick={() => setSidePanelOpen((value) => !value)}
              aria-label={sidePanelOpen ? "收起创作面板" : "打开创作面板"}
              title="创作面板：节点库 / 资产 / 提示词 / 搜索"
              data-testid="toggle-side-panel"
              aria-pressed={sidePanelOpen}
              className={
                sidePanelOpen
                  ? "focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-300/40 bg-brand-300/12 text-brand-200 transition"
                  : "focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
              }
            >
              <PanelLeft size={16} />
            </button>
            <div className="hidden md:block">
              <Brand size={30} />
            </div>
            <div className="md:hidden">
              <Brand size={30} compact />
            </div>
            <div className="mx-1 hidden h-5 w-px bg-ink-700 sm:block" />
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                onBlur={() => {
                  if (!name.trim()) setName("未命名画布");
                }}
                maxLength={48}
                aria-label="画布名称"
                data-testid="project-name-input"
                style={{ width: `${Math.min(30, Math.max(8, name.length * 1.08 + 2))}em` }}
                className="focus-ring min-w-[8em] max-w-[38vw] truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13.5px] font-semibold text-cream outline-none transition hover:border-ink-700 hover:bg-ink-900/70 focus:border-brand-300/45 focus:bg-ink-900/85"
              />
              <span
                data-testid="save-status"
                title={saveTime ? `最近保存 ${saveTime}` : undefined}
                className={
                  saveState === "error"
                    ? "hidden items-center gap-1.5 rounded-full border border-red-400/25 bg-red-500/10 px-2 py-1 text-[10.5px] text-red-200 sm:inline-flex"
                    : "hidden items-center gap-1.5 rounded-full border border-ink-700/70 bg-ink-900/55 px-2 py-1 text-[10.5px] text-sand-400 sm:inline-flex"
                }
              >
                <span
                  className={
                    saveState === "error"
                      ? "h-1.5 w-1.5 rounded-full bg-red-400"
                      : saveState === "saved"
                        ? "h-1.5 w-1.5 rounded-full bg-emerald-400"
                        : "h-1.5 w-1.5 animate-pulse rounded-full bg-brand-300"
                  }
                />
                {saveLabel}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="canvas-github-link"
                aria-label="GitHub 仓库"
                title="在 GitHub 查看源码"
                className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-700/80 bg-ink-900/60 px-2.5 text-xs font-medium text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
              >
                <GithubMark size={14} />
                <span className="hidden sm:inline">GitHub</span>
              </a>
              <button
                type="button"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                data-testid="canvas-theme-toggle"
                aria-label={theme === "light" ? "切换到深色模式" : "切换到浅色模式"}
                title={theme === "light" ? "切换到深色模式" : "切换到浅色模式"}
                className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
              >
                {theme === "light" ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button
                type="button"
                onClick={handleExport}
                aria-label="导出项目 JSON"
                title="导出项目 JSON（不含 API Key）"
                data-testid="export-project"
                className="focus-ring hidden h-9 w-9 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 sm:inline-flex"
              >
                <Download size={15} />
              </button>
              <Link
                to="/projects"
                data-testid="nav-projects"
                className="focus-ring hidden h-9 items-center gap-1.5 rounded-xl border border-ink-700/80 bg-ink-900/60 px-2.5 text-xs font-medium text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 lg:inline-flex"
                title="我的画布"
              >
                <LayoutGrid size={14} />
                我的画布
              </Link>
              <button
                type="button"
                onClick={() => openKeyDialog()}
                data-testid="canvas-api-key"
                className={
                  hasKey
                    ? "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-2.5 text-xs font-medium text-emerald-200 transition hover:border-emerald-400/35"
                    : "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-brand-300/35 bg-brand-300/10 px-2.5 text-xs font-medium text-brand-200 transition hover:bg-brand-300/15"
                }
                title={hasKey ? "API Key 已保存，点击管理" : "设置 API Key"}
              >
                {hasKey ? <ShieldCheck size={14} /> : <KeyRound size={14} />}
                <span className="hidden xs:inline">{hasKey ? "API 已连接" : "设置 Key"}</span>
              </button>
            </div>
          </header>

          {/* Left tool palette */}
          <aside
            className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1 rounded-2xl border border-ink-600/80 bg-ink-850/90 p-1.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl max-sm:left-2 max-sm:gap-0.5 max-sm:p-1"
            aria-label="节点工具栏"
          >
            {TOOL_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.kind}
                  type="button"
                  draggable={item.draggable}
                  onDragStart={(event) => onDragStart(event, item.kind)}
                  onClick={() => addNode(item.kind)}
                  data-testid={item.testId}
                  aria-label={`添加${item.label}节点`}
                  className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
                >
                  <Icon size={17} />
                  <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden whitespace-nowrap rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
                    {item.label}
                    <span className="ml-1.5 text-sand-500">点击或拖入</span>
                  </span>
                </button>
              );
            })}
            <div className="my-0.5 h-px w-full bg-ink-700/80" />
            <button
              type="button"
              onClick={() => void triggerUploadNew()}
              data-testid="tool-upload"
              aria-label="上传图片素材"
              className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
            >
              <Upload size={17} />
              <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden whitespace-nowrap rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
                上传图片素材
              </span>
            </button>
          </aside>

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
          <div className="absolute bottom-[calc(16px_+_env(safe-area-inset-bottom))] left-1/2 z-20 flex max-w-[calc(100vw-12px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl border border-ink-600/85 bg-ink-850/90 p-1 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {isNarrowScreen ? (
              <button
                type="button"
                onClick={toggleMultiSelectMode}
                data-testid="multi-select-toggle"
                aria-label={multiSelectMode ? "退出多选模式" : "开启多选模式"}
                aria-pressed={multiSelectMode}
                title="多选模式：点选多个节点后打组、复制或删除"
                className={
                  multiSelectMode
                    ? "focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-300/15 px-2 text-[11.5px] font-medium text-brand-200 transition"
                    : "focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
                }
              >
                <ListChecks size={14} />
                多选
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode(false);
                  setTool((current) => (current === "select" ? "pan" : "select"));
                }}
                data-testid="tool-toggle"
                aria-label={tool === "select" ? "当前：选择 / 框选工具，点击切换为移动工具" : "当前：移动工具，点击切换为选择工具"}
                title={
                  tool === "select"
                    ? "选择 / 框选工具（按住 Space 或 Ctrl 临时平移）"
                    : "移动工具（按住 Space 或 Ctrl 临时框选）"
                }
                className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
              >
                {effectiveTool === "select" ? <MousePointer2 size={14} /> : <Hand size={14} />}
                <span className="hidden sm:inline">{effectiveTool === "select" ? "选择" : "移动"}</span>
              </button>
            )}
            <div className="mx-0.5 h-5 w-px bg-ink-700" />
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              aria-label="撤销"
              title="撤销（Ctrl/Cmd+Z）"
              data-testid="undo"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              aria-label="重做"
              title="重做（Ctrl/Cmd+Shift+Z）"
              data-testid="redo"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Redo2 size={14} />
            </button>
            <div className="mx-0.5 h-5 w-px bg-ink-700" />
            <button
              type="button"
              onClick={() => {
                if (singleSelected) focusNode(singleSelected.id);
              }}
              disabled={!singleSelected}
              aria-label="居中聚焦选中节点"
              title="居中聚焦选中节点"
              data-testid="focus-selected"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
            >
              <LocateFixed size={14} />
            </button>
            <button
              type="button"
              onClick={groupSelection}
              disabled={!canGroup}
              aria-label="将选中节点打组"
              title="打组（Ctrl/Cmd+G）"
              data-testid="toolbar-group"
              className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
            >
              <Group size={14} />
            </button>
            <button
              type="button"
              onClick={() => ungroupSelection()}
              disabled={!canUngroup}
              aria-label="解散选中的组"
              title="解散分组（Ctrl/Cmd+Shift+G）"
              data-testid="toolbar-ungroup"
              className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
            >
              <Ungroup size={14} />
            </button>
            <button
              type="button"
              onClick={deleteSelection}
              disabled={!hasDeletableSelection}
              aria-label="删除选中内容"
              title="删除选中节点或连线（Delete）"
              data-testid="toolbar-delete"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-red-500/15 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Trash2 size={14} />
            </button>
            <div className="mx-0.5 h-5 w-px bg-ink-700" />
            <button
              type="button"
              onClick={tidyCanvas}
              aria-label="整理画布"
              title="整理画布：按连线自动排布节点并适应视图"
              data-testid="tidy-canvas"
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
            >
              <LayoutGrid size={14} />
              <span className="hidden sm:inline">整理画布</span>
            </button>
            <div className="mx-0.5 h-5 w-px bg-ink-700" />
            <button
              type="button"
              data-appearance-toggle
              onClick={() => setAppearanceOpen((value) => !value)}
              aria-label="画布外观"
              aria-pressed={appearanceOpen}
              title="画布外观：主题 / 网格 / 图片信息"
              data-testid="appearance-toggle"
              className={
                appearanceOpen
                  ? "focus-ring flex h-8 w-8 items-center justify-center rounded-lg bg-brand-300/12 text-brand-200 transition"
                  : "focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
              }
            >
              <Palette size={14} />
            </button>
          </div>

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
          <div className="absolute bottom-[calc(16px_+_env(safe-area-inset-bottom))] left-3 z-20 flex items-center gap-0.5 rounded-xl border border-ink-600/85 bg-ink-850/90 p-1 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl max-sm:bottom-[calc(78px_+_env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => void reactFlow.zoomOut({ duration: 160 })}
              aria-label="缩小画布"
              title="缩小"
              data-testid="zoom-out"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              onClick={() => void reactFlow.zoomTo(1, { duration: 200 })}
              aria-label="重置缩放为 100%"
              title="重置为 100%"
              data-testid="zoom-reset"
              className="focus-ring h-8 min-w-[50px] rounded-lg px-1 font-mono text-[11px] text-sand-200 transition hover:bg-ink-750"
            >
              {Math.round(viewportLive.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => void reactFlow.zoomIn({ duration: 160 })}
              aria-label="放大画布"
              title="放大"
              data-testid="zoom-in"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
            >
              <Plus size={14} />
            </button>
            <input
              type="range"
              min={5}
              max={500}
              step={1}
              value={Math.round(viewportLive.zoom * 100)}
              onChange={(event) => void reactFlow.zoomTo(Number(event.target.value) / 100, { duration: 0 })}
              aria-label="缩放滑杆"
              title="缩放滑杆"
              data-testid="zoom-slider"
              className="brand-range mx-1 hidden w-20 sm:block"
            />
            <div className="mx-0.5 h-5 w-px bg-ink-700" />
            <button
              type="button"
              onClick={() => void reactFlow.fitView({ padding: fitPadding, duration: 300, maxZoom: 1 })}
              aria-label="适应画布"
              title="适应画布"
              data-testid="fit-view"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
            >
              <Maximize2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => setShowMiniMap((value) => !value)}
              aria-label={showMiniMap ? "隐藏小地图" : "显示小地图"}
              aria-pressed={showMiniMap}
              title={showMiniMap ? "隐藏小地图" : "显示小地图"}
              data-testid="toggle-minimap"
              className={
                showMiniMap
                  ? "focus-ring flex h-8 w-8 items-center justify-center rounded-lg bg-brand-300/12 text-brand-200 transition hover:bg-brand-300/20 max-sm:hidden"
                  : "focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream max-sm:hidden"
              }
            >
              <MapIcon size={14} />
            </button>
            <div className="mx-0.5 h-5 w-px bg-ink-700 max-sm:hidden" />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="画布指南与快捷键"
              title="画布指南与快捷键"
              data-testid="open-help"
              className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream sm:flex"
            >
              <Keyboard size={15} />
            </button>
          </div>

          {/* Touch multi-select hint / actions */}
          {multiSelectMode && (
            <div
              data-testid="multi-select-bar"
              className="absolute left-1/2 top-[68px] z-30 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full border border-brand-300/40 bg-ink-850/95 py-1 pl-3 pr-1 text-[11.5px] font-medium text-sand-200 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
            >
              <ListChecks size={13} className="shrink-0 text-brand-300" />
              <span className="whitespace-nowrap px-1" data-testid="multi-select-count">
                多选模式 · 已选 {selectedNodes.length} 个
              </span>
              <button
                type="button"
                onClick={() => {
                  if (nodes.length > 0 && selectedNodes.length === nodes.length) clearSelection();
                  else selectAll();
                }}
                data-testid="multi-select-all"
                className="focus-ring inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[11.5px] text-brand-200 transition hover:bg-brand-300/12"
              >
                {nodes.length > 0 && selectedNodes.length === nodes.length ? "取消全选" : "全选"}
              </button>
              <button
                type="button"
                onClick={() => setMultiSelectMode(false)}
                data-testid="multi-select-done"
                className="focus-ring inline-flex h-7 shrink-0 items-center rounded-full bg-brand-300 px-2.5 text-[11.5px] font-semibold text-ink-950 transition hover:brightness-105"
              >
                完成
              </button>
            </div>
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

          {/* Context menu */}
          {contextMenu?.type === "pane" && (
            <CanvasMenu
              x={contextMenu.x}
              y={contextMenu.y}
              title="画布"
              testId="pane-context-menu"
              onClose={() => setContextMenu(null)}
              items={[
                { type: "item", id: "add-text", label: "添加文本生成", icon: <Type size={13} />, onSelect: () => addNode("text", contextMenu.flow) },
                { type: "item", id: "add-image", label: "添加图片生成", icon: <ImageIcon size={13} />, onSelect: () => addNode("image", contextMenu.flow) },
                { type: "item", id: "add-video", label: "添加视频生成", icon: <Video size={13} />, onSelect: () => addNode("video", contextMenu.flow) },
                { type: "item", id: "add-note", label: "添加灵感便签", icon: <StickyNote size={13} />, onSelect: () => addNode("note", contextMenu.flow) },
                { type: "item", id: "upload-image", label: "上传图片", icon: <Upload size={13} />, onSelect: () => void triggerUploadNew(contextMenu.flow) },
                { type: "separator", id: "sep-1" },
                { type: "item", id: "paste", label: "粘贴", icon: <Package size={13} />, shortcut: "Ctrl+V", onSelect: () => void pasteClipboard() },
                { type: "item", id: "select-all", label: "全选节点", shortcut: "Ctrl+A", onSelect: selectAll },
                { type: "item", id: "tidy", label: "整理画布", icon: <LayoutGrid size={13} />, onSelect: tidyCanvas },
                { type: "item", id: "fit-view", label: "适应画布", icon: <Maximize2 size={13} />, onSelect: () => void reactFlow.fitView({ padding: fitPadding, duration: 300, maxZoom: 1 }) },
              ]}
            />
          )}

          {contextMenu?.type === "selection" && selectedNodes.length > 1 && (
            <CanvasMenu
              x={contextMenu.x}
              y={contextMenu.y}
              title={`已选 ${selectedNodes.length} 个节点`}
              testId="selection-context-menu"
              onClose={() => setContextMenu(null)}
              items={[
                ...(canGroup
                  ? [{ type: "item" as const, id: "group", label: "打组", icon: <Group size={13} />, shortcut: "Ctrl+G", onSelect: groupSelection }]
                  : []),
                ...(canUngroup
                  ? [{ type: "item" as const, id: "ungroup", label: "解散分组", icon: <Ungroup size={13} />, shortcut: "Ctrl+Shift+G", onSelect: () => ungroupSelection() }]
                  : []),
                { type: "item", id: "copy", label: "复制", icon: <Copy size={13} />, shortcut: "Ctrl+C", onSelect: () => void copySelection() },
                { type: "separator", id: "sep-1" },
                { type: "item", id: "delete", label: `删除选中（${selectedNodes.length} 个）`, icon: <Trash2 size={13} />, danger: true, shortcut: "Delete", onSelect: deleteSelection },
              ]}
            />
          )}

          {contextMenu?.type === "node" && menuNode && (
            <CanvasMenu
              x={contextMenu.x}
              y={contextMenu.y}
              title={getNodeTitle(menuNode.type ?? "note", menuNode.data)}
              testId="node-context-menu"
              onClose={() => setContextMenu(null)}
              items={[
                { type: "item", id: "duplicate", label: "创建副本", icon: <Copy size={13} />, onSelect: () => duplicateNode(menuNode.id) },
                { type: "item", id: "copy", label: "复制", icon: <Copy size={13} />, shortcut: "Ctrl+C", onSelect: () => void copySelection() },
                ...(menuNode.type === "image" && (menuNode.data as ImageNodeData).imageUrl
                  ? [
                      {
                        type: "item" as const,
                        id: "view-image",
                        label: "查看大图",
                        icon: <Maximize2 size={13} />,
                        onSelect: () =>
                          openLightbox({
                            type: "image",
                            url: (menuNode.data as ImageNodeData).imageUrl!,
                            title: (menuNode.data as ImageNodeData).prompt || "图片预览",
                          }),
                      },
                      {
                        type: "item" as const,
                        id: "download-image",
                        label: "下载图片",
                        icon: <Download size={13} />,
                        onSelect: () =>
                          downloadUrl(
                            (menuNode.data as ImageNodeData).imageUrl!,
                            `mcyin-image-${menuNode.id}.png`,
                          ),
                      },
                    ]
                  : []),
                ...((menuNode.data as { status?: string }).status === "error"
                  ? [
                      {
                        type: "item" as const,
                        id: "retry",
                        label: "重新生成",
                        icon: <Sparkles size={13} />,
                        onSelect: () => void retryNode(menuNode.id),
                      },
                    ]
                  : []),
                { type: "item", id: "focus", label: "居中聚焦", icon: <LocateFixed size={13} />, onSelect: () => focusNode(menuNode.id) },
                { type: "item", id: "info", label: "节点信息", icon: <Package size={13} />, onSelect: () => setInfoNodeId(menuNode.id) },
                ...(canGroup
                  ? [{ type: "item" as const, id: "group", label: "打组", icon: <Group size={13} />, shortcut: "Ctrl+G", onSelect: groupSelection }]
                  : []),
                ...(canUngroup
                  ? [{ type: "item" as const, id: "ungroup", label: "解散分组", icon: <Ungroup size={13} />, shortcut: "Ctrl+Shift+G", onSelect: () => ungroupSelection() }]
                  : []),
                { type: "separator", id: "sep-1" },
                { type: "item", id: "delete", label: menuNode.selected && selectedNodes.length > 1 ? `删除选中（${selectedNodes.length} 个）` : "删除节点", icon: <Trash2 size={13} />, danger: true, shortcut: "Delete", onSelect: () => (menuNode.selected && selectedNodes.length > 1 ? deleteSelection() : deleteNode(menuNode.id)) },
              ]}
            />
          )}

          {contextMenu?.type === "edge" && menuEdge && (
            <CanvasMenu
              x={contextMenu.x}
              y={contextMenu.y}
              title="连线"
              testId="edge-context-menu"
              onClose={() => setContextMenu(null)}
              items={[
                { type: "item", id: "delete-edge", label: "断开连线", icon: <Eraser size={13} />, danger: true, shortcut: "Delete", onSelect: () => deleteEdge(menuEdge.id) },
              ]}
            />
          )}

          {/* Node create menu (double-click or connection drop) */}
          {createMenu && (
            <CanvasMenu
              x={createMenu.x}
              y={createMenu.y}
              title={
                createMenu.sourceNodeId
                  ? "引用该节点生成"
                  : createMenu.targetNodeId
                    ? "添加上游节点"
                    : "添加节点"
              }
              testId="node-create-menu"
              onClose={() => setCreateMenu(null)}
              items={
                createMenu.sourceNodeId
                  ? [
                      { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => handleCreateFromConnection("text") },
                      { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => handleCreateFromConnection("image") },
                      { type: "item", id: "create-video", label: "视频生成", icon: <Video size={13} />, onSelect: () => handleCreateFromConnection("video") },
                    ]
                  : createMenu.targetNodeId
                    ? [
                        { type: "item", id: "create-note", label: "灵感便签", icon: <StickyNote size={13} />, onSelect: () => handleCreateFromConnection("note") },
                        { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => handleCreateFromConnection("text") },
                        { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => handleCreateFromConnection("image") },
                      ]
                    : [
                        { type: "item", id: "create-text", label: "文本生成", icon: <Type size={13} />, onSelect: () => addNode("text", createMenu.flow) },
                        { type: "item", id: "create-image", label: "图片生成", icon: <ImageIcon size={13} />, onSelect: () => addNode("image", createMenu.flow) },
                        { type: "item", id: "create-video", label: "视频生成", icon: <Video size={13} />, onSelect: () => addNode("video", createMenu.flow) },
                        { type: "item", id: "create-note", label: "灵感便签", icon: <StickyNote size={13} />, onSelect: () => addNode("note", createMenu.flow) },
                        { type: "separator", id: "create-sep" },
                        { type: "item", id: "create-upload", label: "上传图片", icon: <Upload size={13} />, onSelect: () => void triggerUploadNew(createMenu.flow) },
                      ]
              }
            />
          )}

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
    </CanvasActionsContext.Provider>
  );
}
