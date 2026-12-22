import {
  Group,
  Hand,
  LayoutGrid,
  ListChecks,
  LocateFixed,
  MousePointer2,
  Palette,
  Redo2,
  Trash2,
  Undo2,
  Ungroup,
} from "lucide-react";
export function CanvasMainToolbar(props: {
  isNarrowScreen: boolean;
  multiSelectMode: boolean;
  onToggleMultiSelectMode: () => void;
  tool: "select" | "pan";
  effectiveTool: "select" | "pan";
  onToggleTool: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasSingleSelected: boolean;
  onFocusSelected: () => void;
  canGroup: boolean;
  canUngroup: boolean;
  onGroup: () => void;
  onUngroup: () => void;
  hasDeletableSelection: boolean;
  onDeleteSelection: () => void;
  onTidy: () => void;
  appearanceOpen: boolean;
  onToggleAppearance: () => void;
}) {
  return (
    <div className="absolute bottom-[calc(16px_+_env(safe-area-inset-bottom))] left-1/2 z-20 flex max-w-[calc(100vw-12px)] -translate-x-1/2 [scrollbar-width:none] items-center gap-0.5 overflow-x-auto rounded-xl border border-ink-600/85 bg-ink-850/90 p-1 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl [&::-webkit-scrollbar]:hidden">
      {props.isNarrowScreen ? (
        <button
          type="button"
          onClick={props.onToggleMultiSelectMode}
          data-testid="multi-select-toggle"
          aria-label={props.multiSelectMode ? "退出多选模式" : "开启多选模式"}
          aria-pressed={props.multiSelectMode}
          title="多选模式：点选多个节点后打组、复制或删除"
          className={
            props.multiSelectMode
              ? "focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-300/15 px-2 text-[11.5px] font-medium text-brand-200 transition"
              : "focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
          }
        >
          <ListChecks size={14} />
          多选
        </button>
      ) : (
        <button
          type="button"
          onClick={props.onToggleTool}
          data-testid="tool-toggle"
          aria-label={
            props.tool === "select"
              ? "当前：选择 / 框选工具，点击切换为移动工具"
              : "当前：移动工具，点击切换为选择工具"
          }
          title={
            props.tool === "select"
              ? "选择 / 框选工具（按住 Space 或 Ctrl 临时平移）"
              : "移动工具（按住 Space 或 Ctrl 临时框选）"
          }
          className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
        >
          {props.effectiveTool === "select" ? (
            <MousePointer2 size={14} />
          ) : (
            <Hand size={14} />
          )}
          <span className="hidden sm:inline">
            {props.effectiveTool === "select" ? "选择" : "移动"}
          </span>
        </button>
      )}
      <div className="mx-0.5 h-5 w-px bg-ink-700" />
      <button
        type="button"
        onClick={props.onUndo}
        disabled={!props.canUndo}
        aria-label="撤销"
        title="撤销（Ctrl/Cmd+Z）"
        data-testid="undo"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Undo2 size={14} />
      </button>
      <button
        type="button"
        onClick={props.onRedo}
        disabled={!props.canRedo}
        aria-label="重做"
        title="重做（Ctrl/Cmd+Shift+Z）"
        data-testid="redo"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Redo2 size={14} />
      </button>
      <div className="mx-0.5 h-5 w-px bg-ink-700" />
      <button
        type="button"
        onClick={props.onFocusSelected}
        disabled={!props.hasSingleSelected}
        aria-label="居中聚焦选中节点"
        title="居中聚焦选中节点"
        data-testid="focus-selected"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35"
      >
        <LocateFixed size={14} />
      </button>
      <button
        type="button"
        onClick={props.onGroup}
        disabled={!props.canGroup}
        aria-label="将选中节点打组"
        title="打组（Ctrl/Cmd+G）"
        data-testid="toolbar-group"
        className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
      >
        <Group size={14} />
      </button>
      <button
        type="button"
        onClick={props.onUngroup}
        disabled={!props.canUngroup}
        aria-label="解散选中的组"
        title="解散分组（Ctrl/Cmd+Shift+G）"
        data-testid="toolbar-ungroup"
        className="focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
      >
        <Ungroup size={14} />
      </button>
      <button
        type="button"
        onClick={props.onDeleteSelection}
        disabled={!props.hasDeletableSelection}
        aria-label="删除选中内容"
        title="删除选中节点或连线（Delete）"
        data-testid="toolbar-delete"
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-red-500/15 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Trash2 size={14} />
      </button>
      <div className="mx-0.5 h-5 w-px bg-ink-700" />
      <button
        type="button"
        onClick={props.onTidy}
        aria-label="整理画布"
        title="整理画布：按连线自动排布节点并适应视图"
        data-testid="tidy-canvas"
        className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
      >
        <LayoutGrid size={14} />
        <span className="hidden sm:inline">整理画布</span>
      </button>
      <div className="mx-0.5 h-5 w-px bg-ink-700" />
      <button
        type="button"
        data-appearance-toggle
        onClick={props.onToggleAppearance}
        aria-label="画布外观"
        aria-pressed={props.appearanceOpen}
        title="画布外观：主题 / 网格 / 图片信息"
        data-testid="appearance-toggle"
        className={
          props.appearanceOpen
            ? "focus-ring flex h-8 w-8 items-center justify-center rounded-lg bg-brand-300/12 text-brand-200 transition"
            : "focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-sand-300 transition hover:bg-ink-750 hover:text-cream"
        }
      >
        <Palette size={14} />
      </button>
    </div>
  );
}
