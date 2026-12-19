import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Image as ImageIcon,
  Info,
  Link2,
  LoaderCircle,
  Music,
  Sparkles,
  Square,
} from "lucide-react";
import type { VideoNodeData } from "../../../lib/types";
import {
  MAX_VIDEO_REF_AUDIOS,
  MAX_VIDEO_REF_IMAGES,
  MODELS,
  VIDEO_MODES,
  VIDEO_MODE_LABELS,
  VIDEO_OUTPUT_SIZES,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
  type VideoMode,
  type VideoRatio,
  type VideoSeconds,
} from "../../../lib/constants";
import { getErrorMessage, resolveVideoMedia } from "../../../lib/agnes";
import { getIncomingInfo, getIncomingSources, getUpstreamMentionIds } from "../../../lib/graph";
import { resolvePromptMentions, type MentionCandidate } from "../../../lib/mentions";
import { buildVideoGenerationInput } from "../../../lib/request-inputs";
import { copyText, cx, formatElapsed, parseUrlLines, truncate } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { Select } from "../../ui/Select";
import { useCanvasActions, useCanvasGraph } from "../CanvasActionsContext";
import { PromptTextarea } from "../PromptTextarea";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewModal";
import { UpstreamList } from "./UpstreamList";

const PROMPT_PLACEHOLDERS: Record<VideoMode, string> = {
  text: "描述画面主体、动作、镜头运动与氛围；填写参考图或参考音频后会自动按参考生成提交，可用 <Picture 1> 指代参考图片、<Audio 1> 指代参考音频…",
  keyframe: "描述从首帧到尾帧的动作、变化与运镜，例如：镜头从首帧构图缓慢推近，雨滴落下…（留空时使用连线文本）",
};

type ReferenceImageEntry = {
  key: string;
  url: string;
  pictureNumber: number;
  origin: "connected" | "url";
  nodeId?: string;
  urlIndex?: number;
};

export function VideoConfigPanel({ id, data }: { id: string; data: VideoNodeData }) {
  const {
    updateNodeData,
    runVideoNode,
    cancelNodeRun,
    openRequestPreview,
  } = useCanvasActions();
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

  const keyframePreview = useMemo(() => {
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

  const referencePreview = useMemo(() => {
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

  function switchMode(mode: VideoMode) {
    if (mode === data.mode) return;
    updateNodeData(id, { mode });
  }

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

      {/* Mode segmented control */}
      <div
        className="grid grid-cols-2 gap-1 rounded-xl border border-ink-700/80 bg-ink-900/70 p-1"
        role="tablist"
        aria-label="视频生成模式"
      >
        {VIDEO_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={data.mode === mode}
            data-testid={`video-mode-${id}-${mode}`}
            onClick={() => switchMode(mode)}
            className={cx(
              "focus-ring h-7 rounded-lg text-[11.5px] font-medium transition",
              data.mode === mode
                ? "bg-gradient-to-b from-brand-300 to-brand-400 text-ink-950 shadow-sm"
                : "text-sand-400 hover:bg-white/[0.05] hover:text-sand-100",
            )}
          >
            {VIDEO_MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      <PromptTextarea
        nodeId={id}
        value={data.prompt}
        onChange={(value) => updateNodeData(id, { prompt: value })}
        placeholder={
          data.mode === "keyframe"
            ? `${PROMPT_PLACEHOLDERS[data.mode]}（首尾帧模式仅支持 @ 便签 / 文本）`
            : `${PROMPT_PLACEHOLDERS[data.mode]}（输入 @ 可引用参考素材或上游节点）`
        }
        ariaLabel="视频提示词"
        testId={`video-prompt-${id}`}
        rows={3}
        allowMediaMentions={data.mode !== "keyframe"}
        allowedKinds={["note", "text"]}
        extraCandidates={urlMentionCandidates}
      />

      {/* Mode-specific settings */}
      {data.mode === "keyframe" ? (
        <div className="space-y-2">
          <div
            data-testid={`keyframe-ratio-note-${id}`}
            className="flex items-start gap-2 rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-brand-100"
          >
            <Info size={13} className="mt-0.5 shrink-0 text-brand-300" />
            <span>
              <strong className="font-semibold text-brand-200">画幅跟随输入图片</strong>
              ：首尾帧模式不传 <code className="font-mono text-[10px] text-brand-200">aspect_ratio</code>
              （接口会返回 400），无需选择比例。
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-sand-400">
                <span>首帧图片 URL</span>
                {data.firstFrame && (
                  <button
                    type="button"
                    onClick={() => updateNodeData(id, { firstFrame: "" })}
                    className="focus-ring text-[10px] text-sand-500 underline-offset-2 hover:text-brand-200 hover:underline"
                  >
                    清除
                  </button>
                )}
              </span>
              <input
                value={data.firstFrame}
                onChange={(event) => updateNodeData(id, { firstFrame: event.target.value })}
                placeholder="留空：自动取连线第 1 张公开图片"
                aria-label="首帧图片 URL"
                data-testid={`video-first-frame-${id}`}
                className="node-input font-mono text-[10.5px]"
              />
              {data.firstFrame && (
                <div className="mt-1 overflow-hidden rounded-lg border border-ink-700/80 bg-[#090708]">
                  <img
                    src={data.firstFrame}
                    alt="首帧图片预览"
                    data-testid={`video-first-frame-preview-${id}`}
                    className="h-24 w-full object-contain"
                  />
                </div>
              )}
            </label>
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-sand-400">
                <span>尾帧图片 URL（可选）</span>
                {data.lastFrame && (
                  <button
                    type="button"
                    onClick={() => updateNodeData(id, { lastFrame: "" })}
                    className="focus-ring text-[10px] text-sand-500 underline-offset-2 hover:text-brand-200 hover:underline"
                  >
                    清除
                  </button>
                )}
              </span>
              <input
                value={data.lastFrame}
                onChange={(event) => updateNodeData(id, { lastFrame: event.target.value })}
                placeholder="留空：自动取连线中另一张公开图片"
                aria-label="尾帧图片 URL"
                data-testid={`video-last-frame-${id}`}
                className="node-input font-mono text-[10.5px]"
              />
              {data.lastFrame && (
                <div className="mt-1 overflow-hidden rounded-lg border border-ink-700/80 bg-[#090708]">
                  <img
                    src={data.lastFrame}
                    alt="尾帧图片预览"
                    data-testid={`video-last-frame-preview-${id}`}
                    className="h-24 w-full object-contain"
                  />
                </div>
              )}
            </label>
          </div>

          {connectedImages.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-medium text-sand-400">连线图片（点击设为指定帧）</div>
              <div className="max-h-[118px] space-y-1 overflow-y-auto pr-0.5">
                {connectedImages.map((item, index) => {
                  const isFirst = data.firstFrame === item.url;
                  const isLast = data.lastFrame === item.url;
                  return (
                    <div
                      key={`${item.nodeId}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/80 bg-ink-900/55 px-2 py-1.5"
                    >
                      <div className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
                        <img src={item.url} alt={`连线图片 ${index + 1}`} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-medium text-sand-200">
                          连线图片 {index + 1}
                          {!item.isPublic && <span className="ml-1 text-ember-400">· 本地图不可用</span>}
                        </div>
                        <div className="truncate font-mono text-[9px] text-sand-500">
                          {item.isPublic ? truncate(item.url.replace(/^https?:\/\//, ""), 36) : "需要公网 URL"}
                        </div>
                      </div>
                      {item.isPublic && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            data-testid={`video-kf-first-${id}-${index}`}
                            aria-label={`将连线图片 ${index + 1} 设为首帧`}
                            onClick={() => updateNodeData(id, { firstFrame: item.url })}
                            className={cx(
                              "focus-ring h-6 rounded-md border px-1.5 text-[10px] font-medium transition",
                              isFirst
                                ? "border-brand-300/60 bg-brand-300/15 text-brand-200"
                                : "border-ink-600 bg-ink-850 text-sand-400 hover:text-sand-100",
                            )}
                          >
                            首帧
                          </button>
                          <button
                            type="button"
                            data-testid={`video-kf-last-${id}-${index}`}
                            aria-label={`将连线图片 ${index + 1} 设为尾帧`}
                            onClick={() => updateNodeData(id, { lastFrame: item.url })}
                            className={cx(
                              "focus-ring h-6 rounded-md border px-1.5 text-[10px] font-medium transition",
                              isLast
                                ? "border-brand-300/60 bg-brand-300/15 text-brand-200"
                                : "border-ink-600 bg-ink-850 text-sand-400 hover:text-sand-100",
                            )}
                          >
                            尾帧
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {keyframePreview.error ? (
            <NodeError message={keyframePreview.error} />
          ) : keyframePreview.media && (keyframePreview.media.firstFrame || keyframePreview.media.lastFrame) ? (
            <div className="flex flex-wrap items-center gap-1.5" data-testid={`keyframe-resolution-${id}`}>
              <CountBadge>首帧：{data.firstFrame ? "手动 URL" : "连线图片"}</CountBadge>
              <CountBadge>
                尾帧：{keyframePreview.media.lastFrame ? (data.lastFrame ? "手动 URL" : "连线图片") : "未设置（单帧）"}
              </CountBadge>
              {localConnectedCount > 0 && (
                <span className="text-[10px] text-sand-500">已忽略 {localConnectedCount} 张非公网图片</span>
              )}
            </div>
          ) : (
            <p className="text-[10.5px] leading-relaxed text-sand-500">
              尚未提供首帧 / 尾帧。请连接已生成的图片节点（自动取用），或粘贴公网图片地址。
            </p>
          )}
          {connectedImages.length > 2 && (
            <p className="text-[10.5px] leading-relaxed text-sand-500">
              首尾帧模式仅取连线中的前 2 张公网图片，其余图片会被忽略。
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10.5px] text-sand-500">时长</span>
              <Select
                aria-label="视频时长"
                data-testid={`video-seconds-${id}`}
                value={data.seconds}
                onChange={(event) => updateNodeData(id, { seconds: event.target.value as VideoSeconds })}
              >
                {VIDEO_SECONDS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} 秒
                  </option>
                ))}
              </Select>
            </div>
            <span className="rounded-md border border-ink-600/80 bg-ink-900/60 px-2 py-1 text-[10px] font-medium text-sand-400">
              720P · 画幅跟随图片
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-1.5">
              <span className="shrink-0 text-[10.5px] text-sand-500">画幅</span>
              <Select
                wrapperClassName="flex-1"
                aria-label="视频画幅比例"
                data-testid={`video-ratio-${id}`}
                value={data.aspectRatio}
                onChange={(event) => updateNodeData(id, { aspectRatio: event.target.value as VideoRatio })}
              >
                {VIDEO_RATIOS.map((ratio) => (
                  <option key={ratio} value={ratio}>
                    {ratio}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-1 items-center gap-1.5">
              <span className="shrink-0 text-[10.5px] text-sand-500">时长</span>
              <Select
                wrapperClassName="flex-1"
                aria-label="视频时长"
                data-testid={`video-seconds-${id}`}
                value={data.seconds}
                onChange={(event) => updateNodeData(id, { seconds: event.target.value as VideoSeconds })}
              >
                {VIDEO_SECONDS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} 秒
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-sand-500">
            <span>720P · {data.seconds} 秒</span>
            <span className="font-mono">{VIDEO_OUTPUT_SIZES[data.aspectRatio]} px</span>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-brand-100">
            <Info size={13} className="mt-0.5 shrink-0 text-brand-300" />
            <span>
              <strong className="font-semibold text-brand-200">自动模式</strong>
              ：{autoReferenceMode
                ? "已检测到参考图片或参考音频，将按「参考生成」提交。"
                : "未检测到参考素材，将按「文生视频」提交；填写或连接参考素材后会自动切换为参考生成。"}
            </span>
          </div>

          <div className="space-y-2 rounded-xl border border-ink-700/75 bg-ink-900/40 p-2.5">
            <div className="text-[10.5px] font-medium text-sand-400">参考素材（可选，提供后自动按参考生成提交）</div>
            <div className="flex flex-wrap items-center gap-1.5">
                <CountBadge>
                  <ImageIcon size={10} />
                  参考图片 {referencePreview.images.length}/{MAX_VIDEO_REF_IMAGES}
                </CountBadge>
                <CountBadge>
                  参考音频 {referencePreview.audios.length}/{MAX_VIDEO_REF_AUDIOS}
                </CountBadge>
              </div>

              {referenceImageEntries.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-sand-400">
                    <span>参考图片（上游节点在前，URL 图片在后）</span>
                    <span className="text-[9.5px] font-normal text-sand-500">按提交顺序</span>
                  </div>
                  <div
                    className="max-h-[190px] space-y-1 overflow-y-auto pr-0.5"
                    data-testid={`video-ref-image-previews-${id}`}
                  >
                    {referenceImageEntries.map((entry, index) => {
                      const isUrl = entry.origin === "url";
                      const isLocal = !isUrl && entry.pictureNumber === 0;
                      const testId =
                        isUrl && entry.urlIndex !== undefined
                          ? `video-ref-image-preview-${id}-${entry.urlIndex}`
                          : `video-ref-connected-image-${id}-${index}`;
                      return (
                        <div
                          key={entry.key}
                          data-testid={testId}
                          className="flex items-center gap-2 rounded-lg border border-ink-700/80 bg-ink-900/60 px-2 py-1.5"
                        >
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
                            <img
                              src={entry.url}
                              alt={`参考图片 ${index + 1}`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-sand-200">
                              <span className="shrink-0">
                                {isLocal ? "本地图片 · 不可用于视频" : `<Picture ${entry.pictureNumber}>`}
                              </span>
                              {!isLocal && (
                                <span className="shrink-0 rounded border border-ink-600 bg-ink-900/70 px-1 py-px text-[9px] font-normal text-sand-400">
                                  {isUrl ? "URL" : "上游连线"}
                                </span>
                              )}
                            </div>
                            <div className="truncate font-mono text-[9px] text-sand-500">
                              {isLocal
                                ? "视频接口只接受公网 http(s) 图片"
                                : truncate(entry.url.replace(/^https?:\/\//, ""), 42)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="block">
                <span className="mb-1 block text-[10.5px] font-medium text-sand-400">
                  额外参考图片 URL（每行一个，可选）
                </span>
                <textarea
                  value={data.refImageUrlInput}
                  onChange={(event) => updateNodeData(id, { refImageUrlInput: event.target.value })}
                  placeholder="https://example.com/character.png"
                  aria-label="额外参考图片 URL"
                  data-testid={`video-ref-images-${id}`}
                  rows={2}
                  className="node-textarea min-h-[52px] font-mono text-[10.5px]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10.5px] font-medium text-sand-400">
                  参考音频 URL（每行一个，最多 3 段，可选）
                </span>
                <textarea
                  value={data.refAudioUrlsInput}
                  onChange={(event) => updateNodeData(id, { refAudioUrlsInput: event.target.value })}
                  placeholder="https://example.com/ambient.mp3"
                  aria-label="参考音频 URL"
                  data-testid={`video-ref-audios-${id}`}
                  rows={2}
                  className="node-textarea min-h-[52px] font-mono text-[10.5px]"
                />
              </label>
              {explicitAudioUrls.length > 0 && (
                <div className="space-y-1.5" data-testid={`video-ref-audio-previews-${id}`}>
                  <div className="text-[10.5px] font-medium text-sand-400">参考音频 URL 预览</div>
                  <div className="space-y-1">
                    {explicitAudioUrls.map((url, index) => {
                      const audioNumber = referencePreview.audios.indexOf(url) + 1;
                      return (
                        <div
                          key={`${url}-${index}`}
                          data-testid={`video-ref-audio-preview-${id}-${index}`}
                          className="rounded-lg border border-ink-700/80 bg-ink-900/60 px-2 py-1.5"
                        >
                          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-sand-200">
                            <Music size={11} className="shrink-0 text-sand-400" />
                            <span className="shrink-0">
                              {audioNumber > 0 ? `<Audio ${audioNumber}>` : `参考音频 ${index + 1}`}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-mono text-[9px] font-normal text-sand-500">
                              {truncate(url.replace(/^https?:\/\//, ""), 36)}
                            </span>
                          </div>
                          <audio
                            controls
                            preload="metadata"
                            src={url}
                            className="h-8 w-full"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {referencePreview.error && (
                <p className="text-[10.5px] leading-relaxed text-sand-500">{referencePreview.error}</p>
              )}
              {localConnectedCount > 0 && (
                <p className="text-[10.5px] leading-relaxed text-ember-400/90">
                  有 {localConnectedCount} 张连线图片是本地 Data URI，无法提交给视频接口；请使用已生成的公网图片，或填写公开图片 URL。
                </p>
              )}
          </div>
        </div>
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
