import { lazy, Suspense, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import type { LightboxPayload } from "../../../lib/types";
import { downloadUrl } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { Modal } from "../../ui/Modal";
import { Button } from "../../ui/Button";
const CanvasVideoPlayer = lazy(() =>
  import("../VideoPlayer").then((module) => ({
    default: module.CanvasVideoPlayer,
  })),
);

interface LightboxProps {
  payload: LightboxPayload | null;
  onClose: () => void;
}

export function Lightbox({ payload, onClose }: LightboxProps) {
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const { toast } = useToast();
  if (!payload) return null;
  const isVideo = payload.type === "video";
  const filename = isVideo ? "mcyin-video.mp4" : "mcyin-image.png";
  const handleDownload = async () => {
    setDownloadProgress(0);
    try {
      const result = await downloadUrl(payload.url, filename, {
        onProgress: (received, total) => {
          if (total)
            setDownloadProgress(
              Math.min(99, Math.round((received / total) * 100)),
            );
        },
      });
      toast(
        result === "downloaded"
          ? "媒体下载已完成。"
          : "浏览器无法直接下载该远端媒体，已改为打开原始地址；这不代表文件已保存到本地。",
        result === "downloaded" ? "success" : "info",
      );
    } catch {
      toast("下载已取消。", "info");
    } finally {
      setDownloadProgress(null);
    }
  };

  return (
    <Modal
      open={Boolean(payload)}
      onClose={onClose}
      size="xl"
      title={payload.title || (isVideo ? "视频预览" : "图片预览")}
      subtitle={isVideo ? "Video.js 播放器 · 支持全屏与下载" : "原始比例预览"}
      testId="lightbox"
      footer={
        <>
          <a
            href={payload.url}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-sand-300 transition hover:bg-ink-750 hover:text-cream"
          >
            <ExternalLink size={15} />
            在新标签页打开
          </a>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Download size={15} />}
            loading={downloadProgress !== null}
            onClick={() => void handleDownload()}
          >
            {downloadProgress === null
              ? `下载${isVideo ? "视频" : "图片"}`
              : `下载中 ${downloadProgress}%`}
          </Button>
        </>
      }
    >
      <div className="flex max-h-[72vh] min-h-[220px] items-center justify-center overflow-hidden rounded-xl border border-ink-700 bg-black/50 p-2">
        {isVideo ? (
          <div className="w-full max-w-3xl">
            <Suspense
              fallback={
                <div
                  role="status"
                  className="flex aspect-video items-center justify-center text-sm text-sand-400"
                >
                  正在加载播放器…
                </div>
              }
            >
              <CanvasVideoPlayer
                src={payload.url}
                title={payload.title}
                initialAspect="16 / 9"
              />
            </Suspense>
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
