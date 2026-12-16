import type { Config } from "tailwindcss";
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"], darkMode: "class",
  theme: { extend: { colors: {
    brand: "var(--c-brand)", brandtext: "var(--c-brand-text)", ink: "var(--c-ink)", muted: "var(--c-muted)", mint: "var(--c-mint)",
    surface: "var(--c-surface)", glass: "var(--c-glass)", line: "var(--c-line)", warnbg: "var(--c-warn-bg)", warntext: "var(--c-warn-text)",
  }, fontFamily: { sans: ["Lato", "system-ui", "sans-serif"] } } },
  plugins: [],
} satisfies Config;
