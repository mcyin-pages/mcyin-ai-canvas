import { useEffect } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";
import { ToastProvider } from "./context/ToastContext";
import { ApiKeyProvider } from "./context/ApiKeyContext";
import { ProjectsProvider } from "./context/ProjectsContext";
import { ThemeProvider, DEFAULT_THEME, THEME_STORAGE_KEY } from "./context/ThemeContext";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { LogoMark } from "./components/Logo";
import { Button } from "./components/ui/Button";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={DEFAULT_THEME === "dark" ? "dark" : undefined} data-theme={DEFAULT_THEME}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
        <meta name="theme-color" content="#0C0A0B" />
        <meta name="color-scheme" content="dark light" />
        <meta name="supported-color-schemes" content="dark light" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;document.documentElement.classList.toggle("dark",t==="dark");}}catch(e){}})();`,
          }}
        />
        <meta
          name="description"
          content="小殷AI画布（mcyin-ai-canvas）— 基于 Agnes AI 的纯客户端无限画布，把文本、图片与视频创作连成一条流畅的工作流。"
        />
        <Meta />
        <Links />
      </head>
      <body className="bg-ink-950 text-cream antialiased">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useEffect(() => {
    // Disable browser page pinch-zoom / double-tap zoom on mobile. iOS Safari
    // ignores `user-scalable=no` in the viewport meta, so block its gesture
    // events as well; React Flow's canvas pinch-zoom uses touch events on the
    // pane and is unaffected.
    const preventPageZoom = (event: Event) => event.preventDefault();
    document.addEventListener("gesturestart", preventPageZoom, { passive: false });
    document.addEventListener("gesturechange", preventPageZoom, { passive: false });
    document.addEventListener("gestureend", preventPageZoom, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", preventPageZoom);
      document.removeEventListener("gesturechange", preventPageZoom);
      document.removeEventListener("gestureend", preventPageZoom);
    };
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <ApiKeyProvider>
          <ProjectsProvider>
            <Outlet />
            <ApiKeyModal />
          </ProjectsProvider>
        </ApiKeyProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "页面出了点小状况";
  let details = "页面加载时遇到未知错误，请返回首页重试。";

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404 · 页面不存在" : `错误 ${error.status}`;
    details = error.status === 404 ? "你访问的页面不存在，可能已被移动或删除。" : error.statusText || details;
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-950 px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-ink-700 bg-ink-850 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center">
          <LogoMark size={56} />
        </div>
        <h1 className="font-display text-xl font-semibold text-cream">{message}</h1>
        <p className="mt-2 text-sm leading-relaxed text-sand-400">{details}</p>
        <Link to="/" className="mt-6 inline-block">
          <Button variant="primary">返回首页</Button>
        </Link>
      </div>
    </main>
  );
}