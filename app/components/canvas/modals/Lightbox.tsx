import { Download, ExternalLink } from "lucide-react";
import type { LightboxPayload } from "../../../lib/types";
import { downloadUrl } from "../../../lib/utils";
import { Modal } from "../../ui/Modal";
import { Button } from "../../ui/Button";
import { CanvasVideoPlayer } from "../VideoPlayer";

interface LightboxProps {
  payload: LightboxPayload | null;
  onClose: () => void;
}

export function Lightbox({ payload, onClose }: LightboxProps) {
  if (!payload) return null;
  const isVideo = payload.type === "video";
  const filename = isVideo ? "mcyin-video.mp4" : "mcyin-image.png";

  return (
    <Modal
      open={Boolean(payload)}
      onClose={onClose}
      size="xl"
      title={payload.title || (isVideo ? "视频预览" : "图片预览")}
      subtitle={isVideo ? "Video.js 播放器 · 支持全屏与下载" : "原始比例预览"}
      panelClassName="!bg-[#100d0e]"
      testId="lightbox"
      footer={
        <>
          <a
            href={payload.url}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-sand-300 transition hover:bg-white/[0.05] hover:text-cream"
          >
            <ExternalLink size={15} />
            在新标签页打开
          </a>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Download size={15} />}
            onClick={() => downloadUrl(payload.url, filename)}
          >
            下载{isVideo ? "视频" : "图片"}
          </Button>
        </>
      }
    >
      <div className="flex max-h-[72vh] min-h-[220px] items-center justify-center overflow-hidden rounded-xl border border-ink-700 bg-black/50 p-2">
        {isVideo ? (
          <div className="w-full max-w-3xl">
            <CanvasVideoPlayer src={payload.url} title={payload.title} initialAspect="16 / 9" />
          </div>
        ) : (
          <img
            src={payload.url}
            alt={payload.title || "图片预览"}
            className="max-h-[68vh] w-auto max-w-full rounded-lg object-contain"
            data-testid="lightbox-image"
          />
        )}
      </div>
    </Modal>
  );
}