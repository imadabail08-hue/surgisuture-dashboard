import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useStore } from "@/store";
import { observePcVision } from "./pc-camera-course";

const state = useStore.getState;
const connected = { status: "connected", pairsCount: 3 } as const;

beforeEach(() => {
  state().reset();
  state().setVisionSourceMode("pc_usb");
});
afterEach(() => state().reset());

describe("observePcVision", () => {
  it("à la fermeture du tiroir, zoome sur l’écran mural et affiche le cours", () => {
    expect(observePcVision("drawerClosed", false, connected, true)).toBe(true);
    expect(state().stageMode).toBe("wall");
    expect(state().activeCourseComment).toMatchObject({ kind: "vision_detect", zoomPreset: "wall", title: "Détection sur l’écran IA" });
    expect(state().activeCourseComment?.body).toContain("3 paires");

    state().dismissCourseComment();
    expect(observePcVision("drawerClosed", false, { status: "waiting", pairsCount: null }, true)).toBe(true);
    // Caméra brute sans modèle IA connecté : on ne doit jamais annoncer le modèle comme actif
    expect(state().activeCourseComment).toMatchObject({
      title: "Caméra PC active",
      body: "Flux vidéo local affiché sur l’écran mural (en attente du modèle IA).",
    });
    expect(state().activeCourseComment?.title).not.toBe("Observation de l’écran IA");
    expect(state().activeCourseComment?.body).not.toContain("le modèle IA sont affichés");
  });

  it("IA connectée : libellé 'Observation de l’écran IA' si le décompte est inconnu, 'Détection' sinon", () => {
    expect(observePcVision("drawerClosed", false, { status: "connected", pairsCount: null }, true)).toBe(true);
    expect(state().activeCourseComment).toMatchObject({
      title: "Observation de l’écran IA",
      body: "La caméra PC et le modèle IA sont affichés en direct sur l’écran mural.",
    });
    expect(state().activeCourseComment?.title).not.toBe("Caméra PC active");

    state().dismissCourseComment();
    expect(observePcVision("points", false, connected, true)).toBe(true);
    expect(state().activeCourseComment).toMatchObject({ kind: "vision_detect", title: "Détection sur l’écran IA" });
    expect(state().activeCourseComment?.body).toContain("3 paires");
  });

  it("caméra brute : muet sans vidéo ni IA, et jamais sur le déclencheur 'points' tant que l’IA n’est pas connectée", () => {
    const waiting = { status: "waiting", pairsCount: null } as const;
    expect(observePcVision("drawerClosed", false, waiting, false)).toBe(false);
    expect(observePcVision("points", false, waiting, true)).toBe(false);
    expect(state().activeCourseComment).toBeNull();
    expect(state().stageMode).toBe("overview");
  });

  it.each<[string, () => void, boolean]>([
    ["bras animé", () => {}, true],
    ["démo locale", () => state().setLocalDemoActive(true), false],
    ["vue sur le bras", () => state().setStageMode("zone"), false],
    ["arrêt demandé", () => state().setDemoStopRequested(true), false],
  ])("ne vole pas le zoom pendant la suture (%s)", (_label, arrange, animating) => {
    arrange();
    const before = state().stageMode;
    expect(observePcVision("points", animating, connected, true)).toBe(false);
    expect(state().stageMode).toBe(before);
    expect(state().activeCourseComment).toBeNull();
  });

  it("reste muet hors source PC ou quand le cours est désactivé", () => {
    state().toggleCourseEnabled();
    expect(observePcVision("drawerClosed", false, connected, true)).toBe(false);
    state().toggleCourseEnabled();
    state().setVisionSourceMode("url");
    expect(observePcVision("drawerClosed", false, connected, true)).toBe(false);
    expect(state().stageMode).toBe("overview");
  });
});

describe("inférence PC dans le store", () => {
  it("togglePcInference bascule sans toucher à la source vidéo", () => {
    expect(state().pcInferenceEnabled).toBe(true);
    state().togglePcInference();
    expect(state()).toMatchObject({ pcInferenceEnabled: false, visionSourceMode: "pc_usb" });
    state().togglePcInference();
    expect(state()).toMatchObject({ pcInferenceEnabled: true, visionSourceMode: "pc_usb" });
  });
});
