import { memo } from "react";
import { CanvasMainToolbar } from "./chrome/CanvasMainToolbar";
import { CanvasMultiSelectBar } from "./chrome/CanvasViewControls";
import { ConnectedCanvasViewControls } from "./chrome/ConnectedCanvasViewControls";
import { ConnectedNodeHoverToolbar } from "./chrome/ConnectedNodeHoverToolbar";
import { ViewportSelectionToolbar } from "./chrome/ViewportSelectionToolbar";
import { CanvasAppearancePanel } from "./panels/CanvasAppearancePanel";
import type { CanvasToolbarLayersProps } from "./CanvasToolbarTypes";

/**
 * In-canvas overlay controls: primary toolbar, appearance popover, zoom/view
 * controls, touch multi-select bar, gesture hint and node/selection toolbars.
 * Viewport/hover subscriptions live in the connected leaf components.
 */
function CanvasToolbarLayersImpl({
  isNarrowScreen,
  isDragging,
  multiSelectMode,
  tool,
  effectiveTool,
  canUndo,
  canRedo,
  hasSingleSelected,
  singleSelectedId,
  canGroup,
  canUngroup,
  hasDeletableSelection,
  appearanceOpen,
  settings,
  theme,
  showMiniMap,
  selectedCount,
  totalCount,
  selectionAnchor,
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

      <ConnectedCanvasViewControls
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
            if (totalCount > 0 && selectedCount === totalCount)
              actions.onClearSelection();
            else actions.onSelectAll();
          }}
          onDone={actions.onDoneMultiSelect}
        />
      )}

      <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-ink-700/70 bg-ink-900/70 px-3.5 py-1.5 text-[11px] text-sand-500 backdrop-blur-md lg:flex">
        <span className="h-1 w-1 rounded-full bg-brand-300/80" />
        拖拽空白框选 · 滚轮缩放 · 右键菜单 · 双击空白创建节点
      </div>

      <ConnectedNodeHoverToolbar
        isNarrowScreen={isNarrowScreen}
        isDragging={isDragging}
        multiSelectMode={multiSelectMode}
        selectedNodeId={singleSelectedId}
        actions={actions}
      />

      {selectionAnchor && (
        <ViewportSelectionToolbar
          selectionAnchor={selectionAnchor}
          selectedCount={selectedCount}
          multiSelectMode={multiSelectMode}
          canGroup={canGroup}
          canUngroup={canUngroup}
          actions={actions}
        />
      )}
    </>
  );
}

export const CanvasToolbarLayers = memo(CanvasToolbarLayersImpl);
