import { useEffect, useRef } from "react";
import { useStore } from "@/store";
import { observePcVision } from "./pc-camera-course";
import { getPcInference, startPcCamera, startPcInference, usePcCamera } from "./pc-camera-stream";

import { LiveAdapter } from "@/adapters/live";
import { relayWall } from "./isaac-screen-relay";

const SPAM_WINDOW_MS = 8000;

/**
 * Propriétaire unique de la caméra PC et de la boucle IA tant que la source « Caméra PC (USB) »
 * est choisie : fermer un tiroir ne les arrête plus. Composant headless, sans rendu.
 * `moving` doit être stable (lecture de ref) : aucun re-render à 60 FPS côté Shell.
 */
export function PcCameraLifecycle({ moving }: { moving: () => boolean }) {
  const pc = useStore((s) => s.visionSourceMode === "pc_usb");
  const deviceId = useStore((s) => s.pcCameraDeviceId);
  const inferenceEnabled = useStore((s) => s.pcInferenceEnabled);
  const activeDrawer = useStore((s) => s.activeDrawer);
  const { video } = usePcCamera();

  const adapter = useStore(s => s.adapter);
  useEffect(() => {
    if (pc && video && adapter instanceof LiveAdapter) return relayWall(adapter, video);
  }, [pc, video, adapter]);

  const movingRef = useRef(moving);
  const videoRef = useRef(video);
  const previousDrawer = useRef(activeDrawer);
  // Déclaré en premier : les refs sont à jour avant les effets ci-dessous.
  useEffect(() => {
    movingRef.current = moving;
    videoRef.current = video;
  });

  useEffect(() => {
    if (!pc) return;
    return startPcCamera(deviceId);
  }, [pc, deviceId]);

  useEffect(() => {
    if (!pc || !inferenceEnabled || !video) return;
    let announced = 0;
    let lastTime = -Infinity;
    return startPcInference(video, (count) => {
      if (!count) {
        announced = 0;
        return;
      }
      const now = performance.now();
      if (count === announced || now - lastTime < SPAM_WINDOW_MS) return;
      if (observePcVision("points", movingRef.current(), getPcInference(), true)) {
        announced = count;
        lastTime = now;
      }
    });
  }, [pc, inferenceEnabled, video]);

  useEffect(() => {
    const previous = previousDrawer.current;
    previousDrawer.current = activeDrawer;
    if (!pc || previous === null || activeDrawer !== null) return;
    observePcVision("drawerClosed", movingRef.current(), getPcInference(), Boolean(videoRef.current));
  }, [activeDrawer, pc]);

  return null;
}
