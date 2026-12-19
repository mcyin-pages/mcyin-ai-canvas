import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Link2, LoaderCircle, Sparkles, Square } from "lucide-react";
import type { VideoNodeData } from "../../../lib/types";
import { MODELS } from "../../../lib/constants";
import { getErrorMessage, resolveVideoMedia } from "../../../lib/agnes";
import { getIncomingInfo, getIncomingSources, getUpstreamMentionIds } from "../../../lib/graph";
import { resolvePromptMentions, type MentionCandidate } from "../../../lib/mentions";
import { buildVideoGenerationInput } from "../../../lib/request-inputs";
import { copyText, cx, formatElapsed, parseUrlLines, truncate } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { useCanvasCommands, useCanvasGraph } from "../CanvasActionsContext";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewModal";
import { UpstreamList } from "./UpstreamList";
import { VideoPromptSection } from "./video/VideoPromptSection";
import { VideoKeyframeSection } from "./video/VideoKeyframeSection";
import { VideoReferenceSection } from "./video/VideoReferenceSection";
import type { KeyframePreview, ReferenceImageEntry, ReferencePreview } from "./video/video-panel-types";

export function VideoConfigPanel({ id, data }: { id: string; data: VideoNodeData }) {
  const {
    updateNodeData,
    runVideoNode,
    cancelNodeRun,
    openRequestPreview,
  } = useCanvasCommands();
  const { nodes, edges } = useCanvasGraph();
  const { toast } = useToast();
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
  const sources = useMemo(() => getIncomingSources(nodes, edges, id), [nodes, edges, id]);
  const baseIncoming = useMemo(
    () => getIncomingInfo(nodes, edges, id, mentions.referencedIds),
    [nodes, edges, id, mentions],
  );
  const incoming = useMemo(() => {
    if (data.mode === "keyframe" || mentions.extraImages.length === 0) return baseIncoming;
    const images = [...baseIncoming.images];
    const imageUrls = [...baseIncoming.imageUrls];
    for (const item of mentions.extraImages) {
      if (imageUrls.includes(item.url)) continue;
      imageUrls.push(item.url);
      images.push({ nodeId: item.nodeId, url: item.url, isPublic: item.isPublic });
    }
    return { ...baseIncoming, images, imageUrls };
  }, [baseIncoming, data.mode, mentions.extraImages]);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const busy = data.status === "running" || data.status === "queued" || data.status === "in_progress";
  const taskBusy = data.status === "queued" || data.status === "in_progress";
  const creating = data.status === "running";
  const connectedImages = incoming.images;
  const localConnectedCount = connectedImages.filter((item) => !item.isPublic).length;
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
    const connectedPublic = connectedImages.filter((item) => item.isPublic).map((item) => item.url);
    // Connected upstream images are submitted first; manually entered URL images follow.
    const mergedImages = Array.from(new Set([...connectedPublic, ...explicitImageUrls]));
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
      return { images: mergedImages, audios: mergedAudios, error: getErrorMessage(error) };
    }
  }, [data.mode, explicitImageUrls, explicitAudioUrls, connectedImages, incoming.imageUrls]);

  // Reference images merged into one list in submission order: connected upstream
  // images first, then URL images, then non-public local images (not submitted).
  const referenceImageEntries = useMemo<ReferenceImageEntry[]>(() => {
    const connectedByUrl = new Map<string, (typeof connectedImages)[number]>();
    for (const item of connectedImages) {
      if (item.isPublic && !connectedByUrl.has(item.url)) connectedByUrl.set(item.url, item);
    }
    const urlIndices = new Map<string, number>();
    explicitImageUrls.forEach((url, index) => {
      if (!urlIndices.has(url)) urlIndices.set(url, index);
    });
    const entries: ReferenceImageEntry[] = referencePreview.images.map((url, index) => {
      const connected = connectedByUrl.get(url);
      return {
        key: `${connected ? "connected" : "url"}-${url}-${index}`,
        url,
        pictureNumber: index + 1,
        origin: connected ? "connected" : "url",
        nodeId: connected?.nodeId,
        urlIndex: connected ? undefined : urlIndices.get(url),
      };
    });
    for (const item of connectedImages) {
      if (item.isPublic) continue;
      entries.push({
        key: `local-${item.nodeId}-${item.url}`,
        url: item.url,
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
      connectedImages.filter((item) => item.isPublic).map((item) => item.url),
    );
    const list: MentionCandidate[] = [];
    for (let index = 0; index < referencePreview.images.length; index += 1) {
      const url = referencePreview.images[index];
      const pictureNumber = index + 1;
      const fromUrl = !connectedPublicUrls.has(url) && explicitImageUrls.includes(url);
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

  async function handleCopyUrl() {
    if (!data.videoUrl) return;
    const ok = await copyText(data.videoUrl);
    if (ok) {
      setCopiedUrl(true);
      toast("已复制视频链接。", "success");
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopiedUrl(false), 1800);
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

  async function handleCopyPrompt() {
    const compiledPrompt = buildVideoGenerationInput(id, nodes, edges, data).prompt.trim();
    if (!compiledPrompt) {
      toast("当前没有可复制的提示词。", "info");
      return;
    }
    const ok = await copyText(compiledPrompt);
    if (ok) {
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
      toast("已复制编译后的提示词。", "success");
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

  return (
    <div className="space-y-2.5" data-testid={`video-panel-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold text-sand-100">视频生成配置</div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9.5px] text-sand-500">{MODELS.video}</span>
          <RequestPreviewButton nodeId={id} onClick={() => openRequestPreview(id)} />
        </div>
      </div>

      <UpstreamList
        targetId={id}
        sources={sources}
        pictureUrls={data.mode === "keyframe" ? undefined : referencePreview.images}
      />

      <VideoPromptSection
        id={id}
        mode={data.mode}
        prompt={data.prompt}
        onModeChange={(mode) => updateNodeData(id, { mode })}
        onPromptChange={(value) => updateNodeData(id, { prompt: value })}
        urlMentionCandidates={urlMentionCandidates}
      />

      {/* Mode-specific settings */}
      {data.mode === "keyframe" ? (
        <VideoKeyframeSection
          id={id}
          data={data}
          connectedImages={connectedImages}
          keyframePreview={keyframePreview}
          localConnectedCount={localConnectedCount}
          onUpdate={(patch) => updateNodeData(id, patch)}
        />
      ) : (
        <VideoReferenceSection
          id={id}
          data={data}
          referencePreview={referencePreview}
          referenceImageEntries={referenceImageEntries}
          explicitAudioUrls={explicitAudioUrls}
          localConnectedCount={localConnectedCount}
          autoReferenceMode={autoReferenceMode}
          onUpdate={(patch) => updateNodeData(id, patch)}
        />
      )}

      {incoming.contextTexts.length > 0 && !data.prompt.trim() && (
        <div className="flex items-center gap-1.5">
          <CountBadge>将使用连线文本作为提示词</CountBadge>
        </div>
      )}

      {/* Primary action */}
      {creating ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            data-testid={`run-video-${id}`}
            className="focus-ring inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-brand-300/30 bg-brand-300/10 text-sm font-medium text-brand-200 opacity-80"
          >
            <LoaderCircle size={15} className="animate-spin" />
            提交任务中…
          </button>
          <button
            type="button"
            onClick={() => cancelNodeRun(id)}
            aria-label="停止提交"
            title="停止提交"
            data-testid={`cancel-video-${id}`}
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-sand-300 transition hover:border-red-400/35 hover:text-red-300"
          >
            <Square size={13} fill="currentColor" />
          </button>
        </div>
      ) : taskBusy ? (
        <button
          type="button"
          disabled
          data-testid={`run-video-${id}`}
          className="focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-300/30 bg-brand-300/10 text-sm font-medium text-brand-200 opacity-80"
        >
          <LoaderCircle size={15} className="animate-spin" />
          视频生成中…
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void runVideoNode(id)}
          data-testid={`run-video-${id}`}
          className="focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-200/60 bg-gradient-to-b from-brand-300 to-brand-500 text-sm font-semibold text-ink-950 shadow-[0_8px_24px_-10px_rgba(250,213,81,0.6)] transition hover:brightness-105 active:brightness-95"
        >
          <Sparkles size={15} />
          {data.videoUrl ? "重新生成视频" : "生成视频"}
        </button>
      )}

      {data.error && <NodeError message={data.error} />}

      {data.videoUrl && !busy && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            title="复制编译后的最终提示词（含 @ 引用与上游文本）"
            data-testid={`video-copy-prompt-${id}`}
            className={cx(
              "focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] transition",
              copiedPrompt
                ? "border-emerald-400/35 text-emerald-300"
                : "border-ink-600 bg-ink-900/70 text-sand-300 hover:border-brand-300/35 hover:text-brand-200",
            )}
          >
            <Copy size={12} />
            {copiedPrompt ? "已复制" : "复制提示词"}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            data-testid={`video-copy-url-${id}`}
            className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-ink-600 bg-ink-900/70 px-2.5 text-[11px] text-sand-300 transition hover:border-brand-300/35 hover:text-brand-200"
          >
            {copiedUrl ? <Check size={12} /> : <Link2 size={12} />}
            {copiedUrl ? "已复制" : "复制链接"}
          </button>
          {data.elapsedMs ? (
            <span className="text-[10px] text-sand-500">耗时 {formatElapsed(data.elapsedMs)}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}