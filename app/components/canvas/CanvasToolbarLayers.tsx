import type { CanvasNode, CanvasTheme, ProjectSettings } from "../../lib/types";
import { getGroupId } from "../../lib/groups";
import {
  CanvasMainToolbar,
  CanvasMultiSelectBar,
  CanvasViewControls,
} from "./CanvasChrome";
import { NodeHoverToolbar } from "./NodeHoverToolbar";
import { SelectionToolbar } from "./SelectionToolbar";
import { CanvasAppearancePanel } from "./panels/CanvasAppearancePanel";

export type CanvasToolbarMedia = {
  type: "image" | "video";
  url: string;
  title: string;
  filename: string;
} | null;

export type CanvasToolbarPosition = { left: number; top: number } | null;

export type CanvasToolbarActions = {
  onToggleMultiSelectMode: () => void;
  onToggleTool: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFocusSelected: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDeleteSelection: () => void;
  onTidy: () => void;
  onToggleAppearance: () => void;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  onRequestClearCanvas: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onZoomIn: () => void;
  onZoomChange: (percent: number) => void;
  onFitView: () => void;
  onToggleMiniMap: () => void;
  onOpenHelp: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDoneMultiSelect: () => void;
  onToolbarEnter: (nodeId: string) => void;
  onToolbarLeave: (nodeId: string) => void;
  onOpenInfo: (id: string) => void;
  onDownloadMedia: (media: NonNullable<CanvasToolbarMedia>) => void;
  onViewMedia: (media: NonNullable<CanvasToolbarMedia>) => void;
  onRetryNode: (id: string) => void;
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onFocusNode: (id: string) => void;
  onUngroupNodes: (ids: string[]) => void;
  onCopySelection: () => void;
};

export type CanvasToolbarLayersProps = {
  isNarrowScreen: boolean;
  multiSelectMode: boolean;
  tool: "select" | "pan";
  effectiveTool: "select" | "pan";
  canUndo: boolean;
  canRedo: boolean;
  hasSingleSelected: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  hasDeletableSelection: boolean;
  appearanceOpen: boolean;
  settings: Required<ProjectSettings>;
  theme: CanvasTheme;
  zoomPercent: number;
  showMiniMap: boolean;
  selectedCount: number;
  totalCount: number;
  toolbarNode: CanvasNode | null;
  toolbarPosition: CanvasToolbarPosition;
  toolbarMedia: CanvasToolbarMedia;
  selectionBounds: { left: number; top: number } | null;
  actions: CanvasToolbarActions;
};

/**
 * In-canvas overlay controls: primary toolbar, appearance popover, zoom/view
 * controls, touch multi-select bar, gesture hint and node/selection toolbars.
 */
export function CanvasToolbarLayers({
  isNarrowScreen,
  multiSelectMode,
  tool,
  effectiveTool,
  canUndo,
  canRedo,
  hasSingleSelected,
  canGroup,
  canUngroup,
  hasDeletableSelection,
  appearanceOpen,
  settings,
  theme,
  zoomPercent,
  showMiniMap,
  selectedCount,
  totalCount,
  toolbarNode,
  toolbarPosition,
  toolbarMedia,
  selectionBounds,
  actions,
}: CanvasToolbarLayersProps) {
  return (
    <>
      <CanvasMainToolbar
        isNarrowScreen={isNarrowScreen}
        multiSelectMode={multiSelectMode}
        onToggleMultiSelectMode={actions.onToggleMultiSelectMode}
        tool={tool}
        effectiveTool={effectiveTool}
        onToggleTool={actions.onToggleTool}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={actions.onUndo}
        onRedo={actions.onRedo}
        hasSingleSelected={hasSingleSelected}
        onFocusSelected={actions.onFocusSelected}
        canGroup={canGroup}
        canUngroup={canUngroup}
        onGroup={actions.onGroup}
        onUngroup={actions.onUngroup}
        hasDeletableSelection={hasDeletableSelection}
        onDeleteSelection={actions.onDeleteSelection}
        onTidy={actions.onTidy}
        appearanceOpen={appearanceOpen}
        onToggleAppearance={actions.onToggleAppearance}
      />

      {appearanceOpen && (
        <div className="absolute bottom-[calc(68px_+_env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2">
          <CanvasAppearancePanel
            settings={{ ...settings, theme }}
            onUpdate={actions.onUpdateSettings}
            onClearCanvas={actions.onRequestClearCanvas}
          />
        </div>
      )}

      <CanvasViewControls
        zoomPercent={zoomPercent}
        onZoomOut={actions.onZoomOut}
        onZoomReset={actions.onZoomReset}
        onZoomIn={actions.onZoomIn}
        onZoomChange={actions.onZoomChange}
        onFitView={actions.onFitView}
        showMiniMap={showMiniMap}
        onToggleMiniMap={actions.onToggleMiniMap}
        onOpenHelp={actions.onOpenHelp}
      />

      {multiSelectMode && (
        <CanvasMultiSelectBar
          selectedCount={selectedCount}
          totalCount={totalCount}
          onToggleAll={() => {
            if (totalCount > 0 && selectedCount === totalCount) actions.onClearSelection();
            else actions.onSelectAll();
          }}
          onDone={actions.onDoneMultiSelect}
        />
      )}

      <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-ink-700/70 bg-ink-900/70 px-3.5 py-1.5 text-[11px] text-sand-500 backdrop-blur-md lg:flex">
        <span className="h-1 w-1 rounded-full bg-brand-300/80" />
        拖拽空白框选 · 滚轮缩放 · 右键菜单 · 双击空白创建节点
      </div>

      {toolbarNode && toolbarPosition && (
        <NodeHoverToolbar
          node={toolbarNode}
          left={toolbarPosition.left}
          top={toolbarPosition.top}
          onMouseEnter={() => actions.onToolbarEnter(toolbarNode.id)}
          onMouseLeave={() => actions.onToolbarLeave(toolbarNode.id)}
          actions={{
            onInfo: () => actions.onOpenInfo(toolbarNode.id),
            onDownload: toolbarMedia ? () => actions.onDownloadMedia(toolbarMedia) : undefined,
            onView: toolbarMedia ? () => actions.onViewMedia(toolbarMedia) : undefined,
            onRetry:
              (toolbarNode.data as { status?: string }).status === "error"
                ? () => actions.onRetryNode(toolbarNode.id)
                : undefined,
            onDuplicate: () => actions.onDuplicateNode(toolbarNode.id),
            onDelete: () => actions.onDeleteNode(toolbarNode.id),
            onFocus: () => actions.onFocusNode(toolbarNode.id),
            onUngroup:
              toolbarNode.type === "group" || getGroupId(toolbarNode)
                ? () => actions.onUngroupNodes([toolbarNode.id])
                : undefined,
          }}
        />
      )}

      {selectionBounds && (
        <SelectionToolbar
          count={selectedCount}
          left={selectionBounds.left}
          top={selectionBounds.top}
          minTop={multiSelectMode ? 118 : 68}
          canGroup={canGroup}
          canUngroup={canUngroup}
          onGroup={actions.onGroup}
          onUngroup={actions.onUngroup}
          onCopy={actions.onCopySelection}
          onDelete={actions.onDeleteSelection}
        />
      )}
    </>
  );
}