import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cx } from "../../../lib/utils";

export type CanvasMenuItem =
  | { type: "separator"; id: string }
  | {
      type: "item";
      id: string;
      label: string;
      icon?: ReactNode;
      shortcut?: string;
      danger?: boolean;
      disabled?: boolean;
      active?: boolean;
      onSelect: () => void;
    };

export function CanvasMenu({
  x,
  y,
  items,
  onClose,
  title,
  testId,
}: {
  x: number;
  y: number;
  items: CanvasMenuItem[];
  onClose: () => void;
  title?: string;
  testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [position, setPosition] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    setPosition({ left, top });
  }, [x, y, items.length]);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusableItems = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLButtonElement>(
          "[role='menuitem']:not([disabled])",
        ) ?? [],
      );
    const frame = requestAnimationFrame(() => focusableItems()[0]?.focus());
    const handlePointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node))
        closeRef.current();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key === "Tab") {
        closeRef.current();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const buttons = focusableItems();
      if (!buttons.length) return;
      event.preventDefault();
      const current = buttons.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? buttons.length - 1
            : event.key === "ArrowDown"
              ? (current + 1 + buttons.length) % buttons.length
              : (current - 1 + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title ?? "画布操作菜单"}
      data-canvas-menu
      data-testid={testId}
      className="fixed z-[220] max-w-[280px] min-w-[208px] rounded-xl border border-ink-600/90 bg-ink-850/95 p-1 text-sand-200 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      style={{ left: position.left, top: position.top }}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {title && (
        <div className="px-2 pt-1.5 pb-1 text-[10.5px] font-medium text-sand-500">
          {title}
        </div>
      )}
      {items.map((item) => {
        if (item.type === "separator") {
          return (
            <div
              key={item.id}
              role="separator"
              className="my-1 h-px bg-ink-700/80"
            />
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            tabIndex={-1}
            disabled={item.disabled}
            data-testid={`menu-item-${item.id}`}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.onSelect();
            }}
            className={cx(
              "focus-ring flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[12px] transition disabled:cursor-not-allowed disabled:opacity-40",
              item.danger
                ? "text-red-300 hover:bg-red-500/12 hover:text-red-200"
                : item.active
                  ? "bg-brand-300/12 text-brand-200"
                  : "text-sand-200 hover:bg-white/[0.06] hover:text-cream",
            )}
          >
            {item.icon && (
              <span
                className={cx(
                  "flex h-4 w-4 shrink-0 items-center justify-center",
                  item.danger ? "text-red-300" : "text-sand-400",
                )}
              >
                {item.icon}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.shortcut && (
              <span className="ml-auto shrink-0 font-mono text-[9.5px] text-sand-500">
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
