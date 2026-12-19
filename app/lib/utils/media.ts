import { MAX_IMAGE_FILE_BYTES } from "../constants";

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