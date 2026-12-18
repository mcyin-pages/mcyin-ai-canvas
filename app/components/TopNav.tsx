import { NavLink } from "react-router";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Brand } from "./Logo";
import { useApiKey } from "../context/ApiKeyContext";
import { cx } from "../lib/utils";

const links = [
  { to: "/", label: "首页", end: true },
  { to: "/projects", label: "我的画布", end: false },
  { to: "/settings", label: "设置", end: false },
];

export function TopNav() {
  const { hasKey, openKeyDialog } = useApiKey();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/78 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Brand size={34} />
        <nav className="hidden items-center gap-1 rounded-full border border-ink-700/70 bg-ink-900/70 p-1 sm:flex" aria-label="主导航">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cx(
                  "focus-ring rounded-full px-3.5 py-1.5 text-[13px] font-medium transition",
                  isActive ? "bg-ink-700/80 text-cream shadow-sm" : "text-sand-400 hover:text-sand-100",
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openKeyDialog()}
            data-testid="topnav-api-key"
            className={cx(
              "focus-ring inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition",
              hasKey
                ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200 hover:border-emerald-400/35"
                : "border-brand-300/30 bg-brand-300/10 text-brand-200 hover:bg-brand-300/15",
            )}
          >
            {hasKey ? <ShieldCheck size={14} /> : <KeyRound size={14} />}
            <span className="hidden xs:inline sm:inline">{hasKey ? "API 已连接" : "设置 API Key"}</span>
          </button>
        </div>
      </div>
      <nav className="flex items-center gap-1 overflow-x-auto border-t border-white/[0.04] px-4 py-2 sm:hidden" aria-label="移动端导航">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              cx(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition",
                isActive ? "bg-ink-700 text-cream" : "text-sand-400",
              )
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}