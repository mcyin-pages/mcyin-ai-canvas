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
import type {
  CanvasEdge,
  CanvasNode,
  Project,
  ProjectSettings,
} from "../../../lib/types";
import { DEFAULT_SETTINGS } from "../../../lib/projects";
import {
  autoSaveSignature,
  createProjectSnapshot,
} from "../../../lib/canvas-save";
import {
  ProjectSaveQueue,
  type SaveState,
} from "../../../lib/project-save-queue";
import { getErrorMessage } from "../../../lib/agnes";
import {
  deleteProjectChunkCache,
  type PutProjectOptions,
} from "../../../lib/storage";
import { releaseAssetObjectUrlOwner } from "../../../lib/storage/asset-media";
import { useToast } from "../../../context/ToastContext";
import { useCanvasProjectLoader } from "./useCanvasProjectLoader";

type UseCanvasPersistenceOptions = {
  projectId: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  isDragging: boolean;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  getProject: (id: string) => Promise<Project | null>;
  saveProject: (
    project: Project,
    options?: PutProjectOptions,
  ) => Promise<Project>;
  resetHistory: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  abortAll: () => void;
};

/**
 * Coordinates the project loader with document title, debounced autosave and
 * all save flush paths (debounce timer, unmount, pagehide, hidden tab).
 */
export function useCanvasPersistence({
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
  resetHistory,
  abortAll,
}: UseCanvasPersistenceOptions) {
  const { toast } = useToast();
  const [settings, setSettings] =
    useState<Required<ProjectSettings>>(DEFAULT_SETTINGS);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const nameRef = useRef("");
  const viewportRef = useRef<Project["viewport"]>(undefined);
  const settingsRef = useRef(settings);
  const baseRef = useRef<
    Pick<
      Project,
      | "createdAt"
      | "template"
      | "initialAutoLayoutPending"
      | "forkedFrom"
      | "revision"
      | "recoveryWarnings"
    >
  >({
    createdAt: Date.now(),
    revision: 0,
  });
  const loadedRef = useRef(false);
  const skipNextDirtyRef = useRef(false);
  const lastAutoSaveSignatureRef = useRef("");
  const scheduledAutoSaveSignatureRef = useRef("");
  const needsViewportCheckRef = useRef(false);
  const mountedProjectRef = useRef<string | null>(null);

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
        saveProject: async (snapshot) => {
          const stored = await saveProject(snapshot, {
            expectedRevision: snapshot.revision,
          });
          baseRef.current = { ...baseRef.current, revision: stored.revision };
          return stored;
        },
        buildSnapshot,
        delayMs: 650,
        onSaved: (snapshot) => {
          lastAutoSaveSignatureRef.current = autoSaveSignature(
            snapshot.nodes,
            snapshot.edges,
            snapshot.name,
            snapshot.viewport,
            snapshot.settings ?? {},
          );
        },
        onStateChange: (state, savedAt) => {
          if (state === "saved" && savedAt !== undefined)
            setLastSavedAt(savedAt);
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

  const scheduleSave = useCallback(() => queue.schedule(), [queue]);
  const handleRecoveryWarning = useCallback(
    (warnings: string[]) => {
      toast(
        `项目仅部分恢复，缺失或损坏节点：${warnings.join("、")}。原记录已锁定，自动保存不会覆盖它；请立即导出恢复 JSON 并重新导入。`,
        "error",
      );
    },
    [toast],
  );
  const {
    loadState,
    name,
    setName,
    viewport,
    setViewport,
    initialViewport,
    shouldFitView,
    initialAutoLayoutPending,
    completeInitialAutoLayout,
  } = useCanvasProjectLoader({
    projectId,
    setNodes,
    setEdges,
    getProject,
    resetHistory,
    setSettings,
    setSaveState,
    setLastSavedAt,
    baseRef,
    loadedRef,
    skipNextDirtyRef,
    lastAutoSaveSignatureRef,
    needsViewportCheckRef,
    scheduleSave,
    onRecoveryWarning: handleRecoveryWarning,
  });

  nameRef.current = name;
  viewportRef.current = viewport;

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
    // Pointer-move position churn during a drag is not saved on every frame.
    // The drag-stop transition recomputes the signature once for final positions;
    // pagehide/unmount still flush the latest nodesRef snapshot directly.
    if (isDragging) return;
    const signature = autoSaveSignature(nodes, edges, name, viewport, settings);
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      lastAutoSaveSignatureRef.current = signature;
      scheduledAutoSaveSignatureRef.current = signature;
      return;
    }
    if (
      signature === lastAutoSaveSignatureRef.current ||
      signature === scheduledAutoSaveSignatureRef.current
    )
      return;
    scheduledAutoSaveSignatureRef.current = signature;
    queue.schedule();
  }, [nodes, edges, name, viewport, settings, loadState, queue, isDragging]);

  // Flush on tab hide / page unload so a recent edit is not lost when the
  // browser discards the page before the debounce timer fires.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePageHide = () => {
      if (loadedRef.current) void queue.flush();
    };
    const handleVisibilityChange = () => {
      if (!loadedRef.current) return;
      if (document.visibilityState === "hidden") {
        void queue.flush();
      } else if (
        scheduledAutoSaveSignatureRef.current !==
        lastAutoSaveSignatureRef.current
      ) {
        void queue.flush();
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [queue]);

  // Unmount: stop generation and flush the newest snapshot through the same
  // serialized queue (no unhandled race with an in-flight autosave). Once that
  // last write has settled, release the per-project chunk reference map unless
  // the same project mounted again (React StrictMode replays effects).
  useEffect(() => {
    mountedProjectRef.current = projectId;
    queue.reopen();
    return () => {
      mountedProjectRef.current = null;
      abortAll();
      const shouldFlush = loadedRef.current;
      loadedRef.current = false;
      const closingProjectId = projectId;
      void queue.close(shouldFlush).then(() => {
        if (mountedProjectRef.current === closingProjectId) return;
        deleteProjectChunkCache(closingProjectId);
        releaseAssetObjectUrlOwner(`project:${closingProjectId}`);
        releaseAssetObjectUrlOwner("canvas:runtime");
      });
    };
  }, [abortAll, projectId, queue]);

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
    initialAutoLayoutPending,
    completeInitialAutoLayout,
  };
}
