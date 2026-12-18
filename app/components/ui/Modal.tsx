import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cx } from "../../lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  hideClose?: boolean;
  closeOnBackdrop?: boolean;
  panelClassName?: string;
  testId?: string;
}

const widths = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
  hideClose = false,
  closeOnBackdrop = true,
  panelClassName,
  testId,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop fixed inset-0 z-[250] flex items-center justify-center overflow-y-auto bg-black/72 p-4 backdrop-blur-md sm:p-6"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : "对话框"}
        data-testid={testId}
        className={cx(
          "modal-panel relative my-auto w-full overflow-hidden rounded-2xl border border-ink-600/90 bg-ink-850 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85),0_0_0_1px_rgba(250,213,81,0.06)]",
          widths[size],
          panelClassName,
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start justify-between gap-4 border-b border-ink-700/70 px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              {title && <h2 className="font-display text-lg font-semibold tracking-tight text-cream">{title}</h2>}
              {subtitle && <p className="mt-1 text-[13px] leading-relaxed text-sand-400">{subtitle}</p>}
            </div>
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭对话框"
                data-testid="modal-close"
                className="focus-ring -mr-1 -mt-1 rounded-lg p-1.5 text-sand-400 transition hover:bg-white/[0.07] hover:text-cream"
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-ink-700/70 bg-ink-900/55 px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}