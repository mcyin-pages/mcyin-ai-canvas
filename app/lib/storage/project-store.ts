import type { CanvasAssetRecord, CanvasNode, Project } from "../types";
import { normalizeProject, projectToMeta } from "../projects";
import { notifyProjectsChanged } from "./events";
import {
  META_STORE_NAME,
  ASSET_STORE_NAME,
  ASSET_SUMMARY_STORE_NAME,
  PROJECT_CHUNK_STORE_NAME,
  STORE_NAME,
  getAvailableDb,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import {
  collectProjectChunks,
  clearProjectChunkCache,
  deleteProjectChunkCache,
  getProjectChunkCache,
  hydrateProjectRecord,
  isStoredProjectRecord,
  PROJECT_STORAGE_FORMAT,
  projectChunkKey,
  projectChunkPrefix,
  projectChunkRange,
  rememberProjectChunks,
  setProjectChunkCache,
  toChunkMap,
  type ProjectManifestNode,
  type ProjectNodeChunkRecord,
  type StoredProjectRecord,
} from "./project-chunks";
import { externalizeProjectMedia, projectToPortable } from "./project-media";
import { toStoredAssetRecord } from "./asset-media";
import { stringifyJsonInWorker } from "../utils/json-worker";
import { toAssetSummary } from "./asset-summary-cache";
import {
  clearProjectFallback,
  readProjectFallback,
  removeProjectFallback,
  upsertProjectFallback,
} from "./project-fallback";

export class ProjectConflictError extends Error {
  constructor() {
    super(
      "这个项目已在其他标签页更新。当前内容未覆盖新版本，请刷新后再合并修改。",
    );
    this.name = "ProjectConflictError";
  }
}

function isVersionMismatch(error: unknown): boolean {
  return (
    (error as { name?: string } | null)?.name === "DatabaseVersionMismatchError"
  );
}

function newestProject(a: Project | null, b: Project | null): Project | null {
  if (!a) return b;
  if (!b) return a;
  if (a.revision !== b.revision) return a.revision > b.revision ? a : b;
  if (a.recoveryWarnings?.length && !b.recoveryWarnings?.length) return b;
  if (b.recoveryWarnings?.length && !a.recoveryWarnings?.length) return a;
  return a.updatedAt >= b.updatedAt ? a : b;
}

export function mergeProjectLists(...lists: Project[][]): Project[] {
  const merged = new Map<string, Project>();
  for (const list of lists) {
    for (const project of list) {
      merged.set(
        project.id,
        newestProject(merged.get(project.id) ?? null, project) ?? project,
      );
    }
  }
  return [...merged.values()];
}

async function readChunkNodeIds(
  db: IDBDatabase,
  projectId: string,
): Promise<Set<string>> {
  try {
    const tx = db.transaction(PROJECT_CHUNK_STORE_NAME, "readonly");
    const keys = await requestToPromise(
      tx
        .objectStore(PROJECT_CHUNK_STORE_NAME)
        .getAllKeys(projectChunkRange(projectId)),
    );
    const prefix = projectChunkPrefix(projectId);
    const ids = new Set<string>();
    for (const key of keys) {
      const text = String(key);
      if (text.startsWith(prefix)) ids.add(text.slice(prefix.length));
    }
    return ids;
  } catch {
    return new Set();
  }
}

export async function loadAllProjects(): Promise<Project[]> {
  let primary: Project[] = [];
  const db = await getAvailableDb();
  if (db) {
    try {
      const tx = db.transaction(
        [STORE_NAME, PROJECT_CHUNK_STORE_NAME],
        "readonly",
      );
      const [all, allChunks] = await Promise.all([
        requestToPromise(tx.objectStore(STORE_NAME).getAll()),
        requestToPromise(tx.objectStore(PROJECT_CHUNK_STORE_NAME).getAll()),
      ]);
      const chunksByProject = toChunkMap(allChunks as unknown[]);
      for (const record of all as unknown[]) {
        if (!isStoredProjectRecord(record)) continue;
        const project = await hydrateProjectRecord(
          db,
          record,
          chunksByProject.get(record.id) ?? new Map(),
        );
        if (project) primary.push(project);
      }
    } catch (error) {
      if (isVersionMismatch(error)) throw error;
      primary = [];
    }
  }
  const merged = mergeProjectLists(primary, readProjectFallback());
  return merged.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(id: string): Promise<Project | null> {
  let primary: Project | null = null;
  const db = await getAvailableDb();
  if (db) {
    try {
      const tx = db.transaction(
        [STORE_NAME, PROJECT_CHUNK_STORE_NAME],
        "readonly",
      );
      const [record, chunks] = await Promise.all([
        requestToPromise(tx.objectStore(STORE_NAME).get(id)),
        requestToPromise(
          tx
            .objectStore(PROJECT_CHUNK_STORE_NAME)
            .getAll(projectChunkRange(id)),
        ),
      ]);
      if (isStoredProjectRecord(record)) {
        primary = await hydrateProjectRecord(
          db,
          record,
          collectProjectChunks(chunks as unknown[], id),
        );
        if (primary) rememberProjectChunks(primary);
      }
    } catch (error) {
      if (isVersionMismatch(error)) throw error;
      primary = null;
    }
  }
  const fallback =
    readProjectFallback().find((project) => project.id === id) ?? null;
  return newestProject(primary, fallback);
}

export type PutProjectOptions = {
  /** Autosave passes the revision it loaded; create/import operations omit it. */
  expectedRevision?: number;
};

/** Returns the durable runtime snapshot, including its newly assigned revision. */
export async function putProject(
  project: Project,
  options: PutProjectOptions = {},
): Promise<Project> {
  if (project.recoveryWarnings?.length) {
    throw new Error(
      "项目处于部分恢复状态，原记录已锁定；请导出恢复 JSON 并重新导入后再保存。",
    );
  }
  const fallbackBefore =
    readProjectFallback().find((item) => item.id === project.id) ?? null;
  const db = await getAvailableDb();
  if (db) {
    try {
      const previousChunks = getProjectChunkCache(project.id);
      const existingNodeIds = previousChunks
        ? new Set(previousChunks.keys())
        : await readChunkNodeIds(db, project.id);
      // Byte conversion happens before opening the write transaction so the
      // transaction cannot auto-commit while awaiting fetch/FileReader work.
      const externalized = externalizeProjectMedia(project);
      const storedAssets = await Promise.all(
        externalized.assets.map((asset) => toStoredAssetRecord(asset)),
      );
      const tx = db.transaction(
        [
          STORE_NAME,
          META_STORE_NAME,
          PROJECT_CHUNK_STORE_NAME,
          ASSET_STORE_NAME,
          ASSET_SUMMARY_STORE_NAME,
        ],
        "readwrite",
      );
      const projectStore = tx.objectStore(STORE_NAME);
      const metaStore = tx.objectStore(META_STORE_NAME);
      const chunkStore = tx.objectStore(PROJECT_CHUNK_STORE_NAME);
      const existingRaw = await requestToPromise(projectStore.get(project.id));
      const existingRevision = isStoredProjectRecord(existingRaw)
        ? Math.max(0, Math.floor(Number(existingRaw.revision) || 0))
        : 0;
      const currentRevision = Math.max(
        existingRevision,
        fallbackBefore?.revision ?? 0,
      );
      if (
        options.expectedRevision !== undefined &&
        options.expectedRevision !== currentRevision
      ) {
        throw new ProjectConflictError();
      }
      const stored = normalizeProject({
        ...project,
        revision: currentRevision + 1,
      });
      const primaryProject = normalizeProject({
        ...externalized.project,
        revision: currentRevision + 1,
      });
      if (!stored || !primaryProject)
        throw new Error("项目数据不符合当前测试格式，已停止保存");
      const done = transactionDone(tx);
      const manifestNodes: ProjectManifestNode[] = [];
      const nextChunks = new Map<string, CanvasNode["data"]>();
      for (const node of primaryProject.nodes) {
        const { data, ...manifestNode } = node;
        manifestNodes.push(manifestNode);
        nextChunks.set(node.id, data);
        const previous = previousChunks?.get(node.id);
        const unchanged =
          previous === data ||
          (node.type === "image" &&
            previous &&
            JSON.stringify(previous) === JSON.stringify(data));
        if (!previousChunks || !unchanged) {
          const chunk: ProjectNodeChunkRecord = {
            key: projectChunkKey(primaryProject.id, node.id),
            projectId: primaryProject.id,
            nodeId: node.id,
            data,
          };
          chunkStore.put(chunk);
        }
      }
      for (const nodeId of existingNodeIds) {
        if (!nextChunks.has(nodeId))
          chunkStore.delete(projectChunkKey(primaryProject.id, nodeId));
      }
      const manifest: StoredProjectRecord = {
        ...primaryProject,
        storageFormat: PROJECT_STORAGE_FORMAT,
        nodes: manifestNodes,
      };
      projectStore.put(manifest);
      metaStore.put(projectToMeta(stored));
      const assetStore = tx.objectStore(ASSET_STORE_NAME);
      const assetSummaryStore = tx.objectStore(ASSET_SUMMARY_STORE_NAME);
      for (let index = 0; index < externalized.assets.length; index += 1) {
        const incoming = storedAssets[index];
        const existingRaw = (await requestToPromise(
          assetStore.get(incoming.id),
        )) as Partial<CanvasAssetRecord> | undefined;
        const merged: CanvasAssetRecord = {
          ...incoming,
          name:
            typeof existingRaw?.name === "string"
              ? existingRaw.name
              : incoming.name,
          createdAt:
            typeof existingRaw?.createdAt === "number" &&
            Number.isFinite(existingRaw.createdAt)
              ? existingRaw.createdAt
              : incoming.createdAt,
          previewUrl: incoming.previewUrl ?? existingRaw?.previewUrl,
          naturalWidth: incoming.naturalWidth ?? existingRaw?.naturalWidth,
          naturalHeight: incoming.naturalHeight ?? existingRaw?.naturalHeight,
          remoteUrl: incoming.remoteUrl ?? existingRaw?.remoteUrl,
        };
        assetStore.put(merged);
        assetSummaryStore.put(toAssetSummary(merged));
      }
      await done;
      setProjectChunkCache(primaryProject.id, nextChunks);
      notifyProjectsChanged();
      return stored;
    } catch (error) {
      deleteProjectChunkCache(project.id);
      if (error instanceof ProjectConflictError) throw error;
      if (isVersionMismatch(error)) throw error;
      const currentRevision = fallbackBefore?.revision ?? 0;
      if (
        options.expectedRevision !== undefined &&
        currentRevision !== 0 &&
        options.expectedRevision !== currentRevision
      ) {
        throw new ProjectConflictError();
      }
      const stored = normalizeProject({
        ...project,
        revision: Math.max(currentRevision, project.revision) + 1,
      });
      if (!stored) throw new Error("项目数据不符合当前测试格式，已停止保存");
      upsertProjectFallback(await projectToPortable(stored));
      notifyProjectsChanged();
      return stored;
    }
  }
  const currentRevision = fallbackBefore?.revision ?? 0;
  if (
    options.expectedRevision !== undefined &&
    options.expectedRevision !== currentRevision
  ) {
    throw new ProjectConflictError();
  }
  const stored = normalizeProject({
    ...project,
    revision: currentRevision + 1,
  });
  if (!stored) throw new Error("项目数据不符合当前测试格式，已停止保存");
  upsertProjectFallback(await projectToPortable(stored));
  notifyProjectsChanged();
  return stored;
}

export async function removeProject(id: string): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(
        [STORE_NAME, META_STORE_NAME, PROJECT_CHUNK_STORE_NAME],
        "readwrite",
      );
      tx.objectStore(STORE_NAME).delete(id);
      tx.objectStore(META_STORE_NAME).delete(id);
      tx.objectStore(PROJECT_CHUNK_STORE_NAME).delete(projectChunkRange(id));
      await transactionDone(tx);
    } catch (error) {
      throw new Error(
        `主数据库删除失败，降级副本未改动：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  deleteProjectChunkCache(id);
  try {
    removeProjectFallback(id);
  } catch (error) {
    notifyProjectsChanged();
    throw new Error(
      `主数据库已删除，但降级副本清理失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  notifyProjectsChanged();
}

/** Deletes only canvas projects; shared assets and prompts stay intact. */
export async function clearAllProjects(): Promise<void> {
  if (supportsIndexedDb()) {
    const db = await openDb();
    const tx = db.transaction(
      [STORE_NAME, META_STORE_NAME, PROJECT_CHUNK_STORE_NAME],
      "readwrite",
    );
    tx.objectStore(STORE_NAME).clear();
    tx.objectStore(META_STORE_NAME).clear();
    tx.objectStore(PROJECT_CHUNK_STORE_NAME).clear();
    await transactionDone(tx);
  }
  clearProjectChunkCache();
  clearProjectFallback();
  notifyProjectsChanged();
}

export async function downloadProjectJson(
  project: Project,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) throw new DOMException("操作已取消。", "AbortError");
  const portable = await projectToPortable(project);
  if (signal?.aborted) throw new DOMException("操作已取消。", "AbortError");
  const json = await stringifyJsonInWorker(portable, 2, signal);
  if (signal?.aborted) throw new DOMException("操作已取消。", "AbortError");
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${project.name.replace(/[\\/:*?"<>|]+/g, "-") || "mcyin-project"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
