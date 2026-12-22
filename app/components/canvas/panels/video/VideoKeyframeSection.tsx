import { Info } from "lucide-react";
import type { VideoNodeData } from "../../../../lib/types";
import { VIDEO_SECONDS, type VideoSeconds } from "../../../../lib/constants";
import { cx, truncate } from "../../../../lib/utils";
import { DurationSlider } from "../ChoiceControls";
import { CountBadge, NodeError } from "../../nodes/NodeShell";
import type {
  ConnectedImage,
  KeyframePreview,
  VideoPanelUpdater,
} from "./video-panel-types";

export function VideoKeyframeSection({
  id,
  data,
  connectedImages,
  keyframePreview,
  localConnectedCount,
  onUpdate,
}: {
  id: string;
  data: VideoNodeData;
  connectedImages: ConnectedImage[];
  keyframePreview: KeyframePreview;
  localConnectedCount: number;
  onUpdate: VideoPanelUpdater;
}) {
  return (
    <div className="space-y-2">
      <div
        data-testid={`keyframe-ratio-note-${id}`}
        className="flex items-start gap-2 rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-brand-100"
      >
        <Info size={13} className="mt-0.5 shrink-0 text-brand-300" />
        <span>
          <strong className="font-semibold text-brand-200">
            画幅跟随输入图片
          </strong>
          ：首尾帧模式不传{" "}
          <code className="font-mono text-[10px] text-brand-200">
            aspect_ratio
          </code>
          （接口会返回 400），无需选择比例。
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2">
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-sand-400">
            <span>首帧图片 URL</span>
            {data.firstFrame && (
              <button
                type="button"
                onClick={() => onUpdate({ firstFrame: "" })}
                className="focus-ring text-[10px] text-sand-500 underline-offset-2 hover:text-brand-200 hover:underline"
              >
                清除
              </button>
            )}
          </span>
          <input
            value={data.firstFrame}
            onChange={(event) => onUpdate({ firstFrame: event.target.value })}
            placeholder="留空：自动取连线第 1 张公开图片"
            aria-label="首帧图片 URL"
            data-testid={`video-first-frame-${id}`}
            className="node-input font-mono text-[10.5px]"
          />
          {data.firstFrame && (
            <div className="mt-1 overflow-hidden rounded-lg border border-ink-700/80 bg-[#090708]">
              <img
                src={data.firstFrame}
                alt="首帧图片预览"
                data-testid={`video-first-frame-preview-${id}`}
                className="h-24 w-full object-contain"
              />
            </div>
          )}
        </label>
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-sand-400">
            <span>尾帧图片 URL（可选）</span>
            {data.lastFrame && (
              <button
                type="button"
                onClick={() => onUpdate({ lastFrame: "" })}
                className="focus-ring text-[10px] text-sand-500 underline-offset-2 hover:text-brand-200 hover:underline"
              >
                清除
              </button>
            )}
          </span>
          <input
            value={data.lastFrame}
            onChange={(event) => onUpdate({ lastFrame: event.target.value })}
            placeholder="留空：自动取连线中另一张公开图片"
            aria-label="尾帧图片 URL"
            data-testid={`video-last-frame-${id}`}
            className="node-input font-mono text-[10.5px]"
          />
          {data.lastFrame && (
            <div className="mt-1 overflow-hidden rounded-lg border border-ink-700/80 bg-[#090708]">
              <img
                src={data.lastFrame}
                alt="尾帧图片预览"
                data-testid={`video-last-frame-preview-${id}`}
                className="h-24 w-full object-contain"
              />
            </div>
          )}
        </label>
      </div>

      {connectedImages.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-medium text-sand-400">
            连线图片（点击设为指定帧）
          </div>
          <div className="max-h-[118px] space-y-1 overflow-y-auto pr-0.5">
            {connectedImages.map((item, index) => {
              const isFirst = data.firstFrame === item.url;
              const isLast = data.lastFrame === item.url;
              return (
                <div
                  key={`${item.nodeId}-${index}`}
                  className="flex items-center gap-2 rounded-lg border border-ink-700/80 bg-ink-900/55 px-2 py-1.5"
                >
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
                    <img
                      src={item.previewUrl ?? item.url}
                      alt={`连线图片 ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10.5px] font-medium text-sand-200">
                      连线图片 {index + 1}
                      {!item.isPublic && (
                        <span className="ml-1 text-ember-400">
                          · 本地图不可用
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[9px] text-sand-500">
                      {item.isPublic
                        ? truncate(item.url.replace(/^https?:\/\//, ""), 36)
                        : "需要公网 URL"}
                    </div>
                  </div>
                  {item.isPublic && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        data-testid={`video-kf-first-${id}-${index}`}
                        aria-label={`将连线图片 ${index + 1} 设为首帧`}
                        onClick={() => onUpdate({ firstFrame: item.url })}
                        className={cx(
                          "focus-ring h-6 rounded-md border px-1.5 text-[10px] font-medium transition",
                          isFirst
                            ? "border-brand-300/60 bg-brand-300/15 text-brand-200"
                            : "border-ink-600 bg-ink-850 text-sand-400 hover:text-sand-100",
                        )}
                      >
                        首帧
                      </button>
                      <button
                        type="button"
                        data-testid={`video-kf-last-${id}-${index}`}
                        aria-label={`将连线图片 ${index + 1} 设为尾帧`}
                        onClick={() => onUpdate({ lastFrame: item.url })}
                        className={cx(
                          "focus-ring h-6 rounded-md border px-1.5 text-[10px] font-medium transition",
                          isLast
                            ? "border-brand-300/60 bg-brand-300/15 text-brand-200"
                            : "border-ink-600 bg-ink-850 text-sand-400 hover:text-sand-100",
                        )}
                      >
                        尾帧
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {keyframePreview.error ? (
        <NodeError message={keyframePreview.error} />
      ) : keyframePreview.media &&
        (keyframePreview.media.firstFrame ||
          keyframePreview.media.lastFrame) ? (
        <div
          className="flex flex-wrap items-center gap-1.5"
          data-testid={`keyframe-resolution-${id}`}
        >
          <CountBadge>
            首帧：{data.firstFrame ? "手动 URL" : "连线图片"}
          </CountBadge>
          <CountBadge>
            尾帧：
            {keyframePreview.media.lastFrame
              ? data.lastFrame
                ? "手动 URL"
                : "连线图片"
              : "未设置（单帧）"}
          </CountBadge>
          {localConnectedCount > 0 && (
            <span className="text-[10px] text-sand-500">
              已忽略 {localConnectedCount} 张非公网图片
            </span>
          )}
        </div>
      ) : (
        <p className="text-[10.5px] leading-relaxed text-sand-500">
          尚未提供首帧 /
          尾帧。请连接已生成的图片节点（自动取用），或粘贴公网图片地址。
        </p>
      )}
      {connectedImages.length > 2 && (
        <p className="text-[10.5px] leading-relaxed text-sand-500">
          首尾帧模式仅取连线中的前 2 张公网图片，其余图片会被忽略。
        </p>
      )}

      <DurationSlider
        label="时长"
        headerRight={
          <span className="rounded-md border border-ink-600/80 bg-ink-900/60 px-2 py-1 text-[10px] font-medium text-sand-400">
            720P · 画幅跟随图片
          </span>
        }
        value={Number(data.seconds)}
        min={Number(VIDEO_SECONDS[0])}
        max={Number(VIDEO_SECONDS[VIDEO_SECONDS.length - 1])}
        tickValues={[4, 6, 8, 10, 12]}
        onChange={(seconds) =>
          onUpdate({ seconds: String(seconds) as VideoSeconds })
        }
        ariaLabel="视频时长"
        testId={`video-seconds-${id}`}
        valueTestId={`video-seconds-value-${id}`}
      />
    </div>
  );
}
