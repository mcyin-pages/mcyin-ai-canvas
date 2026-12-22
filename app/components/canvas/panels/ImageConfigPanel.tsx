import {
  Check,
  Copy,
  ImagePlus,
  Link2,
  LoaderCircle,
  Sparkles,
  Square,
  Upload,
} from "lucide-react";
import type { ImageNodeData } from "../../../lib/types";
import { MODELS } from "../../../lib/constants";
import { getPrimaryImageSlot } from "../../../lib/image-data";
import { compileNodePromptText } from "../../../lib/prompt-compile";
import { copyText, cx, formatElapsed } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { useCanvasCommands } from "../CanvasActionsContext";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { PromptTextarea } from "../PromptTextarea";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewButton";
import { UpstreamList } from "./UpstreamList";
import { useImagePanelModel } from "./image/useImagePanelModel";
import { ImageReferenceSection } from "./image/ImageReferenceSection";
import { ImageOutputSettings } from "./image/ImageOutputSettings";
import { ResultSnapshotDetails } from "./ResultSnapshotDetails";

export function ImageConfigPanel({
  id,
  data,
}: {
  id: string;
  data: ImageNodeData;
}) {
  const {
    updateNodeData,
    runImageNode,
    cancelNodeRun,
    uploadIntoImageNode,
    openRequestPreview,
  } = useCanvasCommands();
  const {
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
  } = useImagePanelModel(id, data);
  const includedMain = Boolean(mainImageUrl) && refs.includes(mainImageUrl);
  const includedUpload = Boolean(
    uploadedImageUrl &&
    uploadedImageUrl !== mainImageUrl &&
    refs.includes(uploadedImageUrl),
  );
  const { toast } = useToast();
  const running = data.status === "running";
  const resultSlot = getPrimaryImageSlot(data);
  const resultSnapshot =
    resultSlot && (resultSlot.origin === "generated" || resultSlot.submittedAt)
      ? {
          model: resultSlot.model ?? data.submittedModel ?? MODELS.image,
          prompt: resultSlot.prompt ?? data.submittedPrompt ?? data.prompt,
          size: resultSlot.size ?? data.submittedSize ?? data.size,
          ratio: resultSlot.ratio ?? data.submittedRatio ?? data.ratio,
          refImages: resultSlot.refImages ?? data.submittedRefImages,
          submittedAt:
            resultSlot.submittedAt ?? data.submittedAt ?? resultSlot.createdAt,
        }
      : null;
  const { copied: copiedPrompt, markCopied: markPromptCopied } =
    useCopyFeedback();
  const { copied: copiedUrl, markCopied: markUrlCopied } = useCopyFeedback();

  async function handleCopyPrompt() {
    const compiledPrompt = compileNodePromptText(id, nodes, edges);
    if (!compiledPrompt) {
      toast("当前没有可复制的提示词。", "info");
      return;
    }
    const ok = await copyText(compiledPrompt);
    if (ok) {
      markPromptCopied();
      toast("已复制编译后的提示词。", "success");
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

  async function handleCopyUrl() {
    if (!mainImageUrl) return;
    const ok = await copyText(mainImageUrl);
    if (ok) {
      markUrlCopied();
      toast("已复制图片链接。", "success");
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

  return (
    <div className="space-y-2.5" data-testid={`image-panel-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold text-sand-100">
          图片生成配置
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {refs.length > 0 && (
            <CountBadge>
              参考 {refs.length} 张
              {includedMain ? " · 含主图" : includedUpload ? " · 含底图" : ""}
            </CountBadge>
          )}
          {usingUpstreamText && <CountBadge>使用连线文本作为描述</CountBadge>}
          <span className="font-mono text-[9.5px] text-sand-500">
            {MODELS.image}
          </span>
          <RequestPreviewButton
            nodeId={id}
            onClick={() => openRequestPreview(id)}
          />
        </div>
      </div>

      <ImageReferenceSection id={id} entries={selfPictureEntries} />

      <UpstreamList targetId={id} sources={sources} pictureUrls={refs} />

      <PromptTextarea
        nodeId={id}
        value={data.prompt}
        onChange={(value) => updateNodeData(id, { prompt: value })}
        placeholder="描述画面主体、场景、风格、光线与构图；输入 @ 可引用自身图片、参考图片或上游节点；自身图片需 @ 引用后才参与，留空时使用连线文本。"
        ariaLabel="图片提示词"
        testId={`image-prompt-${id}`}
        rows={3}
        allowedKinds={["note", "text"]}
        extraCandidates={pictureMentionCandidates}
      />

      <ImageOutputSettings
        id={id}
        ratio={data.ratio}
        size={data.size}
        outputSize={outputSize}
        onRatioChange={(ratio) => updateNodeData(id, { ratio })}
        onSizeChange={(size) => updateNodeData(id, { size })}
      />

      {incoming.images.some((item) => !item.isPublic) && (
        <p className="text-[10px] text-sand-500">
          本地图片仅用于文 / 图，不用于视频。
        </p>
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
            {mainImageUrl && !isUploadedPrimary
              ? "重新生成图片"
              : uploadedImageUrl
                ? "生成 / 编辑图片"
                : "生成图片"}
          </button>
          <button
            type="button"
            onClick={() => void uploadIntoImageNode(id)}
            aria-label={mainImageUrl ? "继续上传本地图片到新槽位" : "上传底图"}
            title={
              mainImageUrl ? "继续上传本地图片（追加到下一个槽位）" : "上传底图"
            }
            data-testid={`image-upload-${id}`}
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
          >
            {mainImageUrl ? <Upload size={15} /> : <ImagePlus size={15} />}
          </button>
        </div>
      )}

      {mainImageUrl && (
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
          {data.elapsedMs ? (
            <span className="text-[10px] text-sand-500">
              耗时 {formatElapsed(data.elapsedMs)}
            </span>
          ) : null}
        </div>
      )}

      {data.error && <NodeError message={data.error} />}
      <ResultSnapshotDetails snapshot={resultSnapshot} />
    </div>
  );
}
