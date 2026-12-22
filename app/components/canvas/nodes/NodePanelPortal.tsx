import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Copy, Trash2, X } from "lucide-react";
import { useViewportStore } from "@xyflow/react";
import { useIsNarrow } from "../../../lib/useIsNarrow";
import {
  isTopDialog,
  registerDialog,
  unregisterDialog,
} from "../../../lib/utils/dialog-stack";
import {
  useCanvasCommands,
  useCanvasPanelNodeId,
} from "../CanvasActionsContext";

/**
 * Renders the configuration panel under the single-selected node. On phones
 * the anchored 560px panel is mostly off-screen, so it is shown as a
 * full-width bottom sheet portaled outside the zoomed flow instead.
 */
export function NodePanelPortal({
  id,
  title,
  panel,
}: {
  id: string;
  title: string;
  panel?: ReactNode;
}) {
  const panelNodeId = useCanvasPanelNodeId();
  if (!panel || panelNodeId !== id) return null;
  return <OpenNodePanelPortal id={id} title={title} panel={panel} />;
}

/**
 * Only mounted for the one node whose panel is open, so closed nodes never
 * subscribe to viewport zoom or register a media-query listener.
 */
function OpenNodePanelPortal({
  id,
  title,
  panel,
}: {
  id: string;
  title: string;
  panel: ReactNode;
}) {
  const { clearSelection, duplicateNode, deleteNode } = useCanvasCommands();
  const zoom = useViewportStore((state) => state.transform[2]);
  const isNarrow = useIsNarrow();
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isNarrow) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialogId = registerDialog(clearSelection);
    const frame = requestAnimationFrame(() => {
      sheetRef.current
        ?.querySelector<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), textarea:not([disabled])",
        )
        ?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog(dialogId)) return;
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        clearSelection();
        return;
      }
      if (event.key !== "Tab" || !sheetRef.current) return;
      const items = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])",
        ),
      ).filter((item) => item.getClientRects().length > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      unregisterDialog(dialogId);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [clearSelection, isNarrow]);

  if (isNarrow) {
    return createPortal(
      <div
        data-node-panel={id}
        data-testid="mobile-node-panel"
        className="fixed inset-0 z-[240] flex flex-col justify-end"
      >
        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
          aria-hidden="true"
          onClick={clearSelection}
        />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${title}配置`}
          className="relative flex max-h-[82dvh] flex-col overflow-hidden rounded-t-2xl border-t border-ink-600/90 bg-ink-850 text-cream shadow-[0_-24px_70px_-20px_rgba(0,0,0,0.95)]"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ink-700/70 px-4 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-1 w-8 shrink-0 rounded-full bg-ink-600"
                aria-hidden="true"
              />
              <span className="truncate text-[12px] font-semibold text-sand-100">
                {title}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => duplicateNode(id)}
                aria-label="创建副本"
                title="创建副本"
                data-testid="mobile-duplicate-node"
                className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-brand-200"
              >
                <Copy size={15} />
              </button>
              <button
                type="button"
                onClick={() => deleteNode(id)}
                aria-label="删除节点"
                title="删除节点"
                data-testid="mobile-delete-node"
                className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-red-500/15 hover:text-red-300"
              >
                <Trash2 size={15} />
              </button>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="关闭配置面板"
                data-testid="close-node-panel"
                className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)]">
            <Suspense fallback={<NodePanelFallback />}>{panel}</Suspense>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return (
    <div
      data-node-panel={id}
      className="nodrag nopan nowheel absolute top-[calc(100%+14px)] left-1/2 z-[70] w-[560px]"
      style={{
        transform: `translateX(-50%) scale(${1 / zoom})`,
        transformOrigin: "top center",
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <div className="rounded-2xl border border-ink-600/90 bg-ink-850/95 p-3.5 text-cream shadow-[0_28px_80px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl">
        <Suspense fallback={<NodePanelFallback />}>{panel}</Suspense>
      </div>
    </div>
  );
}

function NodePanelFallback() {
  return (
    <div className="flex h-24 items-center justify-center text-[12px] text-sand-400">
      正在加载配置面板…
    </div>
  );
}
