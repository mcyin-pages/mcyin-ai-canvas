import type { Edge, Node, Viewport } from "@xyflow/react";
import type { ImageRatio, ImageSize, VideoMode, VideoModeKey, VideoRatio, VideoSeconds } from "./constants";

export type CanvasNodeKind = "note" | "text" | "image" | "video" | "group";
export type JobStatus = "idle" | "running" | "success" | "error";
export type VideoJobStatus = JobStatus | "queued" | "in_progress" | "completed";

export type NoteNodeData = {
  title: string;
  content: string;
  groupId?: string;
};

export type TextUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type TextResultSlot = {
  id: string;
  content: string;
  createdAt: number;
  usage?: TextUsage;
  elapsedMs?: number;
};

export type TextNodeData = {
  title?: string;
  prompt: string;
  result: string;
  texts?: TextResultSlot[];
  primaryTextId?: string;
  status: JobStatus;
  error?: string;
  usage?: TextUsage;
  elapsedMs?: number;
  thinking?: boolean;
  groupId?: string;
};

export type ImageResultSlot = {
  id: string;
  url: string;
  createdAt: number;
};

export type ImageNodeData = {
  title?: string;
  prompt: string;
  size: ImageSize;
  ratio: ImageRatio;
  status: JobStatus;
  error?: string;
  /** Current visible image: either a generated output or an uploaded asset. */
  imageUrl?: string;
  /** Original uploaded image kept as an inline edit reference. */
  uploadedUrl?: string;
  source?: "generated" | "upload";
  usedRefs?: number;
  elapsedMs?: number;
  /** All generated results kept as a batch; the primary one is imageUrl. */
  images?: ImageResultSlot[];
  primaryImageId?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  groupId?: string;
};

export type VideoNodeData = {
  title?: string;
  prompt: string;
  mode: VideoMode;
  seconds: VideoSeconds;
  /** Used for text/reference modes only. Keyframe mode omits aspect_ratio completely. */
  aspectRatio: VideoRatio;
  /** Explicit public URL overrides. When empty, connected public images are used. */
  firstFrame: string;
  lastFrame: string;
  refImageUrlInput: string;
  refAudioUrlsInput: string;
  status: VideoJobStatus;
  error?: string;
  taskId?: string;
  videoId?: string;
  progress: number;
  videoUrl?: string;
  startedAt?: number;
  elapsedMs?: number;
  submittedMode?: VideoModeKey;
  submittedAspectRatio?: VideoRatio;
  submittedSeconds?: VideoSeconds;
  groupId?: string;
};

export type GroupNodeData = {
  title?: string;
};

export type CanvasNodeData =
  | NoteNodeData
  | TextNodeData
  | ImageNodeData
  | VideoNodeData
  | GroupNodeData;

/** Patch accepted by updateNodeData; keeps node updates within known data shapes. */
export type CanvasNodeDataPatch =
  | Partial<NoteNodeData>
  | Partial<TextNodeData>
  | Partial<ImageNodeData>
  | Partial<VideoNodeData>
  | Partial<GroupNodeData>;

export type CanvasNode = Node<CanvasNodeData, CanvasNodeKind>;

export type CanvasEdgeData = {
  createdAt?: number;
};

export type CanvasEdge = Edge<CanvasEdgeData>;

export type ProjectTemplate = "blank" | "sample" | "upload";

export type CanvasBackgroundMode = "dots" | "lines" | "blank";
export type CanvasTheme = "dark" | "light";

export type ProjectSettings = {
  backgroundMode?: CanvasBackgroundMode;
  showImageInfo?: boolean;
  theme?: CanvasTheme;
};

export type Project = {
  id: string;
  /** Persisted schema version; see PROJECT_SCHEMA_VERSION and migrateProjectRecord. */
  schemaVersion: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport?: Viewport;
  template?: ProjectTemplate;
  forkedFrom?: string;
  settings?: ProjectSettings;
};

export type ProjectMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  nodeCount: number;
  edgeCount: number;
  thumbnail?: string;
  template?: ProjectTemplate;
  summary: string;
};

export type LightboxPayload =
  | { type: "image"; url: string; title?: string }
  | { type: "video"; url: string; title?: string };

export type CanvasAssetRecord = {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
};
