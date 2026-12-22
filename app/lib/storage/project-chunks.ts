import type { CanvasNode, Project } from "../types";
import { normalizeProject } from "../projects";
import { hydrateProjectMedia } from "./project-media";

/**
 * Storage format 1 splits bulky node data (inline base64 images/videos, long
 * prompts) into one IndexedDB record per node. The project record in `projects`
 * keeps only a lightweight manifest (positions, styles, edges, viewport), so an
 * autosave only writes the nodes whose data changed instead of cloning the
 * entire canvas on every save.
 */
export const PROJECT_STORAGE_FORMAT = 1;
const CHUNK_KEY_SEPARATOR = "\u0000";
const CHUNK_RANGE_UPPER_BOUND = "\uffff";

export type ProjectManifestNode = Omit<CanvasNode, "data">;

export type StoredProjectRecord = Omit<Project, "nodes"> & {
  storageFormat: typeof PROJECT_STORAGE_FORMAT;
  nodes: ProjectManifestNode[];
};

export type ProjectNodeChunkRecord = {
  key: string;
  projectId: string;
  nodeId: string;
  data: CanvasNode["data"];
};

// Node data object references persisted by this tab, used to skip rewriting
// unchanged chunks while still updating the manifest for position changes.
const projectChunkCache = new Map<string, Map<string, CanvasNode["data"]>>();

export function projectChunkPrefix(projectId: string): string {
  return `${projectId}${CHUNK_KEY_SEPARATOR}`;
}

export function projectChunkKey(projectId: string, nodeId: string): string {
  return `${projectChunkPrefix(projectId)}${nodeId}`;
}

export function projectIdFromChunkKey(key: string): string | null {
  const index = key.indexOf(CHUNK_KEY_SEPARATOR);
  return index > 0 ? key.slice(0, index) : null;
}

export function projectChunkRange(projectId: string): IDBKeyRange {
  const prefix = projectChunkPrefix(projectId);
  return IDBKeyRange.bound(prefix, `${prefix}${CHUNK_RANGE_UPPER_BOUND}`);
}

export function isStoredProjectRecord(
  record: unknown,
): record is StoredProjectRecord {
  if (!record || typeof record !== "object") return false;
  const candidate = record as { storageFormat?: unknown; nodes?: unknown };
  return (
    candidate.storageFormat === PROJECT_STORAGE_FORMAT &&
    Array.isArray(candidate.nodes)
  );
}

function isProjectNodeChunkRecord(
  record: unknown,
): record is ProjectNodeChunkRecord {
  if (!record || typeof record !== "object") return false;
  const candidate = record as Record<string, unknown>;
  return (
    typeof candidate.key === "string" &&
    typeof candidate.projectId === "string" &&
    typeof candidate.nodeId === "string" &&
    candidate.data != null &&
    typeof candidate.data === "object"
  );
}

export function collectProjectChunks(
  records: unknown[],
  projectId?: string,
): Map<string, CanvasNode["data"]> {
  const chunks = new Map<string, CanvasNode["data"]>();
  for (const record of records) {
    if (!isProjectNodeChunkRecord(record)) continue;
    if (projectId && record.projectId !== projectId) continue;
    chunks.set(record.nodeId, record.data);
  }
  return chunks;
}

export function toChunkMap(
  records: unknown[],
): Map<string, Map<string, CanvasNode["data"]>> {
  const byProject = new Map<string, Map<string, CanvasNode["data"]>>();
  for (const record of records) {
    if (!isProjectNodeChunkRecord(record)) continue;
    let chunks = byProject.get(record.projectId);
    if (!chunks) {
      chunks = new Map();
      byProject.set(record.projectId, chunks);
    }
    chunks.set(record.nodeId, record.data);
  }
  return byProject;
}

export async function hydrateProjectRecord(
  db: IDBDatabase,
  record: StoredProjectRecord,
  chunks: Map<string, CanvasNode["data"]>,
): Promise<Project | null> {
  const nodes: CanvasNode[] = [];
  const recoveryWarnings: string[] = [];
  for (const manifestNode of record.nodes) {
    if (!manifestNode || typeof manifestNode.id !== "string") continue;
    const data = chunks.get(manifestNode.id);
    if (!data) {
      recoveryWarnings.push(manifestNode.id);
      continue;
    }
    nodes.push({ ...manifestNode, data } as CanvasNode);
  }
  const hydratedNodes = await hydrateProjectMedia(db, record.id, nodes);
  const normalized = normalizeProject({ ...record, nodes: hydratedNodes });
  if (!normalized) return null;
  const recoveredIds = new Set(normalized.nodes.map((node) => node.id));
  for (const manifestNode of record.nodes) {
    if (
      manifestNode &&
      typeof manifestNode.id === "string" &&
      !recoveredIds.has(manifestNode.id) &&
      !recoveryWarnings.includes(manifestNode.id)
    )
      recoveryWarnings.push(manifestNode.id);
  }
  return recoveryWarnings.length
    ? { ...normalized, recoveryWarnings }
    : normalized;
}

export function getProjectChunkCache(
  projectId: string,
): Map<string, CanvasNode["data"]> | undefined {
  return projectChunkCache.get(projectId);
}

export function setProjectChunkCache(
  projectId: string,
  chunks: Map<string, CanvasNode["data"]>,
): void {
  projectChunkCache.set(projectId, chunks);
}

export function deleteProjectChunkCache(projectId: string): void {
  projectChunkCache.delete(projectId);
}

export function clearProjectChunkCache(): void {
  projectChunkCache.clear();
}

export function rememberProjectChunks(project: Project): void {
  const chunks = new Map<string, CanvasNode["data"]>();
  for (const node of project.nodes) chunks.set(node.id, node.data);
  setProjectChunkCache(project.id, chunks);
}
