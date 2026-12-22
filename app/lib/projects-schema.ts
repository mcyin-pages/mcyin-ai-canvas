import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  ImageNodeData,
  ImageResultSlot,
  JobStatus,
  Project,
  ProjectSettings,
  TextNodeData,
  TextResultSlot,
  VideoJobStatus,
  VideoNodeData,
} from "./types";
import {
  IMAGE_RATIOS,
  IMAGE_SIZES,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
} from "./constants";
import {
  defaultImageData,
  defaultTextData,
  defaultVideoData,
} from "./node-factories";
import { disableInitialAutoLayout } from "./project-initial-layout";
import { validateConnection } from "./graph/connections";

/** Test releases may reject older formats explicitly; no migration chain is maintained. */
export const PROJECT_SCHEMA_VERSION = 3;

export class ProjectImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectImportError";
  }
}

type RawRecord = Record<string, unknown>;
const NODE_TYPES = new Set(["note", "text", "image", "video", "group"]);
const JOB_STATUSES = new Set<JobStatus>([
  "idle",
  "running",
  "success",
  "error",
]);
const VIDEO_STATUSES = new Set<VideoJobStatus>([
  "idle",
  "running",
  "success",
  "error",
  "queued",
  "in_progress",
  "completed",
]);

function isRecord(value: unknown): value is RawRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function optionalGroupId(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function normalizeSettings(raw: unknown): ProjectSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const settings: ProjectSettings = {};
  if (
    raw.backgroundMode === "dots" ||
    raw.backgroundMode === "lines" ||
    raw.backgroundMode === "blank"
  ) {
    settings.backgroundMode = raw.backgroundMode;
  }
  if (typeof raw.showImageInfo === "boolean")
    settings.showImageInfo = raw.showImageInfo;
  if (raw.theme === "dark" || raw.theme === "light") settings.theme = raw.theme;
  return Object.keys(settings).length ? settings : undefined;
}

/** Only portable, renderable URL schemes survive persistence/import. */
export function normalizePortableMediaUrl(
  value: unknown,
  allowInlineImage = true,
): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!url) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (
    allowInlineImage &&
    /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(url)
  ) {
    return url;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : "";
  } catch {
    return "";
  }
}

function normalizeTextData(raw: RawRecord): TextNodeData {
  const defaults = defaultTextData();
  const texts: TextResultSlot[] = [];
  if (Array.isArray(raw.texts)) {
    for (let index = 0; index < raw.texts.length; index += 1) {
      const item = raw.texts[index];
      if (!isRecord(item) || typeof item.content !== "string") continue;
      texts.push({
        id: stringValue(item.id, `text-${index + 1}`),
        content: item.content,
        createdAt: finiteNumber(item.createdAt, Date.now()),
        elapsedMs: positiveNumber(item.elapsedMs),
        prompt: typeof item.prompt === "string" ? item.prompt : undefined,
        thinking:
          typeof item.thinking === "boolean" ? item.thinking : undefined,
        maxTokens: positiveNumber(item.maxTokens),
        model: typeof item.model === "string" ? item.model : undefined,
        contextTexts: stringArray(item.contextTexts),
        imageUrls: stringArray(item.imageUrls),
      });
    }
  }
  const primary =
    texts.find((item) => item.id === raw.primaryTextId) ?? texts.at(-1);
  const status = JOB_STATUSES.has(raw.status as JobStatus)
    ? (raw.status as JobStatus)
    : defaults.status;
  return {
    title: typeof raw.title === "string" ? raw.title : undefined,
    prompt: stringValue(raw.prompt),
    result: stringValue(raw.result, primary?.content ?? ""),
    texts,
    primaryTextId: primary?.id,
    status,
    error: typeof raw.error === "string" ? raw.error : undefined,
    thinking: typeof raw.thinking === "boolean" ? raw.thinking : false,
    submittedPrompt:
      typeof raw.submittedPrompt === "string" ? raw.submittedPrompt : undefined,
    submittedThinking:
      typeof raw.submittedThinking === "boolean"
        ? raw.submittedThinking
        : undefined,
    submittedMaxTokens: positiveNumber(raw.submittedMaxTokens),
    submittedModel:
      typeof raw.submittedModel === "string" ? raw.submittedModel : undefined,
    submittedContextTexts: stringArray(raw.submittedContextTexts),
    submittedImageUrls: stringArray(raw.submittedImageUrls),
    submittedAt: positiveNumber(raw.submittedAt),
    groupId: optionalGroupId(raw.groupId),
  };
}

function normalizeImageData(raw: RawRecord): ImageNodeData {
  const defaults = defaultImageData();
  const images: ImageResultSlot[] = [];
  const slotIds = new Set<string>();
  if (Array.isArray(raw.images)) {
    for (let index = 0; index < raw.images.length; index += 1) {
      const item = raw.images[index];
      if (!isRecord(item)) continue;
      const assetId = stringValue(item.assetId) || undefined;
      const hasRuntimeBlob =
        typeof Blob !== "undefined" && item.blob instanceof Blob;
      const url =
        assetId && item.url === `asset:${assetId}`
          ? `asset:${assetId}`
          : hasRuntimeBlob &&
              typeof item.url === "string" &&
              item.url.startsWith("blob:")
            ? item.url
            : normalizePortableMediaUrl(item.url);
      if (!url) continue;
      const baseId = stringValue(item.id, `image-${index + 1}`);
      let id = baseId;
      let suffix = 2;
      while (slotIds.has(id)) id = `${baseId}-${suffix++}`;
      slotIds.add(id);
      images.push({
        id,
        url,
        createdAt: finiteNumber(item.createdAt, Date.now()),
        origin: item.origin === "upload" ? "upload" : "generated",
        previewUrl: normalizePortableMediaUrl(item.previewUrl) || undefined,
        naturalWidth: positiveNumber(item.naturalWidth),
        naturalHeight: positiveNumber(item.naturalHeight),
        assetId,
        remoteUrl:
          normalizePortableMediaUrl(item.remoteUrl, false) || undefined,
        blob:
          typeof Blob !== "undefined" && item.blob instanceof Blob
            ? item.blob
            : undefined,
        prompt: typeof item.prompt === "string" ? item.prompt : undefined,
        size: IMAGE_SIZES.includes(item.size as ImageNodeData["size"])
          ? (item.size as ImageNodeData["size"])
          : undefined,
        ratio: IMAGE_RATIOS.includes(item.ratio as ImageNodeData["ratio"])
          ? (item.ratio as ImageNodeData["ratio"])
          : undefined,
        model: typeof item.model === "string" ? item.model : undefined,
        refImages: stringArray(item.refImages),
        submittedAt: positiveNumber(item.submittedAt),
      });
    }
  }
  const primary =
    images.find((item) => item.id === raw.primaryImageId) ?? images[0];
  return {
    title: typeof raw.title === "string" ? raw.title : undefined,
    prompt: stringValue(raw.prompt),
    size: IMAGE_SIZES.includes(raw.size as ImageNodeData["size"])
      ? (raw.size as ImageNodeData["size"])
      : defaults.size,
    ratio: IMAGE_RATIOS.includes(raw.ratio as ImageNodeData["ratio"])
      ? (raw.ratio as ImageNodeData["ratio"])
      : defaults.ratio,
    status: JOB_STATUSES.has(raw.status as JobStatus)
      ? (raw.status as JobStatus)
      : defaults.status,
    error: typeof raw.error === "string" ? raw.error : undefined,
    usedRefs: Math.max(0, finiteNumber(raw.usedRefs, 0)),
    elapsedMs: positiveNumber(raw.elapsedMs),
    images,
    primaryImageId: primary?.id,
    naturalWidth: positiveNumber(raw.naturalWidth) ?? primary?.naturalWidth,
    naturalHeight: positiveNumber(raw.naturalHeight) ?? primary?.naturalHeight,
    submittedPrompt:
      typeof raw.submittedPrompt === "string" ? raw.submittedPrompt : undefined,
    submittedSize: IMAGE_SIZES.includes(
      raw.submittedSize as ImageNodeData["size"],
    )
      ? (raw.submittedSize as ImageNodeData["size"])
      : undefined,
    submittedRatio: IMAGE_RATIOS.includes(
      raw.submittedRatio as ImageNodeData["ratio"],
    )
      ? (raw.submittedRatio as ImageNodeData["ratio"])
      : undefined,
    submittedModel:
      typeof raw.submittedModel === "string" ? raw.submittedModel : undefined,
    submittedRefImages: stringArray(raw.submittedRefImages),
    submittedAt: positiveNumber(raw.submittedAt),
    groupId: optionalGroupId(raw.groupId),
  };
}

function normalizeVideoMediaUrl(value: unknown): string | undefined {
  const normalized = normalizePortableMediaUrl(value, false);
  if (normalized) return normalized;
  if (
    typeof value === "string" &&
    /^data:video\/(?:mp4|webm|quicktime);base64,[a-z0-9+/=\s]+$/i.test(
      value.trim(),
    )
  ) {
    return value.trim();
  }
  return undefined;
}

function normalizeVideoData(raw: RawRecord): VideoNodeData {
  const defaults = defaultVideoData();
  const videoAssetId = stringValue(raw.videoAssetId) || undefined;
  const videoBlob =
    typeof Blob !== "undefined" && raw.videoBlob instanceof Blob
      ? raw.videoBlob
      : undefined;
  const videoUrl =
    videoAssetId && raw.videoUrl === `asset:${videoAssetId}`
      ? `asset:${videoAssetId}`
      : videoBlob &&
          typeof raw.videoUrl === "string" &&
          raw.videoUrl.startsWith("blob:")
        ? raw.videoUrl
        : normalizeVideoMediaUrl(raw.videoUrl);
  const resultRequest =
    isRecord(raw.resultRequest) && typeof raw.resultRequest.model === "string"
      ? {
          model: raw.resultRequest.model,
          prompt: stringValue(raw.resultRequest.prompt),
          mode:
            raw.resultRequest.mode === "text" ||
            raw.resultRequest.mode === "keyframe" ||
            raw.resultRequest.mode === "reference"
              ? (raw.resultRequest.mode as VideoNodeData["submittedMode"])
              : undefined,
          seconds: VIDEO_SECONDS.includes(
            raw.resultRequest.seconds as VideoNodeData["seconds"],
          )
            ? (raw.resultRequest.seconds as VideoNodeData["seconds"])
            : undefined,
          aspectRatio: VIDEO_RATIOS.includes(
            raw.resultRequest.aspectRatio as VideoNodeData["aspectRatio"],
          )
            ? (raw.resultRequest.aspectRatio as VideoNodeData["aspectRatio"])
            : undefined,
          refImages: stringArray(raw.resultRequest.refImages) ?? [],
          firstFrame:
            normalizePortableMediaUrl(raw.resultRequest.firstFrame, false) ||
            undefined,
          lastFrame:
            normalizePortableMediaUrl(raw.resultRequest.lastFrame, false) ||
            undefined,
          submittedAt:
            positiveNumber(raw.resultRequest.submittedAt) ??
            positiveNumber(raw.submittedAt) ??
            Date.now(),
        }
      : undefined;
  return {
    title: typeof raw.title === "string" ? raw.title : undefined,
    prompt: stringValue(raw.prompt),
    mode: raw.mode === "keyframe" ? "keyframe" : defaults.mode,
    seconds: VIDEO_SECONDS.includes(raw.seconds as VideoNodeData["seconds"])
      ? (raw.seconds as VideoNodeData["seconds"])
      : defaults.seconds,
    aspectRatio: VIDEO_RATIOS.includes(
      raw.aspectRatio as VideoNodeData["aspectRatio"],
    )
      ? (raw.aspectRatio as VideoNodeData["aspectRatio"])
      : defaults.aspectRatio,
    firstFrame: normalizePortableMediaUrl(raw.firstFrame, false),
    lastFrame: normalizePortableMediaUrl(raw.lastFrame, false),
    refImageUrlInput: stringValue(raw.refImageUrlInput),
    refAudioUrlsInput: stringValue(raw.refAudioUrlsInput),
    status: VIDEO_STATUSES.has(raw.status as VideoJobStatus)
      ? (raw.status as VideoJobStatus)
      : defaults.status,
    error: typeof raw.error === "string" ? raw.error : undefined,
    taskId: stringValue(raw.taskId) || undefined,
    videoId: stringValue(raw.videoId) || undefined,
    progress: Math.min(100, Math.max(0, finiteNumber(raw.progress, 0))),
    videoUrl,
    videoAssetId,
    videoBlob,
    remoteVideoUrl:
      normalizePortableMediaUrl(raw.remoteVideoUrl, false) || undefined,
    startedAt: positiveNumber(raw.startedAt),
    elapsedMs: positiveNumber(raw.elapsedMs),
    submittedPrompt:
      typeof raw.submittedPrompt === "string" ? raw.submittedPrompt : undefined,
    submittedModel:
      typeof raw.submittedModel === "string" ? raw.submittedModel : undefined,
    submittedRefImages: stringArray(raw.submittedRefImages),
    submittedFirstFrame:
      normalizePortableMediaUrl(raw.submittedFirstFrame, false) || undefined,
    submittedLastFrame:
      normalizePortableMediaUrl(raw.submittedLastFrame, false) || undefined,
    submittedAt: positiveNumber(raw.submittedAt),
    resultRequest,
    submittedMode:
      raw.submittedMode === "text" ||
      raw.submittedMode === "keyframe" ||
      raw.submittedMode === "reference"
        ? raw.submittedMode
        : undefined,
    submittedAspectRatio: VIDEO_RATIOS.includes(
      raw.submittedAspectRatio as VideoNodeData["aspectRatio"],
    )
      ? (raw.submittedAspectRatio as VideoNodeData["aspectRatio"])
      : undefined,
    submittedSeconds: VIDEO_SECONDS.includes(
      raw.submittedSeconds as VideoNodeData["seconds"],
    )
      ? (raw.submittedSeconds as VideoNodeData["seconds"])
      : undefined,
    clientRequestId: stringValue(raw.clientRequestId) || undefined,
    submissionUncertain: raw.submissionUncertain === true || undefined,
    groupId: optionalGroupId(raw.groupId),
  };
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base || "node";
  let suffix = 2;
  while (used.has(id)) id = `${base}~${suffix++}`;
  used.add(id);
  return id;
}

function normalizeNodes(rawNodes: unknown[]): {
  nodes: CanvasNode[];
  idMap: Map<string, string>;
} {
  const used = new Set<string>();
  const idMap = new Map<string, string>();
  const nodes: CanvasNode[] = [];
  for (const raw of rawNodes) {
    if (
      !isRecord(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      !isRecord(raw.data)
    )
      continue;
    if (
      typeof raw.type !== "string" ||
      !NODE_TYPES.has(raw.type) ||
      !isRecord(raw.position)
    )
      continue;
    const id = uniqueId(raw.id, used);
    if (!idMap.has(raw.id)) idMap.set(raw.id, id);
    const data: CanvasNodeData =
      raw.type === "note"
        ? {
            title: stringValue(raw.data.title, "便签"),
            content: stringValue(raw.data.content),
            groupId: optionalGroupId(raw.data.groupId),
          }
        : raw.type === "text"
          ? normalizeTextData(raw.data)
          : raw.type === "image"
            ? normalizeImageData(raw.data)
            : raw.type === "video"
              ? normalizeVideoData(raw.data)
              : { title: stringValue(raw.data.title, "分组") };
    nodes.push({
      id,
      type: raw.type as CanvasNode["type"],
      position: {
        x: finiteNumber(raw.position.x, 0),
        y: finiteNumber(raw.position.y, 0),
      },
      data,
      ...(isRecord(raw.style) ? { style: raw.style } : {}),
    } as CanvasNode);
  }
  const groupIds = new Set(
    nodes.filter((node) => node.type === "group").map((node) => node.id),
  );
  for (const node of nodes) {
    if (node.type === "group") continue;
    const data = node.data as CanvasNodeData & { groupId?: string };
    const previousGroupId = data.groupId;
    const mappedGroupId = previousGroupId
      ? (idMap.get(previousGroupId) ?? previousGroupId)
      : undefined;
    data.groupId =
      mappedGroupId && groupIds.has(mappedGroupId) ? mappedGroupId : undefined;
  }
  return { nodes, idMap };
}

function normalizeEdges(
  rawEdges: unknown[],
  nodes: CanvasNode[],
  idMap: Map<string, string>,
): CanvasEdge[] {
  const edges: CanvasEdge[] = [];
  const usedIds = new Set<string>();
  const nodeIds = new Set(nodes.map((node) => node.id));
  for (const raw of rawEdges) {
    if (
      !isRecord(raw) ||
      typeof raw.source !== "string" ||
      typeof raw.target !== "string"
    )
      continue;
    const source = idMap.get(raw.source) ?? raw.source;
    const target = idMap.get(raw.target) ?? raw.target;
    if (!nodeIds.has(source) || !nodeIds.has(target)) continue;
    const verdict = validateConnection(nodes, edges, {
      source,
      target,
      sourceHandle: "out",
      targetHandle: "in",
    });
    if (!verdict.ok) continue;
    const id = uniqueId(stringValue(raw.id, "edge"), usedIds);
    edges.push({
      id,
      source,
      target,
      sourceHandle: "out",
      targetHandle: "in",
      type: "disconnectable",
      data: {
        createdAt: finiteNumber(
          isRecord(raw.data) ? raw.data.createdAt : undefined,
          Date.now(),
        ),
      },
    });
  }
  return edges;
}

/** Normalizes the current schema and repairs malformed graphs before React ever sees them. */
export function normalizeProject(raw: unknown): Project | null {
  if (!isRecord(raw) || raw.schemaVersion !== PROJECT_SCHEMA_VERSION)
    return null;
  if (typeof raw.id !== "string" || !raw.id) return null;
  const { nodes, idMap } = normalizeNodes(
    Array.isArray(raw.nodes) ? raw.nodes : [],
  );
  const edges = normalizeEdges(
    Array.isArray(raw.edges) ? raw.edges : [],
    nodes,
    idMap,
  );
  const now = Date.now();
  const viewport =
    isRecord(raw.viewport) &&
    Number.isFinite(raw.viewport.x) &&
    Number.isFinite(raw.viewport.y) &&
    positiveNumber(raw.viewport.zoom) !== undefined
      ? {
          x: raw.viewport.x as number,
          y: raw.viewport.y as number,
          zoom: raw.viewport.zoom as number,
        }
      : undefined;
  const template =
    raw.template === "blank" ||
    raw.template === "sample" ||
    raw.template === "upload"
      ? raw.template
      : undefined;
  return {
    id: raw.id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: stringValue(raw.name).trim() || "未命名画布",
    createdAt: finiteNumber(raw.createdAt, now),
    updatedAt: finiteNumber(raw.updatedAt, now),
    revision: Math.max(0, Math.floor(finiteNumber(raw.revision, 0))),
    nodes,
    edges,
    viewport,
    template,
    initialAutoLayoutPending:
      (template === "blank" || template === "sample") &&
      raw.initialAutoLayoutPending === true,
    forkedFrom: typeof raw.forkedFrom === "string" ? raw.forkedFrom : undefined,
    settings: normalizeSettings(raw.settings),
  };
}

function assertPortableProjectMedia(project: Project): void {
  for (const node of project.nodes) {
    if (node.type === "image") {
      for (const slot of (node.data as ImageNodeData).images ?? []) {
        if (slot.url.startsWith("asset:") || slot.url.startsWith("blob:")) {
          throw new ProjectImportError(
            "文件包含仅在原浏览器有效的媒体引用，请改用包含媒体字节的完整导出文件。",
          );
        }
      }
    } else if (node.type === "video") {
      const url = (node.data as VideoNodeData).videoUrl ?? "";
      if (url.startsWith("asset:") || url.startsWith("blob:")) {
        throw new ProjectImportError(
          "文件包含仅在原浏览器有效的视频引用，请改用包含媒体字节的完整导出文件。",
        );
      }
    }
  }
}

export function parseProjectImport(text: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ProjectImportError("文件不是有效的 JSON，无法导入。");
  }
  return parseProjectImportValue(parsed);
}

export function parseProjectImportValue(parsed: unknown): Project {
  if (!isRecord(parsed) || !Array.isArray(parsed.nodes)) {
    throw new ProjectImportError(
      "文件结构不符合小殷AI画布的导出格式（缺少 nodes / edges）。",
    );
  }
  if (parsed.schemaVersion !== PROJECT_SCHEMA_VERSION) {
    throw new ProjectImportError(
      "当前为测试版新数据格式，旧文件不兼容。请重新导出或新建测试画布。",
    );
  }
  if (parsed.edges !== undefined && !Array.isArray(parsed.edges)) {
    throw new ProjectImportError(
      "文件结构不符合小殷AI画布的导出格式（edges 必须是数组）。",
    );
  }
  const normalized = normalizeProject(disableInitialAutoLayout(parsed));
  if (!normalized)
    throw new ProjectImportError(
      "画布文件缺少有效的项目编号（id），无法导入。",
    );
  assertPortableProjectMedia(normalized);
  return normalized;
}
