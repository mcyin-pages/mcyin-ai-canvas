import { MAX_IMAGE_FILE_BYTES } from "./constants";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  if (minutes > 0) return `${minutes} 分 ${seconds} 秒`;
  return `${seconds} 秒`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diff = Math.max(0, now - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  const date = new Date(timestamp);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Video media fields (first_frame / last_frame / images / audios) must be
 * publicly reachable http(s) URLs. Data URIs and local/private hosts are rejected.
 */
export function isPublicMediaUrl(value: string): boolean {
  const input = value.trim();
  if (!/^https?:\/\//i.test(input)) return false;
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "0.0.0.0" || host === "::1") return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return Boolean(url.protocol === "http:" || url.protocol === "https:");
  } catch {
    return false;
  }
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

export function downloadUrl(url: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.rel = "noopener";
  anchor.download = filename;
  if (isDataUrl(url)) {
    anchor.href = url;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return;
  }
  // Cross-origin media often needs a blob download; fall back to a new tab when CORS blocks it.
  fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error("download failed");
      return res.blob();
    })
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      anchor.href = objectUrl;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    })
    .catch(() => {
      anchor.href = url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败，请重试。"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("图片解码失败，请更换图片。"));
    image.src = src;
  });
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

/**
 * Reads an uploaded image without changing its resolution or visual quality.
 * PNG files are recompressed losslessly when doing so produces a smaller file;
 * JPEG / WebP already are compressed formats without a browser-native lossless
 * transcoder, so their original bytes are preserved exactly.
 */
export async function fileToLosslessDataUrl(file: File): Promise<string> {
  const supported = ["image/png", "image/jpeg", "image/webp"];
  if (!supported.includes(file.type)) {
    throw new Error("仅支持 PNG、JPG、WebP 图片。");
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error("图片不能超过 15 MB。");
  }
  const original = await readFileAsDataUrl(file);
  if (file.type !== "image/png") return original;
  // Canvas would drop APNG animation frames; leave animated PNGs untouched.
  if (await isAnimatedPng(file)) return original;

  try {
    const image = await loadImage(original);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) return original;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.drawImage(image, 0, 0, width, height);
    const recompressed = canvas.toDataURL("image/png");
    if (!recompressed.startsWith("data:image/png") || recompressed.length >= original.length) {
      return original;
    }
    return recompressed;
  } catch {
    return original;
  }
}

export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.style.display = "none";
    input.setAttribute("data-testid", "image-upload-input");
    document.body.appendChild(input);
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => finish(null));
    input.click();
  });
}

export function fileStem(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fa5-]+/g, "-").slice(0, 48) || "mcyin";
}

export function truncate(value: string, max = 80): string {
  const text = value.trim().replace(/\s+/g, " ");
  return text.length > max ? `${text.slice(0, max)}…` : text;
}