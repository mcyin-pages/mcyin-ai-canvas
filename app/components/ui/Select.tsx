import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "../../lib/utils";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

export function Select({
  className,
  wrapperClassName,
  children,
  ...rest
}: SelectProps) {
  return (
    <div
      className={cx(
        "relative inline-flex min-w-0 items-center",
        wrapperClassName,
      )}
    >
      <select
        className={cx(
          "nodrag focus-ring h-8 w-full appearance-none truncate rounded-lg border border-ink-600 bg-ink-900/90 pr-7 pl-2.5 text-xs font-medium text-sand-100 transition outline-none hover:border-brand-300/40 focus:border-brand-300/70",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        size={13}
        className="pointer-events-none absolute right-2 text-sand-400"
      />
    </div>
  );
}
