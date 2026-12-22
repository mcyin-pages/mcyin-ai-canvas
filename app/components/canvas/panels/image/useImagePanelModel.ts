import { useMemo } from "react";
import type { ImageNodeData } from "../../../../lib/types";
import { IMAGE_OUTPUT_SIZES } from "../../../../lib/constants";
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
  getImageSlots,
  getPrimaryImageUrl,
  getUploadedImageUrl,
  isUploadedImagePrimary,
} from "../../../../lib/image-data";
import {
  applyImageReferencePrompt,
  buildImageReferenceStructure,
} from "../../../../lib/request-inputs";
import { resolveMediaSubmissionUrl, truncate } from "../../../../lib/utils";
import { useCanvasGraph } from "../../CanvasActionsContext";

export interface SelfPictureEntry {
  url: string;
  previewUrl?: string;
  label: string;
  isMain: boolean;
  pictureNumber: number;
  active: boolean;
  optional: boolean;
  hint: string;
}

/**
 * Pure data derivation for the image configuration panel: upstream sources,
 * self-reference handling, compiled reference ordering, `<Picture N>`
 * mention candidates and output-size labels.
 */
export function useImagePanelModel(id: string, data: ImageNodeData) {
  const { nodes, edges } = useCanvasGraph();
  const sources = useMemo(
    () => getIncomingSources(nodes, edges, id),
    [nodes, edges, id],
  );
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, id),
    [nodes, edges, id],
  );
  const mentions = useMemo(
    () =>
      resolvePromptMentions(data.prompt, nodes, {
        allowedNodeIds: upstreamMentionIds,
      }),
    [data.prompt, nodes, upstreamMentionIds],
  );
  const referencedIdsKey = [...mentions.referencedIds].join("\u0000");
  const incoming = useMemo(
    () => getIncomingInfo(nodes, edges, id, mentions.referencedIds),
    [nodes, edges, id, referencedIdsKey],
  );
  const incomingImageUrlsKey = incoming.imageUrls.join("\u0000");
  const extraImageUrlsKey = mentions.extraImages
    .map((item) => item.url)
    .join("\u0000");
  const automaticImageUrls = useMemo(
    () => [
      ...incoming.imageUrls,
      ...mentions.extraImages.map((item) => item.url),
    ],
    [incomingImageUrlsKey, extraImageUrlsKey],
  );
  const mainImageUrl = getPrimaryImageUrl(data)?.trim() ?? "";
  const uploadedUrl = getUploadedImageUrl(data)?.trim() ?? "";
  const uploadedImageUrl = uploadedUrl || undefined;
  const slotPreviewByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const slot of getImageSlots(data)) {
      if (slot.previewUrl && slot.url.startsWith("data:"))
        map.set(slot.url, slot.previewUrl);
    }
    return map;
  }, [data]);
  const selfRefs = useMemo(() => {
    const urls: string[] = [];
    if (mainImageUrl) urls.push(mainImageUrl);
    if (uploadedUrl && !urls.includes(uploadedUrl)) urls.push(uploadedUrl);
    return urls;
  }, [mainImageUrl, uploadedUrl]);
  const structure = useMemo(
    () =>
      buildImageReferenceStructure({
        selfImageUrls: selfRefs,
        automaticImageUrls,
      }),
    [selfRefs, automaticImageUrls],
  );
  const plan = useMemo(
    () => applyImageReferencePrompt(structure, data.prompt),
    [structure, data.prompt],
  );
  const refs = plan.activeRefs;
  const activeRefsKey = refs.join("\u0000");
  const isUploadedPrimary = isUploadedImagePrimary(data);

  const selfPictureEntries = useMemo<SelfPictureEntry[]>(() => {
    const candidateNumberByKey = new Map(
      structure.candidates.map((url, index) => [
        resolveMediaSubmissionUrl(url),
        index + 1,
      ]),
    );
    const activeNumberByKey = new Map(
      refs.map((url, index) => [resolveMediaSubmissionUrl(url), index + 1]),
    );
    const selfCandidateKeys = new Set(
      structure.selfRefs.map(resolveMediaSubmissionUrl),
    );
    return selfRefs.map((url) => {
      const key = resolveMediaSubmissionUrl(url);
      const active = activeNumberByKey.has(key);
      const optional = selfCandidateKeys.has(key);
      const pictureNumber = candidateNumberByKey.get(key) ?? 0;
      let hint = "";
      if (!optional) {
        hint = "已作为上游参考图自动参与";
      } else if (active) {
        const activeNumber = activeNumberByKey.get(key);
        hint =
          activeNumber === pictureNumber
            ? "已在提示词中 @ 引用，作为参考图参与"
            : `已在提示词中 @ 引用，提交时作为第 ${activeNumber} 张参考图参与`;
      } else {
        hint = "需在提示词中输入 @ 引用后才参与";
      }
      return {
        url,
        ...(slotPreviewByUrl.get(url)
          ? { previewUrl: slotPreviewByUrl.get(url) }
          : {}),
        label: url === mainImageUrl ? "自身主图" : "上传底图",
        isMain: url === mainImageUrl,
        pictureNumber,
        active,
        optional,
        hint,
      };
    });
  }, [structure, activeRefsKey, selfRefs, mainImageUrl, slotPreviewByUrl]);

  // Reference images become `@` candidates as <Picture N>, matching the order
  // sent to the image API (automatic upstream images first, then opt-in self images).
  const pictureMentionCandidates = useMemo<MentionCandidate[]>(() => {
    const activeKeys = new Set(refs.map(resolveMediaSubmissionUrl));
    const automaticKeys = new Set(
      structure.automaticRefs.map(resolveMediaSubmissionUrl),
    );
    return structure.candidates.map((url, index) => {
      const pictureNumber = index + 1;
      const key = resolveMediaSubmissionUrl(url);
      const fromMain =
        Boolean(mainImageUrl) &&
        resolveMediaSubmissionUrl(mainImageUrl) === key;
      const fromUpload = uploadedImageUrl
        ? resolveMediaSubmissionUrl(uploadedImageUrl) === key
        : false;
      const isSelf = !automaticKeys.has(key);
      const suffix = isSelf
        ? activeKeys.has(key)
          ? " · 已 @ 引用"
          : " · 需 @ 引用后参与"
        : "";
      return {
        id: `image-reference-${index}`,
        title: `参考图片 ${pictureNumber}${fromMain ? "（主图）" : fromUpload ? "（底图）" : ""}`,
        kind: "picture",
        subtitle: `<Picture ${pictureNumber}> · ${
          url.startsWith("data:")
            ? "本地图片"
            : truncate(url.replace(/^https?:\/\//, ""), 42)
        }${suffix}`,
        insertText: `<Picture ${pictureNumber}>`,
        previewUrl: slotPreviewByUrl.get(url) ?? url,
      };
    });
  }, [
    structure,
    activeRefsKey,
    mainImageUrl,
    uploadedImageUrl,
    slotPreviewByUrl,
  ]);
  const usingUpstreamText =
    !data.prompt.trim() && incoming.contextTexts.length > 0;
  const outputSize = IMAGE_OUTPUT_SIZES[data.ratio]?.[data.size] ?? "";

  return {
    nodes,
    edges,
    sources,
    incoming,
    mainImageUrl,
    uploadedImageUrl,
    isUploadedPrimary,
    refs,
    selfPictureEntries,
    pictureMentionCandidates,
    usingUpstreamText,
    outputSize,
  };
}
