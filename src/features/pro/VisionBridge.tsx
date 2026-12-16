import { useEffect, useRef, useState } from "react";
import { VISION_LIVE_URL, VISION_ORIGIN } from "@/config/live-urls";
import { readVisionFrame, useVisionLive } from "./vision-live";

/** Keep the model results available when switching between dashboard screens. */
export function VisionBridge() {
  const iframe = useRef<HTMLIFrameElement>(null);
  const { setFrame, setStatus } = useVisionLive();
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== VISION_ORIGIN || event.source !== iframe.current?.contentWindow) return;
      const frame = readVisionFrame(event.data);
      if (frame) setFrame(frame);
      else if (event.data?.source === "surgisuture-live" && event.data?.type === "status") setStatus(event.data.status === "waiting" ? "waiting" : "disconnected");
    };
    window.addEventListener("message", receive);
    const timer = window.setInterval(() => { const frame = useVisionLive.getState().frame; if (frame && Date.now() - frame.capturedAt > 5000) setStatus("disconnected"); }, 1000);
    return () => { window.removeEventListener("message", receive); window.clearInterval(timer); };
  }, [setFrame, setStatus]);
  return <iframe ref={iframe} src={VISION_LIVE_URL} title="Connexion des résultats vision" aria-hidden="true" tabIndex={-1} style={{ position: "fixed", width: 1, height: 1, opacity: 0, pointerEvents: "none", border: 0 }} />;
}

export function useFrameUrl(image: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!image) { setUrl(null); return; }
    const next = URL.createObjectURL(image); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image]);
  return url;
}
