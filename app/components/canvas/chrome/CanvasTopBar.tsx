import {
  Download,
  KeyRound,
  LayoutGrid,
  LoaderCircle,
  Moon,
  PanelLeft,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Link } from "react-router";
import { Brand, GithubMark } from "../../Logo";
import { GITHUB_REPO_URL } from "../../../lib/constants";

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
  exporting: boolean;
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
          style={{
            width: `${Math.min(30, Math.max(8, props.name.length * 1.08 + 2))}em`,
          }}
          className="focus-ring max-w-[38vw] min-w-[8em] truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13.5px] font-semibold text-cream transition outline-none hover:border-ink-700 hover:bg-ink-900/70 focus:border-brand-300/45 focus:bg-ink-900/85"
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
          aria-label={
            props.theme === "light" ? "切换到深色模式" : "切换到浅色模式"
          }
          title={props.theme === "light" ? "切换到深色模式" : "切换到浅色模式"}
          className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
        >
          {props.theme === "light" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button
          type="button"
          onClick={props.onExport}
          aria-label={props.exporting ? "取消导出项目 JSON" : "导出项目 JSON"}
          title={
            props.exporting
              ? "正在收集媒体并序列化；点击取消导出"
              : "导出项目 JSON（不含 API Key）"
          }
          aria-busy={props.exporting}
          data-testid="export-project"
          className="focus-ring hidden h-9 w-9 items-center justify-center rounded-xl border border-ink-700/80 bg-ink-900/60 text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200 sm:inline-flex"
        >
          {props.exporting ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <Download size={15} />
          )}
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
          <span className="hidden xs:inline">
            {props.hasKey ? "API 已连接" : "设置 Key"}
          </span>
        </button>
      </div>
    </header>
  );
}
