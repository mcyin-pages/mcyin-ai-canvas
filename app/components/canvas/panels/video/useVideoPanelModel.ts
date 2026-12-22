import { useMemo } from "react";
import type { VideoNodeData } from "../../../../lib/types";
import { getErrorMessage, resolveVideoMedia } from "../../../../lib/agnes";
import {
  getIncomingInfo,
  getIncomingSources,
  getUpstreamMentionIds,
} from "../../../../lib/graph";
import {
  resolvePromptMentions,
  type MentionCandidate,
} from "../../../../lib/mentions";
import {
  parseUrlLines,
  resolveMediaSubmissionUrl,
  truncate,
} from "../../../../lib/utils";
import { useCanvasGraph } from "../../CanvasActionsContext";
import type {
  KeyframePreview,
  ReferenceImageEntry,
  ReferencePreview,
} from "./video-panel-types";

/**
 * Pure data derivation for the video configuration panel: upstream mentions,
 * connected media, keyframe/reference previews, submission-ordered reference
 * image entries and `<Picture N>` / `<Audio N>` mention candidates.
 */
export function useVideoPanelModel(id: string, data: VideoNodeData) {
  const { nodes, edges } = useCanvasGraph();
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, id),
    [nodes, edges, id],
  );
  const mentions = useMemo(
    () =>
      resolvePromptMentions(data.prompt, nodes, {
        allowImageMentions: data.mode !== "keyframe",
        allowedNodeIds: upstreamMentionIds,
      }),
    [data.prompt, nodes, data.mode, upstreamMentionIds],
  );
  const sources = useMemo(
    () => getIncomingSources(nodes, edges, id),
    [nodes, edges, id],
  );
  const baseIncoming = useMemo(
    () => getIncomingInfo(nodes, edges, id, mentions.referencedIds),
    [nodes, edges, id, mentions],
  );
  const incoming = useMemo(() => {
    if (data.mode === "keyframe" || mentions.extraImages.length === 0)
      return baseIncoming;
    const images = [...baseIncoming.images];
    const imageUrls = [...baseIncoming.imageUrls];
    for (const item of mentions.extraImages) {
      if (imageUrls.includes(item.url)) continue;
      imageUrls.push(item.url);
      images.push({
        nodeId: item.nodeId,
        url: item.url,
        ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
        isPublic: item.isPublic,
      });
    }
    return { ...baseIncoming, images, imageUrls };
  }, [baseIncoming, data.mode, mentions.extraImages]);

  const connectedImages = incoming.images;
  const localConnectedCount = connectedImages.filter(
    (item) => !item.isPublic,
  ).length;
  const explicitImageUrls = useMemo(
    () => parseUrlLines(data.refImageUrlInput),
    [data.refImageUrlInput],
  );
  const explicitAudioUrls = useMemo(
    () => parseUrlLines(data.refAudioUrlsInput),
    [data.refAudioUrlsInput],
  );
  const autoReferenceMode =
    explicitImageUrls.length > 0 ||
    explicitAudioUrls.length > 0 ||
    connectedImages.some((item) => item.isPublic);

  const keyframePreview = useMemo<KeyframePreview>(() => {
    if (data.mode !== "keyframe") return { media: null, error: "" };
    try {
      return {
        media: resolveVideoMedia({
          mode: "keyframe",
          firstFrame: data.firstFrame,
          lastFrame: data.lastFrame,
          connectedImages: incoming.imageUrls,
        }),
        error: "",
      };
    } catch (error) {
      return { media: null, error: getErrorMessage(error) };
    }
  }, [data.mode, data.firstFrame, data.lastFrame, incoming.imageUrls]);

  const referencePreview = useMemo<ReferencePreview>(() => {
    if (data.mode === "keyframe") {
      return { images: [] as string[], audios: [] as string[], error: "" };
    }
    const connectedPublic = connectedImages
      .filter((item) => item.isPublic)
      .map((item) => resolveMediaSubmissionUrl(item.url));
    // Connected upstream images are submitted first; manually entered URL images follow.
    const mergedImages = Array.from(
      new Set([
        ...connectedPublic,
        ...explicitImageUrls.map(resolveMediaSubmissionUrl),
      ]),
    );
    const mergedAudios = Array.from(new Set(explicitAudioUrls));
    try {
      const media = resolveVideoMedia({
        mode: "reference",
        refImages: explicitImageUrls,
        refAudios: explicitAudioUrls,
        connectedImages: incoming.imageUrls,
      });
      return { images: media.images, audios: media.audios, error: "" };
    } catch (error) {
      return {
        images: mergedImages,
        audios: mergedAudios,
        error: getErrorMessage(error),
      };
    }
  }, [
    data.mode,
    explicitImageUrls,
    explicitAudioUrls,
    connectedImages,
    incoming.imageUrls,
  ]);

  // Reference images merged into one list in submission order: connected upstream
  // images first, then URL images, then non-public local images (not submitted).
  const referenceImageEntries = useMemo<ReferenceImageEntry[]>(() => {
    const connectedByUrl = new Map<string, (typeof connectedImages)[number]>();
    for (const item of connectedImages) {
      const url = resolveMediaSubmissionUrl(item.url);
      if (item.isPublic && !connectedByUrl.has(url))
        connectedByUrl.set(url, item);
    }
    const urlIndices = new Map<string, number>();
    explicitImageUrls.forEach((url, index) => {
      const resolved = resolveMediaSubmissionUrl(url);
      if (!urlIndices.has(resolved)) urlIndices.set(resolved, index);
    });
    const entries: ReferenceImageEntry[] = referencePreview.images.map(
      (url, index) => {
        const connected = connectedByUrl.get(url);
        return {
          key: `${connected ? "connected" : "url"}-${url}-${index}`,
          url,
          ...(connected?.previewUrl
            ? { previewUrl: connected.previewUrl }
            : {}),
          pictureNumber: index + 1,
          origin: connected ? "connected" : "url",
          nodeId: connected?.nodeId,
          urlIndex: connected ? undefined : urlIndices.get(url),
        };
      },
    );
    for (const item of connectedImages) {
      if (item.isPublic) continue;
      entries.push({
        key: `local-${item.nodeId}-${item.url}`,
        url: item.url,
        ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
        pictureNumber: 0,
        origin: "connected",
        nodeId: item.nodeId,
      });
    }
    return entries;
  }, [referencePreview.images, connectedImages, explicitImageUrls]);

  // Reference materials become `@` candidates so they can be inserted into the
  // prompt as <Picture N> / <Audio N> tokens. Picture numbering matches the
  // resolved reference list (connected public images first, explicit URLs after).
  const urlMentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (data.mode === "keyframe") return [];
    const connectedPublicUrls = new Set(
      connectedImages
        .filter((item) => item.isPublic)
        .map((item) => resolveMediaSubmissionUrl(item.url)),
    );
    const explicitImageUrlsResolved = new Set(
      explicitImageUrls.map(resolveMediaSubmissionUrl),
    );
    const list: MentionCandidate[] = [];
    for (let index = 0; index < referencePreview.images.length; index += 1) {
      const url = referencePreview.images[index];
      const pictureNumber = index + 1;
      const fromUrl =
        !connectedPublicUrls.has(url) && explicitImageUrlsResolved.has(url);
      list.push({
        id: `reference-image-${index}`,
        title: `参考图片 ${pictureNumber}（${fromUrl ? "URL" : "连线"}）`,
        kind: "picture",
        subtitle: `<Picture ${pictureNumber}> · ${truncate(url.replace(/^https?:\/\//, ""), 42)}`,
        insertText: `<Picture ${pictureNumber}>`,
        previewUrl: url,
      });
    }
    for (let index = 0; index < referencePreview.audios.length; index += 1) {
      const url = referencePreview.audios[index];
      list.push({
        id: `reference-audio-${index}`,
        title: `参考音频 ${index + 1}（${explicitAudioUrls.includes(url) ? "URL" : "连线"}）`,
        kind: "audio",
        subtitle: `<Audio ${index + 1}> · ${truncate(url.replace(/^https?:\/\//, ""), 42)}`,
        insertText: `<Audio ${index + 1}>`,
        previewUrl: url,
      });
    }
    return list;
  }, [
    data.mode,
    explicitImageUrls,
    explicitAudioUrls,
    connectedImages,
    referencePreview.images,
    referencePreview.audios,
  ]);

  return {
    nodes,
    edges,
    sources,
    incoming,
    connectedImages,
    localConnectedCount,
    explicitAudioUrls,
    autoReferenceMode,
    keyframePreview,
    referencePreview,
    referenceImageEntries,
    urlMentionCandidates,
  };
}
