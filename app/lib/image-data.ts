import type { ImageNodeData, ImageResultSlot } from "./types";
import { uid } from "./utils/format";
import { acquireAssetObjectUrl } from "./storage/asset-media";

/**
 * Image node data keeps every picture URL once, inside `images` slots.
 * `primaryImageId` selects the main image and `slot.origin` marks the original
 * uploaded base image so top-level URL duplicates are never persisted.
 */
export function getImageSlots(data: ImageNodeData): ImageResultSlot[] {
  return data.images ?? [];
}

export function getPrimaryImageSlot(
  data: ImageNodeData,
): ImageResultSlot | undefined {
  const slots = data.images ?? [];
  if (!slots.length) return undefined;
  if (data.primaryImageId) {
    const primary = slots.find((slot) => slot.id === data.primaryImageId);
    if (primary) return primary;
  }
  return slots[0];
}

export function getPrimaryImageUrl(data: ImageNodeData): string | undefined {
  return getPrimaryImageSlot(data)?.url;
}

export function getUploadedImageSlot(
  data: ImageNodeData,
): ImageResultSlot | undefined {
  return (data.images ?? []).find((slot) => slot.origin === "upload");
}

/** Only the newest uploaded image stays as the edit base; older uploads become normal slots. */
export function demoteUploadSlots(slots: ImageResultSlot[]): ImageResultSlot[] {
  return slots.map((slot) =>
    slot.origin === "upload" ? { ...slot, origin: "generated" } : slot,
  );
}

export type UploadedImageInput = {
  url: string;
  previewUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  assetId?: string;
  blob?: Blob;
};

/** Small display source for canvas/panel previews; falls back to the original URL. */
export function getImageSlotDisplayUrl(slot: ImageResultSlot): string {
  return slot.previewUrl || slot.url;
}

/** Primary image preview for small UI surfaces; submission/lightbox still use `getPrimaryImageUrl`. */
export function getPrimaryImagePreviewUrl(
  data: ImageNodeData,
): string | undefined {
  const slot = getPrimaryImageSlot(data);
  return slot ? getImageSlotDisplayUrl(slot) : undefined;
}

/**
 * Appends uploaded local images to the next slots without touching existing
 * slots. Only the last uploaded image becomes the active upload base.
 */
export function appendUploadedImageSlots(
  existingSlots: ImageResultSlot[] | undefined,
  uploads: UploadedImageInput[],
): { images: ImageResultSlot[]; primaryImageId: string } | null {
  if (uploads.length === 0) return null;
  const images = demoteUploadSlots(existingSlots ?? []);
  const createdAt = Date.now();
  let primaryImageId = "";
  uploads.forEach((upload, index) => {
    const url =
      upload.assetId && upload.blob
        ? acquireAssetObjectUrl(upload.assetId, upload.blob, "canvas:runtime")
        : upload.url;
    const slot: ImageResultSlot = {
      id: uid("img"),
      url,
      assetId: upload.assetId,
      blob: upload.blob,
      createdAt: createdAt + index,
      origin: index === uploads.length - 1 ? "upload" : "generated",
      ...(upload.previewUrl ? { previewUrl: upload.previewUrl } : {}),
      ...(upload.naturalWidth && upload.naturalHeight
        ? {
            naturalWidth: upload.naturalWidth,
            naturalHeight: upload.naturalHeight,
          }
        : {}),
    };
    images.push(slot);
    primaryImageId = slot.id;
  });
  return { images, primaryImageId };
}

export function getUploadedImageUrl(data: ImageNodeData): string | undefined {
  return getUploadedImageSlot(data)?.url;
}

export function isUploadedImagePrimary(data: ImageNodeData): boolean {
  return getPrimaryImageSlot(data)?.origin === "upload";
}

/** Project card thumbnail: remote URLs directly, inline images via stored preview. */
export function getImageThumbnailUrl(data: ImageNodeData): string | undefined {
  const slot = getPrimaryImageSlot(data);
  if (!slot) return undefined;
  return getImageSlotDisplayUrl(slot);
}
