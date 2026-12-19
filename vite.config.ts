/// <reference types="vitest" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => {
  // Les variables VITE_* de .env.local ne sont pas disponibles dans ce fichier sans loadEnv.
  const env = loadEnv(mode, process.cwd(), "");
  const visionLiveUrl = (env.VITE_VISION_LIVE_URL ?? "").trim();
  const visionDashboardUrl = visionLiveUrl ? (visionLiveUrl.split("/view/")[0] ?? "") : "";

  // Même proxy pour `vite dev` et `vite preview` ; absent si l'URL vision n'est pas configurée.
  const proxy = visionDashboardUrl
    ? {
        "^/vision-api/(session|(?:frame|result)/[A-Za-z0-9_-]+)$": {
          target: visionDashboardUrl,
          changeOrigin: true,
          secure: true,
          rewrite: (path: string) => path.replace(/^\/vision-api/, ""),
        },
      }
    : undefined;

  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    build: {
      // three-vendor isolé : ~684 kB brut / 176 kB gzip (app index ~404 kB) -> limite relevée à 750 kB
      chunkSizeWarningLimit: 750,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (/[\\/]node_modules[\\/]@react-three[\\/]/.test(id)) return "r3f-vendor";
            if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return "three-vendor";
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/.test(id)) return "react-vendor";
            return undefined;
          },
        },
      },
    },
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"], environment: "node" },
  };
});
