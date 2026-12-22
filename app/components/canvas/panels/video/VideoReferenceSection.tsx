import { Image as ImageIcon, Info, Music } from "lucide-react";
import type { VideoNodeData } from "../../../../lib/types";
import {
  MAX_VIDEO_REF_AUDIOS,
  MAX_VIDEO_REF_IMAGES,
  VIDEO_OUTPUT_SIZES,
  VIDEO_RATIOS,
  VIDEO_SECONDS,
  type VideoSeconds,
} from "../../../../lib/constants";
import { truncate } from "../../../../lib/utils";
import { DurationSlider, RatioPicker } from "../ChoiceControls";
import { CountBadge } from "../../nodes/NodeShell";
import type {
  ReferenceImageEntry,
  ReferencePreview,
  VideoPanelUpdater,
} from "./video-panel-types";

export function VideoReferenceSection({
  id,
  data,
  referencePreview,
  referenceImageEntries,
  explicitAudioUrls,
  localConnectedCount,
  autoReferenceMode,
  onUpdate,
}: {
  id: string;
  data: VideoNodeData;
  referencePreview: ReferencePreview;
  referenceImageEntries: ReferenceImageEntry[];
  explicitAudioUrls: string[];
  localConnectedCount: number;
  autoReferenceMode: boolean;
  onUpdate: VideoPanelUpdater;
}) {
  return (
    <div className="space-y-2.5">
      <RatioPicker
        value={data.aspectRatio}
        options={VIDEO_RATIOS}
        onChange={(aspectRatio) => onUpdate({ aspectRatio })}
        ariaLabel="视频画幅比例"
        testId={`video-ratio-${id}`}
      />
      <DurationSlider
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
      <div className="flex items-center justify-between text-[10px] text-sand-500">
        <span>720P · {data.seconds} 秒</span>
        <span className="font-mono">
          {VIDEO_OUTPUT_SIZES[data.aspectRatio]} px
        </span>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-brand-100">
        <Info size={13} className="mt-0.5 shrink-0 text-brand-300" />
        <span>
          <strong className="font-semibold text-brand-200">自动模式</strong>：
          {autoReferenceMode
            ? "已检测到参考图片或参考音频，将按「参考生成」提交。"
            : "未检测到参考素材，将按「文生视频」提交；填写或连接参考素材后会自动切换为参考生成。"}
        </span>
      </div>

      <div className="space-y-2 rounded-xl border border-ink-700/75 bg-ink-900/40 p-2.5">
        <div className="text-[10.5px] font-medium text-sand-400">
          参考素材（可选，提供后自动按参考生成提交）
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <CountBadge>
            <ImageIcon size={10} />
            参考图片 {referencePreview.images.length}/{MAX_VIDEO_REF_IMAGES}
          </CountBadge>
          <CountBadge>
            参考音频 {referencePreview.audios.length}/{MAX_VIDEO_REF_AUDIOS}
          </CountBadge>
        </div>

        {referenceImageEntries.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-sand-400">
              <span>参考图片（上游节点在前，URL 图片在后）</span>
              <span className="text-[9.5px] font-normal text-sand-500">
                按提交顺序
              </span>
            </div>
            <div
              className="max-h-[190px] space-y-1 overflow-y-auto pr-0.5"
              data-testid={`video-ref-image-previews-${id}`}
            >
              {referenceImageEntries.map((entry, index) => {
                const isUrl = entry.origin === "url";
                const isLocal = !isUrl && entry.pictureNumber === 0;
                const testId =
                  isUrl && entry.urlIndex !== undefined
                    ? `video-ref-image-preview-${id}-${entry.urlIndex}`
                    : `video-ref-connected-image-${id}-${index}`;
                return (
                  <div
                    key={entry.key}
                    data-testid={testId}
                    className="flex items-center gap-2 rounded-lg border border-ink-700/80 bg-ink-900/60 px-2 py-1.5"
                  >
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
                      <img
                        src={entry.previewUrl ?? entry.url}
                        alt={`参考图片 ${index + 1}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-sand-200">
                        <span className="shrink-0">
                          {isLocal
                            ? "本地图片 · 不可用于视频"
                            : `<Picture ${entry.pictureNumber}>`}
                        </span>
                        {!isLocal && (
                          <span className="shrink-0 rounded border border-ink-600 bg-ink-900/70 px-1 py-px text-[9px] font-normal text-sand-400">
                            {isUrl ? "URL" : "上游连线"}
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[9px] text-sand-500">
                        {isLocal
                          ? "视频接口只接受公网 http(s) 图片"
                          : truncate(entry.url.replace(/^https?:\/\//, ""), 42)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-sand-400">
            额外参考图片 URL（每行一个，可选）
          </span>
          <textarea
            value={data.refImageUrlInput}
            onChange={(event) =>
              onUpdate({ refImageUrlInput: event.target.value })
            }
            placeholder="https://example.com/character.png"
            aria-label="额外参考图片 URL"
            data-testid={`video-ref-images-${id}`}
            rows={2}
            className="node-textarea min-h-[52px] font-mono text-[10.5px]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-sand-400">
            参考音频 URL（每行一个，最多 3 段，可选）
          </span>
          <textarea
            value={data.refAudioUrlsInput}
            onChange={(event) =>
              onUpdate({ refAudioUrlsInput: event.target.value })
            }
            placeholder="https://example.com/ambient.mp3"
            aria-label="参考音频 URL"
            data-testid={`video-ref-audios-${id}`}
            rows={2}
            className="node-textarea min-h-[52px] font-mono text-[10.5px]"
          />
        </label>
        {explicitAudioUrls.length > 0 && (
          <div
            className="space-y-1.5"
            data-testid={`video-ref-audio-previews-${id}`}
          >
            <div className="text-[10.5px] font-medium text-sand-400">
              参考音频 URL 预览
            </div>
            <div className="space-y-1">
              {explicitAudioUrls.map((url, index) => {
                const audioNumber = referencePreview.audios.indexOf(url) + 1;
                return (
                  <div
                    key={`${url}-${index}`}
                    data-testid={`video-ref-audio-preview-${id}-${index}`}
                    className="rounded-lg border border-ink-700/80 bg-ink-900/60 px-2 py-1.5"
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-sand-200">
                      <Music size={11} className="shrink-0 text-sand-400" />
                      <span className="shrink-0">
                        {audioNumber > 0
                          ? `<Audio ${audioNumber}>`
                          : `参考音频 ${index + 1}`}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[9px] font-normal text-sand-500">
                        {truncate(url.replace(/^https?:\/\//, ""), 36)}
                      </span>
                    </div>
                    <audio
                      controls
                      preload="metadata"
                      src={url}
                      className="h-8 w-full"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {referencePreview.error && (
          <p className="text-[10.5px] leading-relaxed text-sand-500">
            {referencePreview.error}
          </p>
        )}
        {localConnectedCount > 0 && (
          <p className="text-[10.5px] leading-relaxed text-ember-400/90">
            有 {localConnectedCount} 张连线图片是本地 Data
            URI，无法提交给视频接口；请使用已生成的公网图片，或填写公开图片
            URL。
          </p>
        )}
      </div>
    </div>
  );
}
