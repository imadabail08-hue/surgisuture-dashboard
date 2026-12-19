import { useEffect, useMemo, useRef, useState } from "react";
import { VISION_LIVE_URL, VISION_ORIGIN } from "@/config/live-urls";
import { useStore } from "@/store";
import { readVisionFrame, useVisionLive } from "./vision-live";

export function VisionBridge() {
  const pc = useStore(s => s.visionSourceMode === "pc_usb");
  return pc ? null : <JetsonBridge />;
}

/** Keep Mustapha's USB camera & model results available across dashboard screens. */
function JetsonBridge() {
  const iframe = useRef<HTMLIFrameElement>(null);
  const { setFrame, setStatus } = useVisionLive();
  const usbVisionUrl = useStore((s) => s.usbVisionUrl) || VISION_LIVE_URL;
  const expectedOrigin = useMemo(() => {
    try {
      return new URL(usbVisionUrl).origin;
    } catch {
      return VISION_ORIGIN;
    }
  }, [usbVisionUrl]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== expectedOrigin || event.source !== iframe.current?.contentWindow) return;
      const frame = readVisionFrame(event.data);
      if (frame) setFrame(frame);
      else if (event.data?.source === "surgisuture-live" && event.data?.type === "status") {
        setStatus(event.data.status === "waiting" ? "waiting" : "disconnected");
      }
    };
    window.addEventListener("message", receive);
    const timer = window.setInterval(() => {
      const frame = useVisionLive.getState().frame;
      if (frame && Date.now() - frame.capturedAt > 5000) setStatus("disconnected");
    }, 1000);
    return () => {
      window.removeEventListener("message", receive);
      window.clearInterval(timer);
      setStatus("waiting");
    };
  }, [expectedOrigin, setFrame, setStatus]);

  return (
    <iframe
      allow="camera; microphone; autoplay; fullscreen"
      allowFullScreen
      ref={iframe}
      src={usbVisionUrl}
      title="Flux Caméra USB Mustapha · Vision IA"
      aria-hidden="true"
      tabIndex={-1}
      style={{ position: "fixed", width: 1, height: 1, opacity: 0, pointerEvents: "none", border: 0 }}
    />
  );
}

export function useFrameUrl(image: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!image) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image]);
  return url;
}
