const WORKER_THRESHOLD_BYTES = 1024 * 1024;
const WORKER_TIMEOUT_MS = 60_000;

const JSON_WORKER_SOURCE = `
self.onmessage = (event) => {
  const { id, action, payload, space } = event.data || {};
  try {
    const result = action === "parse" ? JSON.parse(payload) : JSON.stringify(payload, null, space);
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    self.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
`;

type WorkerResponse = {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
};

let requestId = 0;

function runJsonWorker<T>(
  action: "parse" | "stringify",
  payload: unknown,
  space?: number,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("操作已取消。", "AbortError"));
      return;
    }
    const id = ++requestId;
    const url = URL.createObjectURL(
      new Blob([JSON_WORKER_SOURCE], { type: "text/javascript" }),
    );
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    let settled = false;
    const finish = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      finish();
      reject(error);
    };
    const onAbort = () => fail(new DOMException("操作已取消。", "AbortError"));
    const timer = window.setTimeout(() => {
      fail(new Error("JSON 处理超时，请缩小文件后重试。"));
    }, WORKER_TIMEOUT_MS);
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.id !== id || settled) return;
      if (event.data.ok) {
        settled = true;
        finish();
        resolve(event.data.result as T);
      } else fail(new Error(event.data.error || "JSON 处理失败。"));
    };
    worker.onerror = () => fail(new Error("JSON Worker 执行失败。"));
    worker.postMessage({ id, action, payload, space });
  });
}

/** Parse/stringify large documents off the UI thread; small documents stay synchronous. */
export async function parseJsonInWorker<T = unknown>(text: string): Promise<T> {
  if (text.length < WORKER_THRESHOLD_BYTES || typeof Worker === "undefined") {
    return JSON.parse(text) as T;
  }
  return runJsonWorker<T>("parse", text);
}

export async function stringifyJsonInWorker(
  value: unknown,
  space = 0,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) throw new DOMException("操作已取消。", "AbortError");
  if (typeof Worker === "undefined") return JSON.stringify(value, null, space);
  // Small values do not justify Worker startup and structured-clone overhead.
  if (space === 0) {
    try {
      const direct = JSON.stringify(value);
      if (direct.length < WORKER_THRESHOLD_BYTES) return direct;
    } catch {
      // Let the Worker produce the definitive serialization error.
    }
  }
  return runJsonWorker<string>("stringify", value, space, signal);
}
