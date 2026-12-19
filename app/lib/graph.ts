import type { Connection } from "@xyflow/react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeKind,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
  VideoNodeData,
} from "./types";
import { MAX_VIDEO_REF_IMAGES } from "./constants";
import { isPublicMediaUrl, parseUrlLines } from "./utils";

export interface IncomingImage {
  nodeId: string;
  url: string;
  isPublic: boolean;
}

export interface IncomingInfo {
  notes: Array<{ nodeId: string; title: string; content: string }>;
  texts: Array<{ nodeId: string; content: string }>;
  images: IncomingImage[];
  /** Text content from connected note and text nodes, in edge order. */
  contextTexts: string[];
  /** Deduplicated image URLs from connected image nodes, in edge order. */
  imageUrls: string[];
  publicImageUrls: string[];
}

export function getIncomingInfo(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  targetId: string,
  excludeIds?: Set<string>,
): IncomingInfo {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const info: IncomingInfo = {
    notes: [],
    texts: [],
    images: [],
    contextTexts: [],
    imageUrls: [],
    publicImageUrls: [],
  };
  const seenImages = new Set<string>();
  const processedSources = new Set<string>();

  const consumeSource = (source: CanvasNode) => {
    if (processedSources.has(source.id)) return;
    processedSources.add(source.id);
    if (source.type === "note") {
      const data = source.data as NoteNodeData;
      const content = data.content.trim();
      if (content) {
        info.notes.push({ nodeId: source.id, title: data.title, content });
        info.contextTexts.push(content);
      }
    } else if (source.type === "text") {
      const data = source.data as TextNodeData;
      const content = data.result.trim();
      if (content) {
        info.texts.push({ nodeId: source.id, content });
        info.contextTexts.push(content);
      }
    } else if (source.type === "image") {
      const data = source.data as ImageNodeData;
      const url = data.imageUrl?.trim();
      if (url && !seenImages.has(url)) {
        seenImages.add(url);
        const isPublic = isPublicMediaUrl(url);
        info.images.push({ nodeId: source.id, url, isPublic });
        info.imageUrls.push(url);
        if (isPublic) info.publicImageUrls.push(url);
      }
    }
  };

  for (const edge of edges) {
    if (edge.target !== targetId) continue;
    if (excludeIds?.has(edge.source)) continue;
    const source = nodeMap.get(edge.source);
    if (!source) continue;

    if (source.type === "group") {
      // A group upstream contributes every member node as if connected directly.
      for (const member of nodes) {
        if (member.type === "group") continue;
        if ((member.data as { groupId?: string }).groupId !== source.id) continue;
        if (excludeIds?.has(member.id)) continue;
        consumeSource(member);
      }
    } else {
      consumeSource(source);
    }
  }
  return info;
}

export type IncomingSource = {
  edgeId: string;
  node: CanvasNode;
  kind: "note" | "text" | "image" | "group";
  title: string;
  previewText?: string;
  previewImage?: string;
  memberCount?: number;
};

/** Node ids that may be referenced with `@` for a target: direct upstream sources and members of upstream groups. */
export function getUpstreamMentionIds(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  targetId: string,
): Set<string> {
  const ids = new Set<string>();
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  for (const edge of edges) {
    if (edge.target !== targetId) continue;
    const source = nodeMap.get(edge.source);
    if (!source) continue;
    ids.add(source.id);
    if (source.type === "group") {
      for (const member of nodes) {
        if (member.type === "group") continue;
        if ((member.data as { groupId?: string }).groupId === source.id) ids.add(member.id);
      }
    }
  }
  return ids;
}

/** Direct upstream sources in edge order, used for previewing and reordering inputs. */
export function getIncomingSources(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  targetId: string,
): IncomingSource[] {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const sources: IncomingSource[] = [];

  const memberText = (member: CanvasNode) => {
    if (member.type === "note") return (member.data as NoteNodeData).content.trim();
    if (member.type === "text") return (member.data as TextNodeData).result.trim();
    return "";
  };

  for (const edge of edges) {
    if (edge.target !== targetId) continue;
    const source = nodeMap.get(edge.source);
    if (!source) continue;
    if (source.type === "group") {
      const members = nodes.filter(
        (node) =>
          node.type !== "group" &&
          (node.data as { groupId?: string }).groupId === source.id,
      );
      const previewText = members.map(memberText).find(Boolean);
      const previewImage = members
        .filter((member) => member.type === "image")
        .map((member) => (member.data as ImageNodeData).imageUrl)
        .find(Boolean);
      sources.push({
        edgeId: edge.id,
        node: source,
        kind: "group",
        title: getNodeTitle("group", source.data),
        previewText: previewText || undefined,
        previewImage: previewImage || undefined,
        memberCount: members.length,
      });
    } else if (source.type === "note") {
      const data = source.data as NoteNodeData;
      sources.push({
        edgeId: edge.id,
        node: source,
        kind: "note",
        title: getNodeTitle("note", source.data),
        previewText: data.content.trim() || undefined,
      });
    } else if (source.type === "text") {
      const data = source.data as TextNodeData;
      sources.push({
        edgeId: edge.id,
        node: source,
        kind: "text",
        title: getNodeTitle("text", source.data),
        previewText: data.result.trim() || undefined,
      });
    } else if (source.type === "image") {
      const data = source.data as ImageNodeData;
      sources.push({
        edgeId: edge.id,
        node: source,
        kind: "image",
        title: getNodeTitle("image", source.data),
        previewImage: data.imageUrl || undefined,
        previewText: data.prompt.trim() || undefined,
      });
    }
  }
  return sources;
}

function publicImageUrlsFromSource(source: CanvasNode, nodes: CanvasNode[]): string[] {
  if (source.type === "image") {
    const url = (source.data as ImageNodeData).imageUrl?.trim();
    return url && isPublicMediaUrl(url) ? [url] : [];
  }
  if (source.type === "group") {
    const urls: string[] = [];
    for (const member of nodes) {
      if (member.type !== "image") continue;
      if ((member.data as { groupId?: string }).groupId !== source.id) continue;
      const url = (member.data as ImageNodeData).imageUrl?.trim();
      if (url && isPublicMediaUrl(url)) urls.push(url);
    }
    return urls;
  }
  return [];
}

/** Counts public reference images that would be sent for a video node, including a pending source. */
function countVideoReferenceImages(
  targetNode: CanvasNode,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  extraSource: CanvasNode,
): number {
  const urls = new Set<string>();
  for (const edge of edges) {
    if (edge.target !== targetNode.id) continue;
    const source = nodes.find((node) => node.id === edge.source);
    if (!source) continue;
    for (const url of publicImageUrlsFromSource(source, nodes)) urls.add(url);
  }
  const explicit = parseUrlLines(
    (targetNode.data as Partial<VideoNodeData>).refImageUrlInput ?? "",
  );
  for (const url of explicit) {
    if (isPublicMediaUrl(url)) urls.add(url);
  }
  for (const url of publicImageUrlsFromSource(extraSource, nodes)) urls.add(url);
  return urls.size;
}

function isReachable(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  start: string,
  goal: string,
): boolean {
  if (start === goal) return true;
  const groupMembers = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.type === "group") continue;
    const groupId = (node.data as { groupId?: string }).groupId;
    if (!groupId) continue;
    const list = groupMembers.get(groupId) ?? [];
    list.push(node.id);
    groupMembers.set(groupId, list);
  }
  const outgoing = new Map<string, string[]>();
  const add = (from: string, to: string) => {
    const list = outgoing.get(from) ?? [];
    list.push(to);
    outgoing.set(from, list);
  };
  for (const edge of edges) {
    const sourceNode = nodes.find((node) => node.id === edge.source);
    if (sourceNode?.type === "group") {
      // A group source behaves like each member pointing at the target.
      for (const memberId of groupMembers.get(sourceNode.id) ?? []) add(memberId, edge.target);
    } else {
      add(edge.source, edge.target);
    }
  }
  const queue = [start];
  const visited = new Set<string>();
  while (queue.length) {
    const current = queue.shift()!;
    if (current === goal) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of outgoing.get(current) ?? []) queue.push(next);
  }
  return false;
}

export function validateConnection(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  connection: Connection,
): { ok: boolean; reason?: string } {
  const { source, target } = connection;
  if (!source || !target) return { ok: false, reason: "连线不完整。" };
  if (source === target) return { ok: false, reason: "不能把节点连接到自身。" };
  const sourceNode = nodes.find((node) => node.id === source);
  const targetNode = nodes.find((node) => node.id === target);
  if (!sourceNode || !targetNode) return { ok: false, reason: "节点不存在。" };
  if (sourceNode.type === "video") {
    return { ok: false, reason: "视频节点不能作为上游输入（Agnes Video 2.5 Flash 不支持参考视频）。" };
  }
  if (targetNode.type === "note") {
    return { ok: false, reason: "便签节点只作为灵感输入，不能接收上游连线。" };
  }
  if (targetNode.type === "group") {
    return { ok: false, reason: "组只能作为连线的起点，不能接收上游连线。" };
  }
  if (
    sourceNode.type === "group" &&
    (targetNode.data as { groupId?: string }).groupId === sourceNode.id
  ) {
    return { ok: false, reason: "组不能连接到自己的组内成员。" };
  }
  if (isReachable(nodes, edges, target, source)) {
    return { ok: false, reason: "不能形成循环连线：目标节点已经是上游来源。" };
  }
  if (targetNode.type === "video") {
    const imageCount = countVideoReferenceImages(targetNode, nodes, edges, sourceNode);
    if (imageCount > MAX_VIDEO_REF_IMAGES) {
      return {
        ok: false,
        reason: `参考生成最多 ${MAX_VIDEO_REF_IMAGES} 张参考图片（Agnes Video 2.5 Flash 限制），当前连接会超过上限。`,
      };
    }
  }
  // Legacy edges may omit handle ids; normalise them to the single default port pair.
  const duplicate = edges.some(
    (edge) =>
      edge.source === source &&
      edge.target === target &&
      (edge.sourceHandle ?? "out") === (connection.sourceHandle ?? "out") &&
      (edge.targetHandle ?? "in") === (connection.targetHandle ?? "in"),
  );
  if (duplicate) return { ok: false, reason: "这两个节点已经连接。" };
  return { ok: true };
}

export function cloneDataForDuplicate(kind: CanvasNodeKind, data: CanvasNodeData): CanvasNodeData {
  const cloned: CanvasNodeData = JSON.parse(JSON.stringify(data));
  if (kind === "text") {
    const text = cloned as TextNodeData;
    text.status = text.result ? "success" : "idle";
    text.error = undefined;
  } else if (kind === "image") {
    const image = cloned as ImageNodeData;
    image.status = image.imageUrl ? "success" : "idle";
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

export function getNodeTitle(kind: CanvasNodeKind, data: CanvasNodeData): string {
  const custom = (data as { title?: string }).title;
  if (kind === "note") return (data as NoteNodeData).title || "灵感便签";
  if (kind === "group") return custom || "组";
  if (kind === "text") return custom || "文本生成";
  if (kind === "image") {
    return custom || ((data as ImageNodeData).source === "upload" ? "图片素材" : "图片生成");
  }
  return custom || "视频生成";
}
