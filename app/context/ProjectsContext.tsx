import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Project, ProjectMeta, ProjectTemplate } from "../lib/types";
import {
  clearAllProjects,
  loadAllProjects,
  loadProject,
  putProject,
  removeProject,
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

type ProjectsContextValue = {
  ready: boolean;
  metas: ProjectMeta[];
  refresh: () => Promise<void>;
  createProject: (options?: CreateProjectOptions) => Promise<Project>;
  createSampleProject: () => Promise<Project>;
  getProject: (id: string) => Promise<Project | null>;
  saveProject: (project: Project) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<Project | null>;
  clearAll: () => Promise<void>;
};

const ProjectsContext = createContext<ProjectsContextValue | null>(null);

function sortMetas(metas: ProjectMeta[]): ProjectMeta[] {
  return [...metas].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [metas, setMetas] = useState<ProjectMeta[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const projects = await loadAllProjects();
      setMetas(sortMetas(projects.map(projectToMeta)));
    } catch {
      setMetas([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsertMeta = useCallback((project: Project) => {
    setMetas((current) => sortMetas([projectToMeta(project), ...current.filter((item) => item.id !== project.id)]));
  }, []);

  const createProject = useCallback(
    async (options: CreateProjectOptions = {}) => {
      const project = createProjectRecord({
        id: options.id,
        name: options.name,
        template: options.template ?? "blank",
      });
      await putProject(project);
      upsertMeta(project);
      return project;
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
    async (project: Project) => {
      await putProject(project);
      upsertMeta(project);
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
      await putProject(copy);
      upsertMeta(copy);
      return copy;
    },
    [upsertMeta],
  );

  const clearAll = useCallback(async () => {
    await clearAllProjects();
    setMetas([]);
  }, []);

  const value = useMemo<ProjectsContextValue>(
    () => ({
      ready,
      metas,
      refresh,
      createProject,
      createSampleProject,
      getProject,
      saveProject,
      deleteProject,
      duplicateProject,
      clearAll,
    }),
    [
      ready,
      metas,
      refresh,
      createProject,
      createSampleProject,
      getProject,
      saveProject,
      deleteProject,
      duplicateProject,
      clearAll,
    ],
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export function useProjects(): ProjectsContextValue {
  const context = useContext(ProjectsContext);
  if (!context) throw new Error("useProjects must be used inside ProjectsProvider");
  return context;
}