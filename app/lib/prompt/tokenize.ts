import type { CanvasNode } from "../types";
import type { MentionCandidate } from "../mentions";
import { buildMentionPreview, buildRawTokenPreview } from "./mention-preview";
import type { PromptSegment } from "./types";

export const TOKEN_REGEX =
  /@\[([^\]\n]*)\]\(([^)\n]+)\)|<Picture\s+(\d+)>|<Audio\s+(\d+)>/gi;

export function buildPromptSegments(input: {
  value: string;
  nodes: CanvasNode[];
  allowMediaMentions: boolean;
  rawTokenCandidates: Map<string, MentionCandidate>;
  upstreamMentionIds: Set<string>;
}): PromptSegment[] {
  const {
    value,
    nodes,
    allowMediaMentions,
    rawTokenCandidates,
    upstreamMentionIds,
  } = input;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const result: PromptSegment[] = [];
  let lastIndex = 0;
  const regex = new RegExp(TOKEN_REGEX.source, TOKEN_REGEX.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(value)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      result.push({
        type: "text",
        value: value.slice(lastIndex, start),
        start: lastIndex,
        end: start,
      });
    }
    const raw = match[0];
    const end = start + raw.length;
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const referencedId = match[2];
      result.push({
        type: "token",
        raw,
        tokenKind: "mention",
        start,
        end,
        preview: buildMentionPreview(
          nodeById.get(referencedId),
          label,
          allowMediaMentions,
          nodes,
          upstreamMentionIds,
        ),
      });
    } else if (match[3] !== undefined) {
      const number = Number.parseInt(match[3], 10);
      const candidate = rawTokenCandidates.get(`<picture${number}>`);
      result.push({
        type: "token",
        raw,
        tokenKind: "picture",
        start,
        end,
        preview: buildRawTokenPreview("picture", number, candidate),
      });
    } else if (match[4] !== undefined) {
      const number = Number.parseInt(match[4], 10);
      const candidate = rawTokenCandidates.get(`<audio${number}>`);
      result.push({
        type: "token",
        raw,
        tokenKind: "audio",
        start,
        end,
        preview: buildRawTokenPreview("audio", number, candidate),
      });
    }
    lastIndex = end;
  }
  if (lastIndex < value.length) {
    result.push({
      type: "text",
      value: value.slice(lastIndex),
      start: lastIndex,
      end: value.length,
    });
  }
  return result;
}
