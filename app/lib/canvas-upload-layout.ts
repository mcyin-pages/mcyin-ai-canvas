import type { XYPosition } from "@xyflow/react";
import type { CanvasNode } from "./types";
import {
  appendUploadedImageSlots,
  type UploadedImageInput,
} from "./image-data";
import { createImageNode, defaultImageData } from "./projects";
import { uid } from "./utils/format";

/** Builds an image node whose single result slot is the uploaded local image. */
export function buildUploadedImageNode(
  position: XYPosition,
  upload: UploadedImageInput,
  selected = false,
): CanvasNode {
  const appended = appendUploadedImageSlots(undefined, [upload]);
  if (!appended) throw new Error("没有可添加的图片。");
  const node = createImageNode(
    position,
    defaultImageData("", {
      ratio: "1:1",
      images: appended.images,
      primaryImageId: appended.primaryImageId,
      status: "success",
    }),
    uid("image"),
  );
  return { ...node, selected };
}

/** Lays out uploaded image nodes in a two-column grid starting at `origin`. */
export function layoutUploadedNodePositions(
  origin: XYPosition,
  count: number,
  options: { columns?: number; columnGap?: number; rowGap?: number } = {},
): XYPosition[] {
  const columns = Math.max(1, options.columns ?? 2);
  const columnGap = options.columnGap ?? 340;
  const rowGap = options.rowGap ?? 320;
  return Array.from({ length: count }, (_, index) => ({
    x: origin.x + (index % columns) * columnGap,
    y: origin.y + Math.floor(index / columns) * rowGap,
  }));
}
