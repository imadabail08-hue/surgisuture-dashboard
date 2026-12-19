import type { WebGLRenderer, WebGLRenderTarget } from "three";
import { LiveAdapter } from "@/adapters/live";
import { useStore } from "@/store";
import { getPcInference } from "./pc-camera-stream";

function canvas(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  return el;
}

function connected(adapter: LiveAdapter) {
  const state = useStore.getState();
  return state.adapter === adapter && state.gatewayStatus === "connected";
}

async function postImage(adapter: LiveAdapter, image: HTMLCanvasElement, key: string,
                         labels: Record<string,string>, signal: AbortSignal) {
  const blob = await new Promise<Blob | null>(resolve => image.toBlob(resolve, "image/jpeg", 0.72));
  if (!blob || signal.aborted) return;
  const reader = new FileReader();
  const data = await new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  if (!connected(adapter) || signal.aborted) return;
  await fetch(adapter.baseUrl + "/api/ingest/isaac-screens", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ [key]: data, ...labels }), signal,
  });
}

export function relayWall(adapter: LiveAdapter, video: HTMLVideoElement) {
  const output = canvas(640, 360);
  const ctx = output.getContext("2d");
  const controller = new AbortController();
  let busy = false;
  const timer = window.setInterval(async () => {
    if (!ctx || busy || !connected(adapter)) return;
    const inference = getPcInference();
    const annotated = inference.status === "connected" && inference.updatedAt !== null &&
      Date.now() - inference.updatedAt < 10000 ? inference.image : null;
    if (!annotated && video.readyState < 2) return;
    busy = true;
    try {
      const source = annotated ?? video;
      const w = annotated?.width ?? video.videoWidth;
      const h = annotated?.height ?? video.videoHeight;
      const scale = Math.max(output.width / w, output.height / h);
      ctx.drawImage(source, (640-w*scale)/2, (360-h*scale)/2, w*scale, h*scale);
      const pairs = inference.pairsCount === null ? "" : " · " + inference.pairsCount + " paires E -> X";
      const waiting = "CAMÉRA PC EN DIRECT · EN ATTENTE MODÈLE IA";
      await postImage(adapter, output, "wall_data_url", {
        wall_title: annotated ? "VISION IA EN DIRECT · MODÈLE LIVE" : waiting,
        wall_badge: annotated ? "SPARK-20D1" + pairs : "USB",
        wall_footer: annotated ? "spark-20d1 · IA connectée" + pairs : waiting,
      }, AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]));
    } catch { /* Display relay is best effort. */ }
    finally { busy = false; }
  }, 500);
  return () => { window.clearInterval(timer); controller.abort(); };
}

export function tableRelay(adapter: LiveAdapter, rt: WebGLRenderTarget) {
  const { width, height } = rt;
  const pixels = new Uint8Array(width * height * 4);
  const source = canvas(width, height);
  const ctx = source.getContext("2d")!;
  const frame = ctx.createImageData(width, height);
  const output = canvas(480, 270);
  const target = output.getContext("2d")!;
  const controller = new AbortController();
  const srgb = Uint8Array.from({length: 256}, (_, i) => {
    const v = i / 255;
    return Math.round(255 * (v <= 0.0031308 ? 12.92*v : 1.055*v**(1/2.4)-0.055));
  });
  let lastTime = -Infinity, lastPose = "", busy = false;
  return {
    stop: () => controller.abort(),
    async capture(gl: WebGLRenderer, now: number) {
      if (controller.signal.aborted || busy || now-lastTime < 500 || !connected(adapter)) return;
      const { twinJoints, twinGripper, sutureProgress } = useStore.getState();
      const pose = [sutureProgress, twinGripper, ...twinJoints].join(",");
      if (pose === lastPose && now-lastTime < 2000) return;
      busy = true;
      lastTime = now;
      lastPose = pose;
      try {
        await gl.readRenderTargetPixelsAsync(rt, 0, 0, width, height, pixels);
        if (controller.signal.aborted) return;
        for (let y = 0; y < height; y++) {
          let src = (height-1-y)*width*4;
          let dst = y*width*4;
          for (let x = 0; x < width; x++, src+=4, dst+=4) {
            frame.data[dst] = srgb[pixels[src]!]!;
            frame.data[dst+1] = srgb[pixels[src+1]!]!;
            frame.data[dst+2] = srgb[pixels[src+2]!]!;
            frame.data[dst+3] = 255;
          }
        }
        ctx.putImageData(frame, 0, 0);
        target.drawImage(source, 0, 0, 480, 270);
        await postImage(adapter, output, "table_data_url", {},
          AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]));
      } catch { /* A dropped frame is retried on the next eligible tick. */ }
      finally { busy = false; }
    },
  };
}
