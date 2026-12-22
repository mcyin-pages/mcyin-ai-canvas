import { Trash2 } from "lucide-react";
import { SearchField } from "../ui/SearchField";
import { Select } from "../ui/Select";
import type { AssetSortKey } from "./useAssetBrowser";

export function AssetsToolbar({
  query,
  onQueryChange,
  sort,
  onSortChange,
  visibleCount,
  totalCount,
  pageStart,
  pageEnd,
  selectedCount,
  allVisibleSelected,
  onToggleSelectAllVisible,
  onClearSelection,
  onRequestDeleteSelected,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  sort: AssetSortKey;
  onSortChange: (value: AssetSortKey) => void;
  visibleCount: number;
  totalCount: number;
  pageStart: number;
  pageEnd: number;
  selectedCount: number;
  allVisibleSelected: boolean;
  onToggleSelectAllVisible: () => void;
  onClearSelection: () => void;
  onRequestDeleteSelected: () => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-3 rounded-2xl border border-ink-700/80 bg-ink-850/75 p-3 backdrop-blur-md lg:flex-row lg:items-center">
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder="搜索素材名称…"
          ariaLabel="搜索素材"
          testId="search-assets"
          size="md"
          className="min-w-0 flex-1"
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11.5px] text-sand-500">排序</span>
          <Select
            wrapperClassName="w-[136px]"
            className="w-full"
            value={sort}
            onChange={(event) =>
              onSortChange(event.target.value as AssetSortKey)
            }
            aria-label="素材排序方式"
            data-testid="sort-assets"
          >
            <option value="newest">最近添加</option>
            <option value="oldest">最早添加</option>
            <option value="name">按名称</option>
          </Select>
          <span
            className="px-1 text-[11.5px] text-sand-500"
            data-testid="assets-count"
          >
            {visibleCount === 0
              ? `显示 0 / ${totalCount}`
              : `显示 ${pageStart + 1}–${pageEnd} / ${visibleCount}（共 ${totalCount}）`}
          </span>
        </div>
      </div>

      {visibleCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-700/70 bg-ink-850/50 px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSelectAllVisible}
              data-testid="assets-select-all"
              aria-pressed={allVisibleSelected}
              className={`focus-ring inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition ${
                allVisibleSelected
                  ? "border-brand-300/60 bg-brand-300/15 text-brand-200"
                  : "border-ink-600/80 bg-ink-900/60 text-sand-300 hover:border-brand-300/40 hover:text-brand-200"
              }`}
            >
              {allVisibleSelected ? "取消全选" : "全选当前结果"}
            </button>
            {selectedCount > 0 && (
              <span className="text-[11.5px] text-sand-400">
                已选 {selectedCount} 个
              </span>
            )}
          </div>
          {selectedCount > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearSelection}
                className="focus-ring inline-flex h-7 items-center rounded-lg px-2 text-[11.5px] text-sand-400 transition hover:text-cream"
              >
                取消选择
              </button>
              <button
                type="button"
                onClick={onRequestDeleteSelected}
                data-testid="assets-batch-delete"
                className="focus-ring inline-flex h-7 items-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 px-2.5 text-[11.5px] font-medium text-red-300 transition hover:bg-red-500/20 hover:text-red-200"
              >
                <Trash2 size={12} />
                删除所选
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
