import { downloadRemoteBlob } from "./remote-download";
import {
  blobToDataUrl,
  getBlobForAssetObjectUrl,
} from "../storage/asset-media";

const PRODUCTION_MEDIA_ORIGIN = "https://ai-canvas.mcyin.com";
const SAMPLE_MEDIA_ROOT_PATH = "/assets/samples/sample.";

function getSampleMediaPrefix(): string {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
  return `${base}${SAMPLE_MEDIA_ROOT_PATH.slice(1)}`;
}

/** Bundled sample path relative to the site root, or null for other media URLs. */
function getSampleMediaRootPath(input: string): string | null {
  const prefix = getSampleMediaPrefix();
  if (!input.startsWith(prefix)) return null;
  const suffix = input.slice(prefix.length);
  if (!/^[^/?#]+(?:[?#].*)?$/.test(suffix)) return null;
  return `${SAMPLE_MEDIA_ROOT_PATH}${suffix}`;
}

function isPublicHttpUrl(input: string): boolean {
  if (!/^https?:\/\//i.test(input)) return false;
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]"
    )
      return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host))
      return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return Boolean(url.protocol === "http:" || url.protocol === "https:");
  } catch {
    return false;
  }
}

/**
 * Sample media is stored as a site-relative path so local previews load the
 * bundled asset. Before a media URL is submitted to a generation API it must
 * be absolute: use the current public origin, falling back to the production
 * site when previewing on localhost or another non-public host.
 */
export function resolveMediaSubmissionUrl(value: string): string {
  const input = value.trim();
  const samplePath = input ? getSampleMediaRootPath(input) : null;
  if (!samplePath) return input;
  if (
    typeof window !== "undefined" &&
    window.location?.origin &&
    isPublicHttpUrl(window.location.origin)
  ) {
    return `${window.location.origin}${input}`;
  }
  // Local or private previews are not reachable by the generation API. The
  // production site serves bundled samples from its root, so strip any preview
  // subpath prefix before building the public fallback URL.
  return `${PRODUCTION_MEDIA_ORIGIN}${samplePath}`;
}

/** Resolves sample URLs and converts local Blob object URLs to inline base64 for API submission. */
export async function resolveMediaSubmissionUrlAsync(
  value: string,
): Promise<string> {
  const input = resolveMediaSubmissionUrl(value);
  if (!input.startsWith("blob:")) return input;
  const blob = getBlobForAssetObjectUrl(input);
  if (!blob) {
    throw new Error(
      "本地图片数据已失效，无法提交给生成接口；请重新上传或从素材库重新添加。",
    );
  }
  return blobToDataUrl(blob);
}

export async function resolveMediaSubmissionUrls(
  values: string[] | undefined,
): Promise<string[]> {
  const unique = new Map<string, string>();
  for (const raw of values ?? []) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = resolveMediaSubmissionUrl(trimmed);
    if (!unique.has(key)) unique.set(key, trimmed);
  }
  const resolved = await Promise.all(
    [...unique.values()].map((value) => resolveMediaSubmissionUrlAsync(value)),
  );
  return resolved.filter(Boolean);
}

/**
 * Video media fields (first_frame / last_frame / images / audios) must be
 * publicly reachable http(s) URLs. Data URIs and local/private hosts are rejected.
 */
export function isPublicMediaUrl(value: string): boolean {
  return isPublicHttpUrl(resolveMediaSubmissionUrl(value));
}

export function isDataUrl(value: string): boolean {
  return /^data:/i.test(value.trim());
}

export function parseUrlLines(text: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of text.split(/[\n,]+/)) {
    const value = raw.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function downloadUrl(
  url: string,
  filename: string,
  options: {
    signal?: AbortSignal;
    onProgress?: (received: number, total?: number) => void;
    maxBytes?: number;
  } = {},
): Promise<"downloaded" | "opened"> {
  const anchor = document.createElement("a");
  anchor.rel = "noopener";
  anchor.download = filename;
  if (isDataUrl(url) || url.startsWith("blob:")) {
    anchor.href = url;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return "downloaded";
  }
  try {
    const blob = await downloadRemoteBlob(url, {
      signal: options.signal,
      timeoutMs: 180_000,
      maxBytes: options.maxBytes ?? 500 * 1024 * 1024,
      onProgress: options.onProgress,
    });
    const objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    return "downloaded";
  } catch (error) {
    if (options.signal?.aborted) throw error;
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return "opened";
  }
}
