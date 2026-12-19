import { useMemo } from "react";
import type { ImageNodeData } from "../../../../lib/types";
import { IMAGE_OUTPUT_SIZES } from "../../../../lib/constants";
import { getIncomingInfo, getIncomingSources, getUpstreamMentionIds } from "../../../../lib/graph";
import { resolvePromptMentions, type MentionCandidate } from "../../../../lib/mentions";
import {
  collectImageReferenceUrls,
  getImageNodeSelfReferenceUrls,
} from "../../../../lib/request-inputs";
import { truncate } from "../../../../lib/utils";
import { useCanvasGraph } from "../../CanvasActionsContext";

/**
 * Pure data derivation for the image configuration panel: upstream sources,
 * self-reference handling, compiled reference ordering, `<Picture N>`
 * mention candidates and output-size labels.
 */
export function useImagePanelModel(id: string, data: ImageNodeData) {
  const { nodes, edges } = useCanvasGraph();
  const sources = useMemo(() => getIncomingSources(nodes, edges, id), [nodes, edges, id]);
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, id),
    [nodes, edges, id],
  );
  const mentions = useMemo(
    () => resolvePromptMentions(data.prompt, nodes, { allowedNodeIds: upstreamMentionIds }),
    [data.prompt, nodes, upstreamMentionIds],
  );
  const incoming = useMemo(
    () => getIncomingInfo(nodes, edges, id, mentions.referencedIds),
    [nodes, edges, id, mentions],
  );
  const selfRefs = useMemo(() => getImageNodeSelfReferenceUrls(data), [data]);
  const mainImageUrl = selfRefs[0] ?? "";
  const refs = useMemo(
    () =>
      collectImageReferenceUrls(
        data,
        incoming.imageUrls,
        mentions.extraImages.map((item) => item.url),
      ),
    [data, incoming.imageUrls, mentions.extraImages],
  );
  // Reference images become `@` candidates as <Picture N>, matching the order
  // sent to the image API (self primary image, original upload, upstream images, mentions).
  const pictureMentionCandidates = useMemo<MentionCandidate[]>(
    () =>
      refs.map((url, index) => {
        const pictureNumber = index + 1;
        const fromMain = mainImageUrl === url;
        const fromUpload = data.uploadedUrl === url;
        return {
          id: `image-reference-${index}`,
          title: `参考图片 ${pictureNumber}${fromMain ? "（主图）" : fromUpload ? "（底图）" : ""}`,
          kind: "picture",
          subtitle: `<Picture ${pictureNumber}> · ${
            url.startsWith("data:") ? "本地图片" : truncate(url.replace(/^https?:\/\//, ""), 42)
          }`,
          insertText: `<Picture ${pictureNumber}>`,
          previewUrl: url,
        };
      }),
    [refs, mainImageUrl, data.uploadedUrl],
  );
  const usingUpstreamText = !data.prompt.trim() && incoming.contextTexts.length > 0;
  const outputSize = IMAGE_OUTPUT_SIZES[data.ratio]?.[data.size] ?? "";

  return {
    nodes,
    edges,
    sources,
    incoming,
    mainImageUrl,
    refs,
    pictureMentionCandidates,
    usingUpstreamText,
    outputSize,
  };
}