import { useCallback, useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

/**
 * Page state helper with automatic reset when the filter/sort key changes and
 * automatic clamping when the item count shrinks (e.g. after deleting items).
 */
export function usePagination(
  totalItems: number,
  pageSize: number,
  resetKey?: string | number,
) {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const [page, setPageState] = useState(1);
  const pageCount = Math.max(
    1,
    Math.ceil(Math.max(0, totalItems) / safePageSize),
  );

  useEffect(() => {
    setPageState(1);
  }, [resetKey]);

  useEffect(() => {
    setPageState((current) => Math.min(Math.max(1, current), pageCount));
  }, [pageCount]);

  const setPage: Dispatch<SetStateAction<number>> = useCallback(
    (next) => {
      setPageState((current) => {
        const target = typeof next === "function" ? next(current) : next;
        return Math.min(Math.max(1, Math.round(target)), pageCount);
      });
    },
    [pageCount],
  );

  const currentPage = Math.min(Math.max(1, page), pageCount);
  const start = totalItems <= 0 ? 0 : (currentPage - 1) * safePageSize;
  const end = Math.min(start + safePageSize, Math.max(0, totalItems));

  return {
    page: currentPage,
    setPage,
    pageCount,
    pageSize: safePageSize,
    start,
    end,
    hasPrevious: currentPage > 1,
    hasNext: currentPage < pageCount,
  };
}
