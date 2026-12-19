/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

import { VISION_DASHBOARD_URL } from "./src/config/live-urls";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "^/vision-api/(session|(?:frame|result)/[A-Za-z0-9_-]+)$": {
        target: VISION_DASHBOARD_URL,
        changeOrigin: true,
        secure: true,
        rewrite: path => path.replace(/^\/vision-api/, ""),
      },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts", "src/**/*.test.tsx"], environment: "node" },
});
