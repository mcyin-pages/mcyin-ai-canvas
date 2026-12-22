import type { MentionCandidate } from "../../../../lib/mentions";
import type { VideoMode } from "../../../../lib/constants";
import { VIDEO_MODES, VIDEO_MODE_LABELS } from "../../../../lib/constants";
import { cx } from "../../../../lib/utils";
import { PromptTextarea } from "../../PromptTextarea";

const PROMPT_PLACEHOLDERS: Record<VideoMode, string> = {
  text: "描述画面主体、动作、镜头运动与氛围；填写参考图或参考音频后会自动按参考生成提交，可用 <Picture 1> 指代参考图片、<Audio 1> 指代参考音频…",
  keyframe:
    "描述从首帧到尾帧的动作、变化与运镜，例如：镜头从首帧构图缓慢推近，雨滴落下…（留空时使用连线文本）",
};

export function VideoPromptSection({
  id,
  mode,
  prompt,
  onModeChange,
  onPromptChange,
  urlMentionCandidates,
}: {
  id: string;
  mode: VideoMode;
  prompt: string;
  onModeChange: (mode: VideoMode) => void;
  onPromptChange: (value: string) => void;
  urlMentionCandidates: MentionCandidate[];
}) {
  return (
    <>
      {/* Mode segmented control */}
      <div
        className="grid grid-cols-2 gap-1 rounded-xl border border-ink-700/80 bg-ink-900/70 p-1"
        role="tablist"
        aria-label="视频生成模式"
      >
        {VIDEO_MODES.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={mode === option}
            data-testid={`video-mode-${id}-${option}`}
            onClick={() => {
              if (option !== mode) onModeChange(option);
            }}
            className={cx(
              "focus-ring h-7 rounded-lg text-[11.5px] font-medium transition",
              mode === option
                ? "bg-gradient-to-b from-brand-300 to-brand-400 text-ink-950 shadow-sm"
                : "text-sand-400 hover:bg-white/[0.05] hover:text-sand-100",
            )}
          >
            {VIDEO_MODE_LABELS[option]}
          </button>
        ))}
      </div>

      <PromptTextarea
        nodeId={id}
        value={prompt}
        onChange={onPromptChange}
        placeholder={
          mode === "keyframe"
            ? `${PROMPT_PLACEHOLDERS[mode]}（首尾帧模式仅支持 @ 便签 / 文本）`
            : `${PROMPT_PLACEHOLDERS[mode]}（输入 @ 可引用参考素材或上游节点）`
        }
        ariaLabel="视频提示词"
        testId={`video-prompt-${id}`}
        rows={3}
        allowMediaMentions={mode !== "keyframe"}
        allowedKinds={["note", "text"]}
        extraCandidates={urlMentionCandidates}
      />
    </>
  );
}
