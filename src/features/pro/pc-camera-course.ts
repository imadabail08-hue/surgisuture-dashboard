import { LiveAdapter } from "@/adapters/live";
import { isLiveCourseChannel, isLiveStopActive, useStore } from "@/store";
import { buildVisionCourseComment } from "./interactive-course";
import type { getPcInference } from "./pc-camera-stream";

export type PcVisionTrigger = "drawerClosed" | "points";

/**
 * Commente la caméra PC + le modèle IA sur l'écran mural, sans jamais voler le zoom
 * pendant que le bras bouge, qu'une suture est en cours ou qu'une erreur est affichée.
 * Retourne `true` uniquement si un commentaire a été publié.
 */
export function observePcVision(
  trigger: PcVisionTrigger,
  animating: boolean,
  result: Pick<ReturnType<typeof getPcInference>, "status" | "pairsCount">,
  hasVideo: boolean,
): boolean {
  const s = useStore.getState();
  if (s.visionSourceMode !== "pc_usb" || !s.courseEnabled) return false;

  const live = s.adapter instanceof LiveAdapter;
  const robotBusy =
    animating ||
    s.localDemoActive ||
    (live && Boolean(s.snapshot.twin?.executing || isLiveStopActive(s.snapshot)));
  if (robotBusy) return false;

  if (s.demoStopRequested || s.activeCourseComment?.severity === "error") return false;
  if (trigger === "points" && s.stageMode === "zone") return false;
  if (trigger === "points" && result.status !== "connected") return false;
  if (trigger === "drawerClosed" && !hasVideo && result.status !== "connected") return false;

  const comment = buildVisionCourseComment({
    pairsCount: result.pairsCount ?? 0,
    modelName: "le modèle spark-20d1",
    stepMm: s.sessionStepMm,
    marginMm: s.sessionMarginMm,
  });
  if (result.status !== "connected") {
    // Caméra brute sans modèle IA connecté : ne jamais annoncer le modèle comme actif.
    comment.title = "Caméra PC active";
    comment.body = "Flux vidéo local affiché sur l’écran mural (en attente du modèle IA).";
  } else if (result.pairsCount === null) {
    comment.title = "Observation de l’écran IA";
    comment.body = "La caméra PC et le modèle IA sont affichés en direct sur l’écran mural.";
  }

  if (trigger === "drawerClosed" && s.courseAutoZoom) s.setStageMode("wall");
  s.setCourseComment({ ...comment, source: isLiveCourseChannel(s) ? "live" : "demo" });
  return true;
}
