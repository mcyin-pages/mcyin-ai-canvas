import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { ProjectCard } from "../ProjectCard";
import type { ProjectMeta } from "../../lib/types";

export function RecentProjectsSection({ recent }: { recent: ProjectMeta[] }) {
  return (          <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-sand-500">Recent canvases</span>
                <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-cream">继续最近的创作</h2>
              </div>
              <Link to="/projects" className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-1 text-[13px] font-medium text-brand-200 transition hover:text-brand-100">
                全部画布 <ArrowRight size={14} />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map((meta, index) => (
                <ProjectCard key={meta.id} meta={meta} highlight={index === 0} />
              ))}
            </div>
          </section>
  );
}
