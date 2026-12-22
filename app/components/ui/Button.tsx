import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "../../lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type ButtonSize = "xs" | "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
  leftIcon?: ReactNode;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-b from-brand-300 to-brand-500 text-ink-950 shadow-[0_8px_24px_-10px_rgba(250,213,81,0.65)] hover:brightness-105 hover:shadow-[0_10px_28px_-8px_rgba(250,213,81,0.55)] active:brightness-95 border border-brand-200/60",
  secondary:
    "bg-ink-800/90 text-sand-100 border border-ink-600 hover:border-brand-300/45 hover:bg-ink-750 active:bg-ink-700",
  ghost:
    "bg-transparent text-sand-300 hover:bg-white/[0.06] hover:text-cream border border-transparent",
  danger:
    "bg-red-500/10 text-red-300 border border-red-400/25 hover:bg-red-500/20 hover:text-red-200",
  soft: "bg-brand-300/10 text-brand-200 border border-brand-300/25 hover:bg-brand-300/15 hover:border-brand-300/40",
};

const sizes: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs rounded-lg gap-1.5",
  sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-5 text-[15px] rounded-xl gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      loading = false,
      className,
      children,
      leftIcon,
      disabled,
      type = "button",
      ...rest
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cx(
          "focus-ring inline-flex items-center justify-center font-medium whitespace-nowrap transition-all duration-150 select-none disabled:cursor-not-allowed disabled:opacity-45",
          variants[variant],
          sizes[size],
          className,
        )}
        {...rest}
      >
        {loading ? (
          <LoaderCircle size={15} className="animate-spin" />
        ) : (
          leftIcon
        )}
        {children}
      </button>
    );
  },
);
