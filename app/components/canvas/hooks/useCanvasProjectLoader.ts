import {
  useCallback,
  useEffect,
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
import { DEFAULT_SETTINGS, resetInterruptedTasks } from "../../../lib/projects";
import { disableInitialAutoLayout } from "../../../lib/project-initial-layout";
import type { SaveState } from "../../../lib/project-save-queue";

export type CanvasLoadState = "loading" | "ready" | "missing" | "error";

type ProjectBase = Pick<
  Project,
  | "createdAt"
  | "template"
  | "initialAutoLayoutPending"
  | "forkedFrom"
  | "revision"
  | "recoveryWarnings"
>;

type UseCanvasProjectLoaderOptions = {
  projectId: string;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  getProject: (id: string) => Promise<Project | null>;
  resetHistory: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  setSettings: Dispatch<SetStateAction<Required<ProjectSettings>>>;
  setSaveState: Dispatch<SetStateAction<SaveState>>;
  setLastSavedAt: Dispatch<SetStateAction<number | null>>;
  baseRef: MutableRefObject<ProjectBase>;
  loadedRef: MutableRefObject<boolean>;
  skipNextDirtyRef: MutableRefObject<boolean>;
  lastAutoSaveSignatureRef: MutableRefObject<string>;
  needsViewportCheckRef: MutableRefObject<boolean>;
  scheduleSave: () => void;
  onRecoveryWarning: (warnings: string[]) => void;
};

/** Restores one project and establishes its viewport/history/autosave baseline. */
export function useCanvasProjectLoader({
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
  onRecoveryWarning,
}: UseCanvasProjectLoaderOptions) {
  const [loadState, setLoadState] = useState<CanvasLoadState>("loading");
  const [name, setName] = useState("");
  const [viewport, setViewport] = useState<Project["viewport"]>(undefined);
  const [initialViewport, setInitialViewport] =
    useState<Project["viewport"]>(undefined);
  const [shouldFitView, setShouldFitView] = useState(false);
  const [initialAutoLayoutPending, setInitialAutoLayoutPending] =
    useState(false);

  const completeInitialAutoLayout = useCallback(() => {
    if (!loadedRef.current) return;
    baseRef.current = disableInitialAutoLayout(baseRef.current);
    setInitialAutoLayoutPending(false);
    // Consume the marker even when an empty/custom graph kept the same coordinates.
    scheduleSave();
  }, [baseRef, loadedRef, scheduleSave]);

  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    lastAutoSaveSignatureRef.current = "";
    setInitialAutoLayoutPending(false);
    setLoadState("loading");
    getProject(projectId)
      .then((project) => {
        if (cancelled) return;
        if (!project) {
          setLoadState("missing");
          return;
        }
        const shouldAutoLayout = project.initialAutoLayoutPending === true;
        baseRef.current = {
          createdAt: project.createdAt,
          template: project.template,
          initialAutoLayoutPending: project.initialAutoLayoutPending,
          forkedFrom: project.forkedFrom,
          revision: project.revision,
          recoveryWarnings: project.recoveryWarnings,
        };
        const restoredNodes = resetInterruptedTasks(project.nodes);
        const restoredViewport = shouldAutoLayout
          ? undefined
          : project.viewport;
        skipNextDirtyRef.current = true;
        setNodes(restoredNodes);
        setEdges(project.edges);
        setName(project.name);
        setViewport(restoredViewport);
        setInitialViewport(restoredViewport);
        setShouldFitView(!restoredViewport);
        needsViewportCheckRef.current = Boolean(restoredViewport);
        setSettings({ ...DEFAULT_SETTINGS, ...(project.settings ?? {}) });
        setLastSavedAt(project.updatedAt);
        if (project.recoveryWarnings?.length)
          onRecoveryWarning(project.recoveryWarnings);
        setSaveState(project.recoveryWarnings?.length ? "error" : "saved");
        setInitialAutoLayoutPending(shouldAutoLayout);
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
  }, [
    baseRef,
    getProject,
    lastAutoSaveSignatureRef,
    loadedRef,
    needsViewportCheckRef,
    onRecoveryWarning,
    projectId,
    resetHistory,
    setEdges,
    setLastSavedAt,
    setNodes,
    setSaveState,
    setSettings,
    skipNextDirtyRef,
  ]);

  return {
    loadState,
    name,
    setName,
    viewport,
    setViewport,
    initialViewport,
    shouldFitView,
    initialAutoLayoutPending,
    completeInitialAutoLayout,
  };
}
