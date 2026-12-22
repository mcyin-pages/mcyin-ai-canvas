import type { ProjectMeta } from "../types";
import { projectToMeta } from "../projects";
import {
  META_STORE_NAME,
  STORE_NAME,
  openDb,
  requestToPromise,
  supportsIndexedDb,
  transactionDone,
} from "./db";
import { loadAllProjects } from "./project-store";
import { readProjectFallback } from "./project-fallback";

function sortMetas(metas: ProjectMeta[]): ProjectMeta[] {
  return [...metas].sort((a, b) => b.updatedAt - a.updatedAt);
}

function newestMeta(a: ProjectMeta | undefined, b: ProjectMeta): ProjectMeta {
  if (!a) return b;
  if ((a.revision ?? 0) !== (b.revision ?? 0))
    return (a.revision ?? 0) > (b.revision ?? 0) ? a : b;
  return a.updatedAt >= b.updatedAt ? a : b;
}

function mergeMetas(...lists: ProjectMeta[][]): ProjectMeta[] {
  const merged = new Map<string, ProjectMeta>();
  for (const list of lists) {
    for (const meta of list)
      merged.set(meta.id, newestMeta(merged.get(meta.id), meta));
  }
  return sortMetas([...merged.values()]);
}

async function persistMetas(
  db: IDBDatabase,
  metas: ProjectMeta[],
): Promise<void> {
  try {
    const tx = db.transaction(META_STORE_NAME, "readwrite");
    const store = tx.objectStore(META_STORE_NAME);
    store.clear();
    for (const meta of metas) store.put(meta);
    await transactionDone(tx);
  } catch {
    // Metadata is only a cached index; canonical records remain untouched.
  }
}

export async function loadProjectMetas(): Promise<ProjectMeta[]> {
  const fallbackMetas = readProjectFallback().map(projectToMeta);
  if (supportsIndexedDb()) {
    try {
      const db = await openDb();
      const tx = db.transaction([META_STORE_NAME, STORE_NAME], "readonly");
      const [stored, keys] = await Promise.all([
        requestToPromise(tx.objectStore(META_STORE_NAME).getAll()),
        requestToPromise(tx.objectStore(STORE_NAME).getAllKeys()),
      ]);
      const keySet = new Set(keys.map((key) => String(key)));
      const valid = (stored as ProjectMeta[]).filter(
        (meta) => meta && typeof meta.id === "string" && keySet.has(meta.id),
      );
      if (keySet.size > 0 && valid.length >= keySet.size) {
        // Fast path still merges fallback-only/newer projects instead of hiding them.
        return mergeMetas(valid, fallbackMetas);
      }
      const rebuilt = (await loadAllProjects()).map(projectToMeta);
      void persistMetas(db, rebuilt);
      return sortMetas(rebuilt);
    } catch (error) {
      if (
        (error as { name?: string } | null)?.name ===
        "DatabaseVersionMismatchError"
      )
        throw error;
      // A readable fallback can still be shown; callers preserve the previous
      // list when both sources fail instead of replacing it with an empty list.
    }
  }
  return sortMetas(fallbackMetas);
}
