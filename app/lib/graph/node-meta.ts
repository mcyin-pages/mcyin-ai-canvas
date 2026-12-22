import type {
  CanvasNodeData,
  CanvasNodeKind,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
  VideoNodeData,
} from "../types";
import { cloneNodeData } from "../node-data-clone";
import { getPrimaryImageUrl, isUploadedImagePrimary } from "../image-data";

export function cloneDataForDuplicate(
  kind: CanvasNodeKind,
  data: CanvasNodeData,
): CanvasNodeData {
  const cloned = cloneNodeData(data);
  if (kind === "text") {
    const text = cloned as TextNodeData;
    text.status = text.result ? "success" : "idle";
    text.error = undefined;
  } else if (kind === "image") {
    const image = cloned as ImageNodeData;
    image.status = getPrimaryImageUrl(image) ? "success" : "idle";
    image.error = undefined;
    image.naturalWidth = undefined;
    image.naturalHeight = undefined;
  } else if (kind === "video") {
    const video = cloned as VideoNodeData;
    video.status = video.videoUrl ? "success" : "idle";
    video.error = undefined;
    video.videoId = undefined;
    video.taskId = undefined;
    video.startedAt = undefined;
    video.progress = video.videoUrl ? 100 : 0;
    video.submittedMode = undefined;
    video.submittedAspectRatio = undefined;
    video.submittedSeconds = undefined;
  }
  return cloned;
}

export function getNodeTitle(
  kind: CanvasNodeKind,
  data: CanvasNodeData,
): string {
  const custom = (data as { title?: string }).title;
  if (kind === "note") return (data as NoteNodeData).title || "灵感便签";
  if (kind === "group") return custom || "组";
  if (kind === "text") return custom || "文本生成";
  if (kind === "image") {
    return (
      custom ||
      (isUploadedImagePrimary(data as ImageNodeData) ? "图片素材" : "图片生成")
    );
  }
  return custom || "视频生成";
}
