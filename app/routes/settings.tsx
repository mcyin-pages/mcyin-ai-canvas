import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Database,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { LogoMark } from "../components/Logo";
import { useApiKey } from "../context/ApiKeyContext";
import { useProjects } from "../context/ProjectsContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage, validateApiKey } from "../lib/agnes";
import { AGNES_BASE_URL, AGNES_DOCS, API_KEY_STORAGE_KEY, MODELS } from "../lib/constants";
import {
  cleanupBrowserStorage,
  getStorageBreakdown,
  type StorageBreakdown,
} from "../lib/storage";
import type { Route } from "./+types/settings";

export function meta({}: Route.MetaArgs) {
  return [{ title: "设置 · 小殷AI画布" }];
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value >= 100 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export default function SettingsPage() {
  const { apiKey, hasKey, saveApiKey, clearApiKey } = useApiKey();
  const { metas, ready, clearAll, refresh } = useProjects();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();

  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [testing, setTesting] = useState(false);
  const [storageUsage, setStorageUsage] = useState<string>("正在估算…");
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null);
  const [analyzingStorage, setAnalyzingStorage] = useState(true);
  const [storageRefreshKey, setStorageRefreshKey] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey]);

  useEffect(() => {
    let cancelled = false;
    async function estimate() {
      try {
        if (navigator.storage?.estimate) {
          const result = await navigator.storage.estimate();
          if (!cancelled) {
            const usage = result.usage ?? 0;
            const quota = result.quota ?? 0;
            setStorageUsage(quota > 0 ? `${formatBytes(usage)} / ${formatBytes(quota)}` : formatBytes(usage));
          }
        } else if (!cancelled) {
          setStorageUsage("浏览器未提供估算信息");
        }
      } catch {
        if (!cancelled) setStorageUsage("浏览器未提供估算信息");
      }
    }
    async function analyze() {
      setAnalyzingStorage(true);
      try {
        const next = await getStorageBreakdown();
        if (!cancelled) setBreakdown(next);
      } catch {
        if (!cancelled) setBreakdown(null);
      } finally {
        if (!cancelled) setAnalyzingStorage(false);
      }
    }
    void estimate();
    void analyze();
    return () => {
      cancelled = true;
    };
  }, [metas.length, storageRefreshKey]);

  const cleanableParts: string[] = [];
  if (breakdown?.unusedAssetCount) cleanableParts.push(`${breakdown.unusedAssetCount} 个未使用素材`);
  if (breakdown?.duplicateAssetCount) cleanableParts.push(`${breakdown.duplicateAssetCount} 个重复素材`);
  if (breakdown && breakdown.cleanableFallbackBytes > 0) cleanableParts.push("残留本地缓存");
  if (breakdown?.cacheCount) cleanableParts.push(`${breakdown.cacheCount} 个浏览器缓存`);
  const cleanableBytes = breakdown ? breakdown.cleanableAssetBytes + breakdown.cleanableFallbackBytes : 0;
  const hasCleanable = cleanableBytes > 0 || (breakdown?.cacheCount ?? 0) > 0;
  const hasAnyLocalData = metas.length > 0 || (breakdown?.assetCount ?? 0) > 0;

  const cleanedKey = draftKey.trim();
  const maskedKey = apiKey.length > 10 ? `${apiKey.slice(0, 5)}••••••••${apiKey.slice(-4)}` : apiKey ? "••••••••" : "";

  function validateDraft(): string | null {
    if (!cleanedKey) {
      setKeyError("请输入 Agnes API Key。");
      return null;
    }
    if (!cleanedKey.startsWith("sk-")) {
      setKeyError("API Key 通常以 sk- 开头，请检查是否复制完整。");
      return null;
    }
    if (cleanedKey.length < 20) {
      setKeyError("API Key 长度不足，请检查是否复制完整。");
      return null;
    }
    setKeyError("");
    return cleanedKey;
  }

  async function handleTestAndSave(event: FormEvent) {
    event.preventDefault();
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    setTesting(true);
    try {
      const result = await validateApiKey(key);
      saveApiKey(key);
      if (result.warning) {
        toast(result.warning, "info");
      } else {
        toast("API Key 验证通过，已保存在当前浏览器。", "success");
      }
    } catch (error) {
      setKeyError(getErrorMessage(error));
      toast(`验证失败：${getErrorMessage(error)}`, "error");
    } finally {
      setTesting(false);
    }
  }

  function handleSaveWithoutTest() {
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    saveApiKey(key);
    toast("API Key 已保存到当前浏览器。", "success");
  }

  function handleClearKey() {
    clearApiKey();
    setDraftKey("");
    setKeyError("");
    toast("已清除本机保存的 API Key。", "success");
  }

  async function handleClearAllProjects() {
    if (clearing) return;
    setClearing(true);
    try {
      await clearAll();
      toast("已清空全部画布与素材数据。", "success");
      setConfirmClear(false);
      setStorageRefreshKey((value) => value + 1);
    } catch (error) {
      toast(`清空失败：${getErrorMessage(error)}`, "error");
    } finally {
      setClearing(false);
    }
  }

  async function handleCleanupStorage() {
    if (cleaning) return;
    setCleaning(true);
    try {
      const result = await cleanupBrowserStorage();
      await refresh();
      const parts: string[] = [];
      if (result.removedAssets > 0) parts.push(`${result.removedAssets} 个未使用或重复素材`);
      if (result.removedFallbackKeys > 0) parts.push(`${result.removedFallbackKeys} 个残留本地缓存`);
      if (result.clearedCaches > 0) parts.push(`${result.clearedCaches} 个浏览器缓存`);
      const freed = result.removedAssetBytes + result.removedFallbackBytes;
      if (parts.length > 0) {
        toast(`已清理 ${parts.join("、")}${freed > 0 ? `，释放约 ${formatBytes(freed)}` : ""}。`, "success");
      } else {
        toast("没有可清理的冗余数据。", "info");
      }
      setConfirmCleanup(false);
      setStorageRefreshKey((value) => value + 1);
    } catch (error) {
      toast(`清理失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCleaning(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <TopNav />
      <main className="relative flex-1">
        <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60" aria-hidden="true" />
        <div className="relative mx-auto max-w-[1160px] px-4 pb-20 pt-10 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sand-500">
              <ShieldCheck size={12} className="text-brand-300" />
              Local-first settings
            </div>
            <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-cream sm:text-[34px]">设置</h1>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-sand-400">
              管理你的 Agnes API Key 与浏览器本地数据。这里没有账号体系，也没有云端同步——所有内容只属于这台设备上的这个浏览器。
            </p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
            <div className="space-y-5">
              {/* API Key */}
              <section className="overflow-hidden rounded-2xl border border-ink-700/85 bg-ink-850/90 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                      <KeyRound size={17} />
                    </span>
                    <div>
                      <h2 className="text-[14px] font-semibold text-cream">Agnes API Key</h2>
                      <p className="mt-0.5 text-[11.5px] text-sand-500">用于调用文本、图片与视频生成模型</p>
                    </div>
                  </div>
                  {hasKey ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[11px] font-medium text-emerald-300" data-testid="settings-key-status">
                      <CheckCircle2 size={12} />
                      已保存
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-900 px-2.5 py-1 text-[11px] text-sand-400" data-testid="settings-key-status">
                      尚未设置
                    </span>
                  )}
                </div>

                <form onSubmit={(event) => void handleTestAndSave(event)} className="px-5 py-5 sm:px-6">
                  <label htmlFor="settings-api-key" className="text-[12.5px] font-medium text-sand-200">
                    API Key
                  </label>
                  <div className="relative mt-2">
                    <input
                      id="settings-api-key"
                      type={showKey ? "text" : "password"}
                      value={draftKey}
                      onChange={(event) => {
                        setDraftKey(event.target.value);
                        if (keyError) setKeyError("");
                      }}
                      placeholder="sk-..."
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={Boolean(keyError)}
                      aria-describedby={keyError ? "settings-key-error" : undefined}
                      data-testid="settings-key-input"
                      className="focus-ring h-11 w-full rounded-xl border border-ink-600 bg-ink-900/90 pl-3.5 pr-11 font-mono text-[13px] text-cream placeholder:text-sand-600 outline-none transition focus:border-brand-300/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((value) => !value)}
                      aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
                      title={showKey ? "隐藏" : "显示"}
                      data-testid="settings-toggle-key-visibility"
                      className="focus-ring absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
                    >
                      {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {keyError && (
                    <p id="settings-key-error" role="alert" className="mt-2 text-[12px] text-red-300" data-testid="settings-key-error">
                      {keyError}
                    </p>
                  )}
                  {hasKey && (
                    <p className="mt-2 text-[11.5px] text-sand-500">
                      当前生效：<span className="font-mono text-sand-300">{maskedKey}</span>
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <Button
                      type="submit"
                      variant="primary"
                      loading={testing}
                      leftIcon={testing ? <LoaderCircle size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                      data-testid="settings-test-save-key"
                    >
                      {testing ? "正在验证…" : "测试并保存"}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={handleSaveWithoutTest}
                      disabled={testing || !cleanedKey}
                      data-testid="settings-save-key"
                    >
                      仅保存，不测试
                    </Button>
                    {hasKey && (
                      <Button variant="danger" onClick={handleClearKey} disabled={testing} data-testid="settings-clear-key">
                        清除 Key
                      </Button>
                    )}
                    <a
                      href={AGNES_DOCS.quickstart}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-ring ml-auto inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-medium text-brand-200 transition hover:text-brand-100"
                    >
                      如何获取 API Key <ExternalLink size={12} />
                    </a>
                  </div>
                </form>

                <div className="grid gap-2.5 border-t border-ink-700/65 bg-ink-900/45 px-5 py-4 text-[12px] leading-relaxed text-sand-400 sm:grid-cols-3 sm:px-6">
                  <div className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
                    仅保存在本机 <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">localStorage</code>，键名 {API_KEY_STORAGE_KEY}
                  </div>
                  <div className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
                    浏览器直接请求 <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">{AGNES_BASE_URL.replace("https://", "")}</code>，不经过本站服务器
                  </div>
                  <div className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
                    永远不会写入画布导出 JSON，也不会被任何页面脚本上传
                  </div>
                </div>
              </section>

              {/* Data */}
              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/90">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ember-400/25 bg-ember-400/10 text-peach-200">
                      <Database size={17} />
                    </span>
                    <div>
                      <h2 className="text-[14px] font-semibold text-cream">本地数据</h2>
                      <p className="mt-0.5 text-[11.5px] text-sand-500">画布、节点与生成结果保存在当前浏览器</p>
                    </div>
                  </div>
                </div>
                <div className="px-5 py-5 sm:px-6">
                  <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
                      <dt className="text-[11px] text-sand-500">画布数量</dt>
                      <dd className="mt-1 font-display text-xl font-semibold text-cream" data-testid="settings-project-count">
                        {ready ? metas.length : "…"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
                      <dt className="text-[11px] text-sand-500">素材库数量</dt>
                      <dd className="mt-1 font-display text-xl font-semibold text-cream" data-testid="settings-asset-count">
                        {breakdown ? breakdown.assetCount : "…"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
                      <dt className="text-[11px] text-sand-500">存储方式</dt>
                      <dd className="mt-1 text-[13px] font-semibold text-cream">IndexedDB · 本地</dd>
                    </div>
                    <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
                      <dt className="text-[11px] text-sand-500">浏览器存储占用估算</dt>
                      <dd className="mt-1 truncate text-[13px] font-semibold text-cream" title={storageUsage}>
                        {storageUsage}
                      </dd>
                    </div>
                  </dl>

                  <div
                    className="mt-4 rounded-xl border border-ink-700/75 bg-ink-900/40 px-4 py-4"
                    data-testid="settings-storage-cleanup"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Eraser size={14} className="text-brand-300" />
                          <div className="text-[12.5px] font-medium text-sand-100">存储占用清理</div>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-sand-500">
                          清理未被任何画布引用的素材、重复素材、残留的本地缓存与浏览器缓存；不会删除画布或仍在使用的内容。
                        </p>
                        {breakdown ? (
                          <>
                            <div className="mt-3 grid gap-2 text-[11.5px] sm:grid-cols-3">
                              <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                                <div className="text-sand-500">画布数据</div>
                                <div className="mt-0.5 font-medium text-sand-200" data-testid="settings-project-bytes">
                                  {breakdown.projectCount} 个 · {formatBytes(breakdown.projectBytes)}
                                </div>
                              </div>
                              <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                                <div className="text-sand-500">素材库</div>
                                <div className="mt-0.5 font-medium text-sand-200" data-testid="settings-asset-bytes">
                                  {breakdown.assetCount} 个 · {formatBytes(breakdown.assetBytes)}
                                </div>
                              </div>
                              <div className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2">
                                <div className="text-sand-500">缓存与残留</div>
                                <div className="mt-0.5 font-medium text-sand-200">
                                  {formatBytes(breakdown.fallbackBytes)}
                                  {breakdown.cacheCount > 0 ? ` · ${breakdown.cacheCount} 个缓存` : ""}
                                </div>
                              </div>
                            </div>
                            <p
                              className={`mt-2.5 text-[11.5px] ${hasCleanable ? "text-emerald-300" : "text-sand-500"}`}
                              data-testid="settings-cleanable-summary"
                            >
                              {hasCleanable
                                ? `可清理：${cleanableParts.join(" · ")}${
                                    cleanableBytes > 0 ? `，素材与残留约 ${formatBytes(cleanableBytes)}` : ""
                                  }`
                                : "当前没有可清理的冗余数据。"}
                            </p>
                          </>
                        ) : (
                          <p className="mt-2.5 text-[11.5px] text-sand-500">
                            {analyzingStorage ? "正在分析存储占用与可清理空间…" : "无法读取本地存储明细。"}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Eraser size={13} />}
                          loading={cleaning}
                          disabled={analyzingStorage || !breakdown || !hasCleanable}
                          onClick={() => setConfirmCleanup(true)}
                          data-testid="settings-cleanup-storage"
                        >
                          清理可释放空间
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 rounded-xl border border-red-400/15 bg-red-500/[0.04] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-[12.5px] font-medium text-sand-100">清空全部画布</div>
                      <p className="mt-0.5 text-[11.5px] text-sand-500">永久删除当前浏览器里的所有画布与素材，操作不可恢复。</p>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<Trash2 size={13} />}
                      disabled={!ready || !hasAnyLocalData}
                      onClick={() => setConfirmClear(true)}
                      data-testid="settings-clear-projects"
                    >
                      清空全部画布
                    </Button>
                  </div>
                </div>
              </section>

              {/* About */}
              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/90 px-5 py-5 sm:px-6">
                <div className="flex items-center gap-3">
                  <LogoMark size={36} />
                  <div>
                    <h2 className="text-[14px] font-semibold text-cream">关于小殷AI画布</h2>
                    <p className="mt-0.5 font-mono text-[10.5px] text-sand-500">mcyin-ai-canvas · React Router 8 · 纯客户端</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 text-[12px] text-sand-400 sm:grid-cols-2">
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">文本模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">{MODELS.text}</div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">图片模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">{MODELS.image}</div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">视频模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">{MODELS.video}</div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">渲染方式</span>
                    <div className="mt-0.5 text-[11px] text-sand-200">仅浏览器端渲染（ssr: false），无后端</div>
                  </div>
                </div>
              </section>
            </div>

            {/* Aside quickstart */}
            <aside className="space-y-5">
              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/80 p-5" data-testid="settings-appearance">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                    {theme === "light" ? <Sun size={17} /> : <Moon size={17} />}
                  </span>
                  <div>
                    <h3 className="text-[13px] font-semibold text-cream">外观主题</h3>
                    <p className="mt-0.5 text-[11px] text-sand-500">全局共享，同步应用到所有页面与画布</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-ink-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    data-testid="settings-theme-dark"
                    aria-pressed={theme === "dark"}
                    className={`focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition ${
                      theme === "dark" ? "appearance-option-active" : "text-sand-400 hover:text-sand-100"
                    }`}
                  >
                    <Moon size={14} />
                    深色
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    data-testid="settings-theme-light"
                    aria-pressed={theme === "light"}
                    className={`focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition ${
                      theme === "light" ? "appearance-option-active" : "text-sand-400 hover:text-sand-100"
                    }`}
                  >
                    <Sun size={14} />
                    浅色
                  </button>
                </div>
              </section>

              <section className="quickstart-card rounded-2xl border border-brand-300/25 p-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-brand-300/25 bg-ink-950/40 px-2.5 py-1 text-[10.5px] font-medium text-brand-200">
                  <Sparkles size={12} />
                  三步开始创作
                </div>
                <ol className="mt-4 space-y-4">
                  {[
                    ["设置 API Key", "在 Agnes AI 开放平台申请 Key，粘贴到左侧并测试保存。"],
                    ["添加节点并连线", "从工具栏添加便签、文本、图片、视频节点，把上游输出连到下游即可。"],
                    ["逐节点生成", "点击节点右下角的生成按钮，结果会自动作为下游的上下文或参考素材。"],
                  ].map(([title, text], index) => (
                    <li key={title} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-brand-300/30 bg-ink-950/50 font-mono text-[11px] font-semibold text-brand-200">
                        {index + 1}
                      </span>
                      <div>
                        <div className="text-[12.5px] font-semibold text-cream">{title}</div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-sand-400">{text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/80 p-5">
                <h3 className="text-[13px] font-semibold text-cream">Agnes 官方文档</h3>
                <ul className="mt-3 space-y-1">
                  {[
                    ["快速开始与 API Key", AGNES_DOCS.quickstart],
                    [`文本生成 · ${MODELS.text}`, AGNES_DOCS.text],
                    [`图片生成 · ${MODELS.image}`, AGNES_DOCS.image],
                    [`视频生成 · ${MODELS.video}`, AGNES_DOCS.video],
                  ].map(([label, href]) => (
                    <li key={href}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring group flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-[12px] text-sand-300 transition hover:bg-ink-800 hover:text-brand-200"
                      >
                        {label}
                        <ExternalLink size={12} className="shrink-0 text-sand-500 transition group-hover:text-brand-300" />
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-ink-700/70 pt-3 text-[11px] leading-relaxed text-sand-500">
                  若遇到 429 或「视频队列已满」提示，说明触发了平台速率限制或排队，稍等片刻重试即可。
                </p>
              </section>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />

      <ConfirmDialog
        open={confirmClear}
        title="清空全部画布数据？"
        description={
          <>
            将永久删除当前浏览器中保存的全部{" "}
            <span className="font-medium text-cream">{metas.length}</span> 张画布
            {breakdown && breakdown.assetCount > 0 ? (
              <>
                {" "}及 <span className="font-medium text-cream">{breakdown.assetCount}</span> 个素材库素材
              </>
            ) : null}
            ，包含节点与生成结果。
            <span className="mt-2 block text-sand-500">此操作不可恢复，API Key 不会被一并清除。</span>
          </>
        }
        confirmLabel="确认清空"
        danger
        loading={clearing}
        onClose={() => {
          if (!clearing) setConfirmClear(false);
        }}
        onConfirm={() => void handleClearAllProjects()}
        testId="clear-all-projects-dialog"
      />

      <ConfirmDialog
        open={confirmCleanup}
        title="清理浏览器存储？"
        description={
          <>
            {cleanableParts.length > 0 ? (
              <>
                将清理 <span className="font-medium text-cream">{cleanableParts.join("、")}</span>
                {cleanableBytes > 0 ? (
                  <>
                    ，预计释放约 <span className="font-medium text-cream">{formatBytes(cleanableBytes)}</span>
                  </>
                ) : null}
                。
              </>
            ) : (
              "将清理冗余的素材与缓存。"
            )}
            <span className="mt-2 block text-sand-500">
              未被引用的素材库素材会被删除，仍被画布使用的素材和所有画布都会保留；此操作不可撤销。
            </span>
          </>
        }
        confirmLabel="确认清理"
        loading={cleaning}
        onClose={() => {
          if (!cleaning) setConfirmCleanup(false);
        }}
        onConfirm={() => void handleCleanupStorage()}
        testId="cleanup-storage-dialog"
      />
    </div>
  );
}