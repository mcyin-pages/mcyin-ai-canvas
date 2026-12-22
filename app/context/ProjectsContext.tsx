import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Project, ProjectMeta, ProjectTemplate } from "../lib/types";
import {
  clearAllProjects,
  loadProject,
  loadProjectMetas,
  putProject,
  removeProject,
  subscribeProjectsChanged,
  type PutProjectOptions,
} from "../lib/storage";
import {
  createProjectRecord,
  duplicateProjectRecord,
  projectToMeta,
} from "../lib/projects";

type CreateProjectOptions = {
  name?: string;
  template?: ProjectTemplate;
  id?: string;
};

type ProjectsDataValue = {
  ready: boolean;
  metas: ProjectMeta[];
  refresh: () => Promise<void>;
};

type ProjectsActionsValue = {
  createProject: (options?: CreateProjectOptions) => Promise<Project>;
  createSampleProject: () => Promise<Project>;
  getProject: (id: string) => Promise<Project | null>;
  saveProject: (
    project: Project,
    options?: PutProjectOptions,
  ) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<Project | null>;
  clearAll: () => Promise<void>;
};

type ProjectsContextValue = ProjectsDataValue & ProjectsActionsValue;

const ProjectsDataContext = createContext<ProjectsDataValue | null>(null);
const ProjectsActionsContext = createContext<ProjectsActionsValue | null>(null);

function sortMetas(metas: ProjectMeta[]): ProjectMeta[] {
  return [...metas].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [metas, setMetas] = useState<ProjectMeta[]>([]);
  const [ready, setReady] = useState(false);
  const refreshSequence = useRef(0);

  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    try {
      const storedMetas = await loadProjectMetas();
      if (sequence === refreshSequence.current)
        setMetas(sortMetas(storedMetas));
    } catch {
      // Keep the last non-empty list visible on a transient storage failure.
    } finally {
      if (sequence === refreshSequence.current) setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeProjectsChanged(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 120);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [refresh]);

  const upsertMeta = useCallback((project: Project) => {
    setMetas((current) =>
      sortMetas([
        projectToMeta(project),
        ...current.filter((item) => item.id !== project.id),
      ]),
    );
  }, []);

  const createProject = useCallback(
    async (options: CreateProjectOptions = {}) => {
      const project = createProjectRecord({
        id: options.id,
        name: options.name,
        template: options.template ?? "blank",
      });
      const stored = await putProject(project);
      upsertMeta(stored);
      return stored;
    },
    [upsertMeta],
  );

  const createSampleProject = useCallback(async () => {
    return createProject({ template: "sample" });
  }, [createProject]);

  const getProject = useCallback(async (id: string) => {
    return loadProject(id);
  }, []);

  const saveProject = useCallback(
    async (project: Project, options?: PutProjectOptions) => {
      const stored = await putProject(project, options);
      upsertMeta(stored);
      return stored;
    },
    [upsertMeta],
  );

  const deleteProject = useCallback(async (id: string) => {
    await removeProject(id);
    setMetas((current) => current.filter((item) => item.id !== id));
  }, []);

  const duplicateProject = useCallback(
    async (id: string) => {
      const source = await loadProject(id);
      if (!source) return null;
      const copy = duplicateProjectRecord(source);
      const stored = await putProject(copy);
      upsertMeta(stored);
      return stored;
    },
    [upsertMeta],
  );

  const clearAll = useCallback(async () => {
    await clearAllProjects();
    setMetas([]);
  }, []);

  const dataValue = useMemo<ProjectsDataValue>(
    () => ({ ready, metas, refresh }),
    [ready, metas, refresh],
  );

  const actionsValue = useMemo<ProjectsActionsValue>(
    () => ({
      createProject,
      createSampleProject,
      getProject,
      saveProject,
      deleteProject,
      duplicateProject,
      clearAll,
    }),
    [
      createProject,
      createSampleProject,
      getProject,
      saveProject,
      deleteProject,
      duplicateProject,
      clearAll,
    ],
  );

  return (
    <ProjectsActionsContext.Provider value={actionsValue}>
      <ProjectsDataContext.Provider value={dataValue}>
        {children}
      </ProjectsDataContext.Provider>
    </ProjectsActionsContext.Provider>
  );
}

/** Project list metadata; re-renders whenever the list changes (autosave updates it). */
export function useProjectsData(): ProjectsDataValue {
  const context = useContext(ProjectsDataContext);
  if (!context)
    throw new Error("useProjectsData must be used inside ProjectsProvider");
  return context;
}

/** Stable project operations; does not re-render on metas changes. */
export function useProjectsActions(): ProjectsActionsValue {
  const context = useContext(ProjectsActionsContext);
  if (!context)
    throw new Error("useProjectsActions must be used inside ProjectsProvider");
  return context;
}

/** Combined convenience hook for pages that need both the list and its actions. */
export function useProjects(): ProjectsContextValue {
  const data = useProjectsData();
  const actions = useProjectsActions();
  return useMemo(() => ({ ...data, ...actions }), [data, actions]);
}
