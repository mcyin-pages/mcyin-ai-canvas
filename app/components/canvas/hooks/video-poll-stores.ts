import { useEffect, useState, useSyncExternalStore } from "react";

/* ------------------------- shared elapsed clock ------------------------- */

const clockListeners = new Set<(now: number) => void>();
let clockTimer: number | null = null;

function subscribeVideoClock(listener: (now: number) => void): () => void {
  clockListeners.add(listener);
  if (clockTimer === null) {
    clockTimer = window.setInterval(() => {
      const now = Date.now();
      for (const subscriber of clockListeners) subscriber(now);
    }, 1000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== null) {
      window.clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

/** One shared 1-second timer for every visible busy video node. */
export function useVideoTaskElapsed(
  busy: boolean,
  startedAt?: number,
  elapsedMs?: number,
): number | undefined {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!busy || !startedAt) return;
    setNow(Date.now());
    return subscribeVideoClock(setNow);
  }, [busy, startedAt]);
  return busy && startedAt ? Math.max(0, now - startedAt) : elapsedMs;
}

/* --------------------------- shared poll notes --------------------------- */

const pollNotes = new Map<string, string>();
const pollNoteListeners = new Set<() => void>();

function emitPollNotes(): void {
  for (const listener of pollNoteListeners) listener();
}

export function setPollNote(nodeId: string, note: string): void {
  const previous = pollNotes.get(nodeId) ?? "";
  if (previous === note) return;
  if (note) pollNotes.set(nodeId, note);
  else pollNotes.delete(nodeId);
  emitPollNotes();
}

function subscribePollNotes(listener: () => void): () => void {
  pollNoteListeners.add(listener);
  return () => {
    pollNoteListeners.delete(listener);
  };
}

/** Shows retry/backoff hints written by the canvas-level video poller. */
export function useVideoTaskNote(nodeId: string): string {
  return useSyncExternalStore(
    subscribePollNotes,
    () => pollNotes.get(nodeId) ?? "",
    () => "",
  );
}
