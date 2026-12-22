import { lazy, Suspense, useCallback } from "react";
import { useSearchParams } from "react-router";
import {
  FolderOpen,
  Image as ImageIcon,
  LoaderCircle,
  Sparkles,
  Upload,
} from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Pagination } from "../components/ui/Pagination";
import { AssetGrid } from "../components/assets/AssetGrid";
import { AssetsToolbar } from "../components/assets/AssetsToolbar";
import { AssetPreviewModal } from "../components/assets/AssetPreviewModal";
import { AssetRenameModal } from "../components/assets/AssetRenameModal";
import { useAssetActions } from "../components/assets/useAssetActions";
import { useAssetBrowser } from "../components/assets/useAssetBrowser";
import { useAssetLibrary } from "../components/assets/useAssetLibrary";
import type { Route } from "./+types/assets";

const PromptLibraryManager = lazy(() =>
  import("../components/prompts/PromptLibraryManager").then((module) => ({
    default: module.PromptLibraryManager,
  })),
);

export function meta({}: Route.MetaArgs) {
  return [{ title: "我的资产 · 小殷AI画布" }];
}

export default function AssetsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "prompts" ? "prompts" : "assets";
  const {
    assets,
    assetsLoading,
    assetsError,
    uploading,
    refreshAssets,
    handleUploadAssets,
    handleDeleteAssets,
    handleRenameAsset,
  } = useAssetLibrary(tab === "assets");

  const browser = useAssetBrowser(assets);
  const actions = useAssetActions({
    refreshAssets,
    handleDeleteAssets,
    handleRenameAsset,
    onRemoved: browser.removeFromSelection,
  });
  const { toggleSelected } = browser;
  const handleToggleAsset = useCallback(
    (asset: { id: string }) => toggleSelected(asset.id),
    [toggleSelected],
  );
  const deleteProgress = actions.deleteProgress;
  const deletePercent =
    deleteProgress && deleteProgress.total > 0
      ? Math.round((deleteProgress.done / deleteProgress.total) * 100)
      : 0;

  function switchTab(nextTab: "assets" | "prompts") {
    setSearchParams(nextTab === "prompts" ? { tab: "prompts" } : {}, {
      replace: true,
    });
  }

  return (
    <div
      className="flex min-h-screen flex-col bg-ink-950"
      data-testid="assets-page"
    >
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
                Shared Library
              </div>
              <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-cream sm:text-[34px]">
                我的资产
              </h1>
              <p className="mt-2.5 max-w-2xl text-[13.5px] leading-relaxed text-sand-400">
                {tab === "assets"
                  ? `素材与提示词库保存在当前浏览器，由所有画布共享使用。共 ${assets.length} 个素材，可在这里批量上传、搜索、重命名与清理。`
                  : "素材与提示词库保存在当前浏览器，由所有画布共享使用。"}
              </p>
            </div>
            {tab === "assets" && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  leftIcon={<Upload size={15} />}
                  loading={uploading}
                  onClick={() => void handleUploadAssets()}
                  data-testid="assets-upload"
                >
                  {uploading ? "正在处理图片…" : "上传图片素材"}
                </Button>
              </div>
            )}
          </div>

          <div
            className="mt-8 flex items-center gap-1 border-b border-ink-700/70"
            role="tablist"
            aria-label="资产与提示词"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "assets"}
              onClick={() => switchTab("assets")}
              data-testid="assets-tab-assets"
              className={`focus-ring -mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${
                tab === "assets"
                  ? "border-brand-300 text-cream"
                  : "border-transparent text-sand-400 hover:text-sand-100"
              }`}
            >
              <ImageIcon size={14} />
              素材
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "prompts"}
              onClick={() => switchTab("prompts")}
              data-testid="assets-tab-prompts"
              className={`focus-ring -mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${
                tab === "prompts"
                  ? "border-brand-300 text-cream"
                  : "border-transparent text-sand-400 hover:text-sand-100"
              }`}
            >
              <Sparkles size={14} />
              提示词
            </button>
          </div>

          {tab === "assets" ? (
            <section className="mt-5 space-y-4" aria-label="素材库">
              {assetsError && (
                <p
                  role="alert"
                  className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-amber-200"
                >
                  {assetsError}
                </p>
              )}
              <AssetsToolbar
                query={browser.query}
                onQueryChange={browser.setQuery}
                sort={browser.sort}
                onSortChange={browser.setSort}
                visibleCount={browser.visibleAssets.length}
                totalCount={assets.length}
                pageStart={browser.pagination.start}
                pageEnd={browser.pagination.end}
                selectedCount={browser.selectedAssets.length}
                allVisibleSelected={browser.allVisibleSelected}
                onToggleSelectAllVisible={browser.toggleSelectAllVisible}
                onClearSelection={browser.clearSelection}
                onRequestDeleteSelected={() =>
                  actions.requestDeleteSelected(browser.selectedAssets)
                }
              />

              <AssetGrid
                assets={browser.pagedAssets}
                totalCount={assets.length}
                loading={assetsLoading}
                uploading={uploading}
                query={browser.query}
                highlightQuery={browser.deferredQuery}
                previewingId={actions.previewingId}
                selectedIds={browser.selectedIds}
                onUpload={() => void handleUploadAssets()}
                onToggleSelect={handleToggleAsset}
                onOpen={actions.handlePreview}
                onRename={actions.requestRename}
                onDownload={actions.handleDownload}
                onCopy={actions.handleCopy}
                onDelete={actions.requestDeleteSingle}
              />

              <Pagination
                page={browser.pagination.page}
                pageCount={browser.pagination.pageCount}
                onChange={browser.pagination.setPage}
                testIdPrefix="assets-pagination"
                className="pt-2"
              />
            </section>
          ) : (
            <section
              className="mt-5 rounded-2xl border border-ink-700/80 bg-ink-850/60 p-4 sm:p-5"
              aria-label="提示词库"
            >
              <Suspense
                fallback={
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-sand-500">
                    <LoaderCircle size={14} className="animate-spin" />
                    正在加载提示词库…
                  </div>
                }
              >
                <PromptLibraryManager />
              </Suspense>
            </section>
          )}
        </div>
      </main>
      <SiteFooter />

      <AssetPreviewModal
        record={actions.previewRecord}
        onClose={() => actions.setPreviewRecord(null)}
        onDownload={() => {
          if (actions.previewRecord)
            void actions.handleDownloadRecord(actions.previewRecord);
        }}
        onCopy={() => {
          if (actions.previewRecord)
            void actions.handleCopyRecord(actions.previewRecord);
        }}
      />

      <AssetRenameModal
        asset={actions.renameTarget}
        onClose={() => actions.setRenameTarget(null)}
        onSubmit={actions.handleRenameSubmit}
      />

      <ConfirmDialog
        open={actions.pendingDelete !== null}
        title="删除素材？"
        description={
          actions.pendingDelete ? (
            <div className="space-y-3">
              <p>
                将永久删除{actions.pendingDelete.label}
                。若仍被任意画布引用，删除会被阻止；只有确认未引用的素材才会永久删除，此操作不可恢复。
              </p>
              {actions.deleting && deleteProgress && (
                <div
                  className="rounded-lg border border-ink-700/70 bg-ink-900/60 p-3"
                  data-testid="asset-delete-progress"
                >
                  <div className="flex items-center justify-between text-[11.5px] text-sand-400">
                    <span>正在删除素材…</span>
                    <span className="tabular-nums">
                      {deleteProgress.done} / {deleteProgress.total}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-800">
                    <div
                      className="h-full rounded-full bg-red-400/80 transition-[width] duration-150"
                      style={{ width: `${deletePercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            ""
          )
        }
        confirmLabel={
          actions.pendingDelete && actions.pendingDelete.ids.length > 1
            ? actions.deleting && deleteProgress
              ? `删除中 ${deleteProgress.done}/${deleteProgress.total}`
              : "删除所选"
            : "删除"
        }
        danger
        loading={actions.deleting}
        onConfirm={() => void actions.handleConfirmDelete()}
        onClose={() => {
          if (!actions.deleting) actions.setPendingDelete(null);
        }}
        testId="asset-delete-dialog"
      />
    </div>
  );
}
