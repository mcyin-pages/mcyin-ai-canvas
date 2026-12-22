export type MediaMeasurement = { fingerprint: string; bytes: number };

const IDLE_WORKER_TIMEOUT_MS = 30000;
const WORKER_TIMEOUT_MS = 30000;

/**
 * Worker-side copy of the FNV dual-hash and UTF-8 byte counter in
 * storage-metrics.ts. Keep both implementations byte-for-byte equivalent so
 * fingerprints computed in the worker match references collected on the main
 * thread.
 */
const FINGERPRINT_WORKER_SOURCE = `
self.onmessage = function (event) {
  var payload = event.data;
  var urls = payload && payload.urls;
  if (!Array.isArray(urls)) {
    self.postMessage({ ok: false });
    return;
  }
  try {
    var results = new Array(urls.length);
    for (var item = 0; item < urls.length; item += 1) {
      var url = urls[item];
      if (typeof url !== "string") {
        results[item] = { fingerprint: "", bytes: 0 };
        continue;
      }
      var h1 = 0x811c9dc5;
      var h2 = 0x1000193;
      var bytes = 0;
      for (var index = 0; index < url.length; index += 1) {
        var code = url.charCodeAt(index);
        if (code <= 0x7f) {
          bytes += 1;
        } else if (code <= 0x7ff) {
          bytes += 2;
        } else if (code >= 0xd800 && code <= 0xdbff && index + 1 < url.length) {
          var next = url.charCodeAt(index + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            bytes += 4;
            index += 1;
          } else {
            bytes += 3;
          }
        } else {
          bytes += 3;
        }
        h1 = Math.imul(h1 ^ code, 0x01000193);
        h2 = Math.imul(h2 ^ code, 0x85ebca6b);
      }
      results[item] = {
        fingerprint: url.length + ":" + (h1 >>> 0).toString(36) + ":" + (h2 >>> 0).toString(36),
        bytes: bytes,
      };
    }
    self.postMessage({ ok: true, results: results });
  } catch (error) {
    self.postMessage({ ok: false });
  }
};
`;

let fingerprintWorker: Worker | null = null;
let fingerprintWorkerUrl: string | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let workerDisabled = false;
let taskChain: Promise<unknown> = Promise.resolve();

function canUseFingerprintWorker(): boolean {
  return (
    !workerDisabled &&
    typeof Worker !== "undefined" &&
    typeof Blob !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  );
}

function clearIdleTimer() {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function disposeWorker(worker: Worker, disable: boolean) {
  clearIdleTimer();
  if (fingerprintWorker === worker) fingerprintWorker = null;
  if (fingerprintWorkerUrl) {
    URL.revokeObjectURL(fingerprintWorkerUrl);
    fingerprintWorkerUrl = null;
  }
  worker.terminate();
  if (disable) workerDisabled = true;
}

function acquireWorker(): Worker | null {
  if (!canUseFingerprintWorker()) return null;
  clearIdleTimer();
  if (fingerprintWorker) return fingerprintWorker;
  try {
    const blob = new Blob([FINGERPRINT_WORKER_SOURCE], {
      type: "text/javascript",
    });
    fingerprintWorkerUrl = URL.createObjectURL(blob);
    fingerprintWorker = new Worker(fingerprintWorkerUrl);
    return fingerprintWorker;
  } catch {
    workerDisabled = true;
    if (fingerprintWorkerUrl) {
      URL.revokeObjectURL(fingerprintWorkerUrl);
      fingerprintWorkerUrl = null;
    }
    fingerprintWorker = null;
    return null;
  }
}

function releaseWorkerWhenIdle(worker: Worker) {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (fingerprintWorker === worker) {
      disposeWorker(worker, false);
    }
  }, IDLE_WORKER_TIMEOUT_MS);
}

function validateResults(
  data: unknown,
  expectedLength: number,
): MediaMeasurement[] | null {
  if (!data || typeof data !== "object") return null;
  const payload = data as { ok?: unknown; results?: unknown };
  if (payload.ok !== true || !Array.isArray(payload.results)) return null;
  if (payload.results.length !== expectedLength) return null;
  const results: MediaMeasurement[] = [];
  for (const item of payload.results) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof (item as { fingerprint?: unknown }).fingerprint !== "string" ||
      typeof (item as { bytes?: unknown }).bytes !== "number"
    ) {
      return null;
    }
    results.push({
      fingerprint: (item as MediaMeasurement).fingerprint,
      bytes: (item as MediaMeasurement).bytes,
    });
  }
  return results;
}

function runWorkerTask(urls: string[]): Promise<MediaMeasurement[] | null> {
  const worker = acquireWorker();
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const finish = (result: MediaMeasurement[] | null) => {
      if (settled) return;
      settled = true;
      if (timeout !== null) clearTimeout(timeout);
      worker.onmessage = null;
      worker.onerror = null;
      if (result) {
        releaseWorkerWhenIdle(worker);
      } else {
        disposeWorker(worker, true);
      }
      resolve(result);
    };
    timeout = setTimeout(() => finish(null), WORKER_TIMEOUT_MS);
    worker.onmessage = (event) => {
      finish(validateResults(event.data, urls.length));
    };
    worker.onerror = () => finish(null);
    try {
      worker.postMessage({ urls });
    } catch {
      finish(null);
    }
  });
}

/**
 * Hashes bulky media strings off the main thread. Returns null when workers
 * are unavailable or fail so callers can fall back to synchronous hashing.
 */
export function fingerprintMediaInWorker(
  urls: string[],
): Promise<MediaMeasurement[] | null> {
  if (urls.length === 0) return Promise.resolve([]);
  const run = taskChain.then(
    () => runWorkerTask(urls),
    () => runWorkerTask(urls),
  );
  taskChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
