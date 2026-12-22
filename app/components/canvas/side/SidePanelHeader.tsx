import type { ReactNode } from "react";
import { Images, Search, Sparkles, Type, X } from "lucide-react";
import { cx } from "../../../lib/utils";

export type SidePanelTabId = "nodes" | "assets" | "prompts" | "search";

export const SIDE_PANEL_TABS: Array<{
  id: SidePanelTabId;
  label: string;
  icon: ReactNode;
}> = [
  { id: "nodes", label: "节点", icon: <Sparkles size={13} /> },
  { id: "assets", label: "资产", icon: <Images size={13} /> },
  { id: "prompts", label: "提示词", icon: <Type size={13} /> },
  { id: "search", label: "搜索", icon: <Search size={13} /> },
];

export function SidePanelHeader({
  tab,
  onTabChange,
  onClose,
}: {
  tab: SidePanelTabId;
  onTabChange: (tab: SidePanelTabId) => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-ink-700/70 px-3.5">
        <span className="font-display text-[13px] font-semibold text-cream">
          创作面板
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起侧边栏"
          title="收起侧边栏"
          className="focus-ring flex h-7 w-7 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
        >
          <X size={15} />
        </button>
      </div>

      <div className="flex shrink-0 gap-0.5 border-b border-ink-700/70 px-2 py-1.5">
        {SIDE_PANEL_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            data-testid={`side-tab-${item.id}`}
            className={cx(
              "focus-ring inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition",
              tab === item.id
                ? "bg-brand-300/12 text-brand-200"
                : "text-sand-400 hover:bg-white/[0.04] hover:text-sand-100",
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
