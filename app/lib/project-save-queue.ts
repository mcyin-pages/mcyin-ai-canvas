import type { Project } from "./types";

export type SaveState = "saved" | "saving" | "dirty" | "error";

export type ProjectSaveQueueOptions = {
  saveProject: (project: Project) => Promise<unknown>;
  buildSnapshot: () => Project;
  onStateChange: (state: SaveState, savedAt?: number) => void;
  onSaved?: (project: Project) => void;
  delayMs?: number;
  onError?: (error: unknown) => void;
};

const MAX_RETRY_ATTEMPTS = 6;

function isRetryableSaveError(error: unknown): boolean {
  const record = error as { name?: string; message?: string } | null;
  if (record?.name === "ProjectConflictError") return false;
  if (
    record?.name === "QuotaExceededError" ||
    record?.name === "DataCloneError"
  )
    return false;
  const message = record?.message ?? "";
  return !/空间不足|配额|不可写|缺少可保存|本地字节缺失|版本不匹配|不兼容|部分恢复/.test(
    message,
  );
}

/** Serializes saves and retries the latest snapshot with bounded exponential backoff. */
export class ProjectSaveQueue {
  private readonly saveProject: ProjectSaveQueueOptions["saveProject"];
  private readonly buildSnapshot: ProjectSaveQueueOptions["buildSnapshot"];
  private readonly onStateChange: ProjectSaveQueueOptions["onStateChange"];
  private readonly onSaved?: ProjectSaveQueueOptions["onSaved"];
  private readonly onError?: ProjectSaveQueueOptions["onError"];
  private readonly delayMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private saving = false;
  private pending = false;
  private accepting = true;
  private muted = false;
  private retryAttempt = 0;
  private waiters: Array<() => void> = [];

  constructor(options: ProjectSaveQueueOptions) {
    this.saveProject = options.saveProject;
    this.buildSnapshot = options.buildSnapshot;
    this.onStateChange = options.onStateChange;
    this.onSaved = options.onSaved;
    this.onError = options.onError;
    this.delayMs = options.delayMs ?? 650;
  }

  schedule(): void {
    if (!this.accepting) return;
    this.cancelRetry();
    this.onStateChange("dirty");
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.delayMs);
  }

  private cancelTimer(): void {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
  }

  private cancelRetry(): void {
    if (!this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  async flush(): Promise<void> {
    if (!this.accepting) return;
    this.cancelTimer();
    this.cancelRetry();
    if (this.saving) {
      this.pending = true;
      return;
    }
    await this.performSave();
  }

  private scheduleRetry(): void {
    if (
      !this.accepting ||
      this.retryTimer ||
      this.retryAttempt >= MAX_RETRY_ATTEMPTS
    )
      return;
    const delay = Math.min(30_000, 1_000 * 2 ** Math.min(this.retryAttempt, 5));
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.accepting) void this.flush();
    }, delay);
  }

  private async performSave(): Promise<void> {
    if (this.saving) {
      this.pending = true;
      return;
    }
    this.saving = true;
    try {
      do {
        this.pending = false;
        if (!this.muted) this.onStateChange("saving");
        const snapshot = this.buildSnapshot();
        try {
          await this.saveProject(snapshot);
          this.retryAttempt = 0;
          this.onSaved?.(snapshot);
          if (!this.muted) this.onStateChange("saved", snapshot.updatedAt);
        } catch (error) {
          if (!this.muted) {
            this.onStateChange("error");
            if (this.retryAttempt === 0) this.onError?.(error);
          }
          if (isRetryableSaveError(error)) this.scheduleRetry();
          break;
        }
      } while (this.pending);
    } finally {
      this.saving = false;
      this.resolveIdle();
    }
  }

  private resolveIdle(): void {
    if (this.saving || this.pending || this.retryTimer) return;
    const waiters = this.waiters;
    this.waiters = [];
    for (const resolve of waiters) resolve();
  }

  reopen(): void {
    this.accepting = true;
    this.muted = false;
    this.pending = false;
  }

  close(flush: boolean): Promise<void> {
    this.accepting = false;
    this.muted = true;
    this.cancelTimer();
    this.cancelRetry();
    const waitForIdle = new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
    if (!flush) this.pending = false;
    if (!this.saving) {
      if (flush) void this.performSave();
      else this.resolveIdle();
      return waitForIdle;
    }
    if (flush) this.pending = true;
    return waitForIdle;
  }
}
