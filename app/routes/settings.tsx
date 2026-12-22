import { ExternalLink, Moon, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { LogoMark } from "../components/Logo";
import { ApiKeySection } from "../components/settings/ApiKeySection";
import { LocalDataSection } from "../components/settings/LocalDataSection";
import { useTheme } from "../context/ThemeContext";
import { AGNES_DOCS, MODELS } from "../lib/constants";
import type { Route } from "./+types/settings";

export function meta({}: Route.MetaArgs) {
  return [{ title: "设置 · 小殷AI画布" }];
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <TopNav />
      <main className="relative flex-1">
        <div
          className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-[1160px] px-4 pt-10 pb-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] text-sand-500 uppercase">
              <ShieldCheck size={12} className="text-brand-300" />
              Local-first settings
            </div>
            <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-cream sm:text-[34px]">
              设置
            </h1>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-sand-400">
              管理你的 Agnes API Key
              与浏览器本地数据。这里没有账号体系，也没有云端同步——所有内容只属于这台设备上的这个浏览器。
            </p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
            <div className="space-y-5">
              <ApiKeySection />
              <LocalDataSection />

              {/* About */}
              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/90 px-5 py-5 sm:px-6">
                <div className="flex items-center gap-3">
                  <LogoMark size={36} />
                  <div>
                    <h2 className="text-[14px] font-semibold text-cream">
                      关于小殷AI画布
                    </h2>
                    <p className="mt-0.5 font-mono text-[10.5px] text-sand-500">
                      mcyin-ai-canvas · React Router 8 · 纯客户端
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 text-[12px] text-sand-400 sm:grid-cols-2">
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">文本模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">
                      {MODELS.text}
                    </div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">图片模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">
                      {MODELS.image}
                    </div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">视频模型</span>
                    <div className="mt-0.5 font-mono text-[11px] text-sand-200">
                      {MODELS.video}
                    </div>
                  </div>
                  <div className="rounded-lg border border-ink-700/70 bg-ink-900/45 px-3 py-2.5">
                    <span className="text-sand-500">渲染方式</span>
                    <div className="mt-0.5 text-[11px] text-sand-200">
                      仅浏览器端渲染（ssr: false），无后端
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Aside quickstart */}
            <aside className="space-y-5">
              <section
                className="rounded-2xl border border-ink-700/85 bg-ink-850/80 p-5"
                data-testid="settings-appearance"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                    {theme === "light" ? <Sun size={17} /> : <Moon size={17} />}
                  </span>
                  <div>
                    <h3 className="text-[13px] font-semibold text-cream">
                      外观主题
                    </h3>
                    <p className="mt-0.5 text-[11px] text-sand-500">
                      全局共享，同步应用到所有页面与画布
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-ink-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    data-testid="settings-theme-dark"
                    aria-pressed={theme === "dark"}
                    className={`focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition ${
                      theme === "dark"
                        ? "appearance-option-active"
                        : "text-sand-400 hover:text-sand-100"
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
                      theme === "light"
                        ? "appearance-option-active"
                        : "text-sand-400 hover:text-sand-100"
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
                    [
                      "设置 API Key",
                      "在 Agnes AI 开放平台申请 Key，粘贴到左侧并测试保存。",
                    ],
                    [
                      "添加节点并连线",
                      "从工具栏添加便签、文本、图片、视频节点，把上游输出连到下游即可。",
                    ],
                    [
                      "逐节点生成",
                      "点击节点右下角的生成按钮，结果会自动作为下游的上下文或参考素材。",
                    ],
                  ].map(([title, text], index) => (
                    <li key={title} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-brand-300/30 bg-ink-950/50 font-mono text-[11px] font-semibold text-brand-200">
                        {index + 1}
                      </span>
                      <div>
                        <div className="text-[12.5px] font-semibold text-cream">
                          {title}
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-sand-400">
                          {text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-2xl border border-ink-700/85 bg-ink-850/80 p-5">
                <h3 className="text-[13px] font-semibold text-cream">
                  Agnes 官方文档
                </h3>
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
                        <ExternalLink
                          size={12}
                          className="shrink-0 text-sand-500 transition group-hover:text-brand-300"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-ink-700/70 pt-3 text-[11px] leading-relaxed text-sand-500">
                  若遇到 429
                  或「视频队列已满」提示，说明触发了平台速率限制或排队，稍等片刻重试即可。
                </p>
              </section>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
