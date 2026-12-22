import type { ImageNodeData, Project, VideoNodeData } from "./types";
import {
  parseProjectImport,
  parseProjectImportValue,
  ProjectImportError,
} from "./projects-schema";
import { uid } from "./utils";

export const MAX_IMPORT_FILE_BYTES = 60 * 1024 * 1024;

export function assertImportFileSize(size: number): void {
  if (size > MAX_IMPORT_FILE_BYTES) {
    throw new Error("文件超过 60 MB，画布文件过大。");
  }
}

/**
 * Parses an exported canvas JSON file into a fresh imported project. Imported
 * canvases always get a new id/name and skip the first-open auto layout.
 */
async function normalizeImportedProject(
  text: string,
  signal?: AbortSignal,
): Promise<Project> {
  if (typeof Worker === "undefined") {
    return parseProjectImportValue(JSON.parse(text));
  }
  return new Promise<Project>((resolve, reject) => {
    const worker = new Worker(
      new URL("./project-import.worker.ts", import.meta.url),
      { type: "module" },
    );
    const timer = window.setTimeout(() => {
      worker.terminate();
      reject(
        new ProjectImportError("项目规范化超过 60 秒，请缩小文件后重试。"),
      );
    }, 60_000);
    const abort = () => {
      worker.terminate();
      reject(new ProjectImportError("已取消导入，未写入项目库。"));
    };
    const finish = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) {
      abort();
      return;
    }
    worker.onmessage = (
      event: MessageEvent<{ ok: boolean; project?: Project; error?: string }>,
    ) => {
      const result = event.data;
      finish();
      if (result.ok && result.project) resolve(result.project);
      else reject(new ProjectImportError(result.error || "项目导入失败。"));
    };
    worker.onerror = () => {
      finish();
      reject(
        new ProjectImportError("项目 Worker 执行失败，请检查文件后重试。"),
      );
    };
    worker.postMessage({ id: 1, text });
  });
}

function finalizeImportedProject(normalized: Project, now: number): Project {
  const baseName = normalized.name.replace(/ · 导入$/, "");
  return {
    ...normalized,
    nodes: normalized.nodes.map((node) => {
      if (node.type === "image") {
        const image = node.data as ImageNodeData;
        return {
          ...node,
          data: {
            ...image,
            images: (image.images ?? []).map((slot) => ({
              ...slot,
              assetId: undefined,
              blob: undefined,
            })),
          },
        };
      }
      if (node.type === "video") {
        return {
          ...node,
          data: {
            ...(node.data as VideoNodeData),
            videoAssetId: undefined,
            videoBlob: undefined,
          },
        };
      }
      return node;
    }),
    id: uid("canvas"),
    name: `${baseName} · 导入`,
    createdAt: now,
    updatedAt: now,
    revision: 0,
    viewport: undefined,
    forkedFrom: undefined,
  };
}

export function createImportedProject(
  text: string,
  now: number = Date.now(),
): Project {
  return finalizeImportedProject(parseProjectImport(text), now);
}

export function createImportedProjectFromValue(
  value: unknown,
  now: number = Date.now(),
): Project {
  return finalizeImportedProject(parseProjectImportValue(value), now);
}

export async function createImportedProjectAsync(
  text: string,
  now: number = Date.now(),
  signal?: AbortSignal,
): Promise<Project> {
  try {
    const normalized = await normalizeImportedProject(text, signal);
    return finalizeImportedProject(normalized, now);
  } catch (error) {
    if (error instanceof ProjectImportError) throw error;
    throw new ProjectImportError(
      "文件不是有效的 JSON，或项目处理失败，无法导入。",
    );
  }
}
