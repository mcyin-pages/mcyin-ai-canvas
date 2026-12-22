import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
} from "../types";
import { getPrimaryImagePreviewUrl, getPrimaryImageUrl } from "../image-data";
import { isPublicMediaUrl } from "../utils";
import { getNodeTitle } from "./node-meta";

export interface IncomingImage {
  nodeId: string;
  url: string;
  /** Small preview URL for UI strips; `url` remains the full submission image. */
  previewUrl?: string;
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
      const url = getPrimaryImageUrl(data)?.trim();
      if (url && !seenImages.has(url)) {
        seenImages.add(url);
        const isPublic = isPublicMediaUrl(url);
        const previewUrl = getPrimaryImagePreviewUrl(data)?.trim();
        info.images.push({
          nodeId: source.id,
          url,
          isPublic,
          ...(previewUrl ? { previewUrl } : {}),
        });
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
        if ((member.data as { groupId?: string }).groupId !== source.id)
          continue;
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
        if ((member.data as { groupId?: string }).groupId === source.id)
          ids.add(member.id);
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
    if (member.type === "note")
      return (member.data as NoteNodeData).content.trim();
    if (member.type === "text")
      return (member.data as TextNodeData).result.trim();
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
        .map((member) =>
          getPrimaryImagePreviewUrl(member.data as ImageNodeData),
        )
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
        previewImage: getPrimaryImagePreviewUrl(data) || undefined,
        previewText: data.prompt.trim() || undefined,
      });
    }
  }
  return sources;
}
