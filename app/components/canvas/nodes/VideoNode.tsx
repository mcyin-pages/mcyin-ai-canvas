import { lazy, memo, Suspense, useEffect, useRef, useState } from "react";
import type { NodeProps } from "@xyflow/react";
import { Clapperboard, LoaderCircle, Play } from "lucide-react";
import type { CanvasNode, VideoNodeData } from "../../../lib/types";
import {
  MODELS,
  VIDEO_MODE_LABELS,
  VIDEO_SUBMITTED_MODE_LABELS,
} from "../../../lib/constants";
import { cx, formatElapsed } from "../../../lib/utils";
import {
  useVideoTaskElapsed,
  useVideoTaskNote,
} from "../hooks/video-poll-stores";
import { enqueueVideoPreviewLoad } from "../hooks/video-preview-scheduler";
import { useCanvasCommands } from "../CanvasActionsContext";
import { NodeError, NodeShell } from "./NodeShell";

// The Video.js player is only needed after the user presses play; keep it out
// of the initial canvas bundle and mount it on demand.
const CanvasVideoPlayer = lazy(() =>
  import("../VideoPlayer").then((module) => ({
    default: module.CanvasVideoPlayer,
  })),
);
const VideoConfigPanel = lazy(() =>
  import("../panels/VideoConfigPanel").then((module) => ({
    default: module.VideoConfigPanel,
  })),
);

function VideoResultPreview({
  id,
  videoUrl,
  prompt,
  initialAspect,
  resultMeta,
}: {
  id: string;
  videoUrl: string;
  prompt: string;
  initialAspect: string;
  resultMeta: string;
}) {
  const [activated, setActivated] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(initialAspect);
  const [readyUrl, setReadyUrl] = useState<string | null>(null);
  const releaseSlotRef = useRef<(() => void) | null>(null);
  const releaseTimerRef = useRef<number | null>(null);

  function releasePreviewSlot() {
    if (releaseTimerRef.current !== null) {
      window.clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = null;
    }
    releaseSlotRef.current?.();
    releaseSlotRef.current = null;
  }

  useEffect(() => {
    setActivated(false);
    setAspectRatio(initialAspect);
  }, [videoUrl, initialAspect]);

  useEffect(() => {
    setReadyUrl(null);
    if (activated || !videoUrl) return;
    let cancelled = false;
    const cancelQueued = enqueueVideoPreviewLoad((release) => {
      if (cancelled) {
        release();
        return;
      }
      releaseSlotRef.current = release;
      // Do not let one slow/broken video block the metadata queue forever.
      releaseTimerRef.current = window.setTimeout(releasePreviewSlot, 12000);
      setReadyUrl(videoUrl);
    });
    return () => {
      cancelled = true;
      cancelQueued();
      if (releaseTimerRef.current !== null) {
        window.clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
      releaseSlotRef.current?.();
      releaseSlotRef.current = null;
    };
  }, [videoUrl, activated]);

  return (
    <div
      data-testid={`video-result-${id}`}
      data-canvas-video-result
      className="space-y-2 rounded-xl border border-ink-700/85 bg-ink-900/65 p-2"
    >
      {activated ? (
        <Suspense
          fallback={
            <div
              className="w-full animate-pulse rounded-lg border border-ink-700/70 bg-ink-900/70"
              style={{ aspectRatio }}
              aria-hidden="true"
            />
          }
        >
          <CanvasVideoPlayer
            src={videoUrl}
            title={prompt}
            initialAspect={aspectRatio}
          />
        </Suspense>
      ) : (
        <button
          type="button"
          onClick={() => setActivated(true)}
          aria-label="播放视频"
          className="group relative block w-full overflow-hidden rounded-lg border border-ink-700/70 bg-ink-950/80"
          style={{ aspectRatio }}
        >
          {readyUrl === videoUrl ? (
            <video
              src={videoUrl}
              preload="metadata"
              muted
              playsInline
              tabIndex={-1}
              onLoadedMetadata={(event) => {
                releasePreviewSlot();
                const element = event.currentTarget;
                if (element.videoWidth > 0 && element.videoHeight > 0) {
                  setAspectRatio(
                    `${element.videoWidth} / ${element.videoHeight}`,
                  );
                }
              }}
              onError={releasePreviewSlot}
              className="pointer-events-none h-full w-full object-cover"
            />
          ) : (
            <div aria-hidden="true" className="h-full w-full bg-ink-900/70" />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-ink-950/20 transition group-hover:bg-ink-950/35">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-ink-950/75 text-white shadow-lg transition group-hover:scale-105">
              <Play size={18} fill="currentColor" />
            </span>
          </span>
        </button>
      )}
      <div className="flex items-center justify-between gap-2 px-0.5 pb-0.5">
        <span className="text-[10.5px] font-medium text-sand-400">
          {resultMeta}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-sand-500">
          <Play size={10} />
          {activated ? "视频播放器" : "点击播放"}
        </span>
      </div>
    </div>
  );
}

function VideoNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const video = data as VideoNodeData;
  const { updateNodeData } = useCanvasCommands();

  const busy =
    video.status === "running" ||
    video.status === "queued" ||
    video.status === "in_progress";
  const creating = video.status === "running";
  const pollNote = useVideoTaskNote(id);
  const elapsed = useVideoTaskElapsed(busy, video.startedAt, video.elapsedMs);
  const progressWidth =
    video.status === "queued"
      ? Math.max(5, video.progress)
      : Math.max(8, video.progress);
  const resultMeta = video.submittedMode
    ? [
        VIDEO_SUBMITTED_MODE_LABELS[video.submittedMode],
        video.submittedSeconds ? `${video.submittedSeconds} 秒` : null,
        video.submittedMode === "keyframe"
          ? "比例跟随图片"
          : video.submittedAspectRatio
            ? `${video.submittedAspectRatio} 画幅`
            : null,
        "720P",
      ]
        .filter(Boolean)
        .join(" · ")
    : "视频结果";

  return (
    <NodeShell
      id={id}
      kind="video"
      title={video.title || "视频生成"}
      subtitle={MODELS.video}
      icon={<Clapperboard size={15} />}
      accentClass="border-ember-400/30 bg-ember-400/10 text-ember-400"
      selected={selected}
      minWidth={300}
      minHeight={240}
      showSource={false}
      highlight={busy}
      panel={<VideoConfigPanel id={id} data={video} />}
    >
      <div className="space-y-2">
        {busy && (
          <div
            data-testid={`video-progress-${id}`}
            className="space-y-2 rounded-xl border border-brand-300/20 bg-ink-900/70 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px] font-medium text-brand-100">
                <LoaderCircle
                  size={15}
                  className="animate-spin text-brand-300"
                />
                {creating
                  ? "正在提交视频任务…"
                  : video.status === "queued"
                    ? "已进入队列，等待生成…"
                    : "模型正在生成视频…"}
              </div>
              <span className="font-mono text-[11px] text-brand-200">
                {creating ? "···" : `${Math.round(video.progress)}%`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-700">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={
                  creating ? undefined : Math.round(video.progress)
                }
                className={cx(
                  "h-full rounded-full bg-gradient-to-r from-brand-600 via-brand-400 to-brand-300 transition-[width] duration-700",
                  (creating || video.progress <= 0) && "shimmer",
                )}
                style={{ width: creating ? "100%" : `${progressWidth}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-sand-500">
              <span>
                {elapsed !== undefined
                  ? `已等待 ${formatElapsed(elapsed)}`
                  : "任务已提交"}
                {video.videoId ? ` · ${video.videoId.slice(0, 16)}…` : ""}
              </span>
              <span>后台自动查询</span>
            </div>
            {pollNote && (
              <div className="text-[10.5px] text-ember-400">{pollNote}</div>
            )}
            <p className="text-[10px] leading-relaxed text-sand-500">
              任务进度会随画布自动保存，离开视野、切换标签页或刷新页面后仍会继续查询。
            </p>
          </div>
        )}

        {video.videoUrl && !busy ? (
          <VideoResultPreview
            id={id}
            videoUrl={video.videoUrl}
            prompt={video.prompt}
            initialAspect={
              video.submittedMode === "keyframe"
                ? "16 / 9"
                : (video.submittedAspectRatio ?? "16:9").replace(":", " / ")
            }
            resultMeta={resultMeta}
          />
        ) : !busy && video.error ? (
          <NodeError message={video.error} />
        ) : !busy ? (
          <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600/80 bg-ink-900/35 px-4 py-5 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-ember-400/25 bg-ember-400/10 text-ember-400">
              <Clapperboard size={17} />
            </span>
            <span className="text-[11.5px] font-medium text-sand-300">
              {VIDEO_MODE_LABELS[video.mode]} · {video.seconds} 秒
            </span>
            <span className="text-[10.5px] leading-relaxed text-sand-500">
              在下方配置面板选择模式、填写提示词后生成，完成后将在这里播放。
            </span>
          </div>
        ) : null}
      </div>
    </NodeShell>
  );
}

export const VideoNode = memo(VideoNodeImpl);
