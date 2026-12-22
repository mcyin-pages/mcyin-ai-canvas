import type { CanvasAssetRecord } from "./types";
import type { UploadedImageInput } from "./image-data";
import { putAssets } from "./storage/asset-store";
import { fileStem, uid } from "./utils/format";
import { prepareImageUpload, prepareImageUploadBatch } from "./utils/media";
import { createContentAssetId, dataUrlToBlob } from "./storage/asset-media";

export type LocalImageUpload = UploadedImageInput & {
  name: string;
  assetId: string;
};

export type PreparedLocalImageUploads = {
  uploads: LocalImageUpload[];
  failedCount: number;
  firstError: unknown;
};

function defaultUploadName(file: File, index: number): string {
  return fileStem(file.name) || `本地图片 ${index + 1}`;
}

/** Prepares one local image and returns its display name together with the upload data. */
export async function prepareSingleLocalImageUpload(
  file: File,
  name?: string,
): Promise<LocalImageUpload> {
  const { dataUrl, thumbnailUrl, naturalWidth, naturalHeight } =
    await prepareImageUpload(file);
  const blob = await dataUrlToBlob(dataUrl);
  return {
    assetId: await createContentAssetId(blob),
    url: dataUrl,
    blob,
    previewUrl: thumbnailUrl,
    ...(naturalWidth && naturalHeight ? { naturalWidth, naturalHeight } : {}),
    name: name ?? defaultUploadName(file, 0),
  };
}

/**
 * Prepares a batch of local images, keeps successful uploads with file-based
 * names, and reports the failure count plus the first error for messaging.
 */
export async function prepareLocalImageUploads(
  files: File[],
  options: {
    concurrency?: number;
    nameForFile?: (file: File, index: number) => string;
  } = {},
): Promise<PreparedLocalImageUploads> {
  const results = await prepareImageUploadBatch(files, {
    concurrency: options.concurrency,
  });
  const uploads: LocalImageUpload[] = [];
  let failedCount = 0;
  let firstError: unknown = null;
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    try {
      if (result.upload) {
        const blob = await dataUrlToBlob(result.upload.dataUrl);
        uploads.push({
          assetId: await createContentAssetId(blob),
          url: result.upload.dataUrl,
          blob,
          previewUrl: result.upload.thumbnailUrl,
          ...(result.upload.naturalWidth && result.upload.naturalHeight
            ? {
                naturalWidth: result.upload.naturalWidth,
                naturalHeight: result.upload.naturalHeight,
              }
            : {}),
          name:
            options.nameForFile?.(result.file, index) ??
            defaultUploadName(result.file, index),
        });
        continue;
      }
      if (firstError === null) firstError = result.error;
    } catch (error) {
      if (firstError === null) firstError = error;
    }
    failedCount += 1;
  }
  return { uploads, failedCount, firstError };
}

export function localImageUploadsToAssetRecords(
  uploads: LocalImageUpload[],
  createdAt = Date.now(),
): CanvasAssetRecord[] {
  return uploads.map((upload, index) => ({
    id: upload.assetId || uid("asset"),
    name: upload.name,
    dataUrl: upload.url,
    blob: upload.blob,
    kind: "image",
    ...(upload.previewUrl ? { previewUrl: upload.previewUrl } : {}),
    ...(upload.naturalWidth && upload.naturalHeight
      ? {
          naturalWidth: upload.naturalWidth,
          naturalHeight: upload.naturalHeight,
        }
      : {}),
    createdAt: createdAt + index,
  }));
}

/** Persists uploaded images (with thumbnails) into the local asset library. */
export function saveLocalImageUploadsToLibrary(
  uploads: LocalImageUpload[],
): Promise<void> {
  return putAssets(localImageUploadsToAssetRecords(uploads));
}
