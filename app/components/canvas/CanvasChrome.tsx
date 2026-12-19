import type { DragEvent } from "react";
import {
  Download,
  Group,
  Hand,
  Image as ImageIcon,
  KeyRound,
  Keyboard,
  LayoutGrid,
  ListChecks,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  Palette,
  PanelLeft,
  Plus,
  Redo2,
  ShieldCheck,
  StickyNote,
  Sun,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
  Video,
} from "lucide-react";
import { Link } from "react-router";
import { Brand, GithubMark } from "../Logo";
import { GITHUB_REPO_URL } from "../../lib/constants";
import type { CreatableNodeKind } from "./CanvasActionsContext";

export type CanvasSaveState = "saved" | "dirty" | "saving" | "error";

export function CanvasTopBar(props: {
  sidePanelOpen: boolean;
  onToggleSidePanel: () => void;
  name: string;
  onNameChange: (value: string) => void;
  onNameBlur: () => void;
  saveState: CanvasSaveState;
  saveLabel: string;
  saveTime: string;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onExport: () => void;
  hasKey: boolean;
  onOpenKeyDialog: () => void;
}) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex h-[60px] items-center gap-2 border-b border-white/[0.06] bg-ink-950/72 px-3 backdrop-blur-xl sm:px-4">
      <button
        type="button"
        onClick={props.onToggleSidePanel}
        aria-label={props.sidePanelOpen ? "收起创作面板" : "打开创作面板"}
        title="创作面板：节点库 / 资产 / 提示词 / 搜索"
        data-testid="toggle-side-panel"
        aria-pressed={props.sidePanelOpen}
        className={
          props.sidePanelOpen
            ? "focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-300/40 bg-brand-300/12 text-brand-200 transition"
            : "focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
        }
      >
        <PanelLeft size={16} />
      </button>
      <div className="hidden md:block">
        <Brand size={30} />
      </div>
      <div className="md:hidden">
        <Brand size={30} compact />
      </div>
      <div className="mx-1 hidden h-5 w-px bg-ink-700 sm:block" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <input
          value={props.name}
          onChange={(event) => props.onNameChange(event.target.value)}
          onBlur={props.onNameBlur}
          maxLength={48}
          aria-label="画布名称"
          data-testid="project-name-input"
          style={{ width: `${Math.min(30, Math.max(8, props.name.length * 1.08 + 2))}em` }}
          className="focus-ring min-w-[8em] max-w-[38vw] truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13.5px] font-semibold text-cream outline-none transition hover:border-ink-700 hover:bg-ink-900/70 focus:border-brand-300/45 focus:bg-ink-900/85"
        />
        <span
          data-testid="save-status"
          title={props.saveTime ? `最近保存 ${props.saveTime}` : undefined}
          className={
            props.saveState === "error"
              ? "hidden items-center gap-1.5 rounded-full border border-red-400/25 bg-red-500/10 px-2 py-1 text-[10.5px] text-red-200 sm:inline-flex"
              : "hidden items-center gap-1.5 rounded-full border border-ink-700/70 bg-ink-900/55 px-2 py-1 text-[10.5px] text-sand-400 sm:inline-flex"
          }
        >
          <span
            className={
              props.saveState === "error"
                ? "h-1.5 w-1.5 rounded-full bg-red-400"
                : props.saveState === "saved"
                  ? "h-1.5 w-1.5 rounded-full bg-emerald-400"
                  : "h-1.5 w-1.5 animate-pulse rounded-full bg-brand-300"
            }
          />
          {props.saveLabel}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="canvas-github-link"
          aria-label="GitHub 仓库"
          title="在 GitHub 查看源码"
          className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-700/80 bg-ink-900/60 px-2.5 text-xs font-medium text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
        >
          <GithubMark size={14} />
          <span className="hidden sm:inline">GitHub</span>
        </a>
        <button
          type="button"
          onClick={props.onToggleTheme}
          data-testid="canvas-theme-toggle"
          aria-label={props.theme === "light" ? "切换到深色模式" : "切换到浅色模式"}
          title={props.theme === "light" ? "切换到深色模式" : "切换到浅色模式"}
          className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
        >
          {props.theme === "light" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button
          type="button"
          onClick={props.onExport}
          aria-label="导出项目 JSON"
          title="导出项目 JSON（不含 API Key）"
          data-testid="export-project"
          className="focus-ring hidden h-9 w-9 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 sm:inline-flex"
        >
          <Download size={15} />
        </button>
        <Link
          to="/projects"
          data-testid="nav-projects"
          className="focus-ring hidden h-9 items-center gap-1.5 rounded-xl border border-ink-700/80 bg-ink-900/60 px-2.5 text-xs font-medium text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 lg:inline-flex"
          title="我的画布"
        >
          <LayoutGrid size={14} />
          我的画布
        </Link>
        <button
          type="button"
          onClick={props.onOpenKeyDialog}
          data-testid="canvas-api-key"
          className={
            props.hasKey
              ? "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-2.5 text-xs font-medium text-emerald-200 transition hover:border-emerald-400/35"
              : "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-brand-300/35 bg-brand-300/10 px-2.5 text-xs font-medium text-brand-200 transition hover:bg-brand-300/15"
          }
          title={props.hasKey ? "API Key 已保存，点击管理" : "设置 API Key"}
        >
          {props.hasKey ? <ShieldCheck size={14} /> : <KeyRound size={14} />}
          <span className="hidden xs:inline">{props.hasKey ? "API 已连接" : "设置 Key"}</span>
        </button>
      </div>
    </header>
  );
}

const TOOL_ITEMS: Array<{
  kind: CreatableNodeKind;
  label: string;
  icon: typeof Type;
  testId: string;
  draggable: boolean;
}> = [
  { kind: "text", label: "文本生成", icon: Type, testId: "tool-text", draggable: true },
  { kind: "image", label: "图片生成", icon: ImageIcon, testId: "tool-image", draggable: true },
  { kind: "video", label: "视频生成", icon: Video, testId: "tool-video", draggable: true },
  { kind: "note", label: "灵感便签", icon: StickyNote, testId: "tool-note", draggable: true },
];

export function CanvasToolPalette(props: {
  onAddNode: (kind: CreatableNodeKind) => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>, kind: CreatableNodeKind) => void;
  onUpload: () => void;
}) {
  return (
    <aside
      className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1 rounded-2xl border border-ink-600/80 bg-ink-850/90 p-1.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl max-sm:left-2 max-sm:gap-0.5 max-sm:p-1"
      aria-label="节点工具栏"
    >
      {TOOL_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.kind}
            type="button"
            draggable={item.draggable}
            onDragStart={(event) => props.onDragStart(event, item.kind)}
            onClick={() => props.onAddNode(item.kind)}
            data-testid={item.testId}
            aria-label={`添加${item.label}节点`}
            className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
          >
            <Icon size={17} />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden whitespace-nowrap rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
              {item.label}
              <span className="ml-1.5 text-sand-500">点击或拖入</span>
            </span>
          </button>
        );
      })}
      <div className="my-0.5 h-px w-full bg-ink-700/80" />
      <button
        type="button"
        onClick={props.onUpload}
        data-testid="tool-upload"
        aria-label="上传图片素材"
        className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
      >
        <Upload size={17} />
        <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden whitespace-nowrap rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
          上传图片素材
        </span>
      </button>
    </aside>
  );
}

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
    <div className="absolute bottom-[calc(16px_+_env(safe-area-inset-bottom))] left-1/2 z-20 flex max-w-[calc(100vw-12px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl border border-ink-600/85 bg-ink-850/90 p-1 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
          aria-label={props.tool === "select" ? "当前：选择 / 框选工具，点击切换为移动工具" : "当前：移动工具，点击切换为选择工具"}
          title={
            props.tool === "select"
              ? "选择 / 框选工具（按住 Space 或 Ctrl 临时平移）"
              : "移动工具（按住 Space 或 Ctrl 临时框选）"
          }
          className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-sand-200 transition hover:bg-ink-750 hover:text-brand-200"
        >
          {props.effectiveTool === "select" ? <MousePointer2 size={14} /> : <Hand size={14} />}
          <span className="hidden sm:inline">{props.effectiveTool === "select" ? "选择" : "移动"}</span>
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
  const allSelected = props.totalCount > 0 && props.selectedCount === props.totalCount;
  return (
    <div
      data-testid="multi-select-bar"
      className="absolute left-1/2 top-[68px] z-30 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full border border-brand-300/40 bg-ink-850/95 py-1 pl-3 pr-1 text-[11.5px] font-medium text-sand-200 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
    >
      <ListChecks size={13} className="shrink-0 text-brand-300" />
      <span className="whitespace-nowrap px-1" data-testid="multi-select-count">
        多选模式 · 已选 {props.selectedCount} 个
      </span>
      <button
        type="button"
        onClick={props.onToggleAll}
        data-testid="multi-select-all"
        className="focus-ring inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[11.5px] text-brand-200 transition hover:bg-brand-300/12"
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