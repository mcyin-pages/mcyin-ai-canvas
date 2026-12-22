import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cx, uid } from "../lib/utils";

type ToastKind = "success" | "error" | "info";

type ToastItem = {
  id: string;
  message: string;
  kind: ToastKind;
};

type ToastContextValue = {
  toast: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = uid("toast");
      setToasts((current) => [...current.slice(-3), { id, message, kind }]);
      const timer = window.setTimeout(
        () => dismiss(id),
        kind === "error" ? 5200 : 3400,
      );
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed top-20 right-4 z-[300] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
        aria-atomic="false"
        data-testid="toast-viewport"
      >
        {toasts.map((item) => {
          const Icon =
            item.kind === "success"
              ? CheckCircle2
              : item.kind === "error"
                ? AlertTriangle
                : Info;
          return (
            <div
              key={item.id}
              role="status"
              data-testid={`toast-${item.kind}`}
              className={cx(
                "toast-enter pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-2xl backdrop-blur-xl",
                item.kind === "success" &&
                  "toast-item toast-item-success border-emerald-400/25 bg-[#14201a]/95 text-emerald-50",
                item.kind === "error" &&
                  "toast-item toast-item-error border-red-400/30 bg-[#241416]/95 text-red-50",
                item.kind === "info" &&
                  "toast-item border-brand-300/25 bg-ink-850/95 text-sand-100",
              )}
            >
              <Icon
                size={17}
                className={cx(
                  "mt-0.5 shrink-0",
                  item.kind === "success" && "text-emerald-400",
                  item.kind === "error" && "text-red-400",
                  item.kind === "info" && "text-brand-300",
                )}
              />
              <span className="min-w-0 flex-1 leading-relaxed">
                {item.message}
              </span>
              <button
                type="button"
                className="toast-close nodrag rounded-md p-0.5 transition"
                onClick={() => dismiss(item.id)}
                aria-label="关闭提示"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
