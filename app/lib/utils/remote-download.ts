export type RemoteDownloadOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes: number;
  onProgress?: (receivedBytes: number, totalBytes?: number) => void;
  confirmBytes?: (declaredBytes: number) => boolean | Promise<boolean>;
};

/** Streams remote bytes with timeout, cancellation, progress and a hard memory budget. */
export async function downloadRemoteBlob(
  url: string,
  options: RemoteDownloadOptions,
): Promise<Blob> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("仅允许下载 HTTP(S) 媒体地址。");
  }
  const controller = new AbortController();
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? 120_000);
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetch(parsed.href, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok)
      throw new Error(`媒体下载失败（HTTP ${response.status}）。`);
    const lengthText = response.headers.get("content-length");
    const declaredBytes = lengthText ? Number(lengthText) : undefined;
    if (
      declaredBytes !== undefined &&
      Number.isFinite(declaredBytes) &&
      declaredBytes > options.maxBytes
    ) {
      throw new Error(
        `媒体超过 ${Math.floor(options.maxBytes / 1024 / 1024)} MB 上限，已停止下载。`,
      );
    }
    if (
      declaredBytes !== undefined &&
      Number.isFinite(declaredBytes) &&
      options.confirmBytes
    ) {
      if (!(await options.confirmBytes(declaredBytes))) {
        throw new Error("已跳过大文件下载；远端媒体结果仍保留。");
      }
    }
    if (!response.body) {
      const blob = await response.blob();
      if (blob.size > options.maxBytes)
        throw new Error("媒体超过下载大小上限。");
      options.onProgress?.(blob.size, blob.size);
      return blob;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          if (received > options.maxBytes) {
            await reader.cancel();
            throw new Error(
              `媒体超过 ${Math.floor(options.maxBytes / 1024 / 1024)} MB 上限，已停止下载。`,
            );
          }
          chunks.push(value);
          options.onProgress?.(received, declaredBytes);
        }
      }
    } finally {
      reader.releaseLock();
    }
    const type =
      response.headers.get("content-type") ?? "application/octet-stream";
    return new Blob(chunks as BlobPart[], { type });
  } catch (error) {
    if (options.signal?.aborted)
      throw new DOMException("已取消媒体下载。", "AbortError");
    if (timedOut) throw new Error("媒体下载超时，请稍后重试。");
    throw error;
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}
