import { memo, useEffect, useState } from "react";
import type { NodeProps } from "@xyflow/react";
import { Clapperboard, LoaderCircle, Play } from "lucide-react";
import type { CanvasNode, VideoNodeData } from "../../../lib/types";
import {
  MODELS,
  VIDEO_MODE_LABELS,
  VIDEO_SUBMITTED_MODE_LABELS,
} from "../../../lib/constants";
import { AgnesApiError, getErrorMessage, pollVideoTask } from "../../../lib/agnes";
import { cx, formatElapsed } from "../../../lib/utils";
import { useApiKey } from "../../../context/ApiKeyContext";
import { useToast } from "../../../context/ToastContext";
import { useCanvasCommands } from "../CanvasActionsContext";
import { CanvasVideoPlayer } from "../VideoPlayer";
import { VideoConfigPanel } from "../panels/VideoConfigPanel";
import { NodeError, NodeShell } from "./NodeShell";

function VideoNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const video = data as VideoNodeData;
  const { updateNodeData } = useCanvasCommands();
  const { apiKey } = useApiKey();
  const { toast } = useToast();

  const busy =
    video.status === "running" || video.status === "queued" || video.status === "in_progress";
  const taskBusy = video.status === "queued" || video.status === "in_progress";
  const creating = video.status === "running";
  const [pollNote, setPollNote] = useState("");
  const [now, setNow] = useState(() => Date.now());

  /* ----------------------------- Polling loop ----------------------------- */
  useEffect(() => {
    if (!taskBusy || !video.videoId) {
      setPollNote("");
      return;
    }
    if (!apiKey.trim()) {
      setPollNote("未设置 API Key，暂时无法查询任务进度");
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    let failures = 0;
    const videoId = video.videoId;
    const startedAt = video.startedAt ?? Date.now();
    const watchStartedAt = Date.now();

    const tick = async () => {
      if (cancelled) return;
      if (Date.now() - watchStartedAt > 15 * 60 * 1000) {
        updateNodeData(id, {
          status: "error",
          error: "等待视频生成超时，任务可能仍在后台处理，请稍后重新生成或刷新页面继续查询。",
        });
        return;
      }
      try {
        const state = await pollVideoTask(videoId, { apiKey: apiKey.trim() });
        if (cancelled) return;
        failures = 0;
        setPollNote("");
        if (state.status === "completed" && state.url) {
          updateNodeData(id, {
            status: "success",
            progress: 100,
            videoUrl: state.url,
            error: undefined,
            elapsedMs: Date.now() - startedAt,
          });
          toast("视频生成完成。", "success");
          return;
        }
        if (state.status === "failed") {
          updateNodeData(id, {
            status: "error",
            error: state.error || "视频生成失败，请调整提示词或素材后重试。",
            progress: state.progress,
          });
          toast("视频生成失败。", "error");
          return;
        }
        updateNodeData(id, { status: state.status, progress: state.progress });
        timer = window.setTimeout(tick, 2000);
      } catch (error) {
        if (cancelled) return;
        failures += 1;
        const apiError = error instanceof AgnesApiError ? error : null;
        const fatal =
          apiError !== null &&
          apiError.status >= 400 &&
          apiError.status < 500 &&
          apiError.status !== 429;
        if (fatal || failures >= 8) {
          const message = getErrorMessage(error);
          updateNodeData(id, { status: "error", error: message });
          toast(message, "error");
          return;
        }
        setPollNote(
          apiError?.status === 429
            ? "查询频率受限，正在自动重试…"
            : "网络波动，正在自动重试…",
        );
        timer = window.setTimeout(tick, Math.min(8000, 2200 + failures * 900));
      }
    };

    timer = window.setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [taskBusy, video.videoId, video.startedAt, apiKey, id, updateNodeData, toast]);

  useEffect(() => {
    if (!busy) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [busy]);

  const elapsed = busy && video.startedAt ? Math.max(0, now - video.startedAt) : video.elapsedMs;
  const progressWidth =
    video.status === "queued" ? Math.max(5, video.progress) : Math.max(8, video.progress);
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
                <LoaderCircle size={15} className="animate-spin text-brand-300" />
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
                aria-valuenow={creating ? undefined : Math.round(video.progress)}
                className={cx(
                  "h-full rounded-full bg-gradient-to-r from-brand-600 via-brand-400 to-brand-300 transition-[width] duration-700",
                  (creating || video.progress <= 0) && "shimmer",
                )}
                style={{ width: creating ? "100%" : `${progressWidth}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-sand-500">
              <span>
                {elapsed !== undefined ? `已等待 ${formatElapsed(elapsed)}` : "任务已提交"}
                {video.videoId ? ` · ${video.videoId.slice(0, 16)}…` : ""}
              </span>
              <span>1–2 秒自动查询</span>
            </div>
            {pollNote && <div className="text-[10.5px] text-ember-400">{pollNote}</div>}
            <p className="text-[10px] leading-relaxed text-sand-500">
              任务进度会随画布自动保存，刷新页面后会继续查询。
            </p>
          </div>
        )}

        {video.videoUrl && !busy ? (
          <div
            data-testid={`video-result-${id}`}
            data-canvas-video-result
            className="space-y-2 rounded-xl border border-ink-700/85 bg-ink-900/65 p-2"
          >
            <CanvasVideoPlayer
              src={video.videoUrl}
              title={video.prompt}
              initialAspect={
                video.submittedMode === "keyframe" ? "1 / 1" : video.submittedAspectRatio ?? "16 / 9"
              }
            />
            <div className="flex items-center justify-between gap-2 px-0.5 pb-0.5">
              <span className="text-[10.5px] font-medium text-sand-400">{resultMeta}</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-sand-500">
                <Play size={10} />
                点击播放
              </span>
            </div>
          </div>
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
