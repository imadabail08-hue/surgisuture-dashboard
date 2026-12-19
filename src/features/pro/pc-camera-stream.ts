import { PcInferenceSession } from "./pc-inference";
import { useSyncExternalStore } from "react";

type CameraState = { video: HTMLVideoElement | null; message: string };
let current: CameraState = { video: null, message: "En attente de la caméra PC…" };
const listeners = new Set<() => void>();

function publish(video: HTMLVideoElement | null, message: string) {
  current = { video, message };
  listeners.forEach((listener) => listener());
}

export const getPcCamera = () => current;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const usePcCamera = () => useSyncExternalStore(subscribe, getPcCamera);

function cameraError(name: string) {
  switch (name) {
    case "NotAllowedError": case "SecurityError": return "Accès à la caméra refusé. Vérifiez l’autorisation caméra du navigateur.";
    case "NotFoundError": case "OverconstrainedError": return "Caméra introuvable. Branchez-la ou sélectionnez un autre périphérique.";
    case "NotReadableError": case "AbortError": return "Caméra indisponible ou occupée. Fermez l’application qui l’utilise.";
    default: return "Impossible de démarrer la caméra PC.";
  }
}

/** One capture owner for the dashboard. It lives as long as the PC source stays selected (see PcCameraLifecycle). */
export function startPcCamera(deviceId: string | null) {
  let cancelled = false;
  let stream: MediaStream | null = null;
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;

  function release() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
  }
  async function start() {
    publish(null, "Ouverture de la caméra PC…");
    if (!navigator.mediaDevices?.getUserMedia) {
      publish(null, "Caméra inaccessible. Ouvrez le dashboard en HTTPS ou sur localhost avec un navigateur compatible.");
      return;
    }
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId } } : true, audio: false,
      });
      if (cancelled) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = acquired;
      const ended = () => {
        if (cancelled || !stream) return;
        release();
        publish(null, "La caméra a été déconnectée. Sélectionnez une caméra ou rouvrez la source PC.");
      };
      acquired.getVideoTracks().forEach((track) => track.addEventListener("ended", ended, { once: true }));
      video.srcObject = acquired;
      await video.play();
      if (!cancelled && stream) publish(video, "");
    } catch (error) {
      if (cancelled) return;
      release();
      publish(null, cameraError(error instanceof Error ? error.name : ""));
    }
  }
  void start();
  return () => {
    cancelled = true;
    release();
    publish(null, "Caméra PC arrêtée.");
  };
}

type InferenceState = {
  image: ImageBitmap | null;
  status: "off" | "waiting" | "connected" | "unavailable";
  pairsCount: number | null;
  fps: number | null;
  /** Horodatage (Date.now) de la dernière vraie image annotée reçue ; null si aucune. */
  updatedAt: number | null;
};
let inference: InferenceState = { image: null, status: "off", pairsCount: null, fps: null, updatedAt: null };
const inferenceListeners = new Set<() => void>();
export const getPcInference = () => inference;
function subscribeInference(listener: () => void) {
  inferenceListeners.add(listener);
  return () => { inferenceListeners.delete(listener); };
}
export const usePcInference = () => useSyncExternalStore(subscribeInference, getPcInference);

function showResult(
  status: InferenceState["status"], image: ImageBitmap | null = null,
  pairsCount: number | null = null, fps: number | null = null,
) {
  if (inference.image === image && inference.status === status &&
      inference.pairsCount === pairsCount && inference.fps === fps) return;
  if (inference.image && inference.image !== image) inference.image.close();
  // updatedAt n'avance que pour une NOUVELLE image annotée (pas pour un 204 qui réutilise la dernière).
  const updatedAt = image ? (image !== inference.image ? Date.now() : inference.updatedAt) : null;
  inference = { image, status, pairsCount, fps, updatedAt };
  inferenceListeners.forEach(listener => listener());
}

export function startPcInference(video: HTMLVideoElement, onPairs: (count: number) => void) {
  const session = new PcInferenceSession();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let stopped = false;
  let timer: number;
  let request: AbortController | null = null;
  let failures = 0;
  let lastResultAt = 0;
  let smoothedFps: number | null = null;
  showResult("waiting");

  async function tick() {
    const start = performance.now();
    const controller = new AbortController();
    request = controller;
    const deadline = window.setTimeout(() => controller.abort(), 5000);
    try {
      if (!ctx || !video.videoWidth || video.readyState < 2) {
        showResult("waiting");
        return;
      }
      const scale = Math.min(1, 512 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.drawImage(video, 0, 0, width, height);
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .72));
      if (!jpeg || controller.signal.aborted) throw new Error("Capture interrompue");
      const result = await session.predict(jpeg, controller.signal);
      if (stopped) return;
      const doneAt = performance.now();
      if (lastResultAt) {
        const instant = 1000 / Math.max(1, doneAt - lastResultAt);
        smoothedFps = smoothedFps === null ? instant : smoothedFps * 0.7 + instant * 0.3;
      }
      lastResultAt = doneAt;
      const fps = smoothedFps === null ? null : Math.round(smoothedFps);
      if (result) {
        const bitmap = await createImageBitmap(result.image);
        if (stopped || controller.signal.aborted) { bitmap.close(); return; }
        showResult("connected", bitmap, result.points?.pairs.length ?? null, fps);
        if (result.points) onPairs(result.points.pairs.length);
      } else {
        // 204 : pas de nouveau résultat. On garde la dernière image annotée (aucun clignotement).
        showResult("connected", inference.image, inference.pairsCount, fps);
      }
      failures = 0;
    } catch {
      if (!stopped) {
        lastResultAt = 0;
        smoothedFps = null;
        showResult("unavailable");
        failures++;
      }
    } finally {
      window.clearTimeout(deadline);
      if (!stopped) {
        const delay = failures ? Math.min(10000, 1000 * failures) : Math.max(0, 200 - (performance.now() - start));
        timer = window.setTimeout(tick, delay);
      }
    }
  }
  void tick();
  return () => {
    stopped = true;
    request?.abort();
    window.clearTimeout(timer);
    showResult("off");
  };
}
