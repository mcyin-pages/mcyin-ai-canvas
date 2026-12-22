import {
  AgnesApiError,
  getErrorMessage,
  pollVideoTask,
} from "../../../lib/agnes";
import type { VideoNodeData } from "../../../lib/types";
import type { UpdateNodeData } from "../CanvasActionsContext";
import type { ToastFn } from "./node-runners/types";
import { setPollNote } from "./video-poll-stores";

const POLL_INTERVAL_MS = 2000;
const HIDDEN_POLL_INTERVAL_MS = 10000;
const FIRST_POLL_DELAY_MS = 1500;
const MAX_CONCURRENT_POLLS = 2;
const POLL_TIMEOUT_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

export function isDocumentHidden(): boolean {
  return (
    typeof document !== "undefined" && document.visibilityState === "hidden"
  );
}

export type PollerContext = {
  apiKey: string;
  updateNodeData: UpdateNodeData;
  toast: ToastFn;
};

export type VideoPollInput = {
  nodeId: string;
  videoId: string;
  startedAt?: number;
};

type PollTask = {
  nodeId: string;
  videoId: string;
  startedAt: number;
  watchStartedAt: number;
  nextRunAt: number;
  failures: number;
  inFlight: boolean;
};

export class CanvasVideoPoller {
  private context: PollerContext;
  private readonly tasks = new Map<string, PollTask>();
  private timer: number | null = null;
  private running = false;
  private activePolls = 0;

  constructor(context: PollerContext) {
    this.context = context;
  }

  start(): void {
    this.running = true;
  }

  dispose(): void {
    this.running = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    for (const nodeId of this.tasks.keys()) setPollNote(nodeId, "");
    this.tasks.clear();
  }

  setContext(next: PollerContext): void {
    const previousKey = this.context.apiKey.trim();
    const nextKey = next.apiKey.trim();
    this.context = next;
    if (previousKey === nextKey) return;
    const now = Date.now();
    if (!nextKey) {
      for (const nodeId of this.tasks.keys()) {
        setPollNote(nodeId, "未设置 API Key，暂时无法查询任务进度");
      }
      this.schedule();
      return;
    }
    for (const task of this.tasks.values()) {
      setPollNote(task.nodeId, "");
      if (!task.inFlight) task.nextRunAt = Math.min(task.nextRunAt, now);
    }
    this.schedule();
  }

  sync(inputs: VideoPollInput[]): void {
    const nextByNode = new Map(inputs.map((input) => [input.nodeId, input]));
    for (const [nodeId, task] of this.tasks) {
      const next = nextByNode.get(nodeId);
      if (!next || next.videoId !== task.videoId) {
        this.tasks.delete(nodeId);
        setPollNote(nodeId, "");
      }
    }
    const now = Date.now();
    for (const input of inputs) {
      const existing = this.tasks.get(input.nodeId);
      if (existing) {
        if (input.startedAt && input.startedAt > 0)
          existing.startedAt = input.startedAt;
        continue;
      }
      const startedAt =
        input.startedAt && input.startedAt > 0 ? input.startedAt : now;
      const hasKey = Boolean(this.context.apiKey.trim());
      const delay = isDocumentHidden()
        ? HIDDEN_POLL_INTERVAL_MS
        : FIRST_POLL_DELAY_MS;
      this.tasks.set(input.nodeId, {
        nodeId: input.nodeId,
        videoId: input.videoId,
        startedAt,
        watchStartedAt: now,
        nextRunAt: now + (hasKey ? delay : HIDDEN_POLL_INTERVAL_MS),
        failures: 0,
        inFlight: false,
      });
      if (!hasKey)
        setPollNote(input.nodeId, "未设置 API Key，暂时无法查询任务进度");
    }
    this.schedule();
  }

  handleVisibilityChange(): void {
    if (!this.running) return;
    const now = Date.now();
    for (const task of this.tasks.values()) {
      if (task.inFlight) continue;
      if (isDocumentHidden()) {
        task.nextRunAt = Math.max(
          task.nextRunAt,
          now + HIDDEN_POLL_INTERVAL_MS,
        );
      } else {
        task.nextRunAt = now;
      }
    }
    this.schedule();
  }

  private pollInterval(): number {
    return isDocumentHidden() ? HIDDEN_POLL_INTERVAL_MS : POLL_INTERVAL_MS;
  }

  private schedule(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.running || this.tasks.size === 0) return;
    if (!this.context.apiKey.trim()) return;
    // Wait for an in-flight request's finally block to open a slot.
    if (this.activePolls >= MAX_CONCURRENT_POLLS) return;
    let earliest = Infinity;
    for (const task of this.tasks.values()) {
      if (!task.inFlight && task.nextRunAt < earliest)
        earliest = task.nextRunAt;
    }
    if (!Number.isFinite(earliest)) return;
    const wait = Math.max(0, earliest - Date.now());
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.pump();
    }, wait);
  }

  private pump(): void {
    if (!this.running || !this.context.apiKey.trim()) return;
    const now = Date.now();
    const ready = [...this.tasks.values()]
      .filter((task) => !task.inFlight && task.nextRunAt <= now)
      .sort((a, b) => a.nextRunAt - b.nextRunAt);
    for (const task of ready) {
      if (this.activePolls >= MAX_CONCURRENT_POLLS) break;
      void this.poll(task);
    }
    this.schedule();
  }

  private removeTask(task: PollTask): void {
    const current = this.tasks.get(task.nodeId);
    if (current && current.videoId === task.videoId)
      this.tasks.delete(task.nodeId);
    setPollNote(task.nodeId, "");
  }

  private async poll(task: PollTask): Promise<void> {
    if (!this.running || task.inFlight) return;
    const apiKey = this.context.apiKey.trim();
    if (!apiKey) return;
    const now = Date.now();
    if (now - task.watchStartedAt > POLL_TIMEOUT_MS) {
      task.watchStartedAt = now;
      task.nextRunAt = now + 60_000;
      setPollNote(
        task.nodeId,
        "等待时间较长，仍在后台查询；刷新页面可继续恢复",
      );
      this.context.updateNodeData(task.nodeId, {
        error:
          "等待视频生成已超过 15 分钟，任务可能仍在后台处理。系统会继续查询，刷新页面也不会丢失任务编号。",
      });
      this.schedule();
      return;
    }

    task.inFlight = true;
    this.activePolls += 1;
    const { nodeId, videoId, startedAt } = task;
    try {
      const state = await pollVideoTask(videoId, { apiKey });
      if (!this.running) return;
      const current = this.tasks.get(nodeId);
      if (!current || current.videoId !== videoId) return;
      current.failures = 0;
      setPollNote(nodeId, "");
      if (state.status === "completed" && state.url) {
        this.removeTask(current);
        this.context.updateNodeData(nodeId, (currentData) => {
          const video = currentData as VideoNodeData;
          if (video.videoId !== videoId) return video;
          return {
            ...video,
            status: "success",
            progress: 100,
            videoUrl: state.url,
            remoteVideoUrl: state.url,
            videoAssetId: undefined,
            videoBlob: undefined,
            error: undefined,
            elapsedMs: Date.now() - startedAt,
            resultRequest: {
              model: video.submittedModel ?? "unknown",
              prompt: video.submittedPrompt ?? video.prompt,
              mode: video.submittedMode,
              seconds: video.submittedSeconds,
              aspectRatio: video.submittedAspectRatio,
              refImages: [...(video.submittedRefImages ?? [])],
              firstFrame: video.submittedFirstFrame,
              lastFrame: video.submittedLastFrame,
              submittedAt: video.submittedAt ?? startedAt,
            },
          };
        });
        this.context.toast("视频生成完成。", "success");
        return;
      }
      if (state.status === "failed" || state.status === "completed") {
        const message =
          state.status === "failed"
            ? state.error || "视频生成失败，请调整提示词或素材后重试。"
            : "视频生成完成，但没有返回可播放的视频地址。";
        this.removeTask(current);
        this.context.updateNodeData(nodeId, {
          status: "error",
          error: message,
          progress: state.progress,
        });
        this.context.toast("视频生成失败。", "error");
        return;
      }
      this.context.updateNodeData(nodeId, {
        status: state.status,
        progress: state.progress,
        error: undefined,
      });
      current.nextRunAt = Date.now() + this.pollInterval();
    } catch (error) {
      if (!this.running) return;
      const current = this.tasks.get(nodeId);
      if (!current || current.videoId !== videoId) return;
      current.failures += 1;
      const apiError = error instanceof AgnesApiError ? error : null;
      const fatal =
        apiError !== null &&
        apiError.status >= 400 &&
        apiError.status < 500 &&
        apiError.status !== 429;
      const message = getErrorMessage(error);
      const exhausted = fatal || current.failures >= MAX_FAILURES;
      const retryDelay = fatal
        ? 30_000
        : Math.min(
            60_000,
            2200 + current.failures * 900 * 2 ** Math.min(current.failures, 4),
          );
      setPollNote(
        nodeId,
        exhausted
          ? "查询暂时失败，仍会按退避策略重试；刷新页面可继续恢复"
          : apiError?.status === 429
            ? "查询频率受限，正在自动重试…"
            : "网络波动，正在自动重试…",
      );
      if (exhausted) {
        this.context.updateNodeData(nodeId, {
          error: `${message}。任务编号已保留，系统会继续查询；请勿在未确认任务状态前重复提交。`,
        });
      }
      if (current.failures === MAX_FAILURES && !fatal) {
        this.context.toast(
          "视频进度查询暂时失败，任务编号已保留并会继续重试。",
          "error",
        );
      }
      current.nextRunAt =
        Date.now() +
        (isDocumentHidden()
          ? Math.max(retryDelay, this.pollInterval())
          : retryDelay);
    } finally {
      task.inFlight = false;
      this.activePolls = Math.max(0, this.activePolls - 1);
      this.schedule();
    }
  }
}
