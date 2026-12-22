import type { Project } from "./types";
import { uid } from "./utils";
import { PROJECT_SCHEMA_VERSION } from "./projects-schema";
import { initialAutoLayoutForNewProject } from "./project-initial-layout";
import { SAMPLE_CONTENT } from "./sample-project-content";
import {
  createImageNode,
  createNoteNode,
  createTextNode,
  createVideoNode,
  defaultImageData,
  defaultTextData,
  defaultVideoData,
  makeEdge,
} from "./node-factories";
export function createSampleProjectRecord(
  options: {
    id?: string;
    name?: string;
    now?: number;
  } = {},
): Project {
  const now = options.now ?? Date.now();
  const id = options.id ?? uid("canvas");
  // Phones are portrait and narrow, so a horizontal 4-column flow would either be
  // clipped or shrunk to an unreadable zoom. Stack it vertically instead and let
  // the canvas auto-fit the whole flow on first open (no hard-coded viewport).
  const compactLayout =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 639px)").matches;
  const note = createNoteNode(
    compactLayout ? { x: 20, y: 20 } : { x: 40, y: 150 },
    {
      title: SAMPLE_CONTENT.noteTitle,
      content: SAMPLE_CONTENT.noteContent,
    },
    "sample-note",
  );
  const sampleTextContent = SAMPLE_CONTENT.textContent;
  const sampleTextUsage = SAMPLE_CONTENT.textUsage;
  const text = createTextNode(
    compactLayout ? { x: 20, y: 340 } : { x: 470, y: 136 },
    {
      ...defaultTextData(SAMPLE_CONTENT.textPrompt),
      result: sampleTextContent,
      texts: [
        {
          id: "sample-text-1",
          content: sampleTextContent,
          createdAt: now,
          usage: sampleTextUsage,
          elapsedMs: SAMPLE_CONTENT.textElapsedMs,
        },
      ],
      primaryTextId: "sample-text-1",
      status: "success",
      thinking: true,
      usage: sampleTextUsage,
      elapsedMs: SAMPLE_CONTENT.textElapsedMs,
    },
    "sample-text",
  );
  const sampleAssetUrl = (path: string) =>
    `${(import.meta.env.BASE_URL || "/").replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
  const sampleImageUrl = sampleAssetUrl(SAMPLE_CONTENT.imageUrl);
  const sampleImagePreviewUrl = sampleAssetUrl(
    "/assets/samples/sample-thumb.jpg",
  );
  const image = createImageNode(
    compactLayout ? { x: 20, y: 790 } : { x: 940, y: 118 },
    defaultImageData("", {
      size: "4K",
      ratio: "16:9",
      status: "success",
      images: [
        {
          id: "sample-image-1",
          url: sampleImageUrl,
          previewUrl: sampleImagePreviewUrl,
          naturalWidth: 5248,
          naturalHeight: 2944,
          createdAt: now,
          origin: "generated",
        },
      ],
      primaryImageId: "sample-image-1",
      usedRefs: 0,
      elapsedMs: SAMPLE_CONTENT.imageElapsedMs,
    }),
    "sample-image",
  );
  const video = createVideoNode(
    compactLayout ? { x: 20, y: 1100 } : { x: 1410, y: 118 },
    defaultVideoData({
      prompt: "",
      mode: "keyframe",
      seconds: "12",
      aspectRatio: "16:9",
      status: "success",
      progress: 100,
      videoUrl: sampleAssetUrl(SAMPLE_CONTENT.videoUrl),
      taskId: SAMPLE_CONTENT.videoTaskId,
      videoId: SAMPLE_CONTENT.videoTaskId,
      startedAt: SAMPLE_CONTENT.videoStartedAt,
      submittedMode: "keyframe",
      submittedSeconds: "12",
      elapsedMs: SAMPLE_CONTENT.videoElapsedMs,
    }),
    "sample-video",
  );

  return {
    id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: options.name ?? SAMPLE_CONTENT.projectName,
    createdAt: now,
    updatedAt: now,
    revision: 0,
    nodes: [note, text, image, video],
    edges: [
      makeEdge("sample-note", "sample-text", "sample-edge-1", 1797557185063),
      makeEdge("sample-image", "sample-video", "sample-edge-3", 1797557185063),
      makeEdge("sample-text", "sample-image", "edge_b42b8f8d", 1797557228073),
      makeEdge("sample-text", "sample-video", "edge_d3ca745b", 1797557451704),
    ],
    // The desktop sample opens with a hand-tuned framing; on narrow screens leave
    // the viewport empty so React Flow fits the vertical flow to the screen.
    viewport: compactLayout ? undefined : { x: 612, y: 131, zoom: 1 },
    template: "sample",
    initialAutoLayoutPending: initialAutoLayoutForNewProject(),
  };
}
