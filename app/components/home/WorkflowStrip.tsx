import { Image as ImageIcon, Sparkles, Type, Video } from "lucide-react";
const steps = [
  { icon: Sparkles, label: "灵感便签", hint: "写下画面与故事" },
  { icon: Type, label: "文本扩写", hint: "agnes-3.0-flash" },
  { icon: ImageIcon, label: "概念画面", hint: "agnes-image-2.5-flash" },
  { icon: Video, label: "动态短片", hint: "agnes-video-2.5-flash" },
];

export function WorkflowStrip() {
  return (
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
  );
}
