import { useEffect, useId, useState, type FormEvent } from "react";
import type { PromptLibraryItem } from "../../lib/types";
import { PROMPT_LIBRARY_LIMITS } from "../../lib/storage";
import type { PromptLibraryInput } from "../../lib/storage";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";

type PromptFormInitial = {
  title?: string;
  description?: string;
  prompt?: string;
};

export function PromptFormModal({
  open,
  mode,
  initial,
  onClose,
  onSubmit,
  title: dialogTitle,
  subtitle = "提示词库由当前浏览器内所有画布共享。",
  sourceHint,
  submitLabel,
  testId = "prompt-form-dialog",
}: {
  open: boolean;
  mode: "create" | "edit";
  initial: PromptLibraryItem | PromptFormInitial | null;
  onClose: () => void;
  onSubmit: (input: PromptLibraryInput) => boolean;
  title?: string;
  subtitle?: string;
  sourceHint?: string;
  submitLabel?: string;
  testId?: string;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const formId = useId();
  const titleInputId = useId();
  const descriptionInputId = useId();
  const promptInputId = useId();

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setDescription(initial?.description ?? "");
    setPrompt(initial?.prompt ?? "");
    setError("");
  }, [open, initial, mode]);

  const promptTooLong = prompt.length > PROMPT_LIBRARY_LIMITS.prompt;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const normalizedPrompt = prompt.trim();
    if (!normalizedTitle) {
      setError("请输入提示词标题。");
      return;
    }
    if (normalizedTitle.length > PROMPT_LIBRARY_LIMITS.title) {
      setError(`提示词标题不能超过 ${PROMPT_LIBRARY_LIMITS.title} 个字符。`);
      return;
    }
    if (normalizedDescription.length > PROMPT_LIBRARY_LIMITS.description) {
      setError(
        `提示词说明不能超过 ${PROMPT_LIBRARY_LIMITS.description} 个字符。`,
      );
      return;
    }
    if (!normalizedPrompt) {
      setError("请输入提示词内容。");
      return;
    }
    if (normalizedPrompt.length > PROMPT_LIBRARY_LIMITS.prompt) {
      setError(
        `提示词内容不能超过 ${PROMPT_LIBRARY_LIMITS.prompt} 个字符，请精简后再保存。`,
      );
      return;
    }
    setError("");
    const ok = onSubmit({
      title: normalizedTitle,
      description: normalizedDescription,
      prompt: normalizedPrompt,
    });
    if (ok) onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={dialogTitle ?? (mode === "create" ? "新建提示词" : "编辑提示词")}
      subtitle={subtitle}
      size="md"
      testId={testId}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form={formId} disabled={promptTooLong}>
            {submitLabel ?? (mode === "create" ? "新建提示词" : "保存修改")}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {sourceHint && (
          <p className="rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-3 py-2 text-[11.5px] leading-relaxed text-sand-300">
            {sourceHint}
          </p>
        )}
        <div className="space-y-1.5">
          <label
            htmlFor={titleInputId}
            className="block text-xs font-medium text-sand-300"
          >
            标题
          </label>
          <input
            id={titleInputId}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            maxLength={PROMPT_LIBRARY_LIMITS.title}
            autoFocus
            placeholder="例如：电影感人像"
            className="focus-ring h-10 w-full rounded-xl border border-ink-600 bg-ink-900/90 px-3 text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor={descriptionInputId}
            className="block text-xs font-medium text-sand-300"
          >
            简要说明 <span className="font-normal text-sand-600">（可选）</span>
          </label>
          <input
            id={descriptionInputId}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={PROMPT_LIBRARY_LIMITS.description}
            placeholder="一句话说明适用场景"
            className="focus-ring h-10 w-full rounded-xl border border-ink-600 bg-ink-900/90 px-3 text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={promptInputId}
              className="block text-xs font-medium text-sand-300"
            >
              提示词内容
            </label>
            <span
              className={
                promptTooLong
                  ? "text-[10.5px] font-medium text-red-300"
                  : "text-[10.5px] text-sand-600"
              }
            >
              {prompt.length} / {PROMPT_LIBRARY_LIMITS.prompt}
            </span>
          </div>
          <textarea
            id={promptInputId}
            value={prompt}
            onChange={(event) => {
              setPrompt(event.target.value);
              if (error) setError("");
            }}
            maxLength={PROMPT_LIBRARY_LIMITS.prompt}
            rows={9}
            placeholder="输入完整提示词…"
            className="focus-ring min-h-[170px] w-full resize-y rounded-xl border border-ink-600 bg-ink-900/90 px-3 py-2.5 text-[13px] leading-relaxed text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60"
          />
          {promptTooLong && (
            <p className="text-[11px] leading-relaxed text-red-300">
              提示词内容不能超过 {PROMPT_LIBRARY_LIMITS.prompt}{" "}
              个字符，请精简后再保存。
            </p>
          )}
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
      </form>
    </Modal>
  );
}
