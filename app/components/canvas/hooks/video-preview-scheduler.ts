const MAX_CONCURRENT_PREVIEW_LOADS = 2;

type PreviewTask = {
  run: (release: () => void) => void;
};

const queue: PreviewTask[] = [];
let activeCount = 0;

function drainQueue(): void {
  while (activeCount < MAX_CONCURRENT_PREVIEW_LOADS && queue.length > 0) {
    const task = queue.shift();
    if (!task) return;
    activeCount += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeCount = Math.max(0, activeCount - 1);
      drainQueue();
    };
    task.run(release);
  }
}

/**
 * Limits simultaneous video metadata requests so canvases with many video nodes
 * do not fire all preview loads at once. Returns a cancel function for queued tasks.
 */
export function enqueueVideoPreviewLoad(
  run: (release: () => void) => void,
): () => void {
  const task: PreviewTask = { run };
  queue.push(task);
  drainQueue();
  return () => {
    const index = queue.indexOf(task);
    if (index >= 0) queue.splice(index, 1);
  };
}
