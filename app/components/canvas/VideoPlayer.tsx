import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { createPortal } from "react-dom";
import "@videojs/react/video/skin.css";
import { I18nProvider, LoopButton, Tooltip } from "@videojs/react";
import zhCN from "@videojs/react/i18n/locales/zh-CN";
import { LoopIcon } from "@videojs/react/icons";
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
  if (!value) return undefined;
  const match = /^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!match) return undefined;
  return `${match[1]} / ${match[2]}`;
}

/** Replace the browser/player cast control with a looping toggle. */
function LoopControl() {
  return (
    <Tooltip.Root side="top">
      <Tooltip.Trigger
        render={
          <LoopButton className="media-button mcyin-loop-button">
            <LoopIcon className="media-button-icon" />
          </LoopButton>
        }
      />
      <Tooltip.Popup className="media-popup media-popup-safe-area media-popup-transition media-popup-surface media-tooltip">
        <Tooltip.Label />
      </Tooltip.Popup>
    </Tooltip.Root>
  );
}

function LoopControlPortal({
  hostRef,
}: {
  hostRef: RefObject<HTMLDivElement | null>;
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const findTarget = () =>
      setTarget(
        host.querySelector<HTMLElement>(".video-controls-top-controls"),
      );
    findTarget();
    if (host.querySelector(".video-controls-top-controls")) return;
    const frame = window.requestAnimationFrame(findTarget);
    return () => window.cancelAnimationFrame(frame);
  }, [hostRef]);

  if (!target) return null;
  return createPortal(<LoopControl />, target);
}

function VideoFallback(): ReactNode {
  return (
    <a href="https://videojs.org/help" target="_blank" rel="noreferrer">
      视频无法播放？查看帮助
    </a>
  );
}

/**
 * Video.js 10 React player wrapper. Video.js 10 is the current official line,
 * where React apps consume the `@videojs/react` package rather than the legacy
 * `videojs()` DOM API.
 */
export function CanvasVideoPlayer({
  src,
  title,
  initialAspect,
  className,
}: CanvasVideoPlayerProps) {
  const fallbackAspect = parseAspect(initialAspect) ?? "16 / 9";
  const [aspectRatio, setAspectRatio] = useState(fallbackAspect);
  const playerHostRef = useRef<HTMLDivElement>(null);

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
    <div
      ref={playerHostRef}
      className={cx("w-full overflow-hidden rounded-xl", className)}
      data-testid="canvas-video-player"
    >
      <I18nProvider locale="zh-CN" translations={zhCN}>
        <VideoPlayer key={src}>
          <VideoSkin
            className="mcyin-video-skin w-full"
            style={{ aspectRatio }}
          >
            <Video
              src={src}
              title={title}
              playsInline
              preload="metadata"
              fallback={<VideoFallback />}
              onLoadedMetadata={handleLoadedMetadata}
            />
            <LoopControlPortal hostRef={playerHostRef} />
          </VideoSkin>
        </VideoPlayer>
      </I18nProvider>
    </div>
  );
}
