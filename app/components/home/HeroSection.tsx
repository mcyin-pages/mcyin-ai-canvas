import { ArrowRight, KeyRound, Play, Sparkles } from "lucide-react";
import { Button } from "../ui/Button";
import { APP_NAME } from "../../lib/constants";
import { HeroCanvasMock } from "./HeroCanvasMock";

export function HeroSection({
  hasKey,
  onOpenKeyDialog,
  starting,
  onStart,
  sampling,
  onSample,
}: {
  hasKey: boolean;
  onOpenKeyDialog: () => void;
  starting: boolean;
  onStart: () => void;
  sampling: boolean;
  onSample: () => void;
}) {
  return (        <section className="relative overflow-hidden">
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
                  onClick={() => void onStart()}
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
                  onClick={() => void onSample()}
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
                    onClick={() => onOpenKeyDialog()}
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
  );
}
