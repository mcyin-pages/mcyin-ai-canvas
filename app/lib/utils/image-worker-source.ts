export const THUMBNAIL_MAX_WIDTH = 320;
export const THUMBNAIL_MAX_HEIGHT = 180;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_EDGE = 20_000;

export const IMAGE_WORKER_SOURCE = `
self.onmessage = async (event) => {
  const { kind = "upload", buffer, type, recompressPng, makeThumbnail, dataUrl } = event.data || {};
  try {
    const isPreview = kind === "preview";
    let sourceBlob;
    if (isPreview) {
      const match = /^data:([^,]*),([\s\S]*)$/.exec(dataUrl || "");
      if (!match) throw new Error("invalid-data-url");
      const metadata = match[1];
      const payload = match[2];
      const sourceType = metadata.split(";", 1)[0] || "text/plain";
      if (/(?:^|;)base64(?:;|$)/i.test(metadata)) {
        const binary = atob(payload.replace(/\s/g, ""));
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
        sourceBlob = new Blob([bytes], { type: sourceType });
      } else {
        sourceBlob = new Blob([decodeURIComponent(payload)], { type: sourceType });
      }
    } else {
      sourceBlob = new Blob([buffer], { type });
    }
    const bitmap = await createImageBitmap(sourceBlob);
    const width = bitmap.width;
    const height = bitmap.height;
    if (!width || !height || width > ${MAX_IMAGE_EDGE} || height > ${MAX_IMAGE_EDGE} || width * height > ${MAX_IMAGE_PIXELS}) {
      if (typeof bitmap.close === "function") bitmap.close();
      self.postMessage({ ok: false, reason: "pixel-budget" });
      return;
    }
    let pngBlob = null;
    if (!isPreview && recompressPng) {
      try {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, width, height);
          const blob = await canvas.convertToBlob({ type: "image/png" });
          if (blob && blob.size < buffer.byteLength) pngBlob = blob;
        }
      } catch {}
    }
    let thumbnailBlob = null;
    if (isPreview || makeThumbnail) {
      try {
        const scale = Math.min(1, ${THUMBNAIL_MAX_WIDTH} / width, ${THUMBNAIL_MAX_HEIGHT} / height);
        const thumbWidth = Math.max(1, Math.round(width * scale));
        const thumbHeight = Math.max(1, Math.round(height * scale));
        const canvas = new OffscreenCanvas(thumbWidth, thumbHeight);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, thumbWidth, thumbHeight);
          try {
            thumbnailBlob = await canvas.convertToBlob({ type: "image/webp", quality: 0.72 });
          } catch {
            thumbnailBlob = await canvas.convertToBlob({ type: "image/png" });
          }
        }
      } catch {}
    }
    if (typeof bitmap.close === "function") bitmap.close();
    self.postMessage({ ok: true, pngBlob, thumbnailBlob, width, height });
  } catch {
    self.postMessage({ ok: false });
  }
};
`;
