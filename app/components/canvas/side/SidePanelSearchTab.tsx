import { useMemo } from "react";
import { Search } from "lucide-react";
import type { CanvasNode } from "../../../lib/types";
import { getNodeTitle } from "../../../lib/graph";

function nodeSnippet(node: CanvasNode): string {
  const data = node.data as Record<string, unknown>;
  const candidates = [data.prompt, data.content, data.result, data.title];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function SidePanelSearchTab({
  nodes,
  query,
  onQueryChange,
  onFocusNode,
}: {
  nodes: CanvasNode[];
  query: string;
  onQueryChange: (query: string) => void;
  onFocusNode: (id: string) => void;
}) {
  const searchResults = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return nodes
      .filter((node) => {
        const data = node.data as Record<string, unknown>;
        const title = getNodeTitle(node.type ?? "note", node.data);
        const haystack = [
          title,
          typeof data.prompt === "string" ? data.prompt : "",
          typeof data.content === "string" ? data.content : "",
          typeof data.result === "string" ? data.result : "",
        ]
          .join("\n")
          .toLowerCase();
        return haystack.includes(keyword);
      })
      .slice(0, 30);
  }, [nodes, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sand-500" />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索节点标题、提示词、内容…"
          aria-label="搜索画布节点"
          data-testid="side-search-input"
          className="node-input pl-8"
        />
      </div>
      {!query.trim() ? (
        <p className="px-1 py-2 text-[11px] leading-relaxed text-sand-500">
          输入关键词搜索画布里的节点，点击结果可选中并定位。
        </p>
      ) : searchResults.length === 0 ? (
        <p className="px-1 py-2 text-[11px] text-sand-500">没有匹配的节点。</p>
      ) : (
        <div className="space-y-1">
          {searchResults.map((node) => {
            const snippet = nodeSnippet(node);
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onFocusNode(node.id)}
                className="focus-ring block w-full rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2 text-left transition hover:border-brand-300/35"
              >
                <span className="block truncate text-[11.5px] font-semibold text-sand-100">
                  {getNodeTitle(node.type ?? "note", node.data)}
                </span>
                {snippet && (
                  <span className="mt-0.5 block truncate text-[10px] text-sand-500">{snippet}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}