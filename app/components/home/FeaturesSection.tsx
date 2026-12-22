import { Layers, ShieldCheck, Sparkles } from "lucide-react";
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
    text: "禁用服务端渲染，纯客户端运行。画布自动保存到浏览器 IndexedDB，API Key 可选择仅会话保存或持久保存在本机，不写入导出文件，也不经过任何中间服务器。",
    tag: "Client-side",
  },
];
export function FeaturesSection({ hasRecent }: { hasRecent: boolean }) {
  return (
    <section
      className={hasRecent ? "border-t border-ink-700/60 bg-ink-900/30" : ""}
    >
      <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="font-mono text-[10px] tracking-[0.22em] text-sand-500 uppercase">
            Built for flow
          </span>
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
                <div className="pointer-events-none absolute -top-14 -right-14 h-36 w-36 rounded-full bg-brand-300/[0.07] blur-2xl transition group-hover:bg-brand-300/[0.12]" />
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
                    <Icon size={18} />
                  </span>
                  <span className="font-mono text-[9.5px] tracking-[0.18em] text-sand-600 uppercase">
                    0{index + 1} · {feature.tag}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-[17px] font-semibold tracking-tight text-cream">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-[13px] leading-[1.8] text-sand-400">
                  {feature.text}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
