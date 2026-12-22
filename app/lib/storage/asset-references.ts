import {
  PROJECT_CHUNK_STORE_NAME,
  STORE_NAME,
  openDb,
  requestToPromise,
  supportsIndexedDb,
} from "./db";
import {
  isStoredProjectRecord,
  type ProjectNodeChunkRecord,
} from "./project-chunks";
import { readProjectFallback } from "./project-fallback";

function collectAssetIds(value: unknown, output: Set<string>, depth = 0): void {
  if (depth > 24 || value == null) return;
  if (typeof value === "string") {
    if (value.startsWith("asset:") && value.length > 6)
      output.add(value.slice(6));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectAssetIds(item, output, depth + 1);
    return;
  }
  if (typeof value === "object" && !(value instanceof Blob)) {
    for (const item of Object.values(value))
      collectAssetIds(item, output, depth + 1);
  }
}

/** Conservative reference scan used before manual asset deletion. Any uncertainty blocks deletion. */
export async function collectReferencedAssetIds(): Promise<Set<string>> {
  const references = new Set<string>();
  for (const project of readProjectFallback())
    collectAssetIds(project, references);
  if (!supportsIndexedDb()) return references;
  try {
    const db = await openDb();
    const tx = db.transaction(
      [STORE_NAME, PROJECT_CHUNK_STORE_NAME],
      "readonly",
    );
    const [projects, chunks] = await Promise.all([
      requestToPromise(tx.objectStore(STORE_NAME).getAll()),
      requestToPromise(tx.objectStore(PROJECT_CHUNK_STORE_NAME).getAll()),
    ]);
    const expected = new Map<string, Set<string>>();
    for (const record of projects as unknown[]) {
      if (!isStoredProjectRecord(record))
        throw new Error("存在无法识别的项目记录。");
      expected.set(record.id, new Set(record.nodes.map((node) => node.id)));
    }
    const seen = new Map<string, Set<string>>();
    for (const chunk of chunks as ProjectNodeChunkRecord[]) {
      if (
        !chunk ||
        typeof chunk.projectId !== "string" ||
        typeof chunk.nodeId !== "string"
      ) {
        throw new Error("存在无法识别的节点分块。");
      }
      const ids = seen.get(chunk.projectId) ?? new Set<string>();
      ids.add(chunk.nodeId);
      seen.set(chunk.projectId, ids);
      collectAssetIds(chunk.data, references);
    }
    for (const [projectId, nodeIds] of expected) {
      for (const nodeId of nodeIds) {
        if (!seen.get(projectId)?.has(nodeId))
          throw new Error(`项目 ${projectId} 缺少节点 ${nodeId} 的分块。`);
      }
    }
    return references;
  } catch (error) {
    throw new Error(
      `项目引用扫描不完整，已取消素材删除，未把任何记录视为可安全删除。${
        error instanceof Error ? ` ${error.message}` : ""
      }`,
    );
  }
}
