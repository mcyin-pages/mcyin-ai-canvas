import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { FolderOpen, Plus, Search, SearchX, Sparkles, Upload } from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { ProjectCard } from "../components/ProjectCard";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Button } from "../components/ui/Button";
import { Select } from "../components/ui/Select";
import { LogoMark } from "../components/Logo";
import { useProjects } from "../context/ProjectsContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../lib/agnes";
import { normalizeProject } from "../lib/projects";
import { uid } from "../lib/utils";
import type { Project, ProjectMeta } from "../lib/types";
import type { Route } from "./+types/projects";

export function meta({}: Route.MetaArgs) {
  return [{ title: "我的画布 · 小殷AI画布" }];
}

type SortKey = "updated" | "created" | "name";

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { ready, metas, createProject, createSampleProject, duplicateProject, deleteProject, saveProject } = useProjects();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [creating, setCreating] = useState(false);
  const [sampling, setSampling] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectMeta | null>(null);
  const [deleting, setDeleting] = useState(false);

  const visibleMetas = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = keyword
      ? metas.filter(
          (meta) =>
            meta.name.toLowerCase().includes(keyword) ||
            meta.summary.toLowerCase().includes(keyword) ||
            (meta.template === "sample" ? "示例 工作流 sample" : "自由 空白 blank").includes(keyword),
        )
      : metas;
    const sorted = [...filtered];
    if (sort === "updated") sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    else if (sort === "created") sorted.sort((a, b) => b.createdAt - a.createdAt);
    else sorted.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
    return sorted;
  }, [metas, query, sort]);

  async function handleCreateBlank() {
    if (creating) return;
    setCreating(true);
    try {
      const project = await createProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建画布失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateSample() {
    if (sampling) return;
    setSampling(true);
    try {
      const project = await createSampleProject();
      toast("已创建示例流程。", "success");
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建示例流程失败：${getErrorMessage(error)}`, "error");
    } finally {
      setSampling(false);
    }
  }

  async function handleDuplicate(meta: ProjectMeta) {
    try {
      const copy = await duplicateProject(meta.id);
      if (copy) toast(`已复制为「${copy.name}」。`, "success");
      else toast("原画布不存在，无法复制。", "error");
    } catch (error) {
      toast(`复制失败：${getErrorMessage(error)}`, "error");
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteProject(pendingDelete.id);
      toast(`已删除「${pendingDelete.name}」。`, "success");
      setPendingDelete(null);
    } catch (error) {
      toast(`删除失败：${getErrorMessage(error)}`, "error");
    } finally {
      setDeleting(false);
    }
  }

  async function handleImportFile(file: File) {
    if (importing) return;
    setImporting(true);
    try {
      if (file.size > 60 * 1024 * 1024) {
        throw new Error("文件超过 60 MB，画布文件过大。");
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error("文件不是有效的 JSON，无法导入。");
      }
      const normalized = normalizeProject(parsed);
      if (!normalized || !Array.isArray((parsed as Partial<Project>).nodes)) {
        throw new Error("文件结构不符合小殷AI画布的导出格式（缺少 nodes / edges）。");
      }
      const now = Date.now();
      const baseName = normalized.name.replace(/ · 导入$/, "");
      const imported: Project = {
        ...normalized,
        id: uid("canvas"),
        name: `${baseName} · 导入`,
        createdAt: now,
        updatedAt: now,
        viewport: undefined,
        forkedFrom: undefined,
      };
      await saveProject(imported);
      toast(`已导入「${imported.name}」。`, "success");
      navigate(`/canvas/${imported.id}`);
    } catch (error) {
      toast(`导入失败：${getErrorMessage(error)}`, "error");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <TopNav />
      <main className="relative flex-1">
        <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-80 opacity-70" aria-hidden="true" />
        <div className="relative mx-auto max-w-[1280px] px-4 pb-20 pt-10 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sand-500">
                <FolderOpen size={12} className="text-brand-300" />
                Workspace
              </div>
              <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-cream sm:text-[34px]">我的画布</h1>
              <p className="mt-2.5 max-w-xl text-[13.5px] leading-relaxed text-sand-400">
                共 {metas.length} 张画布，全部保存在当前浏览器的本地存储中。打开即继续编辑，支持复制、导出与导入。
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

          {/* Filter bar */}
          {metas.length > 0 && (
            <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-ink-700/80 bg-ink-850/75 p-3 backdrop-blur-md sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sand-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  type="search"
                  placeholder="搜索画布名称或节点类型…"
                  aria-label="搜索画布"
                  data-testid="search-projects"
                  className="focus-ring h-10 w-full rounded-xl border border-ink-600/85 bg-ink-900/85 pl-9 pr-3 text-[13px] text-cream placeholder:text-sand-600 outline-none transition focus:border-brand-300/50"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] text-sand-500">排序</span>
                <Select
                  wrapperClassName="w-[142px]"
                  className="w-full"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortKey)}
                  aria-label="排序方式"
                  data-testid="sort-projects"
                >
                  <option value="updated">最近更新</option>
                  <option value="created">创建时间</option>
                  <option value="name">按名称</option>
                </Select>
              </div>
              <span className="px-1 text-[11.5px] text-sand-500 sm:ml-1" data-testid="projects-count">
                显示 {visibleMetas.length} / {metas.length}
              </span>
            </div>
          )}

          {/* Content */}
          <div className="mt-6" data-testid="projects-page">
            {!ready ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-[276px] animate-pulse rounded-2xl border border-ink-800 bg-ink-850/60" />
                ))}
              </div>
            ) : metas.length === 0 ? (
              <div
                className="relative overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-850/65 px-6 py-16 text-center"
                data-testid="projects-empty"
              >
                <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[520px] -translate-x-1/2 rounded-full bg-brand-300/[0.07] blur-3xl" />
                <div className="relative mx-auto w-fit">
                  <LogoMark size={64} />
                </div>
                <h2 className="relative mt-4 font-display text-xl font-semibold tracking-tight text-cream">这里还没有画布</h2>
                <p className="relative mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-sand-400">
                  创建一张空白画布，从第一个便签开始；或者打开示例流程，先看看一条完整的创作流水线长什么样。
                </p>
                <div className="relative mt-6 flex flex-wrap justify-center gap-2.5">
                  <Button variant="primary" leftIcon={<Plus size={15} />} loading={creating} onClick={() => void handleCreateBlank()} data-testid="empty-create-blank">
                    新建空白画布
                  </Button>
                  <Button variant="secondary" leftIcon={<Sparkles size={14} />} loading={sampling} onClick={() => void handleCreateSample()} data-testid="empty-create-sample">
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
                <h2 className="mt-3 text-base font-semibold text-cream">没有匹配的画布</h2>
                <p className="mt-1.5 text-[12.5px] text-sand-500">换个关键词试试，或者清空搜索条件。</p>
                <Button className="mt-4" size="sm" variant="secondary" onClick={() => setQuery("")}>
                  清空搜索
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleMetas.map((meta) => (
                  <ProjectCard
                    key={meta.id}
                    meta={meta}
                    onDuplicate={(item) => void handleDuplicate(item)}
                    onDelete={(item) => setPendingDelete(item)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="删除这张画布？"
        description={
          <>
            即将删除 <span className="font-medium text-cream">「{pendingDelete?.name}」</span>，其中包含{" "}
            {pendingDelete?.nodeCount ?? 0} 个节点与 {pendingDelete?.edgeCount ?? 0} 条连线。
            <span className="mt-2 block text-sand-500">删除后无法恢复；如需保留，请先在画布中导出 JSON。</span>
          </>
        }
        confirmLabel="删除画布"
        danger
        loading={deleting}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
        testId="delete-project-dialog"
      />
    </div>
  );
}