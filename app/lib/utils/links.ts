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