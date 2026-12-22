import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { PromptLibraryItem } from "../../lib/types";
import {
  usePromptLibrary,
  type PromptLibraryController,
} from "./usePromptLibrary";
import { PromptFormModal } from "./PromptFormModal";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Pagination } from "../ui/Pagination";
import { SearchField } from "../ui/SearchField";
import { HighlightText } from "../ui/HighlightText";
import { usePagination } from "../../lib/usePagination";
import { cx } from "../../lib/utils";

const PROMPT_MANAGER_PAGE_SIZE = 8;

type EditorState =
  { mode: "create" } | { mode: "edit"; item: PromptLibraryItem } | null;

function ActionButton({
  label,
  onClick,
  disabled,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        "focus-ring inline-flex h-7 w-7 items-center justify-center rounded-lg border border-ink-700/70 bg-ink-900/55 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-35",
        danger && "hover:border-red-400/40 hover:text-red-300",
      )}
    >
      {children}
    </button>
  );
}

export function PromptLibraryManagerView({
  library,
  className,
}: {
  library: PromptLibraryController;
  className?: string;
}) {
  const {
    prompts,
    createPromptItem,
    updatePromptItem,
    removePromptItem,
    movePromptItem,
    restoreDefaultPromptItems,
  } = library;
  const [editor, setEditor] = useState<EditorState>(null);
  const [pendingDelete, setPendingDelete] = useState<PromptLibraryItem | null>(
    null,
  );
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const indexedPrompts = useMemo(
    () =>
      prompts.map((item) => ({
        item,
        searchText:
          `${item.title}\n${item.description}\n${item.prompt}`.toLowerCase(),
      })),
    [prompts],
  );
  const filteredPrompts = useMemo(() => {
    const keyword = deferredQuery.trim().toLowerCase();
    if (!keyword) return prompts;
    return indexedPrompts
      .filter((entry) => entry.searchText.includes(keyword))
      .map((entry) => entry.item);
  }, [indexedPrompts, deferredQuery, prompts]);
  const keyword = deferredQuery.trim();
  const isSearching = query.trim().length > 0;
  const pagination = usePagination(
    filteredPrompts.length,
    PROMPT_MANAGER_PAGE_SIZE,
    query.trim().toLowerCase(),
  );
  const pagedPrompts = filteredPrompts.slice(pagination.start, pagination.end);

  function handleMove(item: PromptLibraryItem, direction: -1 | 1) {
    const index = prompts.findIndex((entry) => entry.id === item.id);
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= prompts.length) return;
    if (movePromptItem(item.id, direction)) {
      const targetPage = Math.floor(target / PROMPT_MANAGER_PAGE_SIZE) + 1;
      if (targetPage !== pagination.page) pagination.setPage(targetPage);
    }
  }

  function handleRestoreConfirm() {
    restoreDefaultPromptItems();
    setConfirmRestore(false);
    pagination.setPage(1);
  }

  function handleDeleteConfirm() {
    if (!pendingDelete) return;
    if (removePromptItem(pendingDelete.id)) setPendingDelete(null);
  }

  return (
    <div className={cx("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] leading-relaxed text-sand-500">
          {isSearching
            ? `共 ${prompts.length} 条提示词，匹配 ${filteredPrompts.length} 条`
            : `共 ${prompts.length} 条提示词，所有画布共享同一份列表。`}
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RotateCcw size={13} />}
            onClick={() => setConfirmRestore(true)}
            data-testid="prompt-restore-defaults"
          >
            恢复默认
          </Button>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Plus size={14} />}
            onClick={() => setEditor({ mode: "create" })}
            data-testid="prompt-new"
          >
            新建提示词
          </Button>
        </div>
      </div>

      {prompts.length > 0 && (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="搜索标题、描述或提示词内容…"
            ariaLabel="搜索提示词"
            testId="prompt-library-search"
          />
          {isSearching && (
            <p
              className="px-0.5 text-[11px] leading-relaxed text-sand-500"
              data-testid="prompt-search-sort-hint"
            >
              搜索状态下暂不支持调整顺序，清空搜索后可继续上移或下移排序。
            </p>
          )}
        </>
      )}

      {prompts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-700/80 px-4 py-8 text-center text-xs leading-relaxed text-sand-500">
          还没有提示词。点击“新建提示词”添加一条，侧栏和所有画布都会同步使用。
        </div>
      ) : filteredPrompts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-700/80 px-4 py-8 text-center text-xs leading-relaxed text-sand-500">
          没有找到匹配「{keyword}」的提示词。
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {pagedPrompts.map((item) => {
              const index = prompts.findIndex((entry) => entry.id === item.id);
              return (
                <article
                  key={item.id}
                  data-testid={`prompt-item-${item.id}`}
                  className="rounded-xl border border-ink-700/75 bg-ink-850/60 p-3.5 transition hover:border-brand-300/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[13px] font-semibold text-cream">
                        <HighlightText text={item.title} query={keyword} />
                      </h3>
                      {item.description && (
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-sand-500">
                          <HighlightText
                            text={item.description}
                            query={keyword}
                          />
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <ActionButton
                        label={
                          isSearching
                            ? "搜索状态下不可排序，请先清空搜索"
                            : `上移 ${item.title}`
                        }
                        disabled={isSearching || index <= 0}
                        onClick={() => handleMove(item, -1)}
                      >
                        <ChevronUp size={14} />
                      </ActionButton>
                      <ActionButton
                        label={
                          isSearching
                            ? "搜索状态下不可排序，请先清空搜索"
                            : `下移 ${item.title}`
                        }
                        disabled={isSearching || index === prompts.length - 1}
                        onClick={() => handleMove(item, 1)}
                      >
                        <ChevronDown size={14} />
                      </ActionButton>
                      <ActionButton
                        label={`编辑 ${item.title}`}
                        onClick={() => setEditor({ mode: "edit", item })}
                      >
                        <Pencil size={12} />
                      </ActionButton>
                      <ActionButton
                        label={`删除 ${item.title}`}
                        danger
                        onClick={() => setPendingDelete(item)}
                      >
                        <Trash2 size={12} />
                      </ActionButton>
                    </div>
                  </div>
                  <p
                    style={{
                      display: "-webkit-box",
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                    className="mt-2.5 rounded-lg border border-ink-700/60 bg-ink-900/45 px-3 py-2 text-[11.5px] leading-relaxed break-words whitespace-pre-wrap text-sand-400"
                  >
                    <HighlightText text={item.prompt} query={keyword} />
                  </p>
                </article>
              );
            })}
          </div>
          <Pagination
            page={pagination.page}
            pageCount={pagination.pageCount}
            onChange={pagination.setPage}
            testIdPrefix="prompt-library-pagination"
          />
        </>
      )}

      <PromptFormModal
        open={editor !== null}
        mode={editor?.mode ?? "create"}
        initial={editor?.mode === "edit" ? editor.item : null}
        onClose={() => setEditor(null)}
        onSubmit={(input) => {
          if (editor?.mode === "edit")
            return updatePromptItem(editor.item.id, input);
          return createPromptItem(input);
        }}
      />

      <ConfirmDialog
        open={confirmRestore}
        title="恢复默认提示词？"
        description="内置示例提示词会恢复为初始内容与顺序，自定义提示词会保留在后面。"
        confirmLabel="恢复默认"
        onConfirm={handleRestoreConfirm}
        onClose={() => setConfirmRestore(false)}
        testId="prompt-restore-dialog"
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="删除这条提示词？"
        description={
          pendingDelete
            ? `将删除提示词「${pendingDelete.title}」，已创建到画布里的文本节点不会受影响。`
            : ""
        }
        confirmLabel="删除"
        danger
        onConfirm={handleDeleteConfirm}
        onClose={() => setPendingDelete(null)}
        testId="prompt-delete-dialog"
      />
    </div>
  );
}

export function PromptLibraryManager({ className }: { className?: string }) {
  const library = usePromptLibrary();
  return <PromptLibraryManagerView library={library} className={className} />;
}
