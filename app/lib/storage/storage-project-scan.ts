import {
  iterateStoreBatched as iterateStore,
  iterateStoreSequential,
} from "./cursor-batch";
import { META_STORE_NAME, PROJECT_CHUNK_STORE_NAME, STORE_NAME } from "./db";
import { readProjectFallback } from "./project-fallback";
import type { ProjectNodeChunkRecord } from "./project-chunks";
import { scanAssetsStore } from "./storage-asset-scan";
import { measureAndCollectMedia, serializedBytes } from "./storage-metrics";
import type { StorageScan } from "./storage-scan-types";

export async function scanIndexedDb(db: IDBDatabase): Promise<StorageScan> {
  const references = new Set<string>();
  const projectIds = new Set<string>();
  let idbProjectCount = 0;
  let projectBytes = 0;
  let projectsScanned = true;
  let referencesComplete = true;
  const expectedChunks = new Map<string, Set<string>>();
  const seenChunks = new Map<string, Set<string>>();
  try {
    await iterateStore<{ id?: unknown } & Record<string, unknown>>(
      db,
      STORE_NAME,
      (record) => {
        if (!record || typeof record.id !== "string") return;
        idbProjectCount += 1;
        projectIds.add(record.id);
        if (Array.isArray(record.nodes)) {
          expectedChunks.set(
            record.id,
            new Set(
              record.nodes
                .map((node) =>
                  node && typeof node === "object"
                    ? (node as { id?: unknown }).id
                    : null,
                )
                .filter((id): id is string => typeof id === "string"),
            ),
          );
        }
        projectBytes += serializedBytes(record);
      },
    );
  } catch {
    projectsScanned = false;
    referencesComplete = false;
  }
  const fallbackProjects = readProjectFallback();
  for (const project of fallbackProjects) projectIds.add(project.id);
  let orphanChunkCount = 0;
  let orphanChunkBytes = 0;
  try {
    await iterateStoreSequential<ProjectNodeChunkRecord>(
      db,
      PROJECT_CHUNK_STORE_NAME,
      async (record) => {
        if (
          !record ||
          typeof record !== "object" ||
          typeof record.projectId !== "string"
        ) {
          if (projectsScanned) {
            orphanChunkCount += 1;
            orphanChunkBytes += await measureAndCollectMedia(
              record,
              references,
            );
          } else {
            await measureAndCollectMedia(record, references);
          }
          return;
        }
        const seen = seenChunks.get(record.projectId) ?? new Set<string>();
        if (typeof record.nodeId === "string") seen.add(record.nodeId);
        seenChunks.set(record.projectId, seen);
        if (!projectsScanned) {
          // Keep collecting references conservatively when the project list scan
          // failed, but do not report every chunk as orphaned.
          await measureAndCollectMedia(record, references);
          return;
        }
        if (!projectIds.has(record.projectId)) {
          orphanChunkCount += 1;
          orphanChunkBytes += await measureAndCollectMedia(record, references);
          return;
        }
        const metadataBytes = serializedBytes({
          key: record.key,
          projectId: record.projectId,
          nodeId: record.nodeId,
        });
        projectBytes +=
          metadataBytes +
          (await measureAndCollectMedia(record.data, references));
      },
    );
  } catch {
    referencesComplete = false;
  }
  for (const [projectId, expected] of expectedChunks) {
    const seen = seenChunks.get(projectId);
    for (const nodeId of expected) {
      if (!seen?.has(nodeId)) {
        // A missing chunk may contain the only reference to an asset. Cleanup must be read-only.
        referencesComplete = false;
      }
    }
  }
  let staleMetaCount = 0;
  let staleMetaBytes = 0;
  if (projectsScanned) {
    try {
      await iterateStore<{ id?: unknown } & Record<string, unknown>>(
        db,
        META_STORE_NAME,
        (record) => {
          if (
            !record ||
            typeof record.id !== "string" ||
            !projectIds.has(record.id)
          ) {
            staleMetaCount += 1;
            staleMetaBytes += serializedBytes(record);
          }
        },
      );
    } catch {
      // Best-effort metadata scan.
    }
  }
  const projectCount = projectIds.size;
  for (const project of fallbackProjects) {
    projectBytes += await measureAndCollectMedia(project, references);
  }
  const assetScan = await scanAssetsStore(db, references, referencesComplete);
  return {
    idbProjectCount,
    projectCount,
    projectBytes,
    ...assetScan,
    staleMetaCount,
    staleMetaBytes,
    orphanChunkCount,
    orphanChunkBytes,
  };
}
