import { ExternalLink } from "lucide-react";
import { AGNES_DOCS, APP_SLUG } from "../lib/constants";
import { Brand } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-ink-700/60 bg-ink-950/80">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="max-w-sm">
          <Brand size={30} />
          <p className="mt-3 text-[12.5px] leading-relaxed text-sand-500">
            {APP_SLUG} · 基于 Agnes AI 的纯客户端无限画布。无需服务器，作品与
            API Key 都留在你的浏览器里。
          </p>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-[12.5px] text-sand-400">
          <a
            href={AGNES_DOCS.quickstart}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-brand-200"
          >
            快速开始 <ExternalLink size={11} />
          </a>
          <a
            href={AGNES_DOCS.text}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-brand-200"
          >
            文本 API <ExternalLink size={11} />
          </a>
          <a
            href={AGNES_DOCS.image}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-brand-200"
          >
            图片 API <ExternalLink size={11} />
          </a>
          <a
            href={AGNES_DOCS.video}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-brand-200"
          >
            视频 API <ExternalLink size={11} />
          </a>
        </div>
        <p className="text-[11px] text-sand-600">
          © {new Date().getFullYear()} 小殷AI画布 · Client-side only
        </p>
      </div>
    </footer>
  );
}
