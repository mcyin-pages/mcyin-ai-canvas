import {
  Keyboard,
  ListChecks,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
} from "lucide-react";
export function CanvasViewControls(props: {
  zoomPercent: number;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onZoomIn: () => void;
  onZoomChange: (percent: number) => void;
  onFitView: () => void;
  showMiniMap: boolean;
  onToggleMiniMap: () => void;
  onOpenHelp: () => void;
}) {
  return (
    <div className="absolute bottom-[calc(16px_+_env(safe-area-inset-bottom))] left-3 z-20 flex items-center gap-0.5 rounded-xl border border-ink-600/85 bg-ink-850/90 p-1 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl max-sm:bottom-[calc(78px_+_env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={props.onZoomOut}
        aria-label="缩小画布"
        title="缩小"
        data-testid="zoom-out"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        onClick={props.onZoomReset}
        aria-label="重置缩放为 100%"
        title="重置为 100%"
        data-testid="zoom-reset"
        className="focus-ring h-8 min-w-[50px] rounded-lg px-1 font-mono text-[11px] text-sand-200 transition hover:bg-ink-750"
      >
        {props.zoomPercent}%
      </button>
      <button
        type="button"
        onClick={props.onZoomIn}
        aria-label="放大画布"
        title="放大"
        data-testid="zoom-in"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
      >
        <Plus size={14} />
      </button>
      <input
        type="range"
        min={5}
        max={500}
        step={1}
        value={props.zoomPercent}
        onChange={(event) => props.onZoomChange(Number(event.target.value))}
        aria-label="缩放滑杆"
        title="缩放滑杆"
        data-testid="zoom-slider"
        className="brand-range mx-1 hidden w-20 sm:block"
      />
      <div className="mx-0.5 h-5 w-px bg-ink-700" />
      <button
        type="button"
        onClick={props.onFitView}
        aria-label="适应画布"
        title="适应画布"
        data-testid="fit-view"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
      >
        <Maximize2 size={14} />
      </button>
      <button
        type="button"
        onClick={props.onToggleMiniMap}
        aria-label={props.showMiniMap ? "隐藏小地图" : "显示小地图"}
        aria-pressed={props.showMiniMap}
        title={props.showMiniMap ? "隐藏小地图" : "显示小地图"}
        data-testid="toggle-minimap"
        className={
          props.showMiniMap
            ? "focus-ring flex h-8 w-8 items-center justify-center rounded-lg bg-brand-300/12 text-brand-200 transition hover:bg-brand-300/20 max-sm:hidden"
            : "focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream max-sm:hidden"
        }
      >
        <MapIcon size={14} />
      </button>
      <div className="mx-0.5 h-5 w-px bg-ink-700 max-sm:hidden" />
      <button
        type="button"
        onClick={props.onOpenHelp}
        aria-label="画布指南与快捷键"
        title="画布指南与快捷键"
        data-testid="open-help"
        className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream sm:flex"
      >
        <Keyboard size={15} />
      </button>
    </div>
  );
}

export function CanvasMultiSelectBar(props: {
  selectedCount: number;
  totalCount: number;
  onToggleAll: () => void;
  onDone: () => void;
}) {
  const allSelected =
    props.totalCount > 0 && props.selectedCount === props.totalCount;
  return (
    <div
      data-testid="multi-select-bar"
      className="absolute top-[68px] left-1/2 z-30 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full border border-brand-300/40 bg-ink-850/95 py-1 pr-1 pl-3 text-[11.5px] font-medium text-sand-200 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
    >
      <ListChecks size={13} className="shrink-0 text-brand-300" />
      <span className="px-1 whitespace-nowrap" data-testid="multi-select-count">
        多选模式 · 已选 {props.selectedCount} 个
      </span>
      <button
        type="button"
        onClick={props.onToggleAll}
        data-testid="multi-select-all"
        className="focus-ring inline-flex h-7 shrink-0 items-center rounded-full px-2 text-[11.5px] whitespace-nowrap text-brand-200 transition hover:bg-brand-300/12"
      >
        {allSelected ? "取消全选" : "全选"}
      </button>
      <button
        type="button"
        onClick={props.onDone}
        data-testid="multi-select-done"
        className="focus-ring inline-flex h-7 shrink-0 items-center rounded-full bg-brand-300 px-2.5 text-[11.5px] font-semibold text-ink-950 transition hover:brightness-105"
      >
        完成
      </button>
    </div>
  );
}
