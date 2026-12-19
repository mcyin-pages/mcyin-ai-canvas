import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Type,
  Unplug,
  Video,
} from "lucide-react";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { ProjectCard } from "../components/ProjectCard";
import { Button } from "../components/ui/Button";
import { useApiKey } from "../context/ApiKeyContext";
import { useProjects } from "../context/ProjectsContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../lib/agnes";
import { APP_NAME } from "../lib/constants";
import type { Route } from "./+types/home";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "小殷AI画布 · mcyin-ai-canvas" },
    {
      name: "description",
      content: "把灵感，连成作品。基于 Agnes AI 的纯客户端无限画布，文本、图片、视频创作自由连线。",
    },
  ];
}

function HeroCanvasMock() {
  return (
    <div className="relative mx-auto w-full max-w-[580px]">
      <div className="absolute -inset-12 bg-amber-glow blur-2xl" aria-hidden="true" />
      <div className="hero-mock-shell relative rounded-[28px] border border-ink-700/80 bg-ink-900/85 p-2.5 shadow-[0_45px_110px_-42px_rgba(0,0,0,0.95),0_0_0_1px_rgba(250,213,81,0.06)] backdrop-blur-xl">
        <div className="hero-mock-canvas relative aspect-[1.18/1] w-full overflow-hidden rounded-[20px] border dot-grid-bg">
          {/* Window header */}
          <div className="absolute inset-x-0 top-0 z-20 flex h-10 items-center justify-between border-b border-ink-700/60 bg-ink-900/95 px-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#DA8353]" />
              <span className="h-2 w-2 rounded-full bg-brand-400" />
              <span className="h-2 w-2 rounded-full bg-brand-300" />
            </div>
            <span className="font-mono text-[9px] tracking-[0.18em] text-sand-500">AMBER-NIGHT.CANVAS</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-1.5 py-0.5 text-[8.5px] text-emerald-300">
              <span className="h-1 w-1 rounded-full bg-emerald-400" />
              已保存
            </span>
          </div>

          {/* Connectors */}
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 520 430"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="hero-edge" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" className="hero-mock-edge-start" stopColor="#FAD551" />
                <stop offset="1" className="hero-mock-edge-end" stopColor="#DA8353" />
              </linearGradient>
            </defs>
            <path d="M214 123 C 252 123, 266 93, 304 93" stroke="url(#hero-edge)" strokeWidth="1.8" strokeOpacity="0.85" />
            <path
              d="M216 328 C 238 328, 240 323, 266 323"
              stroke="url(#hero-edge)"
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="animate-[dash_1.5s_linear_infinite]"
            />
            <circle cx="214" cy="123" r="3.5" fill="#FAD551" className="hero-mock-node" strokeWidth="1.5" />
            <circle cx="304" cy="93" r="3.5" fill="#FAD551" className="hero-mock-node" strokeWidth="1.5" />
            <circle cx="216" cy="328" r="3.5" fill="#DA8353" className="hero-mock-node" strokeWidth="1.5" />
            <circle cx="266" cy="323" r="3.5" fill="#DA8353" className="hero-mock-node" strokeWidth="1.5" />
          </svg>

          {/* Note card */}
          <div className="hero-mock-card absolute left-[5%] top-[12.5%] w-[36%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2.5 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-brand-300/25 bg-brand-300/10 text-brand-300">
                <Sparkles size={10} />
              </span>
              <span className="text-[9.5px] font-semibold text-cream">灵感脚本</span>
            </div>
            <p className="mt-2 text-[8.5px] leading-[1.65] text-sand-400">
              雨后初晴的未来城市，暖金色霓虹倒映在湿润石板路上，一位穿琥珀色风衣的旅人停在街角…
            </p>
            <div className="mt-2 flex items-center gap-1">
              <span className="rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[7.5px] text-sand-500">便签</span>
              <span className="rounded border border-brand-300/20 bg-brand-300/[0.07] px-1.5 py-0.5 text-[7.5px] text-brand-200">
                自动传给下游
              </span>
            </div>
          </div>

          {/* Text card */}
          <div className="hero-mock-card absolute right-[5%] top-[8.5%] w-[37%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2.5 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-sky-300/25 bg-sky-300/10 text-sky-200">
                <Type size={10} />
              </span>
              <span className="text-[9.5px] font-semibold text-cream">文本生成</span>
              <span className="ml-auto font-mono text-[7px] text-sand-600">agnes-3.0-flash</span>
            </div>
            <div className="mt-2 space-y-1 rounded-lg border border-ink-700/70 bg-ink-900/70 p-2">
              <div className="h-1.5 w-11/12 rounded-full bg-sand-400/35" />
              <div className="h-1.5 w-full rounded-full bg-sand-400/25" />
              <div className="h-1.5 w-4/5 rounded-full bg-brand-300/45" />
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-[7.5px] text-sand-500">82 tokens · 2 秒</span>
              <span className="text-[7.5px] font-medium text-brand-200">已完成</span>
            </div>
          </div>

          {/* Image card */}
          <div className="hero-mock-card absolute bottom-[7%] left-[5.5%] w-[37%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="overflow-hidden rounded-lg border border-ink-700 bg-[#0a0809]">
              <svg viewBox="0 0 200 112" className="block h-auto w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="hero-art-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#3a2419" />
                    <stop offset="0.55" stopColor="#1d1515" />
                    <stop offset="1" stopColor="#0d0b0c" />
                  </linearGradient>
                  <radialGradient id="hero-art-sun" cx="0.5" cy="0.5" r="0.5">
                    <stop stopColor="#FAD551" />
                    <stop offset="1" stopColor="#DA8353" />
                  </radialGradient>
                </defs>
                <rect width="200" height="112" fill="url(#hero-art-sky)" />
                <circle cx="132" cy="38" r="19" fill="url(#hero-art-sun)" opacity="0.95" />
                <circle cx="132" cy="38" r="28" fill="none" stroke="#FAD551" strokeOpacity="0.18" />
                <path d="M0 84 L38 58 L74 79 L116 49 L160 78 L200 60 V112 H0Z" fill="#2b1d1b" />
                <path d="M0 95 L52 76 L106 92 L156 72 L200 86 V112 H0Z" fill="#151111" />
                <path d="M0 104 L70 90 L130 102 L200 90 V112 H0Z" fill="#0b090a" />
                <g opacity="0.75">
                  <rect x="18" y="42" width="3" height="16" rx="1" fill="#FAD551" />
                  <rect x="24" y="48" width="2" height="12" rx="1" fill="#DA8353" />
                  <rect x="168" y="36" width="3" height="22" rx="1" fill="#FAD551" />
                  <rect x="175" y="44" width="2" height="15" rx="1" fill="#FECDA5" />
                </g>
              </svg>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-0.5">
              <span className="text-[8px] font-medium text-sand-300">图片生成 · 16:9</span>
              <span className="rounded border border-ink-600 bg-ink-900 px-1 py-0.5 font-mono text-[7px] text-sand-500">
                1K
              </span>
            </div>
          </div>

          {/* Video card */}
          <div className="hero-mock-card absolute bottom-[6.5%] right-[4.5%] w-[44%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.95)] backdrop-blur-md" style={{ animation: "float 7s ease-in-out infinite" }}>
            <div className="relative overflow-hidden rounded-lg border border-ink-700 bg-[linear-gradient(145deg,#231712,#0b090a_70%)]">
              <div className="flex aspect-[16/9] items-center justify-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-brand-200/50 bg-brand-300 text-ink-950 shadow-[0_0_28px_rgba(250,213,81,0.4)]">
                  <Play size={16} fill="currentColor" />
                </span>
              </div>
              <div className="absolute inset-x-2 bottom-2">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div className="h-full w-[62%] rounded-full bg-gradient-to-r from-brand-600 to-brand-300" />
                </div>
              </div>
              <span className="absolute left-2 top-2 rounded border border-brand-300/25 bg-ink-950/70 px-1.5 py-0.5 text-[7.5px] font-medium text-brand-200 backdrop-blur">
                首尾帧 · 5 秒
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-0.5">
              <span className="text-[8px] font-medium text-sand-300">视频生成 · 比例跟随图片</span>
              <span className="flex items-center gap-1 text-[7px] text-emerald-300">
                <span className="h-1 w-1 rounded-full bg-emerald-400" />
                720P
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating accent chips */}
      <div className="hero-mock-chip absolute -left-4 bottom-0 hidden items-center gap-2 rounded-xl border border-ink-600/80 bg-ink-850/95 px-3 py-2 text-[11px] text-sand-200 shadow-xl backdrop-blur-xl sm:flex">
        <Unplug size={13} className="text-brand-300" />
        点击连线即可断开
      </div>
      <div className="hero-mock-chip absolute -right-3 -top-4 hidden items-center gap-2 rounded-xl border border-ink-600/80 bg-ink-850/95 px-3 py-2 text-[11px] text-sand-200 shadow-xl backdrop-blur-xl sm:flex">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        密钥仅保存在本机
      </div>
    </div>
  );
}

const features = [
  {
    icon: Layers,
    title: "无限画布，自由编排",
    text: "便签、文本、图片、视频节点随意摆放与缩放，拖拽端口即可连接。选中连线出现「断开」按钮，或按 Delete 随时重组工作流。",
    tag: "XYFlow",
  },
  {
    icon: Sparkles,
    title: "三个模型，一套 Key",
    text: "原生接入 Agnes 3.0 Flash、Image 2.5 Flash 与 Video 2.5 Flash。上游文本自动成为语境，上游图片自动成为参考图、首帧尾帧或视频素材。",
    tag: "Agnes AI",
  },
  {
    icon: ShieldCheck,
    title: "本地优先，数据自持",
    text: "禁用服务端渲染，纯客户端运行。画布自动保存到浏览器 IndexedDB，API Key 只保存在 localStorage，不写入导出文件，也不经过任何中间服务器。",
    tag: "Client-side",
  },
];

const steps = [
  { icon: Sparkles, label: "灵感便签", hint: "写下画面与故事" },
  { icon: Type, label: "文本扩写", hint: "agnes-3.0-flash" },
  { icon: ImageIcon, label: "概念画面", hint: "agnes-image-2.5-flash" },
  { icon: Video, label: "动态短片", hint: "agnes-video-2.5-flash" },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { hasKey, openKeyDialog } = useApiKey();
  const { metas, ready, createProject, createSampleProject } = useProjects();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const [sampling, setSampling] = useState(false);

  async function handleStart() {
    if (starting) return;
    setStarting(true);
    try {
      if (metas.length > 0) {
        navigate(`/canvas/${metas[0].id}`);
      } else {
        const project = await createProject();
        navigate(`/canvas/${project.id}`);
      }
    } catch (error) {
      toast(`无法打开画布：${getErrorMessage(error)}`, "error");
    } finally {
      setStarting(false);
    }
  }

  async function handleSample() {
    if (sampling) return;
    setSampling(true);
    try {
      const project = await createSampleProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建示例流程失败：${getErrorMessage(error)}`, "error");
    } finally {
      setSampling(false);
    }
  }

  const recent = metas.slice(0, 3);

  return (
    <div className="min-h-screen bg-ink-950">
      <TopNav />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand-300/[0.07] blur-[120px]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-[1280px] items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:px-8 lg:pb-28 lg:pt-24">
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-300/25 bg-brand-300/[0.07] px-3 py-1.5 text-[11px] font-medium tracking-wide text-brand-200">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-300 shadow-[0_0_8px_rgba(250,213,81,0.8)]" />
                AGNES AI × 无限画布
                <span className="text-sand-600">/</span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-sand-500">pure client</span>
              </div>

              <h1 className="mt-6 font-display text-[44px] font-bold leading-[1.05] tracking-[-0.035em] text-cream sm:text-[60px] lg:text-[68px]">
                把灵感，
                <br />
                <span className="text-gradient-brand">连成作品。</span>
              </h1>

              <p className="mt-6 max-w-xl text-[15px] leading-[1.85] text-sand-300 sm:text-base">
                {APP_NAME}是一块装得下整个创作项目的无限画布。用一条连线，把便签、文本、图片和视频串成流水线——从一句想法，到一支能播放的短片。
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  onClick={() => void handleStart()}
                  loading={starting}
                  data-testid="hero-start"
                  leftIcon={<Sparkles size={17} />}
                  className="min-w-[150px]"
                >
                  开始创作
                  <ArrowRight size={16} />
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => void handleSample()}
                  loading={sampling}
                  data-testid="hero-sample"
                  leftIcon={<Play size={15} />}
                >
                  查看示例流程
                </Button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px]">
                {hasKey ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300/90">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    API 已连接 · 密钥只保存在本机
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openKeyDialog()}
                    data-testid="hero-set-key"
                    className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-brand-300/30 bg-brand-300/[0.08] px-3 py-1.5 font-medium text-brand-200 transition hover:bg-brand-300/15"
                  >
                    <KeyRound size={13} />
                    尚未设置 API Key · 点击连接
                  </button>
                )}
                <span className="text-sand-600">无需注册本站 · 不经过服务器</span>
              </div>

              <dl className="mt-10 grid max-w-lg grid-cols-4 gap-3 border-t border-ink-700/70 pt-6">
                {[
                  ["3", "Agnes 模型"],
                  ["1", "API Key 直连"],
                  ["∞", "无限画布"],
                  ["0", "后端服务器"],
                ].map(([value, label]) => (
                  <div key={label}>
                    <dt className="font-display text-2xl font-bold tracking-tight text-cream">{value}</dt>
                    <dd className="mt-1 text-[11px] text-sand-500">{label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="relative z-10 lg:pl-2">
              <HeroCanvasMock />
            </div>
          </div>
        </section>

        {/* Workflow strip */}
        <section className="border-y border-ink-700/60 bg-ink-900/45">
          <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-sand-500">One canvas · One flow</span>
                <h2 className="mt-1.5 font-display text-lg font-semibold tracking-tight text-cream sm:text-xl">
                  一条流水线，从一句灵感到一支短片
                </h2>
              </div>
              <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {steps.map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <li
                      key={step.label}
                      className="flex items-center gap-2.5 rounded-xl border border-ink-700/75 bg-ink-850/70 px-3 py-2.5"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-300/20 bg-brand-300/[0.08] text-brand-300">
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-sand-100">
                          <span className="mr-1 font-mono text-[10px] text-sand-500">0{index + 1}</span>
                          {step.label}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[9px] text-sand-500">{step.hint}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </section>

        {/* Recent projects */}
        {ready && recent.length > 0 && (
          <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8">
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
        )}

        {/* Features */}
        <section className={recent.length > 0 ? "border-t border-ink-700/60 bg-ink-900/30" : ""}>
          <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="max-w-2xl">
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-sand-500">Built for flow</span>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-cream sm:text-3xl">
                为“把想法做出来”而设计
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-sand-400">
                不堆砌按钮，把复杂留给接口，把顺手留给画布。
              </p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {features.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="group relative overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-850/75 p-6 transition duration-300 hover:-translate-y-0.5 hover:border-brand-300/30 hover:bg-ink-850"
                  >
                    <div className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-brand-300/[0.07] blur-2xl transition group-hover:bg-brand-300/[0.12]" />
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                        <Icon size={18} />
                      </span>
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-sand-600">
                        0{index + 1} · {feature.tag}
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-[17px] font-semibold tracking-tight text-cream">{feature.title}</h3>
                    <p className="mt-2.5 text-[13px] leading-[1.8] text-sand-400">{feature.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}