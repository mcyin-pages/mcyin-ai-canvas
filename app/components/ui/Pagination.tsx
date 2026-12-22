import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";
import { cx } from "../../lib/utils";

const QUICK_JUMP_MIN_PAGES = 6;

/** Compact prev/next pager with quick first/last/jump controls for long lists. */
export function Pagination({
  page,
  pageCount,
  onChange,
  className,
  testIdPrefix = "pagination",
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  className?: string;
  testIdPrefix?: string;
}) {
  const [jumpValue, setJumpValue] = useState(String(page));

  useEffect(() => {
    setJumpValue(String(page));
  }, [page]);

  if (pageCount <= 1) return null;

  function commitJump() {
    const parsed = Number.parseInt(jumpValue, 10);
    if (!Number.isFinite(parsed)) {
      setJumpValue(String(page));
      return;
    }
    const target = Math.min(Math.max(1, parsed), pageCount);
    setJumpValue(String(target));
    if (target !== page) onChange(target);
  }

  return (
    <nav
      aria-label="分页"
      data-testid={`${testIdPrefix}-nav`}
      className={cx("flex flex-col items-center gap-1.5", className)}
    >
      <div className="flex items-center justify-center gap-2">
        <Button
          size="xs"
          variant="secondary"
          leftIcon={<ChevronLeft size={13} />}
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          data-testid={`${testIdPrefix}-prev`}
        >
          上一页
        </Button>
        <span
          className="min-w-[72px] text-center text-[11.5px] text-sand-400"
          data-testid={`${testIdPrefix}-info`}
        >
          第 {page} / {pageCount} 页
        </span>
        <Button
          size="xs"
          variant="secondary"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          data-testid={`${testIdPrefix}-next`}
        >
          下一页
          <ChevronRight size={13} />
        </Button>
      </div>

      {pageCount >= QUICK_JUMP_MIN_PAGES && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-sand-500">
          <Button
            size="xs"
            variant="ghost"
            className="h-6 px-1.5 text-[11px]"
            disabled={page <= 1}
            onClick={() => onChange(1)}
            data-testid={`${testIdPrefix}-first`}
          >
            首页
          </Button>
          <Button
            size="xs"
            variant="ghost"
            className="h-6 px-1.5 text-[11px]"
            disabled={page >= pageCount}
            onClick={() => onChange(pageCount)}
            data-testid={`${testIdPrefix}-last`}
          >
            末页
          </Button>
          <label className="inline-flex items-center gap-1">
            跳至
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={jumpValue}
              onChange={(event) =>
                setJumpValue(event.target.value.replace(/\D/g, ""))
              }
              onBlur={commitJump}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitJump();
                } else if (event.key === "Escape") {
                  setJumpValue(String(page));
                }
              }}
              aria-label="跳转到指定页"
              data-testid={`${testIdPrefix}-jump`}
              className="focus-ring h-6 w-11 rounded-lg border border-ink-600 bg-ink-900/90 px-1 text-center text-[11px] text-sand-200 transition outline-none focus:border-brand-300/60"
            />
            页
          </label>
        </div>
      )}
    </nav>
  );
}
