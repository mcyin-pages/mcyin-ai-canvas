import type { Edge, Node, Viewport } from "@xyflow/react";
import type {
  ImageRatio,
  ImageSize,
  VideoMode,
  VideoModeKey,
  VideoRatio,
  VideoSeconds,
} from "./constants";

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
  prompt?: string;
  thinking?: boolean;
  maxTokens?: number;
  model?: string;
  contextTexts?: string[];
  imageUrls?: string[];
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
  submittedPrompt?: string;
  submittedThinking?: boolean;
  submittedMaxTokens?: number;
  submittedModel?: string;
  submittedContextTexts?: string[];
  submittedImageUrls?: string[];
  submittedAt?: number;
  groupId?: string;
};

export type ImageResultSlot = {
  id: string;
  url: string;
  createdAt: number;
  /** `upload` marks the original uploaded base image; generated slots use `generated`. */
  origin: "generated" | "upload";
  /** Small local preview stored alongside inline data URLs for node/asset display. */
  previewUrl?: string;
  /** Original image dimensions; avoids measuring the small preview instead. */
  naturalWidth?: number;
  naturalHeight?: number;
  assetId?: string;
  remoteUrl?: string;
  blob?: Blob;
  prompt?: string;
  size?: ImageSize;
  ratio?: ImageRatio;
  model?: string;
  refImages?: string[];
  submittedAt?: number;
};

export type ImageNodeData = {
  title?: string;
  prompt: string;
  size: ImageSize;
  ratio: ImageRatio;
  status: JobStatus;
  error?: string;
  usedRefs?: number;
  elapsedMs?: number;
  /** All images kept as a batch; the primary visible one is selected by `primaryImageId`. */
  images?: ImageResultSlot[];
  primaryImageId?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  submittedPrompt?: string;
  submittedSize?: ImageSize;
  submittedRatio?: ImageRatio;
  submittedModel?: string;
  submittedRefImages?: string[];
  submittedAt?: number;
  groupId?: string;
};

export type VideoRequestSnapshot = {
  model: string;
  prompt: string;
  mode?: VideoModeKey;
  seconds?: VideoSeconds;
  aspectRatio?: VideoRatio;
  refImages: string[];
  firstFrame?: string;
  lastFrame?: string;
  submittedAt: number;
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
  videoAssetId?: string;
  videoBlob?: Blob;
  remoteVideoUrl?: string;
  startedAt?: number;
  elapsedMs?: number;
  submittedPrompt?: string;
  submittedMode?: VideoModeKey;
  submittedAspectRatio?: VideoRatio;
  submittedSeconds?: VideoSeconds;
  submittedModel?: string;
  submittedRefImages?: string[];
  submittedFirstFrame?: string;
  submittedLastFrame?: string;
  submittedAt?: number;
  resultRequest?: VideoRequestSnapshot;
  clientRequestId?: string;
  submissionUncertain?: boolean;
  groupId?: string;
};

export type GroupNodeData = {
  title?: string;
};

export type CanvasNodeData =
  NoteNodeData | TextNodeData | ImageNodeData | VideoNodeData | GroupNodeData;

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
  /** Persisted schema version; see PROJECT_SCHEMA_VERSION. */
  schemaVersion: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport?: Viewport;
  template?: ProjectTemplate;
  /** Optimistic-concurrency revision for the current test data generation. */
  revision: number;
  /** One-shot initial layout for newly created projects; stripped on import. */
  initialAutoLayoutPending?: boolean;
  forkedFrom?: string;
  /** Missing/corrupt chunks found during recovery; saving is locked until re-import. */
  recoveryWarnings?: string[];
  settings?: ProjectSettings;
};

export type ProjectMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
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
  kind?: "image" | "video";
  byteSize?: number;
  previewUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  createdAt: number;
  /** Runtime form of the IndexedDB Blob; dataUrl may be an object URL. */
  blob?: Blob;
  remoteUrl?: string;
};

/** Lightweight asset metadata for lists; the full image data is loaded on demand. */
export type CanvasAssetSummary = Omit<CanvasAssetRecord, "dataUrl">;

/** Global prompt template shared by every canvas, stored independently from projects. */
export type PromptLibraryItem = {
  id: string;
  title: string;
  description: string;
  prompt: string;
  createdAt: number;
  updatedAt: number;
};
