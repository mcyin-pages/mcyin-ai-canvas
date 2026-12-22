import type {
  CanvasNode,
  ImageNodeData,
  NoteNodeData,
  TextNodeData,
} from "./types";
import { getNodeTitle } from "./graph";
import { getPrimaryImagePreviewUrl, getPrimaryImageUrl } from "./image-data";
import { isPublicMediaUrl } from "./utils";

const MENTION_REGEX = /@\[([^\]\n]*)\]\(([^)\n]+)\)/g;

export type MentionCandidate = {
  id: string;
  title: string;
  kind: "note" | "text" | "image" | "group" | "picture" | "audio";
  subtitle: string;
  /** Raw token inserted into the prompt instead of a `@[title](nodeId)` node mention. */
  insertText?: string;
  /** Media URL preview for raw-token candidates such as `<Picture N>` / `<Audio N>`. */
  previewUrl?: string;
};

export type ResolvedMentions = {
  /** Prompt with mention tokens replaced by the referenced content. */
  text: string;
  /** Referenced source node ids (and group members) excluded from automatic upstream context. */
  referencedIds: Set<string>;
  /** Images carried by referenced image nodes or groups. */
  extraImages: Array<{
    nodeId: string;
    url: string;
    previewUrl?: string;
    isPublic: boolean;
  }>;
};

export function formatMention(title: string, nodeId: string): string {
  return `@[${title.replace(/[[\]\n]/g, "").slice(0, 48)}](${nodeId})`;
}

export function resolvePromptMentions(
  prompt: string,
  nodes: CanvasNode[],
  options: { allowImageMentions?: boolean; allowedNodeIds?: Set<string> } = {},
): ResolvedMentions {
  const allowImageMentions = options.allowImageMentions !== false;
  const referencedIds = new Set<string>();
  const extraImages: ResolvedMentions["extraImages"] = [];
  if (!prompt.includes("@[")) {
    return { text: prompt, referencedIds, extraImages };
  }
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const text = prompt.replace(
    MENTION_REGEX,
    (_match, label: string, nodeId: string) => {
      const node = nodeById.get(nodeId);
      if (
        !node ||
        (options.allowedNodeIds && !options.allowedNodeIds.has(node.id))
      ) {
        return `@${label}`;
      }
      const title = getNodeTitle(node.type ?? "note", node.data) || label;

      if (node.type === "note") {
        referencedIds.add(node.id);
        const content = (node.data as NoteNodeData).content.trim();
        return content || `【${title}（暂无内容）】`;
      }
      if (node.type === "text") {
        referencedIds.add(node.id);
        const content = (node.data as TextNodeData).result.trim();
        return content || `【${title}（暂无内容）】`;
      }
      if (node.type === "image") {
        if (!allowImageMentions) return `@${title}`;
        referencedIds.add(node.id);
        const data = node.data as ImageNodeData;
        const url = getPrimaryImageUrl(data)?.trim();
        if (url) {
          const previewUrl = getPrimaryImagePreviewUrl(data)?.trim();
          extraImages.push({
            nodeId: node.id,
            url,
            ...(previewUrl ? { previewUrl } : {}),
            isPublic: isPublicMediaUrl(url),
          });
        }
        return `【图片：${title}】`;
      }
      if (node.type === "group") {
        if (!allowImageMentions) return `@${title}`;
        referencedIds.add(node.id);
        const members = nodes.filter(
          (item) =>
            item.type !== "group" &&
            (item.data as { groupId?: string }).groupId === node.id,
        );
        const texts: string[] = [];
        for (const member of members) {
          referencedIds.add(member.id);
          if (member.type === "note") {
            const content = (member.data as NoteNodeData).content.trim();
            if (content) texts.push(content);
          } else if (member.type === "text") {
            const content = (member.data as TextNodeData).result.trim();
            if (content) texts.push(content);
          } else if (member.type === "image") {
            const data = member.data as ImageNodeData;
            const url = getPrimaryImageUrl(data)?.trim();
            if (url) {
              const previewUrl = getPrimaryImagePreviewUrl(data)?.trim();
              extraImages.push({
                nodeId: member.id,
                url,
                ...(previewUrl ? { previewUrl } : {}),
                isPublic: isPublicMediaUrl(url),
              });
            }
          }
        }
        return texts.join("\n\n") || `【分组：${title}】`;
      }
      return `@${label}`;
    },
  );
  return { text, referencedIds, extraImages };
}
