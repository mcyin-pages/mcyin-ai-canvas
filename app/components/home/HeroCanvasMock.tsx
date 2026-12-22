import { Play, Sparkles, Type, Unplug } from "lucide-react";
export function HeroCanvasMock() {
  return (
    <div className="relative mx-auto w-full max-w-[580px]">
      <div
        className="bg-amber-glow absolute -inset-12 blur-2xl"
        aria-hidden="true"
      />
      <div className="hero-mock-shell relative rounded-[28px] border border-ink-700/80 bg-ink-900/85 p-2.5 shadow-[0_45px_110px_-42px_rgba(0,0,0,0.95),0_0_0_1px_rgba(250,213,81,0.06)] backdrop-blur-xl">
        <div className="hero-mock-canvas dot-grid-bg relative aspect-[1.18/1] w-full overflow-hidden rounded-[20px] border">
          {/* Window header */}
          <div className="absolute inset-x-0 top-0 z-20 flex h-10 items-center justify-between border-b border-ink-700/60 bg-ink-900/95 px-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#DA8353]" />
              <span className="h-2 w-2 rounded-full bg-brand-400" />
              <span className="h-2 w-2 rounded-full bg-brand-300" />
            </div>
            <span className="font-mono text-[9px] tracking-[0.18em] text-sand-500">
              AMBER-NIGHT.CANVAS
            </span>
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
                <stop
                  offset="0"
                  className="hero-mock-edge-start"
                  stopColor="#FAD551"
                />
                <stop
                  offset="1"
                  className="hero-mock-edge-end"
                  stopColor="#DA8353"
                />
              </linearGradient>
            </defs>
            <path
              d="M214 123 C 252 123, 266 93, 304 93"
              stroke="url(#hero-edge)"
              strokeWidth="1.8"
              strokeOpacity="0.85"
            />
            <path
              d="M216 328 C 238 328, 240 323, 266 323"
              stroke="url(#hero-edge)"
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="animate-[dash_1.5s_linear_infinite]"
            />
            <circle
              cx="214"
              cy="123"
              r="3.5"
              fill="#FAD551"
              className="hero-mock-node"
              strokeWidth="1.5"
            />
            <circle
              cx="304"
              cy="93"
              r="3.5"
              fill="#FAD551"
              className="hero-mock-node"
              strokeWidth="1.5"
            />
            <circle
              cx="216"
              cy="328"
              r="3.5"
              fill="#DA8353"
              className="hero-mock-node"
              strokeWidth="1.5"
            />
            <circle
              cx="266"
              cy="323"
              r="3.5"
              fill="#DA8353"
              className="hero-mock-node"
              strokeWidth="1.5"
            />
          </svg>

          {/* Note card */}
          <div className="hero-mock-card absolute top-[12.5%] left-[5%] w-[36%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2.5 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-brand-300/25 bg-brand-300/10 text-brand-300">
                <Sparkles size={10} />
              </span>
              <span className="text-[9.5px] font-semibold text-cream">
                灵感脚本
              </span>
            </div>
            <p className="mt-2 text-[8.5px] leading-[1.65] text-sand-400">
              雨后初晴的未来城市，暖金色霓虹倒映在湿润石板路上，一位穿琥珀色风衣的旅人停在街角…
            </p>
            <div className="mt-2 flex items-center gap-1">
              <span className="rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[7.5px] text-sand-500">
                便签
              </span>
              <span className="rounded border border-brand-300/20 bg-brand-300/[0.07] px-1.5 py-0.5 text-[7.5px] text-brand-200">
                自动传给下游
              </span>
            </div>
          </div>

          {/* Text card */}
          <div className="hero-mock-card absolute top-[8.5%] right-[5%] w-[37%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2.5 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-sky-300/25 bg-sky-300/10 text-sky-200">
                <Type size={10} />
              </span>
              <span className="text-[9.5px] font-semibold text-cream">
                文本生成
              </span>
              <span className="ml-auto font-mono text-[7px] text-sand-600">
                agnes-3.0-flash
              </span>
            </div>
            <div className="mt-2 space-y-1 rounded-lg border border-ink-700/70 bg-ink-900/70 p-2">
              <div className="h-1.5 w-11/12 rounded-full bg-sand-400/35" />
              <div className="h-1.5 w-full rounded-full bg-sand-400/25" />
              <div className="h-1.5 w-4/5 rounded-full bg-brand-300/45" />
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-[7.5px] text-sand-500">
                82 tokens · 2 秒
              </span>
              <span className="text-[7.5px] font-medium text-brand-200">
                已完成
              </span>
            </div>
          </div>

          {/* Image card */}
          <div className="hero-mock-card absolute bottom-[7%] left-[5.5%] w-[37%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="hero-mock-image-media overflow-hidden rounded-lg border border-ink-700 bg-[#0a0809]">
              <svg
                viewBox="0 0 200 112"
                className="block h-auto w-full"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="hero-art-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0"
                      className="hero-art-sky-top"
                      stopColor="#3a2419"
                    />
                    <stop
                      offset="0.55"
                      className="hero-art-sky-mid"
                      stopColor="#1d1515"
                    />
                    <stop
                      offset="1"
                      className="hero-art-sky-bottom"
                      stopColor="#0d0b0c"
                    />
                  </linearGradient>
                  <radialGradient id="hero-art-sun" cx="0.5" cy="0.5" r="0.5">
                    <stop className="hero-art-sun-start" stopColor="#FAD551" />
                    <stop
                      offset="1"
                      className="hero-art-sun-end"
                      stopColor="#DA8353"
                    />
                  </radialGradient>
                </defs>
                <rect width="200" height="112" fill="url(#hero-art-sky)" />
                <circle
                  cx="132"
                  cy="38"
                  r="19"
                  fill="url(#hero-art-sun)"
                  opacity="0.95"
                />
                <circle
                  cx="132"
                  cy="38"
                  r="28"
                  className="hero-art-ring"
                  fill="none"
                  stroke="#FAD551"
                  strokeOpacity="0.18"
                />
                <path
                  className="hero-art-mountain-back"
                  d="M0 84 L38 58 L74 79 L116 49 L160 78 L200 60 V112 H0Z"
                  fill="#2b1d1b"
                />
                <path
                  className="hero-art-mountain-mid"
                  d="M0 95 L52 76 L106 92 L156 72 L200 86 V112 H0Z"
                  fill="#151111"
                />
                <path
                  className="hero-art-mountain-front"
                  d="M0 104 L70 90 L130 102 L200 90 V112 H0Z"
                  fill="#0b090a"
                />
                <g className="hero-art-neon" opacity="0.75">
                  <rect
                    x="18"
                    y="42"
                    width="3"
                    height="16"
                    rx="1"
                    fill="#FAD551"
                  />
                  <rect
                    x="24"
                    y="48"
                    width="2"
                    height="12"
                    rx="1"
                    fill="#DA8353"
                  />
                  <rect
                    x="168"
                    y="36"
                    width="3"
                    height="22"
                    rx="1"
                    fill="#FAD551"
                  />
                  <rect
                    x="175"
                    y="44"
                    width="2"
                    height="15"
                    rx="1"
                    fill="#FECDA5"
                  />
                </g>
              </svg>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-0.5">
              <span className="text-[8px] font-medium text-sand-300">
                图片生成 · 16:9
              </span>
              <span className="rounded border border-ink-600 bg-ink-900 px-1 py-0.5 font-mono text-[7px] text-sand-500">
                1K
              </span>
            </div>
          </div>

          {/* Video card */}
          <div
            className="hero-mock-card absolute right-[4.5%] bottom-[6.5%] w-[44%] rounded-xl border border-ink-600/80 bg-ink-850/95 p-2 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.95)] backdrop-blur-md"
            style={{ animation: "float 7s ease-in-out infinite" }}
          >
            <div className="hero-mock-video-media relative overflow-hidden rounded-lg border border-ink-700 bg-[linear-gradient(145deg,#231712,#0b090a_70%)]">
              <div className="flex aspect-[16/9] items-center justify-center">
                <span className="hero-mock-play flex h-10 w-10 items-center justify-center rounded-full border border-brand-200/50 bg-brand-300 text-ink-950 shadow-[0_0_28px_rgba(250,213,81,0.4)]">
                  <Play size={16} fill="currentColor" />
                </span>
              </div>
              <div className="absolute inset-x-2 bottom-2">
                <div className="hero-mock-progress-track h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div className="hero-mock-progress-fill h-full w-[62%] rounded-full bg-gradient-to-r from-brand-600 to-brand-300" />
                </div>
              </div>
              <span className="hero-mock-video-badge absolute top-2 left-2 rounded border border-brand-300/25 bg-ink-950/70 px-1.5 py-0.5 text-[7.5px] font-medium text-brand-200 backdrop-blur">
                首尾帧 · 12 秒
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-0.5">
              <span className="text-[8px] font-medium text-sand-300">
                视频生成 · 比例跟随图片
              </span>
              <span className="flex items-center gap-1 text-[7px] text-emerald-300">
                <span className="h-1 w-1 rounded-full bg-emerald-400" />
                720P
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating accent chips */}
      <div className="hero-mock-chip absolute bottom-0 -left-4 hidden items-center gap-2 rounded-xl border border-ink-600/80 bg-ink-850/95 px-3 py-2 text-[11px] text-sand-200 shadow-xl backdrop-blur-xl sm:flex">
        <Unplug size={13} className="text-brand-300" />
        点击连线即可断开
      </div>
      <div className="hero-mock-chip absolute -top-4 -right-3 hidden items-center gap-2 rounded-xl border border-ink-600/80 bg-ink-850/95 px-3 py-2 text-[11px] text-sand-200 shadow-xl backdrop-blur-xl sm:flex">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        密钥仅保存在本机
      </div>
    </div>
  );
}
