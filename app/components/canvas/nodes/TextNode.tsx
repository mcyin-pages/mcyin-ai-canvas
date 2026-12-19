import { memo, useEffect, useRef, useState } from "react";
import type { NodeProps } from "@xyflow/react";
import { Check, Copy, LoaderCircle, Type, X } from "lucide-react";
import type { CanvasNode, TextNodeData, TextResultSlot } from "../../../lib/types";
import { MODELS } from "../../../lib/constants";
import { copyText, cx } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { useCanvasCommands } from "../CanvasActionsContext";
import { TextConfigPanel } from "../panels/TextConfigPanel";
import { NodeError, NodeShell } from "./NodeShell";

function normalizeSlots(id: string, data: TextNodeData): TextResultSlot[] {
  if (data.texts?.length) return data.texts;
  if (!data.result) return [];
  return [
    {
      id: `${id}-primary`,
      content: data.result,
      createdAt: 0,
      usage: data.usage,
      elapsedMs: data.elapsedMs,
    },
  ];
}

function TextNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const text = data as TextNodeData;
  const { updateNodeData, runTextNode, getIncomingInfo } = useCanvasCommands();
  const { toast } = useToast();
  const incoming = getIncomingInfo(id);
  const running = text.status === "running";
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  async function handleCopy() {
    if (!text.result) return;
    const ok = await copyText(text.result);
    if (ok) {
      setCopied(true);
      toast("已复制生成文本。", "success");
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast("复制失败，请手动选择文本复制。", "error");
    }
  }

  const slots = normalizeSlots(id, text);
  const primaryId =
    text.primaryTextId && slots.some((slot) => slot.id === text.primaryTextId)
      ? text.primaryTextId
      : slots[0]?.id;

  function selectSlot(slotId: string) {
    const slot = slots.find((item) => item.id === slotId);
    if (!slot) return;
    updateNodeData(id, (current) => {
      const node = current as TextNodeData;
      return {
        ...node,
        texts: normalizeSlots(id, node),
        primaryTextId: slot.id,
        result: slot.content,
        usage: slot.usage,
        elapsedMs: slot.elapsedMs,
      };
    });
  }

  function deleteSlot(slotId: string) {
    const remaining = slots.filter((slot) => slot.id !== slotId);
    updateNodeData(id, (current) => {
      const node = current as TextNodeData;
      if (!remaining.length) {
        return {
          ...node,
          texts: [],
          primaryTextId: undefined,
          result: "",
          usage: undefined,
          elapsedMs: undefined,
          status: "idle",
          error: undefined,
        };
      }
      const nextPrimary =
        slotId === primaryId
          ? remaining[remaining.length - 1]
          : remaining.find((slot) => slot.id === primaryId) ?? remaining[remaining.length - 1];
      return {
        ...node,
        texts: remaining,
        primaryTextId: nextPrimary.id,
        result: nextPrimary.content,
        usage: nextPrimary.usage,
        elapsedMs: nextPrimary.elapsedMs,
      };
    });
  }

  return (
    <NodeShell
      id={id}
      kind="text"
      title={text.title || "文本生成"}
      subtitle={MODELS.text}
      icon={<Type size={15} />}
      accentClass="border-sky-300/25 bg-sky-300/10 text-sky-200"
      selected={selected}
      minWidth={300}
      minHeight={200}
      highlight={running}
      panel={<TextConfigPanel id={id} data={text} />}
    >
      <div className="space-y-2">
        {running && !text.result && (
          <div className="space-y-2 rounded-xl border border-ink-700/80 bg-ink-900/55 p-3">
            <div className="flex items-center gap-2 text-[11px] text-brand-200">
              <LoaderCircle size={13} className="animate-spin" />
              正在生成文本…
            </div>
            <div className="shimmer h-3 w-11/12 rounded-full" />
            <div className="shimmer h-3 w-4/5 rounded-full" />
            <div className="shimmer h-3 w-2/3 rounded-full" />
          </div>
        )}

        {text.result ? (
          <div className="group/text relative" data-canvas-text-result>
            <div
              data-testid={`text-result-${id}`}
              className={cx(
                "nowheel max-h-[320px] select-text overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-ink-700/85 bg-ink-900/65 px-3 py-2.5 pr-10 text-[12.5px] leading-[1.75] text-sand-100",
                running && "opacity-55",
              )}
            >
              {text.result}
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="复制生成结果"
              title="复制结果"
              data-testid={`copy-text-${id}`}
              className={cx(
                "focus-ring absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-ink-950/75 text-sand-100 backdrop-blur-md transition hover:border-brand-300/40 hover:text-brand-200",
                copied ? "opacity-100" : "opacity-0 group-hover/text:opacity-100",
              )}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        ) : running ? null : text.error ? (
          <NodeError message={text.error} />
        ) : (
          <div className="rounded-xl border border-dashed border-ink-600/80 px-3 py-4 text-center text-[11px] leading-relaxed text-sand-500">
            {incoming.contextTexts.length > 0 || incoming.images.length > 0
              ? "已连接上游内容，在下方配置面板点击生成即可。"
              : "点击节点后在下方配置面板输入提示词并生成。"}
          </div>
        )}

        {slots.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5" data-testid={`text-batch-${id}`}>
            <span className="text-[10px] text-sand-500">结果 {slots.length}</span>
            {slots.map((slot, index) => {
              const active = slot.id === primaryId;
              return (
                <span
                  key={slot.id}
                  className={cx(
                    "group/chip inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition",
                    active
                      ? "border-brand-300/55 bg-brand-300/12 text-brand-200"
                      : "border-ink-600 bg-ink-900/70 text-sand-400 hover:text-sand-100",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectSlot(slot.id)}
                    title={`切换到第 ${index + 1} 条结果`}
                    data-testid={`text-slot-${id}-${index}`}
                    className="focus-ring"
                  >
                    #{index + 1}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSlot(slot.id)}
                    aria-label={`删除第 ${index + 1} 条结果`}
                    title="删除该结果"
                    className="focus-ring rounded-full p-0.5 text-sand-500 transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <X size={9} />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        {!text.result && !running && !text.error && incoming.contextTexts.length > 0 && (
          <button
            type="button"
            onClick={() => void runTextNode(id)}
            className="focus-ring h-8 w-full rounded-lg border border-ink-600 bg-ink-900/60 text-[11px] text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
          >
            直接使用上游内容生成
          </button>
        )}
      </div>
    </NodeShell>
  );
}

export const TextNode = memo(TextNodeImpl);
