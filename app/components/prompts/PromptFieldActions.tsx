import { useState } from "react";
import { BookOpen, BookmarkPlus } from "lucide-react";
import type { PromptSaveSnapshot } from "../../lib/prompt-compile";
import { createPrompt, PROMPT_LIBRARY_LIMITS } from "../../lib/storage";
import type { PromptLibraryInput } from "../../lib/storage";
import { getErrorMessage } from "../../lib/agnes";
import { cx } from "../../lib/utils";
import { useToast } from "../../context/ToastContext";
import { PromptFormModal } from "./PromptFormModal";
import { PromptImportDialog } from "./PromptImportDialog";

type SaveDraft = {
  title: string;
  description: string;
  prompt: string;
};

export function PromptFieldActions({
  nodeId,
  value,
  onChange,
  getSaveSnapshot,
  emptyMessage = "当前节点没有可保存的提示词文本。",
  className,
}: {
  nodeId: string;
  value: string;
  onChange: (value: string) => void;
  getSaveSnapshot: () => PromptSaveSnapshot | null;
  emptyMessage?: string;
  className?: string;
}) {
  const { toast } = useToast();
  const [importOpen, setImportOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveDraft, setSaveDraft] = useState<SaveDraft | null>(null);
  const [saveSourceHint, setSaveSourceHint] = useState("");

  function handleImportApply(promptText: string, mode: "replace" | "append") {
    const incoming = promptText.trim();
    if (!incoming) return;
    if (mode === "replace" || !value.trim()) {
      onChange(incoming);
    } else {
      onChange(`${value.replace(/\s+$/, "")}\n\n${incoming}`);
    }
    setImportOpen(false);
  }

  function handleOpenSave() {
    const snapshot = getSaveSnapshot();
    const text = snapshot?.text.trim() ?? "";
    if (!text) {
      toast(emptyMessage, "info");
      return;
    }
    const fallbackTitle =
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean) ?? "未命名提示词";
    const title = (snapshot?.defaultTitle.trim() || fallbackTitle).slice(
      0,
      PROMPT_LIBRARY_LIMITS.title,
    );
    setSaveDraft({
      title,
      description: "",
      prompt: text,
    });
    setSaveSourceHint(snapshot?.sourceHint ?? "");
    setSaveOpen(true);
  }

  function handleCloseSave() {
    setSaveOpen(false);
    setSaveDraft(null);
    setSaveSourceHint("");
  }

  function handleSaveSubmit(input: PromptLibraryInput): boolean {
    try {
      createPrompt(input);
      toast("已另存为提示词。", "success");
      return true;
    } catch (error) {
      toast(getErrorMessage(error), "error");
      return false;
    }
  }

  function handleCreateSubmit(input: PromptLibraryInput): boolean {
    try {
      createPrompt(input);
      toast("已新建提示词。", "success");
      setImportOpen(true);
      return true;
    } catch (error) {
      toast(getErrorMessage(error), "error");
      return false;
    }
  }

  const buttonClass =
    "nodrag nopan focus-ring inline-flex h-8 items-center gap-1 rounded-md border border-ink-700/70 bg-ink-900/55 px-2.5 text-[11px] font-medium text-sand-400 transition hover:border-brand-300/40 hover:bg-ink-850 hover:text-brand-200 sm:h-7 sm:px-2 sm:text-[10.5px]";

  return (
    <>
      <div
        className={cx(
          "nodrag nopan flex flex-wrap items-center justify-end gap-1.5",
          className,
        )}
        data-testid={`prompt-field-actions-${nodeId}`}
      >
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          title="从全局提示词库导入"
          data-testid={`prompt-import-open-${nodeId}`}
          className={buttonClass}
        >
          <BookOpen size={11} />
          导入提示词
        </button>
        <button
          type="button"
          onClick={handleOpenSave}
          title="将当前内容编译后另存到全局提示词库"
          data-testid={`prompt-save-open-${nodeId}`}
          className={buttonClass}
        >
          <BookmarkPlus size={11} />
          另存为提示词
        </button>
      </div>

      {importOpen && (
        <PromptImportDialog
          open
          hasContent={Boolean(value.trim())}
          onClose={() => setImportOpen(false)}
          onApply={handleImportApply}
          onCreatePrompt={() => {
            setImportOpen(false);
            setCreateOpen(true);
          }}
        />
      )}
      {createOpen && (
        <PromptFormModal
          open
          mode="create"
          initial={null}
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreateSubmit}
          title="新建提示词"
          sourceHint="新建后会自动回到导入列表。"
          testId="prompt-field-create-dialog"
        />
      )}
      {saveOpen && saveDraft && (
        <PromptFormModal
          open
          mode="create"
          initial={saveDraft}
          onClose={handleCloseSave}
          onSubmit={handleSaveSubmit}
          title="另存为提示词"
          subtitle="保存在当前浏览器的全局提示词库中，所有画布共享。"
          sourceHint={saveSourceHint}
          submitLabel="保存到提示词库"
          testId="prompt-save-dialog"
        />
      )}
    </>
  );
}
