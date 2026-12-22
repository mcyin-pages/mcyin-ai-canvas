import {
  FileText,
  Group,
  Image as ImageIcon,
  Music,
  StickyNote,
} from "lucide-react";
import type { MentionCandidate } from "../../lib/mentions";
import { cx } from "../../lib/utils";

type PromptMentionMenuProps = {
  listboxId: string;
  nodeId: string;
  candidatesCount: number;
  filtered: MentionCandidate[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (candidate: MentionCandidate) => void;
};

export function PromptMentionMenu({
  listboxId,
  nodeId,
  candidatesCount,
  filtered,
  activeIndex,
  onActiveIndexChange,
  onSelect,
}: PromptMentionMenuProps) {
  return (
    <div
      className="absolute top-full left-0 z-[90] mt-1 w-full overflow-hidden rounded-xl border border-ink-600/90 bg-ink-850/95 p-1 shadow-[0_18px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      id={listboxId}
      role="listbox"
      aria-label="可引用的上游节点"
      data-testid={`mention-menu-${nodeId}`}
      onMouseDown={(event) => event.preventDefault()}
    >
      {filtered.length === 0 ? (
        <div className="px-2 py-1.5 text-[10.5px] text-sand-500">
          {candidatesCount === 0
            ? "没有可引用的候选节点"
            : "没有匹配的候选节点"}
        </div>
      ) : (
        <div className="max-h-44 overflow-y-auto">
          {filtered.map((candidate, index) => (
            <button
              key={candidate.id}
              id={`${listboxId}-option-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              ref={(element) => {
                if (index === activeIndex)
                  element?.scrollIntoView({ block: "nearest" });
              }}
              aria-selected={index === activeIndex}
              data-testid={`mention-option-${nodeId}-${candidate.id}`}
              onMouseEnter={() => onActiveIndexChange(index)}
              onClick={() => onSelect(candidate)}
              className={cx(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition",
                index === activeIndex
                  ? "bg-brand-300/12 text-brand-100"
                  : "text-sand-300 hover:bg-white/[0.05]",
              )}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-ink-600 bg-ink-900/70 text-sand-400">
                {candidate.kind === "image" || candidate.kind === "picture" ? (
                  <ImageIcon size={11} />
                ) : candidate.kind === "audio" ? (
                  <Music size={11} />
                ) : candidate.kind === "note" ? (
                  <StickyNote size={11} />
                ) : candidate.kind === "group" ? (
                  <Group size={11} />
                ) : (
                  <FileText size={11} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-medium">
                  {candidate.title}
                </span>
                <span className="block truncate text-[9.5px] text-sand-500">
                  {candidate.subtitle}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
