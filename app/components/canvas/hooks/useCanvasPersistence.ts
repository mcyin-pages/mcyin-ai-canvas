import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { CanvasEdge, CanvasNode, Project, ProjectSettings } from "../../../lib/types";
import { DEFAULT_SETTINGS, resetInterruptedTasks } from "../../../lib/projects";
import { autoSaveSignature, createProjectSnapshot } from "../../../lib/canvas-save";
import { ProjectSaveQueue, type SaveState } from "../../../lib/project-save-queue";
import { getErrorMessage } from "../../../lib/agnes";
import { useToast } from "../../../context/ToastContext";

export type CanvasLoadState = "loading" | "ready" | "missing" | "error";

type UseCanvasPersistenceOptions = {
  projectId: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  getProject: (id: string) => Promise<Project | null>;
  saveProject: (project: Project) => Promise<void>;
  resetHistory: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  abortAll: () => void;
};

/**
 * Owns project loading, schema-normalized restore, document title, debounced
 * autosave and all save flush paths (debounce timer, unmount, pagehide, hidden tab).
 */
export function useCanvasPersistence({
  projectId,
  nodes,
  edges,
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  getProject,
  saveProject,
  resetHistory,
  abortAll,
}: UseCanvasPersistenceOptions) {
  const { toast } = useToast();
  const [loadState, setLoadState] = useState<CanvasLoadState>("loading");
  const [name, setName] = useState("");
  const [viewport, setViewport] = useState<Project["viewport"]>(undefined);
  const [initialViewport, setInitialViewport] = useState<Project["viewport"]>(undefined);
  const [shouldFitView, setShouldFitView] = useState(false);
  const [settings, setSettings] = useState<Required<ProjectSettings>>(DEFAULT_SETTINGS);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const nameRef = useRef(name);
  const viewportRef = useRef(viewport);
  const settingsRef = useRef(settings);
  const baseRef = useRef<Pick<Project, "createdAt" | "template" | "forkedFrom">>({
    createdAt: Date.now(),
  });
  const loadedRef = useRef(false);
  const skipNextDirtyRef = useRef(false);
  const lastAutoSaveSignatureRef = useRef("");
  const needsViewportCheckRef = useRef(false);

  nameRef.current = name;
  viewportRef.current = viewport;
  settingsRef.current = settings;

  const buildSnapshot = useCallback(
    (): Project =>
      createProjectSnapshot({
        projectId,
        name: nameRef.current,
        base: baseRef.current,
        nodes: nodesRef.current,
        edges: edgesRef.current,
        viewport: viewportRef.current,
        settings: settingsRef.current,
      }),
    [nodesRef, edgesRef, projectId],
  );

  const queue = useMemo(
    () =>
      new ProjectSaveQueue({
        saveProject,
        buildSnapshot,
        delayMs: 650,
        onStateChange: (state, savedAt) => {
          if (state === "saved" && savedAt !== undefined) setLastSavedAt(savedAt);
          setSaveState(state);
        },
        onError: (error) => {
          toast(`保存失败：${getErrorMessage(error)}`, "error");
        },
      }),
    [buildSnapshot, saveProject, toast],
  );

  const flushSave = useCallback(async () => {
    if (!loadedRef.current) return;
    await queue.flush();
  }, [queue]);

  /* ------------------------------ Load project ----------------------------- */
  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    lastAutoSaveSignatureRef.current = "";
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
  }, [projectId, getProject, resetHistory, setEdges, setNodes]);

  useEffect(() => {
    if (loadState === "ready") {
      document.title = `${name.trim() || "未命名画布"} · 小殷AI画布`;
    }
    return () => {
      document.title = "小殷AI画布 · mcyin-ai-canvas";
    };
  }, [name, loadState]);

  /* ------------------------------ Autosave -------------------------------- */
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
    queue.schedule();
  }, [nodes, edges, name, viewport, settings, loadState, queue]);

  // Flush on tab hide / page unload so a recent edit is not lost when the
  // browser discards the page before the debounce timer fires.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePageHide = () => {
      if (loadedRef.current) void queue.flush();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && loadedRef.current) void queue.flush();
    };
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [queue]);

  // Unmount: stop generation and flush the newest snapshot through the same
  // serialized queue (no unhandled race with an in-flight autosave).
  useEffect(() => {
    queue.reopen();
    return () => {
      abortAll();
      const shouldFlush = loadedRef.current;
      loadedRef.current = false;
      queue.close(shouldFlush);
    };
  }, [abortAll, queue]);

  return {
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
    flushSave,
    needsViewportCheckRef,
  };
}