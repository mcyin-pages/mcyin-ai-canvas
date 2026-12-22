import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    // Example: VITE_BASE_PATH=/mcyin-ai-canvas/ for a GitHub Pages project site.
    base: env.VITE_BASE_PATH || "/",
    plugins: [tailwindcss(), reactRouter()],
    preview: {
      // React Router SPA prerender uses an internal preview request; IPv4 avoids Windows localhost/IPv6 resets.
      host: "127.0.0.1",
    },
    resolve: {
      tsconfigPaths: true,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const path = id.replace(/\\/g, "/");
            if (path.includes("/node_modules/@xyflow/")) return "canvas";
            if (path.includes("/node_modules/lucide-react/")) return "icons";
            if (
              /[/]node_modules[/](react|react-dom|react-router|scheduler)[/]/.test(
                path,
              )
            )
              return "react";
            return undefined;
          },
        },
      },
    },
  };
});
