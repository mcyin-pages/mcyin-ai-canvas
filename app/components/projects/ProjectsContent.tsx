import { Plus, SearchX, Sparkles } from "lucide-react";
import { Button } from "../ui/Button";
import { LogoMark } from "../Logo";
import { ProjectCard } from "../ProjectCard";
import type { ProjectMeta } from "../../lib/types";

/** Project list states: loading skeleton, empty workspace, no search results and card grid. */
export function ProjectsContent({
  ready,
  hasProjects,
  visibleMetas,
  query,
  creating,
  sampling,
  onCreateBlank,
  onCreateSample,
  onDuplicate,
  onDelete,
  onClearSearch,
}: {
  ready: boolean;
  hasProjects: boolean;
  visibleMetas: ProjectMeta[];
  query: string;
  creating: boolean;
  sampling: boolean;
  onCreateBlank: () => void;
  onCreateSample: () => void;
  onDuplicate: (meta: ProjectMeta) => void;
  onDelete: (meta: ProjectMeta) => void;
  onClearSearch: () => void;
}) {
  return (
    <div className="mt-6" data-testid="projects-page">
      {!ready ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-[276px] animate-pulse rounded-2xl border border-ink-800 bg-ink-850/60"
            />
          ))}
        </div>
      ) : !hasProjects ? (
        <div
          className="relative overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-850/65 px-6 py-16 text-center"
          data-testid="projects-empty"
        >
          <div className="pointer-events-none absolute top-0 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-brand-300/[0.07] blur-3xl" />
          <div className="relative mx-auto w-fit">
            <LogoMark size={64} />
          </div>
          <h2 className="relative mt-4 font-display text-xl font-semibold tracking-tight text-cream">
            这里还没有画布
          </h2>
          <p className="relative mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-sand-400">
            创建一张空白画布，从第一个便签开始；或者打开示例流程，先看看一条完整的创作流水线长什么样。
          </p>
          <div className="relative mt-6 flex flex-wrap justify-center gap-2.5">
            <Button
              variant="primary"
              leftIcon={<Plus size={15} />}
              loading={creating}
              onClick={onCreateBlank}
              data-testid="empty-create-blank"
            >
              新建空白画布
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Sparkles size={14} />}
              loading={sampling}
              onClick={onCreateSample}
              data-testid="empty-create-sample"
            >
              打开示例流程
            </Button>
          </div>
        </div>
      ) : visibleMetas.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed border-ink-600 bg-ink-900/40 px-6 py-14 text-center"
          data-testid="projects-no-results"
        >
          <SearchX size={28} className="mx-auto text-sand-500" />
          <h2 className="mt-3 text-base font-semibold text-cream">
            没有匹配的画布
          </h2>
          <p className="mt-1.5 text-[12.5px] text-sand-500">
            换个关键词试试，或者清空搜索条件。
          </p>
          <Button
            className="mt-4"
            size="sm"
            variant="secondary"
            onClick={onClearSearch}
          >
            清空搜索
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleMetas.map((meta) => (
            <ProjectCard
              key={meta.id}
              meta={meta}
              query={query}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
