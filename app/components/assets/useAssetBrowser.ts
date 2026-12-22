import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { CanvasAssetSummary } from "../../lib/types";
import { usePagination } from "../../lib/usePagination";

export type AssetSortKey = "newest" | "oldest" | "name";

export const ASSET_PAGE_SIZE = 24;
const ASSET_NAME_COLLATOR = new Intl.Collator("zh-Hans-CN");

/**
 * Query, sort, selection and pagination state for the /assets asset grid.
 * Selection is kept across pages so "select all results" and batch delete work
 * on the full filtered set rather than only the current page.
 */
export function useAssetBrowser(assets: CanvasAssetSummary[]) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AssetSortKey>("newest");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const deferredQuery = useDeferredValue(query);

  // Lowercase search fields once per asset list change instead of on every keystroke.
  const indexedAssets = useMemo(
    () =>
      assets.map((asset) => ({ asset, searchName: asset.name.toLowerCase() })),
    [assets],
  );

  const visibleAssets = useMemo(() => {
    const keyword = deferredQuery.trim().toLowerCase();
    const filtered = keyword
      ? indexedAssets
          .filter((entry) => entry.searchName.includes(keyword))
          .map((entry) => entry.asset)
      : indexedAssets.map((entry) => entry.asset);
    const sorted = [...filtered];
    if (sort === "newest") sorted.sort((a, b) => b.createdAt - a.createdAt);
    else if (sort === "oldest")
      sorted.sort((a, b) => a.createdAt - b.createdAt);
    else sorted.sort((a, b) => ASSET_NAME_COLLATOR.compare(a.name, b.name));
    return sorted;
  }, [indexedAssets, deferredQuery, sort]);

  const pagination = usePagination(
    visibleAssets.length,
    ASSET_PAGE_SIZE,
    `${query.trim().toLowerCase()}\u0000${sort}`,
  );
  const pagedAssets = useMemo(
    () => visibleAssets.slice(pagination.start, pagination.end),
    [visibleAssets, pagination.start, pagination.end],
  );

  useEffect(() => {
    const existing = new Set(assets.map((asset) => asset.id));
    setSelectedIds((current) => {
      if (current.size === 0) return current;
      let changed = false;
      const next = new Set<string>();
      for (const id of current) {
        if (existing.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : current;
    });
  }, [assets]);

  const selectedAssets = useMemo(
    () => assets.filter((asset) => selectedIds.has(asset.id)),
    [assets, selectedIds],
  );

  const allVisibleSelected =
    visibleAssets.length > 0 &&
    visibleAssets.every((asset) => selectedIds.has(asset.id));

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAllVisible = useCallback(() => {
    setSelectedIds((current) => {
      const allSelected =
        visibleAssets.length > 0 &&
        visibleAssets.every((asset) => current.has(asset.id));
      const next = new Set(current);
      if (allSelected) {
        for (const asset of visibleAssets) next.delete(asset.id);
      } else {
        for (const asset of visibleAssets) next.add(asset.id);
      }
      return next;
    });
  }, [visibleAssets]);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const removeFromSelection = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const removing = new Set(ids);
    setSelectedIds((current) => {
      if (![...removing].some((id) => current.has(id))) return current;
      const next = new Set(current);
      for (const id of removing) next.delete(id);
      return next;
    });
  }, []);

  return {
    query,
    deferredQuery,
    setQuery,
    sort,
    setSort,
    visibleAssets,
    pagedAssets,
    selectedIds,
    selectedAssets,
    allVisibleSelected,
    toggleSelected,
    toggleSelectAllVisible,
    clearSelection,
    removeFromSelection,
    pagination,
  };
}
