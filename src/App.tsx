import { useEffect } from "react";
import { useStore } from "@/store";
import { sceneConfig } from "@/contracts";
import { VisionBridge } from "@/features/pro/VisionBridge";
import { Shell } from "@/features/shell/Shell";

export function App() {
  const theme = useStore((s) => s.theme);
  const setScene = useStore((s) => s.setScene);
  const closeDrawer = useStore((s) => s.closeDrawer);
  useEffect(() => { document.documentElement.classList.toggle("dark", theme === "dark"); }, [theme]);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}scene-config.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const p = j ? sceneConfig.safeParse(j) : null; setScene(p?.success ? p.data : null); })
      .catch(() => setScene(null));
  }, [setScene]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDrawer]);
  return <><VisionBridge /><Shell /></>;
}
