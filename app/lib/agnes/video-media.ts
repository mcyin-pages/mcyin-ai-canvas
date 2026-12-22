import {
  MAX_VIDEO_REF_AUDIOS,
  MAX_VIDEO_REF_IMAGES,
  type VideoModeKey,
} from "../constants";
import { isPublicMediaUrl, resolveMediaSubmissionUrl } from "../utils";
import { AgnesApiError } from "./errors";
export interface VideoMediaInput {
  mode: VideoModeKey;
  firstFrame?: string;
  lastFrame?: string;
  refImages?: string[];
  refAudios?: string[];
  /** Image URLs discovered from incoming canvas edges, in connection order. */
  connectedImages?: string[];
}

export interface ResolvedVideoMedia {
  firstFrame?: string;
  lastFrame?: string;
  images: string[];
  audios: string[];
  ignoredNonPublicImages: number;
  usedConnectedImages: number;
}

export function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    output.push(trimmed);
  }
  return output;
}

function assertPublicUrl(value: string, label: string): string {
  const url = resolveMediaSubmissionUrl(value);
  if (!url) return "";
  if (!isPublicMediaUrl(url)) {
    throw new AgnesApiError(
      `${label}必须是可公网访问的 http(s) 地址（不支持本地图片、Data URI 或 localhost）。`,
      { code: "validation", param: label },
    );
  }
  return url;
}

/**
 * Resolves media for each video mode.
 *
 * Keyframe mode (important): Agnes rejects `aspect_ratio` in keyframe mode with
 * HTTP 400 — "输出宽高比跟随输入图片". The output ratio is inherited from the
 * first/last frame, so callers must not send aspect_ratio at all.
 */
export function resolveVideoMedia(input: VideoMediaInput): ResolvedVideoMedia {
  const connected = uniqueStrings(
    (input.connectedImages ?? []).map(resolveMediaSubmissionUrl),
  );
  const connectedPublic = connected.filter(isPublicMediaUrl);
  const ignoredNonPublicImages = connected.length - connectedPublic.length;

  if (input.mode === "text") {
    return {
      images: [],
      audios: [],
      ignoredNonPublicImages: 0,
      usedConnectedImages: 0,
    };
  }

  if (input.mode === "keyframe") {
    const explicitFirst = assertPublicUrl(input.firstFrame ?? "", "首帧图片");
    const explicitLast = assertPublicUrl(input.lastFrame ?? "", "尾帧图片");
    if (explicitFirst && explicitLast && explicitFirst === explicitLast) {
      throw new AgnesApiError("首帧和尾帧不能使用同一张图片。", {
        code: "validation",
        param: "last_frame",
      });
    }
    let firstFrame = explicitFirst;
    let lastFrame = explicitLast;

    if (!firstFrame && !lastFrame) {
      firstFrame = connectedPublic[0] ?? "";
      lastFrame = connectedPublic.find((url) => url !== firstFrame) ?? "";
    } else if (firstFrame && !lastFrame) {
      lastFrame = connectedPublic.find((url) => url !== firstFrame) ?? "";
    } else if (!firstFrame && lastFrame) {
      firstFrame = connectedPublic.find((url) => url !== lastFrame) ?? "";
    }

    const used = new Set([firstFrame, lastFrame].filter(Boolean));
    const usedConnectedImages = connectedPublic.filter((url) =>
      used.has(url),
    ).length;
    return {
      firstFrame: firstFrame || undefined,
      lastFrame: lastFrame || undefined,
      images: [],
      audios: [],
      ignoredNonPublicImages,
      usedConnectedImages,
    };
  }

  // Reference mode: Flash supports up to 5 images and 3 audios, no videos.
  // Connected upstream images come first; manually entered URL images follow them.
  const explicitImages = uniqueStrings(input.refImages ?? []).map((url) =>
    assertPublicUrl(url, "参考图片"),
  );
  const images = uniqueStrings([...connectedPublic, ...explicitImages]);
  if (images.length > MAX_VIDEO_REF_IMAGES) {
    throw new AgnesApiError(
      `参考图片最多 ${MAX_VIDEO_REF_IMAGES} 张（Agnes Video 2.5 Flash 限制）。`,
      {
        code: "validation",
        param: "images",
      },
    );
  }

  const explicitAudios = uniqueStrings(input.refAudios ?? []).map((url) =>
    assertPublicUrl(url, "参考音频"),
  );
  if (explicitAudios.length > MAX_VIDEO_REF_AUDIOS) {
    throw new AgnesApiError(
      `参考音频最多 ${MAX_VIDEO_REF_AUDIOS} 段（Agnes Video 2.5 Flash 限制）。`,
      {
        code: "validation",
        param: "audios",
      },
    );
  }
  if (images.length === 0 && explicitAudios.length === 0) {
    throw new AgnesApiError(
      "参考生成模式至少需要 1 张公开图片或 1 段公开音频。",
      {
        code: "validation",
      },
    );
  }

  const usedConnectedImages = connectedPublic.filter((url) =>
    images.includes(url),
  ).length;
  return {
    firstFrame: undefined,
    lastFrame: undefined,
    images,
    audios: explicitAudios,
    ignoredNonPublicImages,
    usedConnectedImages,
  };
}
