import type { IncomingInfo } from "../../../../lib/graph";
import type { VideoNodeData } from "../../../../lib/types";
import type { resolveVideoMedia } from "../../../../lib/agnes";

export type VideoPanelUpdater = (patch: Partial<VideoNodeData>) => void;

export type KeyframePreview = {
  media: ReturnType<typeof resolveVideoMedia> | null;
  error: string;
};

export type ReferencePreview = {
  images: string[];
  audios: string[];
  error: string;
};

export type ReferenceImageEntry = {
  key: string;
  url: string;
  /** Small preview URL; `url` remains the actual submitted image. */
  previewUrl?: string;
  pictureNumber: number;
  origin: "connected" | "url";
  nodeId?: string;
  urlIndex?: number;
};

export type ConnectedImage = IncomingInfo["images"][number];
