import { Link } from "react-router";
import { Copy, FolderOpen, Layers, Trash2 } from "lucide-react";
import type { ProjectMeta } from "../lib/types";
import { formatRelativeTime } from "../lib/utils";
import { describeProjectTemplate } from "../lib/projects";
import { LogoMark } from "./Logo";
import { HighlightText } from "./ui/HighlightText";

interface ProjectCardProps {
  meta: ProjectMeta;
  query?: string;
  onDuplicate?: (meta: ProjectMeta) => void;
  onDelete?: (meta: ProjectMeta) => void;
  highlight?: boolean;
}

function ProjectThumb({ meta }: { meta: ProjectMeta }) {
  if (meta.thumbnail) {
    return (
      <img
        src={meta.thumbnail}
        alt=""
        className="h-full w-full object-cover"
        loading="lazy"
      />
    );
  }
  if (meta.template === "sample") {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[radial-gradient(120%_120%_at_10%_10%,#3b2a17_0%,#1a1413_55%,#0c0a0b_100%)]">
        <div className="dot-grid-bg absolute inset-0 opacity-60" />
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 360 190"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M78 105 C 108 105, 112 90, 142 90"
            stroke="#FAD551"
            strokeOpacity=".55"
            strokeWidth="1.5"
          />
          <path
            d="M198 90 C 228 90, 232 105, 262 105"
            stroke="#DA8353"
            strokeOpacity=".8"
            strokeWidth="1.5"
          />
          <rect
            x="42"
            y="76"
            width="48"
            height="58"
            rx="9"
            fill="#171314"
            stroke="#403531"
          />
          <rect
            x="132"
            y="58"
            width="64"
            height="64"
            rx="10"
            fill="#171314"
            stroke="#FAD551"
            strokeOpacity=".45"
          />
          <rect
            x="252"
            y="70"
            width="66"
            height="68"
            rx="11"
            fill="#171314"
            stroke="#DA8353"
            strokeOpacity=".6"
          />
          <circle cx="66" cy="92" r="6" fill="#FAD551" fillOpacity=".85" />
          <path
            d="M156 88h26M156 96h18M156 104h22"
            stroke="#D2BFAE"
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity=".6"
          />
          <circle
            cx="285"
            cy="104"
            r="14"
            fill="#DA8353"
            fillOpacity=".22"
            stroke="#FAD551"
          />
          <path d="M281 98l11 6-11 6z" fill="#FAD551" />
        </svg>
        <div className="absolute top-3 right-3 rounded-full border border-brand-300/25 bg-ink-950/60 px-2 py-0.5 font-mono text-[9px] tracking-widest text-brand-200 uppercase backdrop-blur">
          sample flow
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(100%_100%_at_50%_0%,#221b18_0%,#121011_60%,#0c0a0b_100%)]">
      <div className="dot-grid-bg absolute inset-0 opacity-50" />
      <LogoMark size={64} className="opacity-90" />
    </div>
  );
}

export function ProjectCard({
  meta,
  query,
  onDuplicate,
  onDelete,
  highlight = false,
}: ProjectCardProps) {
  return (
    <article
      className={
        highlight
          ? "group relative overflow-hidden rounded-2xl border border-brand-300/35 bg-ink-850/95 shadow-[0_24px_60px_-30px_rgba(250,213,81,0.28)] transition duration-300 hover:-translate-y-0.5 hover:border-brand-300/55"
          : "group relative overflow-hidden rounded-2xl border border-ink-700/85 bg-ink-850/90 transition duration-300 hover:-translate-y-0.5 hover:border-ink-500 hover:shadow-[0_24px_50px_-28px_rgba(0,0,0,0.9)]"
      }
      data-testid={`project-card-${meta.id}`}
    >
      <Link
        to={`/canvas/${meta.id}`}
        className="focus-ring block"
        aria-label={`打开画布：${meta.name}`}
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-ink-700/75 bg-ink-900">
          <ProjectThumb meta={meta} />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/55 via-transparent to-transparent opacity-70" />
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-ink-600/70 bg-ink-950/70 px-2.5 py-1 text-[10px] font-medium text-sand-200 backdrop-blur-md">
            <Layers size={11} className="text-brand-300" />
            {meta.nodeCount} 节点 · {meta.edgeCount} 连线
          </span>
          <span className="absolute top-3 right-3 rounded-full border border-ink-600/70 bg-ink-950/65 px-2 py-1 text-[10px] text-sand-300 backdrop-blur-md">
            {describeProjectTemplate(meta.template)}
          </span>
        </div>
        <div className="p-4">
          <h3 className="truncate pr-10 text-[14px] font-semibold tracking-tight text-cream transition group-hover:text-brand-100">
            <HighlightText text={meta.name} query={query} />
          </h3>
          <p className="mt-1.5 truncate text-[11.5px] text-sand-500">
            <HighlightText text={meta.summary} query={query} />
          </p>
          <div className="mt-3 flex items-center justify-between text-[11px] text-sand-500">
            <span>{formatRelativeTime(meta.updatedAt)}更新</span>
            <span className="inline-flex items-center gap-1 font-medium text-brand-200 opacity-0 transition group-hover:opacity-100">
              <FolderOpen size={12} />
              打开画布
            </span>
          </div>
        </div>
      </Link>

      {(onDuplicate || onDelete) && (
        <div className="absolute top-3 right-3 flex translate-y-[-4px] items-center gap-1 opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 focus-within:translate-y-0 focus-within:opacity-100">
          {onDuplicate && (
            <button
              type="button"
              onClick={() => onDuplicate(meta)}
              aria-label={`复制画布：${meta.name}`}
              title="复制画布"
              className="focus-ring flex h-7 w-7 items-center justify-center rounded-lg border border-ink-600/70 bg-ink-950/80 text-sand-200 backdrop-blur-md transition hover:border-brand-300/40 hover:text-brand-200"
            >
              <Copy size={13} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(meta)}
              aria-label={`删除画布：${meta.name}`}
              title="删除画布"
              className="focus-ring flex h-7 w-7 items-center justify-center rounded-lg border border-ink-600/70 bg-ink-950/80 text-sand-200 backdrop-blur-md transition hover:border-red-400/40 hover:text-red-300"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
