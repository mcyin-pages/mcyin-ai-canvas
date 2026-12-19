import { useState } from "react";
import type { CanvasNode } from "../../lib/types";
import type { CreatableNodeKind } from "./CanvasActionsContext";
import { SidePanelHeader, type SidePanelTabId } from "./side/SidePanelHeader";
import { SidePanelNodesTab } from "./side/SidePanelNodesTab";
import { SidePanelAssetsTab } from "./side/SidePanelAssetsTab";
import { SidePanelPromptsTab } from "./side/SidePanelPromptsTab";
import { SidePanelSearchTab } from "./side/SidePanelSearchTab";

type SidePanelProps = {
  nodes: CanvasNode[];
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind) => void;
  onAddImage: (dataUrl: string, name: string) => void;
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

  return (
    <aside
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-ink-700/80 bg-ink-900/95 text-sand-200 max-sm:fixed max-sm:inset-y-0 max-sm:left-0 max-sm:z-[150] max-sm:w-[min(300px,84vw)] max-sm:shadow-[0_24px_70px_-18px_rgba(0,0,0,0.9)]"
      data-testid="canvas-side-panel"
    >
      <SidePanelHeader tab={tab} onTabChange={setTab} onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {tab === "nodes" && <SidePanelNodesTab onAddNode={onAddNode} />}
        {tab === "assets" && <SidePanelAssetsTab active onAddImage={onAddImage} />}
        {tab === "prompts" && <SidePanelPromptsTab onCreatePromptNode={onCreatePromptNode} />}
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