import * as THREE from "three";
import type { WallDetection } from "@/adapters";

export interface WallCanvasState {
  detections: WallDetection[];
  totalCount: number;
  threshold: number | null;
  annotations: boolean;
  simulation: boolean;
  modelName: string | null;
  sutureProgress: number;
  liveRgbUrl?: string | null;
  liveFps?: number | null;
  transparentCutout?: boolean;
  visionLiveHtml?: boolean;
}

/**
 * Génère et met à jour une texture Canvas 1024×554 (ratio exact 2,18 × 1,18 m)
 * projetée en temps réel sur l'écran mural 3D de la scène Blender.
 */
export class WallMonitorTexture {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private lastRgbUrl: string | null = null;
  private liveImg: HTMLImageElement | null = null;
  private lastState: WallCanvasState | null = null;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1024;
    this.canvas.height = 554;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  update(state: WallCanvasState) {
    this.lastState = state;
    const url = state.liveRgbUrl ?? null;
    if (url !== this.lastRgbUrl) {
      this.lastRgbUrl = url;
      if (!url) {
        this.liveImg = null;
      } else {
        const img = new Image();
        img.onload = () => {
          if (this.lastRgbUrl === url) {
            this.liveImg = img;
            if (this.lastState) this.redraw(this.lastState);
          }
        };
        img.src = url;
      }
    }
    this.redraw(state);
  }

  private redraw(state: WallCanvasState) {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    const hasLiveImg = Boolean(this.liveImg && state.liveRgbUrl);

    // Fond moniteur sombre (#0B222E) + cadre lumineux teal
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0B222E";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = hasLiveImg ? "rgba(20, 195, 142, 0.82)" : "rgba(78, 228, 223, 0.58)";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    // En-tête minimaliste clair (dégagé des entretoises aux coins)
    const isVisionHtml = Boolean(!hasLiveImg && state.visionLiveHtml);
    ctx.fillStyle = "#14C38E";
    ctx.beginPath();
    ctx.arc(68, 25, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#E8FBF9";
    ctx.font = "bold 18px Lato, sans-serif";
    ctx.fillText(
      hasLiveImg
        ? "DIRECT ISAAC SIM DGX · CAMÉRA RGB ROBOT"
        : isVisionHtml
          ? "VISION IA EN DIRECT · SURGISUTURE LIVE"
          : "CAMÉRA 3D SUTURE EN DIRECT · /suture/analyze_frame",
      84,
      31,
    );

    if (hasLiveImg) {
      ctx.fillStyle = "#123A36";
      this.roundRect(W - 260, 10, 198, 28, 14);
      ctx.fill();
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 14.5px Lato, sans-serif";
      const fpsStr = state.liveFps ? `${state.liveFps.toFixed(0)} FPS` : "LIVE";
      ctx.fillText(`NVIDIA GB10 · ${fpsStr}`, W - 242, 29);
    } else if (isVisionHtml) {
      ctx.fillStyle = "#123A36";
      this.roundRect(W - 246, 10, 184, 28, 14);
      ctx.fill();
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 14.5px Lato, sans-serif";
      ctx.fillText("SPARK DGX · LIVE", W - 224, 29);
    } else {
      ctx.fillStyle = "#103542";
      this.roundRect(W - 262, 10, 200, 28, 14);
      ctx.fill();
      ctx.fillStyle = "#4EE4DF";
      ctx.font = "bold 14.5px Lato, sans-serif";
      ctx.fillText("Caméra Macro 3D · 16:9", W - 244, 29);
    }

    // Fenêtre vidéo 16:9 agrandie & centrée (96, 46, 832 × 468)
    const px = 96;
    const py = 46;
    const pw = 832;
    const ph = 468;
    if (hasLiveImg && this.liveImg) {
      ctx.save();
      this.roundRect(px, py, pw, ph, 14);
      ctx.clip();
      ctx.drawImage(this.liveImg, px, py, pw, ph);
      ctx.restore();
    } else if (state.transparentCutout && !isVisionHtml) {
      ctx.save();
      this.roundRect(px, py, pw, ph, 14);
      ctx.clip();
      ctx.clearRect(px, py, pw, ph);
      ctx.restore();
    } else {
      ctx.fillStyle = "#040E14";
      this.roundRect(px, py, pw, ph, 14);
      ctx.fill();
    }

    // Cadre lumineux autour du flux vidéo 16:9
    ctx.strokeStyle = hasLiveImg || isVisionHtml ? "rgba(20, 195, 142, 0.84)" : "rgba(78, 228, 223, 0.72)";
    ctx.lineWidth = 3;
    this.roundRect(px, py, pw, ph, 14);
    ctx.stroke();

    if (state.annotations && !isVisionHtml) {
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = "rgba(78, 228, 223, 0.55)";
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 26, py + 24, pw - 52, ph - 48);
      ctx.restore();
    }

    // Barre inférieure compacte sur une ligne (hors entretoises)
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = isVisionHtml ? "#6EE7B7" : "#4EE4DF";
    ctx.font = "bold 16.5px Consolas, monospace";
    const thrText = state.threshold === null ? "seuil : défaut" : `seuil : ${state.threshold.toFixed(2)}`;
    ctx.fillText(
      isVisionHtml
        ? `FLUX VISION IA EN DIRECT · Progression ${state.sutureProgress.toFixed(1)}/9 · Cliquer pour agrandir`
        : `LIVE CAMÉRA RGB ROBOT · ${state.modelName ?? "U-Net++"} · ${thrText} · Suture ${state.sutureProgress.toFixed(1)}/9`,
      W / 2,
      H - 14,
    );
    ctx.restore();

    this.texture.needsUpdate = true;
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  dispose() {
    this.texture.dispose();
  }
}
