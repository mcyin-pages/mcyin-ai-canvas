import { useEffect, useState, type SyntheticEvent } from "react";
import "@videojs/react/video/skin.css";
import { Video, VideoPlayer, VideoSkin } from "@videojs/react/video";
import { cx } from "../../lib/utils";

interface CanvasVideoPlayerProps {
  src: string;
  title?: string;
  /** Expected aspect ratio before metadata is loaded, e.g. "16 / 9". */
  initialAspect?: string;
  className?: string;
}

function parseAspect(value?: string): string | undefined {
  if (!value || !/^\d+(\.\d+)?\s*:\s*\d+(\.\d+)?$/.test(value)) return undefined;
  return value.replace(":", " / ");
}

/**
 * Video.js 10 React player wrapper. Video.js 10 is the current official line,
 * where React apps consume the `@videojs/react` package rather than the legacy
 * `videojs()` DOM API.
 */
export function CanvasVideoPlayer({ src, title, initialAspect, className }: CanvasVideoPlayerProps) {
  const fallbackAspect = parseAspect(initialAspect) ?? "16 / 9";
  const [aspectRatio, setAspectRatio] = useState(fallbackAspect);

  useEffect(() => {
    setAspectRatio(fallbackAspect);
  }, [src, fallbackAspect]);

  function handleLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setAspectRatio(`${video.videoWidth} / ${video.videoHeight}`);
    }
  }

  return (
    <div className={cx("w-full overflow-hidden rounded-xl", className)} data-testid="canvas-video-player">
      <VideoPlayer key={src}>
        <VideoSkin className="mcyin-video-skin w-full" style={{ aspectRatio }}>
          <Video
            src={src}
            title={title}
            playsInline
            preload="metadata"
            onLoadedMetadata={handleLoadedMetadata}
          />
        </VideoSkin>
      </VideoPlayer>
    </div>
  );
}