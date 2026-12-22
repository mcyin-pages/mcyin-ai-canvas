import { Link } from "react-router";
import { ArrowLeft, Compass } from "lucide-react";
import { TopNav } from "../components/TopNav";
import { LogoMark } from "../components/Logo";
import { Button } from "../components/ui/Button";
import type { Route } from "./+types/not-found";

export function meta({}: Route.MetaArgs) {
  return [{ title: "404 · 页面不存在 · 小殷AI画布" }];
}

export default function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen flex-col bg-ink-950">
      <TopNav />
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
        <div
          className="hero-grid pointer-events-none absolute inset-0 opacity-70"
          aria-hidden="true"
        />
        <div className="relative w-full max-w-lg rounded-2xl border border-ink-700/85 bg-ink-850/90 px-6 py-10 text-center shadow-2xl backdrop-blur-xl sm:px-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center">
            <LogoMark size={64} />
          </div>
          <div className="mt-5 font-mono text-[11px] tracking-[0.28em] text-brand-300 uppercase">
            404 · Off the canvas
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-cream sm:text-[28px]">
            这块画布之外，什么都没有
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[13px] leading-relaxed text-sand-400">
            你访问的页面不存在，可能链接输入有误，或者它已经被移走了。回到首页，继续把灵感连成作品。
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            <Link to="/">
              <Button
                variant="primary"
                leftIcon={<ArrowLeft size={15} />}
                data-testid="not-found-home"
              >
                返回首页
              </Button>
            </Link>
            <Link to="/projects">
              <Button variant="secondary" leftIcon={<Compass size={15} />}>
                查看我的画布
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
