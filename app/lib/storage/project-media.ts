import type {
  CanvasAssetRecord,
  CanvasNode,
  ImageNodeData,
  ImageResultSlot,
  Project,
  VideoNodeData,
} from "../types";
import { ASSET_STORE_NAME, requestToPromise } from "./db";
import { normalizeAssetRecord } from "./asset-record";
import { blobToDataUrl } from "./asset-media";

function isRemoteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Converts inline image bytes to stable asset references before the IndexedDB transaction. */
export function externalizeProjectMedia(project: Project): {
  project: Project;
  assets: CanvasAssetRecord[];
} {
  const assets = new Map<string, CanvasAssetRecord>();
  const nodes = project.nodes.map((node) => {
    if (node.type === "video") {
      const video = node.data as VideoNodeData;
      const hasInlineBytes =
        Boolean(video.videoBlob) ||
        Boolean(video.videoUrl?.startsWith("data:"));
      if (!video.videoAssetId && !hasInlineBytes) return node;
      const assetId =
        video.videoAssetId ?? `media-${project.id}-${node.id}-video`;
      const remoteUrl =
        video.remoteVideoUrl ??
        (video.videoUrl && isRemoteUrl(video.videoUrl)
          ? video.videoUrl
          : undefined);
      if (hasInlineBytes) {
        assets.set(assetId, {
          id: assetId,
          name: `${video.title?.trim() || "生成视频"} · ${node.id}`,
          kind: "video",
          dataUrl: video.videoUrl ?? "",
          blob: video.videoBlob,
          createdAt: video.startedAt ?? project.updatedAt,
          remoteUrl,
        });
      }
      return {
        ...node,
        data: {
          ...video,
          videoUrl: `asset:${assetId}`,
          videoAssetId: assetId,
          videoBlob: undefined,
          remoteVideoUrl: remoteUrl,
        },
      };
    }
    if (node.type !== "image") return node;
    const image = node.data as ImageNodeData;
    const images = (image.images ?? []).map((slot) => {
      const hasInlineBytes = slot.url.startsWith("data:") || Boolean(slot.blob);
      if (!slot.assetId && !hasInlineBytes) return slot;
      const assetId =
        slot.assetId ?? `media-${project.id}-${node.id}-${slot.id}`;
      if (hasInlineBytes) {
        assets.set(assetId, {
          id: assetId,
          name: `${image.title?.trim() || "画布图片"} · ${slot.id}`,
          kind: "image",
          dataUrl: slot.url,
          blob: slot.blob,
          previewUrl: slot.previewUrl,
          naturalWidth: slot.naturalWidth,
          naturalHeight: slot.naturalHeight,
          createdAt: slot.createdAt,
          remoteUrl:
            slot.remoteUrl ?? (isRemoteUrl(slot.url) ? slot.url : undefined),
        });
      }
      return {
        ...slot,
        url: `asset:${assetId}` as const,
        assetId,
        blob: undefined,
        remoteUrl:
          slot.remoteUrl ?? (isRemoteUrl(slot.url) ? slot.url : undefined),
      };
    });
    return { ...node, data: { ...image, images } };
  });
  return { project: { ...project, nodes }, assets: [...assets.values()] };
}

/** Restores object URLs only for the page that loaded the project. */
export async function hydrateProjectMedia(
  db: IDBDatabase,
  projectId: string,
  nodes: CanvasNode[],
): Promise<CanvasNode[]> {
  const assetIds = new Set<string>();
  for (const node of nodes) {
    if (node.type === "video") {
      const assetId = (node.data as VideoNodeData).videoAssetId;
      if (assetId) assetIds.add(assetId);
      continue;
    }
    if (node.type !== "image") continue;
    for (const slot of (node.data as ImageNodeData).images ?? []) {
      if (slot.assetId) assetIds.add(slot.assetId);
    }
  }
  if (assetIds.size === 0) return nodes;
  const tx = db.transaction(ASSET_STORE_NAME, "readonly");
  const store = tx.objectStore(ASSET_STORE_NAME);
  const entries = await Promise.all(
    [...assetIds].map(
      async (assetId) =>
        [assetId, await requestToPromise(store.get(assetId))] as const,
    ),
  );
  const records = new Map<string, CanvasAssetRecord>();
  for (const [assetId, raw] of entries) {
    const record = normalizeAssetRecord(raw, `project:${projectId}`);
    if (record) records.set(assetId, record);
  }
  return nodes.map((node) => {
    if (node.type === "video") {
      const video = node.data as VideoNodeData;
      if (!video.videoAssetId) return node;
      const record = records.get(video.videoAssetId);
      if (!record) {
        return {
          ...node,
          data: {
            ...video,
            videoBlob: undefined,
            error: "本地视频字节缺失，请重新生成或从完整备份恢复。",
          },
        };
      }
      return {
        ...node,
        data: {
          ...video,
          videoUrl: record.dataUrl,
          videoBlob: record.blob,
          remoteVideoUrl: video.remoteVideoUrl ?? record.remoteUrl,
        },
      };
    }
    if (node.type !== "image") return node;
    const image = node.data as ImageNodeData;
    let missingMedia = false;
    const images = (image.images ?? []).map((slot): ImageResultSlot => {
      if (!slot.assetId) return slot;
      const record = records.get(slot.assetId);
      if (!record) {
        missingMedia = true;
        return slot;
      }
      return {
        ...slot,
        url: record.dataUrl,
        blob: record.blob,
        previewUrl: slot.previewUrl ?? record.previewUrl,
        naturalWidth: slot.naturalWidth ?? record.naturalWidth,
        naturalHeight: slot.naturalHeight ?? record.naturalHeight,
        remoteUrl:
          slot.remoteUrl ??
          record.remoteUrl ??
          (isRemoteUrl(slot.url) ? slot.url : undefined),
      };
    });
    return {
      ...node,
      data: {
        ...image,
        images,
        error: missingMedia
          ? "部分本地图片字节缺失，请重新导入原图或从备份恢复。"
          : image.error,
      },
    };
  });
}

/** Produces portable JSON/base64 and rejects missing media instead of writing broken backups. */
export async function projectToPortable(project: Project): Promise<Project> {
  const nodes = await Promise.all(
    project.nodes.map(async (node): Promise<CanvasNode> => {
      if (node.type === "video") {
        const video = node.data as VideoNodeData;
        if (!video.videoUrl && !video.videoBlob) return node;
        let url = video.videoUrl ?? "";
        if (video.videoBlob) url = await blobToDataUrl(video.videoBlob);
        else if (
          (url.startsWith("blob:") || url.startsWith("asset:")) &&
          video.videoAssetId
        ) {
          throw new Error(
            `视频节点 ${node.id} 的本地字节缺失，无法生成完整备份。`,
          );
        } else if (url.startsWith("blob:") || url.startsWith("asset:")) {
          url = video.remoteVideoUrl ?? "";
        }
        if (!url) throw new Error(`视频节点 ${node.id} 没有可导出的媒体地址。`);
        return {
          ...node,
          data: { ...video, videoUrl: url, videoBlob: undefined },
        };
      }
      if (node.type !== "image") return node;
      const image = node.data as ImageNodeData;
      const images: ImageResultSlot[] = [];
      for (const slot of image.images ?? []) {
        let url = slot.url;
        if (slot.blob) url = await blobToDataUrl(slot.blob);
        else if (
          (url.startsWith("blob:") || url.startsWith("asset:")) &&
          slot.assetId
        ) {
          throw new Error(`图片 ${slot.id} 的本地字节缺失，无法生成完整备份。`);
        } else if (url.startsWith("blob:") || url.startsWith("asset:")) {
          url = slot.remoteUrl ?? "";
        }
        if (!url) {
          if (slot.assetId)
            throw new Error(
              `图片 ${slot.id} 的本地字节缺失，无法生成完整备份。`,
            );
          continue;
        }
        images.push({ ...slot, url, blob: undefined });
      }
      return { ...node, data: { ...image, images } };
    }),
  );
  return { ...project, nodes };
}
