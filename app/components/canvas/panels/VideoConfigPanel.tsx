import {
  Check,
  Copy,
  Link2,
  LoaderCircle,
  Sparkles,
  Square,
} from "lucide-react";
import type { VideoNodeData } from "../../../lib/types";
import { MODELS } from "../../../lib/constants";
import { compileNodePromptText } from "../../../lib/prompt-compile";
import { copyText, cx, formatElapsed } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { useCanvasCommands } from "../CanvasActionsContext";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewButton";
import { UpstreamList } from "./UpstreamList";
import { VideoPromptSection } from "./video/VideoPromptSection";
import { VideoKeyframeSection } from "./video/VideoKeyframeSection";
import { VideoReferenceSection } from "./video/VideoReferenceSection";
import { useVideoPanelModel } from "./video/useVideoPanelModel";
import { ResultSnapshotDetails } from "./ResultSnapshotDetails";

export function VideoConfigPanel({
  id,
  data,
}: {
  id: string;
  data: VideoNodeData;
}) {
  const { updateNodeData, runVideoNode, cancelNodeRun, openRequestPreview } =
    useCanvasCommands();
  const {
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
  } = useVideoPanelModel(id, data);
  const { toast } = useToast();
  const { copied: copiedUrl, markCopied: markUrlCopied } =
    useCopyFeedback(1800);
  const { copied: copiedPrompt, markCopied: markPromptCopied } =
    useCopyFeedback();

  const busy =
    data.status === "running" ||
    data.status === "queued" ||
    data.status === "in_progress";
  const taskBusy = data.status === "queued" || data.status === "in_progress";
  const creating = data.status === "running";
  const resultSnapshot = data.resultRequest
    ? { ...data.resultRequest }
    : data.videoUrl && data.submittedAt
      ? {
          model: data.submittedModel ?? MODELS.video,
          prompt: data.submittedPrompt ?? data.prompt,
          mode: data.submittedMode,
          seconds: data.submittedSeconds,
          aspectRatio: data.submittedAspectRatio,
          refImages: data.submittedRefImages,
          firstFrame: data.submittedFirstFrame,
          lastFrame: data.submittedLastFrame,
          submittedAt: data.submittedAt,
        }
      : null;

  async function handleCopyUrl() {
    if (!data.videoUrl) return;
    const ok = await copyText(data.videoUrl);
    if (ok) {
      markUrlCopied();
      toast("已复制视频链接。", "success");
    } else {
      toast("复制失败，请手动复制。", "error");
    }
  }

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

  return (
    <div className="space-y-2.5" data-testid={`video-panel-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold text-sand-100">
          视频生成配置
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9.5px] text-sand-500">
            {MODELS.video}
          </span>
          <RequestPreviewButton
            nodeId={id}
            onClick={() => openRequestPreview(id)}
          />
        </div>
      </div>

      <UpstreamList
        targetId={id}
        sources={sources}
        pictureUrls={
          data.mode === "keyframe" ? undefined : referencePreview.images
        }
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
            <span className="text-[10px] text-sand-500">
              耗时 {formatElapsed(data.elapsedMs)}
            </span>
          ) : null}
        </div>
      )}
      <ResultSnapshotDetails snapshot={resultSnapshot} />
    </div>
  );
}
