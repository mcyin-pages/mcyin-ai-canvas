import type { Config } from "@react-router/dev/config";

export default {
  // Pure client-side SPA: no server rendering, static assets only.
  ssr: false,
} satisfies Config;
