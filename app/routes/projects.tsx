import { useMemo, useState } from "react";
import { FolderOpen, Plus, Sparkles, Upload } from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Button } from "../components/ui/Button";
import { ProjectsContent } from "../components/projects/ProjectsContent";
import {
  ProjectsFilterBar,
  type ProjectSortKey,
} from "../components/projects/ProjectsFilterBar";
import { useProjectLibraryActions } from "../components/projects/useProjectLibraryActions";
import { useProjectsData } from "../context/ProjectsContext";
import type { Route } from "./+types/projects";

export function meta({}: Route.MetaArgs) {
  return [{ title: "我的画布 · 小殷AI画布" }];
}

export default function ProjectsPage() {
  const { ready, metas } = useProjectsData();
  const {
    fileInputRef,
    creating,
    sampling,
    importing,
    importPhase,
    cancelImport,
    deleting,
    pendingDelete,
    requestDelete,
    cancelDelete,
    handleCreateBlank,
    handleCreateSample,
    handleDuplicate,
    handleConfirmDelete,
    handleImportFile,
  } = useProjectLibraryActions();

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ProjectSortKey>("updated");

  const visibleMetas = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = keyword
      ? metas.filter(
          (meta) =>
            meta.name.toLowerCase().includes(keyword) ||
            meta.summary.toLowerCase().includes(keyword) ||
            (meta.template === "sample"
              ? "示例 工作流 sample"
              : "自由 空白 blank"
            ).includes(keyword),
        )
      : metas;
    const sorted = [...filtered];
    if (sort === "updated") sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    else if (sort === "created")
      sorted.sort((a, b) => b.createdAt - a.createdAt);
    else sorted.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
    return sorted;
  }, [metas, query, sort]);

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <TopNav />
      <main className="relative flex-1">
        <div
          className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-80 opacity-70"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-[1280px] px-4 pt-10 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] text-sand-500 uppercase">
                <FolderOpen size={12} className="text-brand-300" />
                Workspace
              </div>
              <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-cream sm:text-[34px]">
                我的画布
              </h1>
              <p className="mt-2.5 max-w-xl text-[13.5px] leading-relaxed text-sand-400">
                共 {metas.length}{" "}
                张画布，全部保存在当前浏览器的本地存储中。打开即继续编辑，支持复制、导出与导入。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                leftIcon={<Plus size={15} />}
                loading={creating}
                onClick={() => void handleCreateBlank()}
                data-testid="new-blank-project"
              >
                新建空白画布
              </Button>
              <Button
                variant="secondary"
                leftIcon={<Sparkles size={14} />}
                loading={sampling}
                onClick={() => void handleCreateSample()}
                data-testid="new-sample-project"
              >
                示例流程
              </Button>
              <Button
                variant="ghost"
                leftIcon={<Upload size={14} />}
                loading={importing}
                onClick={() => fileInputRef.current?.click()}
                data-testid="import-project"
              >
                导入 JSON
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                data-testid="import-file-input"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleImportFile(file);
                }}
              />
            </div>
          </div>

          {importing && (
            <div
              className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-300/20 bg-brand-300/[0.06] px-4 py-3 text-[12px] text-sand-300"
              role="status"
              aria-live="polite"
            >
              <span>
                {importPhase === "reading"
                  ? "正在读取 UTF-8 文件…"
                  : importPhase === "saving"
                    ? "校验完成，正在保存项目…"
                    : "正在 Worker 中解析并校验大型项目…"}
              </span>
              {importPhase !== "saving" && (
                <button
                  type="button"
                  onClick={cancelImport}
                  className="focus-ring rounded-lg border border-ink-600 px-3 py-1.5 text-[11px] text-sand-200 hover:border-red-400/40 hover:text-red-200"
                  data-testid="cancel-import-project"
                >
                  取消导入
                </button>
              )}
            </div>
          )}

          {/* Filter bar */}
          {metas.length > 0 && (
            <ProjectsFilterBar
              query={query}
              onQueryChange={setQuery}
              sort={sort}
              onSortChange={setSort}
              visibleCount={visibleMetas.length}
              totalCount={metas.length}
            />
          )}

          {/* Content */}
          <ProjectsContent
            ready={ready}
            hasProjects={metas.length > 0}
            visibleMetas={visibleMetas}
            query={query}
            creating={creating}
            sampling={sampling}
            onCreateBlank={() => void handleCreateBlank()}
            onCreateSample={() => void handleCreateSample()}
            onDuplicate={(item) => void handleDuplicate(item)}
            onDelete={requestDelete}
            onClearSearch={() => setQuery("")}
          />
        </div>
      </main>
      <SiteFooter />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="删除这张画布？"
        description={
          <>
            即将删除{" "}
            <span className="font-medium text-cream">
              「{pendingDelete?.name}」
            </span>
            ，其中包含 {pendingDelete?.nodeCount ?? 0} 个节点与{" "}
            {pendingDelete?.edgeCount ?? 0} 条连线。
            <span className="mt-2 block text-sand-500">
              删除后无法恢复；如需保留，请先在画布中导出 JSON。
            </span>
          </>
        }
        confirmLabel="删除画布"
        danger
        loading={deleting}
        onClose={cancelDelete}
        onConfirm={() => void handleConfirmDelete()}
        testId="delete-project-dialog"
      />
    </div>
  );
}
