import { Brain, LoaderCircle, Sparkles, Square } from "lucide-react";
import { useMemo } from "react";
import type { TextNodeData } from "../../../lib/types";
import { MAX_TEXT_OUTPUT_TOKENS, MODELS } from "../../../lib/constants";
import {
  getIncomingInfo,
  getIncomingSources,
  getUpstreamMentionIds,
} from "../../../lib/graph";
import {
  resolvePromptMentions,
  type MentionCandidate,
} from "../../../lib/mentions";
import { cx, formatElapsed, truncate } from "../../../lib/utils";
import { useCanvasCommands, useCanvasGraph } from "../CanvasActionsContext";
import { PromptTextarea } from "../PromptTextarea";
import { CountBadge, NodeError } from "../nodes/NodeShell";
import { RequestPreviewButton } from "./RequestPreviewButton";
import { UpstreamList } from "./UpstreamList";
import { ResultSnapshotDetails } from "./ResultSnapshotDetails";

export function TextConfigPanel({
  id,
  data,
}: {
  id: string;
  data: TextNodeData;
}) {
  const { updateNodeData, runTextNode, cancelNodeRun, openRequestPreview } =
    useCanvasCommands();
  const { nodes, edges } = useCanvasGraph();
  const sources = useMemo(
    () => getIncomingSources(nodes, edges, id),
    [nodes, edges, id],
  );
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, id),
    [nodes, edges, id],
  );
  const mentions = useMemo(
    () =>
      resolvePromptMentions(data.prompt, nodes, {
        allowedNodeIds: upstreamMentionIds,
      }),
    [data.prompt, nodes, upstreamMentionIds],
  );
  const incoming = useMemo(
    () => getIncomingInfo(nodes, edges, id, mentions.referencedIds),
    [nodes, edges, id, mentions],
  );
  const refs = useMemo(() => {
    const mentionUrls = mentions.extraImages.map((item) => item.url);
    return Array.from(
      new Set(
        [...incoming.imageUrls, ...mentionUrls].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    );
  }, [incoming.imageUrls, mentions.extraImages]);
  // Reference images become `@` candidates as <Picture N>, matching the order
  // sent to the text API (connected images, then mention images).
  const pictureMentionCandidates = useMemo<MentionCandidate[]>(
    () =>
      refs.map((url, index) => {
        const pictureNumber = index + 1;
        return {
          id: `image-reference-${index}`,
          title: `参考图片 ${pictureNumber}`,
          kind: "picture",
          subtitle: `<Picture ${pictureNumber}> · ${
            url.startsWith("data:")
              ? "本地图片"
              : truncate(url.replace(/^https?:\/\//, ""), 42)
          }`,
          insertText: `<Picture ${pictureNumber}>`,
          previewUrl: url,
        };
      }),
    [refs],
  );
  const running = data.status === "running";
  const resultSlot =
    data.texts?.find((slot) => slot.id === data.primaryTextId) ??
    data.texts?.find((slot) => slot.content === data.result);
  const resultSnapshot = data.result
    ? {
        model: resultSlot?.model ?? data.submittedModel ?? MODELS.text,
        prompt: resultSlot?.prompt ?? data.submittedPrompt ?? data.prompt,
        thinking:
          resultSlot?.thinking ??
          data.submittedThinking ??
          Boolean(data.thinking),
        maxTokens:
          resultSlot?.maxTokens ??
          data.submittedMaxTokens ??
          MAX_TEXT_OUTPUT_TOKENS,
        contextTexts: resultSlot?.contextTexts ?? data.submittedContextTexts,
        imageUrls: resultSlot?.imageUrls ?? data.submittedImageUrls,
        submittedAt: resultSlot?.createdAt ?? data.submittedAt,
      }
    : null;

  return (
    <div className="space-y-2.5" data-testid={`text-panel-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-semibold text-sand-100">
          文本生成配置
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {refs.length > 0 && <CountBadge>参考 {refs.length} 张</CountBadge>}
          <span className="font-mono text-[9.5px] text-sand-500">
            {MODELS.text}
          </span>
          <RequestPreviewButton
            nodeId={id}
            onClick={() => openRequestPreview(id)}
          />
        </div>
      </div>

      <UpstreamList targetId={id} sources={sources} pictureUrls={refs} />

      <PromptTextarea
        nodeId={id}
        value={data.prompt}
        onChange={(value) => updateNodeData(id, { prompt: value })}
        placeholder="输入你想生成的文案、脚本或问题；输入 @ 可引用参考图片 <Picture N> 或上游节点，留空时会基于连线内容或图片发挥。"
        ariaLabel="文本提示词"
        testId={`text-prompt-${id}`}
        rows={3}
        allowedKinds={["note", "text"]}
        extraCandidates={pictureMentionCandidates}
      />

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => updateNodeData(id, { thinking: !data.thinking })}
          data-testid={`text-thinking-${id}`}
          aria-pressed={Boolean(data.thinking)}
          title="启用后模型会先进行更充分的推理（chat_template_kwargs.enable_thinking）"
          className={cx(
            "focus-ring inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition",
            data.thinking
              ? "border-brand-300/45 bg-brand-300/12 text-brand-200"
              : "border-ink-600 bg-ink-900/60 text-sand-400 hover:border-ink-500 hover:text-sand-200",
          )}
        >
          <Brain size={12} />
          深度思考
        </button>
        <span className="text-[10px] text-sand-500">
          最多 {MAX_TEXT_OUTPUT_TOKENS} tokens
        </span>
      </div>

      <p className="text-[10px] leading-relaxed text-sand-500">
        当前请求输出上限为 {MAX_TEXT_OUTPUT_TOKENS.toLocaleString("zh-CN")}{" "}
        tokens，高输出会增加等待时间与费用；流式内容可随时停止本地等待。
      </p>

      {running ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            data-testid={`run-text-${id}`}
            className="focus-ring inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-brand-300/30 bg-brand-300/10 text-sm font-medium text-brand-200 opacity-80"
          >
            <LoaderCircle size={15} className="animate-spin" />
            生成中…
          </button>
          <button
            type="button"
            onClick={() => cancelNodeRun(id)}
            aria-label="停止本地等待"
            title="停止本地等待；服务端任务状态未确认"
            data-testid={`cancel-text-${id}`}
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-sand-300 transition hover:border-red-400/35 hover:text-red-300"
          >
            <Square size={13} fill="currentColor" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void runTextNode(id)}
          data-testid={`run-text-${id}`}
          className="focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-200/60 bg-gradient-to-b from-brand-300 to-brand-500 text-sm font-semibold text-ink-950 shadow-[0_8px_24px_-10px_rgba(250,213,81,0.6)] transition hover:brightness-105 active:brightness-95"
        >
          <Sparkles size={15} />
          {data.result ? "重新生成文本" : "生成文本"}
        </button>
      )}

      {data.error && <NodeError message={data.error} />}

      {(data.usage || data.elapsedMs) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-sand-500">
          {data.usage ? <span>{data.usage.totalTokens} tokens</span> : null}
          {data.elapsedMs ? (
            <span>耗时 {formatElapsed(data.elapsedMs)}</span>
          ) : null}
        </div>
      )}
      <ResultSnapshotDetails snapshot={resultSnapshot} />
    </div>
  );
}
