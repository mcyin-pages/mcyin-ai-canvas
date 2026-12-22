import { useRef } from "react";
import { Search, X } from "lucide-react";
import { cx } from "../../lib/utils";

/** Shared compact search input used by asset/prompt side panels and dialogs. */
export function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  testId,
  size = "sm",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  testId?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const compact = size === "sm";
  return (
    <div className={cx("relative", className)}>
      <Search
        size={compact ? 13 : 15}
        className={cx(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-sand-500",
          compact ? "left-2.5" : "left-3",
        )}
      />
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type="text"
        inputMode="search"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={ariaLabel}
        data-testid={testId}
        className={cx(
          "focus-ring w-full rounded-xl border border-ink-600/85 bg-ink-900/85 text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/50",
          compact
            ? "h-9 pr-8 pl-8 text-[11.5px]"
            : "h-10 pr-9 pl-9 text-[13px]",
        )}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="清空搜索"
          title="清空搜索"
          data-testid={testId ? `${testId}-clear` : undefined}
          className={cx(
            "focus-ring absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-md text-sand-500 transition hover:bg-white/[0.06] hover:text-cream",
            compact ? "right-1.5 h-6 w-6" : "right-2 h-7 w-7",
          )}
        >
          <X size={compact ? 12 : 14} />
        </button>
      )}
    </div>
  );
}
