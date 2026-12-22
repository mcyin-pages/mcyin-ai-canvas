import { MAX_IMAGE_FILE_BYTES } from "../constants";
import { runWithConcurrency } from "./concurrency";
import {
  IMAGE_WORKER_SOURCE,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
  THUMBNAIL_MAX_HEIGHT,
  THUMBNAIL_MAX_WIDTH,
} from "./image-worker-source";

const WORKER_TIMEOUT_MS = 30000;
const IDLE_WORKER_TIMEOUT_MS = 30000;
const MAX_IMAGE_WORKERS = 2;

export type PreparedImageUpload = {
  dataUrl: string;
  thumbnailUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
};

export type ImagePreviewResult = {
  previewUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
};

type ImageWorkerResult = {
  ok: boolean;
  pngBlob?: Blob | null;
  thumbnailBlob?: Blob | null;
  width?: number;
  height?: number;
};

let imageWorkerUrl: string | null = null;
let createdWorkerCount = 0;
const idleWorkers: Worker[] = [];
const idleTimers = new Map<Worker, number>();
const workerWaiters: Array<(worker: Worker | null) => void> = [];

function canUseImageWorker(): boolean {
  return (
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined"
  );
}

function createImageWorker(): Worker | null {
  try {
    if (!imageWorkerUrl) {
      imageWorkerUrl = URL.createObjectURL(
        new Blob([IMAGE_WORKER_SOURCE], { type: "text/javascript" }),
      );
    }
    return new Worker(imageWorkerUrl);
  } catch {
    return null;
  }
}

function clearIdleTimer(worker: Worker): void {
  const timer = idleTimers.get(worker);
  if (timer === undefined) return;
  window.clearTimeout(timer);
  idleTimers.delete(worker);
}

function scheduleIdleDispose(worker: Worker): void {
  clearIdleTimer(worker);
  const timer = window.setTimeout(() => {
    idleTimers.delete(worker);
    const index = idleWorkers.indexOf(worker);
    if (index < 0) return;
    idleWorkers.splice(index, 1);
    try {
      worker.terminate();
    } catch {
      // Ignore worker shutdown errors.
    }
    createdWorkerCount = Math.max(0, createdWorkerCount - 1);
    const waiter = workerWaiters.shift();
    if (!waiter) return;
    const replacement = canUseImageWorker() ? createImageWorker() : null;
    if (replacement) {
      createdWorkerCount += 1;
      waiter(replacement);
    } else {
      waiter(null);
    }
  }, IDLE_WORKER_TIMEOUT_MS);
  idleTimers.set(worker, timer);
}

function acquireImageWorker(): Promise<Worker | null> {
  if (!canUseImageWorker()) return Promise.resolve(null);
  const idle = idleWorkers.pop();
  if (idle) {
    clearIdleTimer(idle);
    return Promise.resolve(idle);
  }
  if (createdWorkerCount < MAX_IMAGE_WORKERS) {
    const worker = createImageWorker();
    if (!worker) return Promise.resolve(null);
    createdWorkerCount += 1;
    return Promise.resolve(worker);
  }
  return new Promise((resolve) => {
    workerWaiters.push(resolve);
  });
}

function releaseImageWorker(worker: Worker, reusable: boolean): void {
  worker.onmessage = null;
  worker.onerror = null;
  if (reusable) {
    const waiter = workerWaiters.shift();
    if (waiter) {
      waiter(worker);
      return;
    }
    idleWorkers.push(worker);
    scheduleIdleDispose(worker);
    return;
  }
  clearIdleTimer(worker);
  try {
    worker.terminate();
  } catch {
    // Ignore worker shutdown errors.
  }
  createdWorkerCount = Math.max(0, createdWorkerCount - 1);
  const waiter = workerWaiters.shift();
  if (!waiter) return;
  const replacement = canUseImageWorker() ? createImageWorker() : null;
  if (replacement) {
    createdWorkerCount += 1;
    waiter(replacement);
  } else {
    waiter(null);
  }
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败，请重试。"));
    reader.readAsDataURL(file);
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("图片处理已取消。", "AbortError");
}

function assertImagePixelBudget(width: number, height: number): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_EDGE ||
    height > MAX_IMAGE_EDGE ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new Error(
      `图片尺寸过大：最多 ${MAX_IMAGE_PIXELS.toLocaleString("zh-CN")} 像素、单边 ${MAX_IMAGE_EDGE.toLocaleString("zh-CN")} 像素，已避免超大画布占用内存。`,
    );
  }
}

function loadImage(
  src: string,
  signal?: AbortSignal,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    throwIfAborted(signal);
    const image = new Image();
    const abort = () => {
      image.src = "";
      reject(new DOMException("图片处理已取消。", "AbortError"));
    };
    image.onload = () => {
      signal?.removeEventListener("abort", abort);
      try {
        assertImagePixelBudget(image.naturalWidth, image.naturalHeight);
        resolve(image);
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      signal?.removeEventListener("abort", abort);
      reject(new Error("图片解码失败，请更换图片。"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    image.src = src;
  });
}

function dimensionsFromHeader(
  bytes: Uint8Array,
  view: DataView,
): { width: number; height: number } | null {
  const ascii = (offset: number, length: number) =>
    String.fromCharCode(...bytes.slice(offset, offset + length));
  // PNG IHDR.
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG start-of-frame markers.
  if (bytes.length >= 4 && view.getUint16(0) === 0xffd8) {
    let offset = 2;
    const sof = new Set([
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
      0xcf,
    ]);
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xff || marker === 0x00) {
        offset += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      const length = view.getUint16(offset + 2);
      if (length < 2) break;
      if (sof.has(marker)) {
        return {
          height: view.getUint16(offset + 5),
          width: view.getUint16(offset + 7),
        };
      }
      offset += 2 + length;
    }
  }
  // WebP VP8X / VP8L / VP8 headers.
  if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8X") {
      const width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      const height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
      return { width, height };
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const width = 1 + bytes[21] + ((bytes[22] & 0x3f) << 8);
      const height =
        1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10);
      return { width, height };
    }
    if (
      chunk === "VP8 " &&
      bytes[23] === 0x9d &&
      bytes[24] === 0x01 &&
      bytes[25] === 0x2a
    ) {
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
  }
  return null;
}

async function assertImageFilePixelBudget(file: Blob): Promise<void> {
  const buffer = await file.slice(0, 1024 * 1024).arrayBuffer();
  const dimensions = dimensionsFromHeader(
    new Uint8Array(buffer),
    new DataView(buffer),
  );
  if (dimensions) assertImagePixelBudget(dimensions.width, dimensions.height);
}

function isAnimatedPng(file: File): Promise<boolean> {
  return file
    .slice(0, 256 * 1024)
    .arrayBuffer()
    .then((buffer) => {
      const bytes = new Uint8Array(buffer);
      const view = new DataView(buffer);
      let offset = 8;
      while (offset + 12 <= bytes.length) {
        const type = String.fromCharCode(
          bytes[offset + 4],
          bytes[offset + 5],
          bytes[offset + 6],
          bytes[offset + 7],
        );
        if (type === "acTL") return true;
        if (type === "IDAT") return false;
        const length = view.getUint32(offset, false);
        offset += 12 + length;
      }
      return false;
    })
    .catch(() => false);
}

type ImageWorkerPayload =
  | {
      kind?: "upload";
      buffer: ArrayBuffer;
      type: string;
      recompressPng: boolean;
      makeThumbnail: boolean;
    }
  | { kind: "preview"; dataUrl: string };

async function runImageWorkerTask(
  payload: ImageWorkerPayload,
  transfer?: Transferable[],
  signal?: AbortSignal,
): Promise<ImageWorkerResult | null> {
  throwIfAborted(signal);
  const worker = await acquireImageWorker();
  if (!worker) return null;
  if (signal?.aborted) {
    releaseImageWorker(worker, true);
    throwIfAborted(signal);
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const abort = () => finish(null, false);
    const finish = (result: ImageWorkerResult | null, reusable: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      releaseImageWorker(worker, reusable);
      resolve(result);
    };
    timer = window.setTimeout(() => finish(null, false), WORKER_TIMEOUT_MS);
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event) => {
      const data = event.data as ImageWorkerResult | null;
      finish(data && typeof data === "object" && data.ok ? data : null, true);
    };
    worker.onerror = () => finish(null, false);
    try {
      worker.postMessage(payload, transfer ?? []);
    } catch {
      finish(null, false);
    }
  });
}

async function processImageInWorker(
  file: File,
  recompressPng: boolean,
  makeThumbnail: boolean,
): Promise<ImageWorkerResult | null> {
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return null;
  }
  return runImageWorkerTask(
    { buffer, type: file.type, recompressPng, makeThumbnail },
    [buffer],
  );
}

async function createPreviewInWorker(
  dataUrl: string,
  signal?: AbortSignal,
): Promise<ImagePreviewResult | null> {
  const result = await runImageWorkerTask(
    { kind: "preview", dataUrl },
    undefined,
    signal,
  );
  throwIfAborted(signal);
  if (!result?.thumbnailBlob) return null;
  try {
    return {
      previewUrl: await readFileAsDataUrl(result.thumbnailBlob),
      naturalWidth: result.width,
      naturalHeight: result.height,
    };
  } catch {
    return null;
  }
}

async function createThumbnailPreview(
  dataUrl: string,
  signal?: AbortSignal,
): Promise<ImagePreviewResult> {
  try {
    throwIfAborted(signal);
    const image = await loadImage(dataUrl, signal);
    throwIfAborted(signal);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) return {};
    const scale = Math.min(
      1,
      THUMBNAIL_MAX_WIDTH / width,
      THUMBNAIL_MAX_HEIGHT / height,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { naturalWidth: width, naturalHeight: height };
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL("image/webp", 0.72);
    const previewUrl = webp.startsWith("data:image/webp")
      ? webp
      : canvas.toDataURL("image/png");
    return { previewUrl, naturalWidth: width, naturalHeight: height };
  } catch {
    return {};
  }
}

/** Creates a small preview and returns the original dimensions for inline images. */
export async function createImagePreview(
  dataUrl: string,
  signal?: AbortSignal,
): Promise<ImagePreviewResult> {
  throwIfAborted(signal);
  if (dataUrl.startsWith("data:")) {
    const preview = await createPreviewInWorker(dataUrl, signal);
    throwIfAborted(signal);
    if (preview) return preview;
  }
  const preview = await createThumbnailPreview(dataUrl, signal);
  throwIfAborted(signal);
  return preview;
}

/**
 * Reads an uploaded image without changing its resolution or visual quality.
 * PNG lossless recompression and thumbnail generation run on a small reusable
 * worker pool when OffscreenCanvas is available so large images do not block
 * the UI thread and batch uploads do not spawn a worker per file.
 */
export async function prepareImageUpload(
  file: File,
  options: { thumbnail?: boolean } = {},
): Promise<PreparedImageUpload> {
  const supported = ["image/png", "image/jpeg", "image/webp"];
  if (!supported.includes(file.type)) {
    throw new Error("仅支持 PNG、JPG、WebP 图片。");
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error("图片不能超过 15 MB。");
  }
  await assertImageFilePixelBudget(file);
  const makeThumbnail = options.thumbnail !== false;
  const animated =
    file.type === "image/png" ? await isAnimatedPng(file) : false;
  const recompressPng = file.type === "image/png" && !animated;

  const workerResult = await processImageInWorker(
    file,
    recompressPng,
    makeThumbnail,
  );
  if (workerResult?.ok) {
    const dataUrl = workerResult.pngBlob
      ? await readFileAsDataUrl(workerResult.pngBlob)
      : await readFileAsDataUrl(file);
    let naturalWidth =
      workerResult.width && workerResult.width > 0
        ? workerResult.width
        : undefined;
    let naturalHeight =
      workerResult.height && workerResult.height > 0
        ? workerResult.height
        : undefined;
    let thumbnailUrl: string | undefined;
    if (makeThumbnail) {
      if (workerResult.thumbnailBlob) {
        thumbnailUrl = await readFileAsDataUrl(workerResult.thumbnailBlob);
      } else {
        const preview = await createImagePreview(dataUrl);
        thumbnailUrl = preview.previewUrl;
        naturalWidth ??= preview.naturalWidth;
        naturalHeight ??= preview.naturalHeight;
      }
    }
    return {
      dataUrl,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(naturalWidth && naturalHeight ? { naturalWidth, naturalHeight } : {}),
    };
  }

  const original = await readFileAsDataUrl(file);
  const preview = makeThumbnail ? await createImagePreview(original) : {};
  const naturalWidth = preview.naturalWidth;
  const naturalHeight = preview.naturalHeight;
  return {
    dataUrl: original,
    ...(preview.previewUrl ? { thumbnailUrl: preview.previewUrl } : {}),
    ...(naturalWidth && naturalHeight ? { naturalWidth, naturalHeight } : {}),
  };
}

export type PreparedImageUploadResult = {
  file: File;
  upload?: PreparedImageUpload;
  error?: unknown;
};

/**
 * Prepares several local images with bounded concurrency so batch uploads are
 * faster than a serial queue while sharing the worker pool between files.
 */
export async function prepareImageUploadBatch(
  files: File[],
  options: { concurrency?: number } = {},
): Promise<PreparedImageUploadResult[]> {
  if (files.length === 0) return [];
  return runWithConcurrency(
    files,
    options.concurrency ?? MAX_IMAGE_WORKERS,
    async (file): Promise<PreparedImageUploadResult> => {
      try {
        return { file, upload: await prepareImageUpload(file) };
      } catch (error) {
        return { file, error };
      }
    },
  );
}
