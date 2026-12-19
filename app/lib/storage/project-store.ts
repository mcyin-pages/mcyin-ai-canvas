import type { Project, ProjectMeta } from "../types";
import { normalizeProject, projectToMeta } from "../projects";
import { ASSET_FALLBACK_KEY, FALLBACK_KEY } from "./constants";
import {
  ASSET_STORE_NAME,
  META_STORE_NAME,
  STORE_NAME,
  deleteStorageDatabase,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import { notifyAssetsChanged } from "./events";

function readFallback(): Project[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeProject).filter((item): item is Project => Boolean(item));
  } catch {
    return [];
  }
}

function writeFallback(projects: Project[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(projects));
  } catch {
    throw new Error("浏览器存储空间不足，请删除部分含大图的画布后重试。");
  }
}

function sortMetas(metas: ProjectMeta[]): ProjectMeta[] {
  return [...metas].sort((a, b) => b.updatedAt - a.updatedAt);
}

async function persistMetas(db: IDBDatabase, metas: ProjectMeta[]): Promise<void> {
  try {
    const tx = db.transaction(META_STORE_NAME, "readwrite");
    const store = tx.objectStore(META_STORE_NAME);
    store.clear();
    for (const meta of metas) store.put(meta);
    await transactionDone(tx);
  } catch {
    // Metadata is a cached index; failures are recovered on the next read.
  }
}

export async function loadAllProjects(): Promise<Project[]> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, "readonly");
      const all = await requestToPromise(tx.objectStore(STORE_NAME).getAll());
      const normalized = (all as unknown[]).map(normalizeProject).filter((item): item is Project => Boolean(item));
      if (normalized.length > 0) {
        return normalized.sort((a, b) => b.updatedAt - a.updatedAt);
      }
    } catch {
      // Fall back to localStorage below.
    }
  }
  return readFallback().sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Loads only the lightweight project cards list (no nodes, edges or embedded media).
 * The metadata store is kept in sync on every write, avoiding a full parse of every
 * canvas — and every base64 image inside them — just to render lists.
 */
export async function loadProjectMetas(): Promise<ProjectMeta[]> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([META_STORE_NAME, STORE_NAME], "readonly");
      const [stored, keys] = await Promise.all([
        requestToPromise(tx.objectStore(META_STORE_NAME).getAll()),
        requestToPromise(tx.objectStore(STORE_NAME).getAllKeys()),
      ]);
      const keySet = new Set(keys.map((key) => String(key)));
      if (keySet.size === 0) {
        // Same rule as loadAllProjects: an empty IndexedDB falls back to legacy localStorage data.
        return sortMetas(readFallback().map(projectToMeta));
      }
      const valid = (stored as ProjectMeta[]).filter(
        (meta) => meta && typeof meta.id === "string" && keySet.has(meta.id),
      );
      if (valid.length >= keySet.size) {
        return sortMetas(valid);
      }
      // Metadata store was missing entries (e.g. from an interrupted upgrade): rebuild lazily.
      const fullTx = db.transaction(STORE_NAME, "readonly");
      const all = await requestToPromise(fullTx.objectStore(STORE_NAME).getAll());
      const rebuilt = (all as unknown[])
        .map(normalizeProject)
        .filter((item): item is Project => Boolean(item))
        .map(projectToMeta);
      void persistMetas(db, rebuilt);
      return sortMetas(rebuilt);
    } catch {
      // Fall back to localStorage below.
    }
  }
  return sortMetas(readFallback().map(projectToMeta));
}

export async function loadProject(id: string): Promise<Project | null> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, "readonly");
      const record = await requestToPromise(tx.objectStore(STORE_NAME).get(id));
      if (record) return normalizeProject(record);
    } catch {
      // Fall through to localStorage.
    }
  }
  return readFallback().find((project) => project.id === id) ?? null;
}

export async function putProject(project: Project): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).put(project);
      tx.objectStore(META_STORE_NAME).put(projectToMeta(project));
      await transactionDone(tx);
      return;
    } catch (error) {
      // Some privacy modes expose indexedDB but reject writes. Try localStorage.
      try {
        const fallback = readFallback().filter((item) => item.id !== project.id);
        fallback.push(project);
        writeFallback(fallback);
        return;
      } catch {
        throw error instanceof Error ? error : new Error("保存画布失败");
      }
    }
  }
  const fallback = readFallback().filter((item) => item.id !== project.id);
  fallback.push(project);
  writeFallback(fallback);
}

export async function removeProject(id: string): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.objectStore(META_STORE_NAME).delete(id);
      await transactionDone(tx);
    } catch {
      // Also make sure the fallback mirror is cleaned up.
    }
  }
  const fallback = readFallback();
  if (fallback.some((item) => item.id === id)) {
    writeFallback(fallback.filter((item) => item.id !== id));
  }
}

export async function clearAllProjects(): Promise<void> {
  if (supportsIndexedDb()) {
    try {
      // Recreating the database releases its backing files instead of leaving empty stores.
      await deleteStorageDatabase();
    } catch {
      const db = await openDb();
      const tx = db.transaction([STORE_NAME, META_STORE_NAME, ASSET_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.objectStore(META_STORE_NAME).clear();
      tx.objectStore(ASSET_STORE_NAME).clear();
      await transactionDone(tx);
    }
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
    localStorage.removeItem(ASSET_FALLBACK_KEY);
  } catch {
    // Ignore storage access errors.
  }
  notifyAssetsChanged();
}

export function downloadProjectJson(project: Project): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${project.name.replace(/[\\/:*?"<>|]+/g, "-") || "mcyin-project"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}