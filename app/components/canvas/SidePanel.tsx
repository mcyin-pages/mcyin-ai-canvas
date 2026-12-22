import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useIsNarrow } from "../../lib/useIsNarrow";
import {
  isTopDialog,
  registerDialog,
  unregisterDialog,
} from "../../lib/utils/dialog-stack";
import { LoaderCircle } from "lucide-react";
import type { CanvasNode } from "../../lib/types";
import type { UploadedImageInput } from "../../lib/image-data";
import type { CreatableNodeKind } from "./CanvasActionsContext";
import { SidePanelHeader, type SidePanelTabId } from "./side/SidePanelHeader";
import { SidePanelNodesTab } from "./side/SidePanelNodesTab";
import { SidePanelSearchTab } from "./side/SidePanelSearchTab";

const SidePanelAssetsTab = lazy(() =>
  import("./side/SidePanelAssetsTab").then((module) => ({
    default: module.SidePanelAssetsTab,
  })),
);
const SidePanelPromptsTab = lazy(() =>
  import("./side/SidePanelPromptsTab").then((module) => ({
    default: module.SidePanelPromptsTab,
  })),
);

function SidePanelTabFallback() {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-[11px] text-sand-500">
      <LoaderCircle size={13} className="animate-spin" />
      正在加载…
    </div>
  );
}

type SidePanelProps = {
  nodes: CanvasNode[];
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind) => void;
  onAddImage: (upload: UploadedImageInput, name: string) => void;
  onFocusNode: (id: string) => void;
  onCreatePromptNode: (prompt: string) => void;
};

export function SidePanel({
  nodes,
  onClose,
  onAddNode,
  onAddImage,
  onFocusNode,
  onCreatePromptNode,
}: SidePanelProps) {
  const [tab, setTab] = useState<SidePanelTabId>("nodes");
  const [query, setQuery] = useState("");
  const isNarrow = useIsNarrow();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isNarrow) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialogId = registerDialog(() => closeRef.current());
    const frame = requestAnimationFrame(() =>
      panelRef.current
        ?.querySelector<HTMLElement>("button:not([disabled])")
        ?.focus(),
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog(dialogId)) return;
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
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
  }, [isNarrow]);

  return (
    <aside
      ref={panelRef}
      role={isNarrow ? "dialog" : undefined}
      aria-modal={isNarrow ? true : undefined}
      aria-label="画布资源面板"
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-ink-700/80 bg-ink-900/95 text-sand-200 max-sm:fixed max-sm:inset-y-0 max-sm:left-0 max-sm:z-[150] max-sm:w-[min(300px,84vw)] max-sm:shadow-[0_24px_70px_-18px_rgba(0,0,0,0.9)]"
      data-testid="canvas-side-panel"
    >
      <SidePanelHeader tab={tab} onTabChange={setTab} onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {tab === "nodes" && <SidePanelNodesTab onAddNode={onAddNode} />}
        {tab === "assets" && (
          <Suspense fallback={<SidePanelTabFallback />}>
            <SidePanelAssetsTab active onAddImage={onAddImage} />
          </Suspense>
        )}
        {tab === "prompts" && (
          <Suspense fallback={<SidePanelTabFallback />}>
            <SidePanelPromptsTab onCreatePromptNode={onCreatePromptNode} />
          </Suspense>
        )}
        {tab === "search" && (
          <SidePanelSearchTab
            nodes={nodes}
            query={query}
            onQueryChange={setQuery}
            onFocusNode={onFocusNode}
          />
        )}
      </div>
    </aside>
  );
}
