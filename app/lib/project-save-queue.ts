import type { Project } from "./types";

export type SaveState = "saved" | "saving" | "dirty" | "error";

export type ProjectSaveQueueOptions = {
  saveProject: (project: Project) => Promise<void>;
  buildSnapshot: () => Project;
  onStateChange: (state: SaveState, savedAt?: number) => void;
  delayMs?: number;
  onError?: (error: unknown) => void;
};

/**
 * Serializes debounced project saves so overlapping autosave, unmount flush and
 * page-hide flushes never race each other. Only the latest snapshot matters;
 * pending requests collapse into one follow-up write.
 */
export class ProjectSaveQueue {
  private readonly saveProject: ProjectSaveQueueOptions["saveProject"];
  private readonly buildSnapshot: ProjectSaveQueueOptions["buildSnapshot"];
  private readonly onStateChange: ProjectSaveQueueOptions["onStateChange"];
  private readonly onError?: ProjectSaveQueueOptions["onError"];
  private readonly delayMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saving = false;
  private pending = false;
  private accepting = true;
  private muted = false;

  constructor(options: ProjectSaveQueueOptions) {
    this.saveProject = options.saveProject;
    this.buildSnapshot = options.buildSnapshot;
    this.onStateChange = options.onStateChange;
    this.onError = options.onError;
    this.delayMs = options.delayMs ?? 650;
  }

  schedule(): void {
    if (!this.accepting) return;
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

  async flush(): Promise<void> {
    if (!this.accepting) return;
    this.cancelTimer();
    if (this.saving) {
      this.pending = true;
      return;
    }
    await this.performSave();
  }

  private async performSave(): Promise<void> {
    if (this.saving) {
      this.pending = true;
      return;
    }
    this.saving = true;
    if (!this.muted) this.onStateChange("saving");
    const snapshot = this.buildSnapshot();
    try {
      await this.saveProject(snapshot);
      if (!this.muted) this.onStateChange("saved", snapshot.updatedAt);
    } catch (error) {
      if (!this.muted) {
        this.onStateChange("error");
        this.onError?.(error);
      }
    } finally {
      this.saving = false;
      if (this.pending) {
        this.pending = false;
        void this.performSave();
      }
    }
  }

  /**
   * Re-enables a queue after `close()`. React StrictMode replays mount effects
   * (setup → cleanup → setup) on the same queue instance in development, so the
   * mount effect must be able to reactivate it instead of leaving autosave dead.
   */
  reopen(): void {
    this.accepting = true;
    this.muted = false;
    this.pending = false;
  }

  /**
   * Stops accepting work. `flush` queues one last write with the newest snapshot
   * (including a follow-up when a save is already in flight). State callbacks are
   * muted immediately so unmount never touches React state.
   */
  close(flush: boolean): void {
    this.accepting = false;
    this.muted = true;
    this.cancelTimer();
    if (!flush) {
      this.pending = false;
      return;
    }
    if (this.saving) {
      this.pending = true;
      return;
    }
    void this.performSave();
  }
}