import { Search } from "lucide-react";
import { Select } from "../ui/Select";

export type ProjectSortKey = "updated" | "created" | "name";

/** Search, sort and result-count bar for the projects page. */
export function ProjectsFilterBar({
  query,
  onQueryChange,
  sort,
  onSortChange,
  visibleCount,
  totalCount,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  sort: ProjectSortKey;
  onSortChange: (sort: ProjectSortKey) => void;
  visibleCount: number;
  totalCount: number;
}) {
  return (
    <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-ink-700/80 bg-ink-850/75 p-3 backdrop-blur-md sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          size={15}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sand-500"
        />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          type="search"
          placeholder="搜索画布名称或节点类型…"
          aria-label="搜索画布"
          data-testid="search-projects"
          className="focus-ring h-10 w-full rounded-xl border border-ink-600/85 bg-ink-900/85 pr-3 pl-9 text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/50"
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11.5px] text-sand-500">排序</span>
        <Select
          wrapperClassName="w-[142px]"
          className="w-full"
          value={sort}
          onChange={(event) =>
            onSortChange(event.target.value as ProjectSortKey)
          }
          aria-label="排序方式"
          data-testid="sort-projects"
        >
          <option value="updated">最近更新</option>
          <option value="created">创建时间</option>
          <option value="name">按名称</option>
        </Select>
      </div>
      <span
        className="px-1 text-[11.5px] text-sand-500 sm:ml-1"
        data-testid="projects-count"
      >
        显示 {visibleCount} / {totalCount}
      </span>
    </div>
  );
}
