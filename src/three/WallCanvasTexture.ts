import { getPcCamera, getPcInference } from "@/features/pro/pc-camera-stream";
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
  pcCamera?: boolean;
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
    const enteringPc = state.pcCamera && !this.lastState?.pcCamera;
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
    if (!state.pcCamera) this.redraw(state);
    else if (enteringPc) this.drawPcCamera();
  }

  drawPcCamera() {
    if (!this.lastState?.pcCamera) return;
    const { video, message } = getPcCamera();
    const { image, pairsCount, status, fps, updatedAt } = getPcInference();
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    const videoReady = Boolean(video && video.readyState >= 2 && video.videoWidth && video.videoHeight);
    const source: CanvasImageSource | null = image ?? (videoReady ? video : null);
    const modelLive = Boolean(image);
    // Annotation périmée (> 3 s, 204 successifs) : ne pas prétendre « MODÈLE LIVE ».
    const annotationAgeS = image && updatedAt !== null ? Math.max(0, (Date.now() - updatedAt) / 1000) : null;
    const annotationStale = annotationAgeS !== null && annotationAgeS > 3;
    const px = 96, py = 46, pw = 832, ph = 468;
    const plural = (n: number) => `${n} paire${n > 1 ? "s" : ""} E → X`;

    // Fond moniteur + cadre lumineux (même habillage que le mode démo)
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0B222E";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = source ? "rgba(20, 195, 142, 0.82)" : "rgba(78, 228, 223, 0.58)";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    // En-tête : titre réel à gauche
    ctx.fillStyle = source ? "#14C38E" : "#F59E0B";
    ctx.beginPath();
    ctx.arc(68, 25, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#E8FBF9";
    ctx.font = "bold 18px Lato, sans-serif";
    ctx.fillText(
      modelLive
        ? annotationStale
          ? `VISION IA · DERNIÈRE ANNOTATION (${Math.round(annotationAgeS ?? 0)}s)`
          : "VISION IA EN DIRECT · MODÈLE LIVE"
        : source
          ? "CAMÉRA PC EN DIRECT"
          : "CAMÉRA PC · EN ATTENTE",
      84, 31,
    );

    // Badge à droite : modèle et nombre de paires réellement détectées
    const badge = modelLive
      ? `SPARK-20D1 · ${pairsCount !== null ? plural(pairsCount) : "LIVE"}`
      : "Caméra USB · PC";
    ctx.font = "bold 14.5px Lato, sans-serif";
    const badgeW = Math.min(360, ctx.measureText(badge).width + 36);
    ctx.fillStyle = modelLive ? "#123A36" : "#103542";
    this.roundRect(W - 62 - badgeW, 10, badgeW, 28, 14);
    ctx.fill();
    ctx.fillStyle = modelLive ? "#6EE7B7" : "#4EE4DF";
    ctx.fillText(badge, W - 62 - badgeW + 18, 29, badgeW - 28);

    // Fenêtre vidéo 16:9 : image annotée (ou vidéo brute), cover centré
    ctx.fillStyle = "#040E14";
    this.roundRect(px, py, pw, ph, 14);
    ctx.fill();
    if (source) {
      const sw = image?.width ?? video!.videoWidth;
      const sh = image?.height ?? video!.videoHeight;
      const scale = Math.max(pw / sw, ph / sh);
      const dw = sw * scale, dh = sh * scale;
      ctx.save();
      this.roundRect(px, py, pw, ph, 14);
      ctx.clip();
      ctx.drawImage(source, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = "#e8fbf9";
      ctx.font = "18px sans-serif";
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillText(message || "Ouverture de la caméra PC…", W / 2, H / 2, pw - 48);
      ctx.restore();
    }
    ctx.strokeStyle = source ? "rgba(20, 195, 142, 0.84)" : "rgba(78, 228, 223, 0.72)";
    ctx.lineWidth = 3;
    this.roundRect(px, py, pw, ph, 14);
    ctx.stroke();

    // Barre inférieure : uniquement des valeurs mesurées
    const parts: string[] = [];
    if (status === "off") parts.push("CAMÉRA PC", "IA DÉSACTIVÉE");
    else {
      parts.push("spark-20d1");
      parts.push(status === "connected" ? "IA connectée" : status === "unavailable" ? "IA indisponible · caméra brute" : "IA en attente");
      if (pairsCount !== null) parts.push(plural(pairsCount));
    }
    if (videoReady) parts.push(`caméra ${video!.videoWidth}×${video!.videoHeight}`);
    if (status === "connected" && fps !== null) parts.push(`${fps} FPS`);
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = modelLive ? "#6EE7B7" : "#4EE4DF";
    ctx.font = "bold 16.5px Consolas, monospace";
    ctx.fillText(parts.join(" · "), W / 2, H - 14, W - 48);
    ctx.restore();

    this.texture.needsUpdate = true;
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

      if (!hasLiveImg) {
        // Repères Vision IA E1..E3 -> X1..X3 superposés proprement sur le flux macro 3D en Mode Démo
        ctx.save();
        ctx.fillStyle = "rgba(4, 18, 26, 0.78)";
        this.roundRect(px + 38, py + 34, 338, 28, 14);
        ctx.fill();
        ctx.fillStyle = "#14F1B2";
        ctx.beginPath();
        ctx.arc(px + 56, py + 48, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#E8FBF9";
        ctx.font = "bold 13.5px Lato, sans-serif";
        ctx.fillText("U-Net++ · 3 paires E → X · Berges détectées", px + 68, py + 53);

        // Axe d'incision détecté au centre du silicone
        ctx.strokeStyle = "rgba(20, 241, 178, 0.48)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.28, py + ph * 0.50);
        ctx.lineTo(px + pw * 0.72, py + ph * 0.50);
        ctx.stroke();

        const xs = [0.36, 0.50, 0.64];
        xs.forEach((rx, idx) => {
          const cx = px + pw * rx;
          const ey = py + ph * 0.42;
          const xy = py + ph * 0.58;
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = "rgba(78, 228, 223, 0.85)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx, ey);
          ctx.lineTo(cx, xy);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = "#14F1B2";
          ctx.beginPath();
          ctx.arc(cx, ey, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "bold 13px Consolas, monospace";
          ctx.fillText(`E${idx + 1}`, cx - 9, ey - 12);

          ctx.fillStyle = "#F59E0B";
          ctx.beginPath();
          ctx.arc(cx, xy, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillText(`X${idx + 1}`, cx - 9, xy + 22);
        });
        ctx.restore();
      }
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
