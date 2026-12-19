import { Check, Copy, ImagePlus, Link2, LoaderCircle, Sparkles, Square, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { ImageNodeData } from "../../../lib/types";
import {
  IMAGE_OUTPUT_SIZES,
  IMAGE_RATIOS,
  IMAGE_SIZES,
  MODELS,
} from "../../../lib/constants";
import { getIncomingInfo, getIncomingSources, getUpstreamMentionIds } from "../../../lib/graph";
import { resolvePromptMentions, type MentionCandidate } from "../../../lib/mentions";
import {
  buildImageGenerationInput,
  collectImageReferenceUrls,
  getImageNodeSelfReferenceUrls,
} from "../../../lib/request-inputs";
import { copyText, cx, formatElapsed, truncate } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { RatioPicker, SegmentedChoice } from "./ChoiceControls";
import { useCanvasCommands, useCanvasGraph } from "../CanvasActionsContext";
import { PromptTextarea } from "../PromptTextarea";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewModal";
import { UpstreamList } from "./UpstreamList";

export function ImageConfigPanel({ id, data }: { id: string; data: ImageNodeData }) {
  const {
    updateNodeData,
    runImageNode,
    cancelNodeRun,
    uploadIntoImageNode,
    openRequestPreview,
  } = useCanvasCommands();
  const { nodes, edges } = useCanvasGraph();
  const sources = useMemo(() => getIncomingSources(nodes, edges, id), [nodes, edges, id]);
  const { toast } = useToast();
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
  const running = data.status === "running";
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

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

  async function handleCopyPrompt() {
    const compiledPrompt = buildImageGenerationInput(id, nodes, edges, data).prompt.trim();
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

  async function handleCopyUrl() {
    if (!data.imageUrl) return;
    const ok = await copyText(data.imageUrl);
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
      toast("已复制图片链接。", "success");
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

  return (
    <div className="space-y-2.5" data-testid={`image-panel-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold text-sand-100">图片生成配置</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {refs.length > 0 && (
            <CountBadge>
              参考 {refs.length} 张{mainImageUrl ? " · 含主图" : data.uploadedUrl ? " · 含底图" : ""}
            </CountBadge>
          )}
          {usingUpstreamText && <CountBadge>使用连线文本作为描述</CountBadge>}
          <span className="font-mono text-[9.5px] text-sand-500">{MODELS.image}</span>
          <RequestPreviewButton nodeId={id} onClick={() => openRequestPreview(id)} />
        </div>
      </div>

      {mainImageUrl && (
        <div
          data-testid={`self-picture-${id}`}
          className="flex items-center gap-2 rounded-lg border border-brand-300/25 bg-brand-300/[0.05] px-2 py-1.5"
        >
          <span className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
            <img src={mainImageUrl} alt="自身主图" className="h-full w-full object-cover" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                data-testid={`self-picture-token-${id}`}
                className="shrink-0 rounded-md border border-brand-300/30 bg-brand-300/10 px-1 py-px font-mono text-[9px] font-medium text-brand-200"
              >
                &lt;Picture 1&gt;
              </span>
              <span className="truncate text-[10.5px] font-medium text-sand-200">自身主图</span>
            </span>
            <span className="mt-0.5 block truncate text-[10px] text-sand-500">
              当前节点主图优先作为第一张参考图
            </span>
          </span>
        </div>
      )}

      <UpstreamList targetId={id} sources={sources} pictureUrls={refs} />

      <PromptTextarea
        nodeId={id}
        value={data.prompt}
        onChange={(value) => updateNodeData(id, { prompt: value })}
        placeholder="描述画面主体、场景、风格、光线与构图；输入 @ 可引用自身主图 <Picture 1>、参考图片或上游节点，留空时使用连线文本。"
        ariaLabel="图片提示词"
        testId={`image-prompt-${id}`}
        rows={3}
        allowedKinds={["note", "text"]}
        extraCandidates={pictureMentionCandidates}
      />

      <div className="space-y-2.5">
        <RatioPicker
          value={data.ratio}
          options={IMAGE_RATIOS}
          onChange={(ratio) => updateNodeData(id, { ratio })}
          ariaLabel="图片宽高比"
          testId={`image-ratio-${id}`}
        />
        <SegmentedChoice
          label="分辨率"
          headerRight={
            <span className="font-mono text-[10px] text-sand-500" title="该档位与比例对应的输出像素">
              {outputSize}
            </span>
          }
          value={data.size}
          options={IMAGE_SIZES}
          onChange={(size) => updateNodeData(id, { size })}
          ariaLabel="图片分辨率档位"
          testId={`image-size-${id}`}
        />
      </div>

      {incoming.images.some((item) => !item.isPublic) && (
        <p className="text-[10px] text-sand-500">本地图片仅用于文 / 图，不用于视频。</p>
      )}
      {refs.length > 3 && (
        <p className="text-[10px] leading-relaxed text-sand-500">
          参考图前 3 张免费，第 4 张起按 ¥0.02 / 张计费（当前活动期免费）。
        </p>
      )}

      {running ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            data-testid={`run-image-${id}`}
            className="focus-ring inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-brand-300/30 bg-brand-300/10 text-sm font-medium text-brand-200 opacity-80"
          >
            <LoaderCircle size={15} className="animate-spin" />
            生成中…
          </button>
          <button
            type="button"
            onClick={() => cancelNodeRun(id)}
            aria-label="停止生成"
            title="停止生成"
            data-testid={`cancel-image-${id}`}
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-sand-300 transition hover:border-red-400/35 hover:text-red-300"
          >
            <Square size={13} fill="currentColor" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void runImageNode(id)}
            data-testid={`run-image-${id}`}
            className="focus-ring inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-brand-200/60 bg-gradient-to-b from-brand-300 to-brand-500 text-sm font-semibold text-ink-950 shadow-[0_8px_24px_-10px_rgba(250,213,81,0.6)] transition hover:brightness-105 active:brightness-95"
          >
            <Sparkles size={15} />
            {data.imageUrl && data.source === "generated"
              ? "重新生成图片"
              : data.uploadedUrl
                ? "生成 / 编辑图片"
                : "生成图片"}
          </button>
          <button
            type="button"
            onClick={() => void uploadIntoImageNode(id)}
            aria-label={data.imageUrl ? "上传或替换底图" : "上传底图"}
            title={data.imageUrl ? "上传或替换底图" : "上传底图"}
            data-testid={`image-upload-${id}`}
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
          >
            {data.imageUrl ? <Upload size={15} /> : <ImagePlus size={15} />}
          </button>
        </div>
      )}

      {data.imageUrl && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            title="复制编译后的最终提示词（含 @ 引用与上游文本）"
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
            data-testid={`image-copy-url-${id}`}
            className={cx(
              "focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] transition",
              copiedUrl
                ? "border-emerald-400/35 text-emerald-300"
                : "border-ink-600 bg-ink-900/70 text-sand-300 hover:border-brand-300/35 hover:text-brand-200",
            )}
          >
            {copiedUrl ? <Check size={12} /> : <Link2 size={12} />}
            {copiedUrl ? "已复制" : "复制链接"}
          </button>
          {data.usedRefs ? (
            <span className="text-[10px] text-sand-500">
              {data.usedRefs > 1 ? `${data.usedRefs} 图合成` : "图生图"}
            </span>
          ) : null}
          {data.elapsedMs ? <span className="text-[10px] text-sand-500">耗时 {formatElapsed(data.elapsedMs)}</span> : null}
        </div>
      )}

      {data.error && <NodeError message={data.error} />}
    </div>
  );
}
