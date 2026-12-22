import { lazy, Suspense, useDeferredValue, useMemo, useState } from "react";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import { usePromptLibrary } from "../../prompts/usePromptLibrary";
import { Modal } from "../../ui/Modal";
import { Pagination } from "../../ui/Pagination";
import { SearchField } from "../../ui/SearchField";
import { HighlightText } from "../../ui/HighlightText";
import { usePagination } from "../../../lib/usePagination";

const PromptLibraryManagerView = lazy(() =>
  import("../../prompts/PromptLibraryManager").then((module) => ({
    default: module.PromptLibraryManagerView,
  })),
);

const SIDE_PROMPT_PAGE_SIZE = 6;

export function SidePanelPromptsTab({
  onCreatePromptNode,
}: {
  onCreatePromptNode: (prompt: string) => void;
}) {
  const library = usePromptLibrary();
  const { prompts } = library;
  const [manageOpen, setManageOpen] = useState(false);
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
  const pagination = usePagination(
    filteredPrompts.length,
    SIDE_PROMPT_PAGE_SIZE,
    query.trim().toLowerCase(),
  );
  const pagedPrompts = filteredPrompts.slice(pagination.start, pagination.end);

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => setManageOpen(true)}
        data-testid="prompt-manage-open"
        className="focus-ring inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600 bg-ink-850/60 text-[11.5px] font-medium text-sand-200 transition hover:border-brand-300/45 hover:text-brand-200"
      >
        <SlidersHorizontal size={13} />
        管理提示词
      </button>

      {prompts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
          提示词库还是空的。点击“管理提示词”新建一条，所有画布都会共享使用。
        </p>
      ) : (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="搜索标题或内容…"
            ariaLabel="搜索提示词"
            testId="side-prompts-search"
          />
          {filteredPrompts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
              没有找到匹配「{keyword}」的提示词。
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                {pagedPrompts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onCreatePromptNode(item.prompt)}
                    data-testid={`prompt-template-${item.id}`}
                    className="focus-ring block w-full rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2.5 text-left transition hover:border-brand-300/35 hover:bg-ink-850"
                  >
                    <span className="block text-[12px] font-semibold text-sand-100">
                      <HighlightText text={item.title} query={keyword} />
                    </span>
                    {item.description && (
                      <span className="mt-0.5 block text-[10.5px] leading-relaxed text-sand-500">
                        <HighlightText
                          text={item.description}
                          query={keyword}
                        />
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <Pagination
                page={pagination.page}
                pageCount={pagination.pageCount}
                onChange={pagination.setPage}
                testIdPrefix="side-prompts-pagination"
                className="pt-1"
              />
            </>
          )}
        </>
      )}

      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="管理提示词"
        subtitle="提示词库保存在当前浏览器，由所有画布共享。"
        size="lg"
        testId="prompt-manager-dialog"
      >
        {manageOpen && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-sand-500">
                <LoaderCircle size={14} className="animate-spin" />
                正在加载提示词库…
              </div>
            }
          >
            <PromptLibraryManagerView library={library} />
          </Suspense>
        )}
      </Modal>
    </div>
  );
}
