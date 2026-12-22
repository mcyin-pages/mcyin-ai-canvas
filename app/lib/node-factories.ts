import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeKind,
  GroupNodeData,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
  VideoNodeData,
} from "./types";
import { uid } from "./utils";
export const NODE_DEFAULT_WIDTH = {
  note: 320,
  text: 360,
  image: 360,
  video: 380,
  group: 560,
} as const;

export const NODE_ESTIMATES: Record<CanvasNodeKind, { w: number; h: number }> =
  {
    note: { w: 320, h: 260 },
    text: { w: 360, h: 280 },
    image: { w: 360, h: 360 },
    video: { w: 380, h: 320 },
    group: { w: 560, h: 360 },
  };

export function createNoteNode(
  position: { x: number; y: number },
  data: NoteNodeData,
  id = uid("note"),
): CanvasNode {
  return {
    id,
    type: "note",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.note },
  };
}

export function createTextNode(
  position: { x: number; y: number },
  data: TextNodeData,
  id = uid("text"),
): CanvasNode {
  return {
    id,
    type: "text",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.text },
  };
}

export function createImageNode(
  position: { x: number; y: number },
  data: ImageNodeData,
  id = uid("image"),
): CanvasNode {
  return {
    id,
    type: "image",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.image },
  };
}

export function createVideoNode(
  position: { x: number; y: number },
  data: VideoNodeData,
  id = uid("video"),
): CanvasNode {
  return {
    id,
    type: "video",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.video },
  };
}

export function createGroupNode(
  position: { x: number; y: number },
  data: GroupNodeData,
  id = uid("group"),
): CanvasNode {
  return {
    id,
    type: "group",
    position,
    data,
    style: { width: NODE_ESTIMATES.group.w, height: NODE_ESTIMATES.group.h },
    width: NODE_ESTIMATES.group.w,
    height: NODE_ESTIMATES.group.h,
  };
}

export function defaultTextData(prompt = ""): TextNodeData {
  return { prompt, result: "", status: "idle", thinking: false };
}

export function defaultImageData(
  prompt = "",
  overrides: Partial<ImageNodeData> = {},
): ImageNodeData {
  return {
    prompt,
    size: "1K",
    ratio: "16:9",
    status: "idle",
    ...overrides,
  };
}

export function defaultVideoData(
  overrides: Partial<VideoNodeData> = {},
): VideoNodeData {
  return {
    prompt: "",
    mode: "text",
    seconds: "5",
    aspectRatio: "16:9",
    firstFrame: "",
    lastFrame: "",
    refImageUrlInput: "",
    refAudioUrlsInput: "",
    status: "idle",
    progress: 0,
    ...overrides,
  };
}

export function makeEdge(
  source: string,
  target: string,
  id?: string,
  createdAt?: number,
): CanvasEdge {
  return {
    id: id ?? uid("edge"),
    source,
    target,
    sourceHandle: "out",
    targetHandle: "in",
    type: "disconnectable",
    data: { createdAt: createdAt ?? Date.now() },
  };
}
