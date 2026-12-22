import { useDeferredValue, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { usePromptLibrary } from "./usePromptLibrary";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Pagination } from "../ui/Pagination";
import { usePagination } from "../../lib/usePagination";

const PROMPT_IMPORT_PAGE_SIZE = 8;

export function PromptImportDialog({
  open,
  hasContent,
  onClose,
  onApply,
  onCreatePrompt,
}: {
  open: boolean;
  hasContent: boolean;
  onClose: () => void;
  onApply: (prompt: string, mode: "replace" | "append") => void;
  onCreatePrompt?: () => void;
}) {
  const { prompts } = usePromptLibrary();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const keyword = deferredQuery.trim().toLowerCase();

  const indexedPrompts = useMemo(
    () =>
      prompts.map((item) => ({
        item,
        searchText:
          `${item.title}\n${item.description}\n${item.prompt}`.toLowerCase(),
      })),
    [prompts],
  );

  const filtered = useMemo(() => {
    if (!keyword) return prompts;
    return indexedPrompts
      .filter((entry) => entry.searchText.includes(keyword))
      .map((entry) => entry.item);
  }, [indexedPrompts, keyword, prompts]);
  const pagination = usePagination(
    filtered.length,
    PROMPT_IMPORT_PAGE_SIZE,
    query.trim().toLowerCase(),
  );
  const pagedPrompts = filtered.slice(pagination.start, pagination.end);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="导入提示词"
      subtitle="从全局提示词库选择文本；只导入文字内容，不会恢复节点引用关系。"
      size="lg"
      testId="prompt-import-dialog"
      footer={
        <Button variant="ghost" onClick={onClose}>
          关闭
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sand-500"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
            aria-label="搜索提示词"
            placeholder="搜索标题、说明或内容…"
            data-testid="prompt-import-search"
            className="focus-ring h-10 w-full rounded-xl border border-ink-600 bg-ink-900/90 pr-3 pl-9 text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60"
          />
        </div>

        <p className="text-[11px] text-sand-500">
          {keyword
            ? `共 ${prompts.length} 条，匹配 ${filtered.length} 条`
            : `共 ${prompts.length} 条提示词，所有画布共享`}
        </p>

        {prompts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-ink-700/80 px-4 py-8 text-center text-xs leading-relaxed text-sand-500">
            <p>
              提示词库为空。可直接新建一条提示词，保存后会自动回到这里供导入。
            </p>
            {onCreatePrompt && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus size={13} />}
                onClick={onCreatePrompt}
                data-testid="prompt-import-create"
              >
                新建提示词
              </Button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-ink-700/80 px-4 py-8 text-center text-xs leading-relaxed text-sand-500">
            没有匹配的提示词，换个关键词试试。
          </div>
        ) : (
          <>
            <div
              className="max-h-[52vh] space-y-2 overflow-y-auto pr-1"
              data-testid="prompt-import-list"
            >
              {pagedPrompts.map((item) => (
                <article
                  key={item.id}
                  data-testid={`prompt-import-item-${item.id}`}
                  className="rounded-xl border border-ink-700/75 bg-ink-850/60 p-3.5 transition hover:border-brand-300/30"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-semibold text-cream">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-sand-500">
                        {item.description}
                      </p>
                    )}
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
                    {item.prompt}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
                    {hasContent ? (
                      <>
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => onApply(item.prompt, "replace")}
                          data-testid={`prompt-import-replace-${item.id}`}
                        >
                          替换内容
                        </Button>
                        <Button
                          size="xs"
                          variant="primary"
                          onClick={() => onApply(item.prompt, "append")}
                          data-testid={`prompt-import-append-${item.id}`}
                        >
                          追加到末尾
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => onApply(item.prompt, "replace")}
                        data-testid={`prompt-import-use-${item.id}`}
                      >
                        使用
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <Pagination
              page={pagination.page}
              pageCount={pagination.pageCount}
              onChange={pagination.setPage}
              testIdPrefix="prompt-import-pagination"
              className="pt-1"
            />
          </>
        )}
      </div>
    </Modal>
  );
}
