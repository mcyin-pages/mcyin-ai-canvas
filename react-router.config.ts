import type { Config } from "@react-router/dev/config";

export default {
  // Pure client-side SPA: no server rendering, static assets only.
  ssr: false,
  basename: (() => {
    const base = process.env.VITE_BASE_PATH || "/";
    return base === "/" || base.endsWith("/") ? base : `${base}/`;
  })(),
} satisfies Config;
