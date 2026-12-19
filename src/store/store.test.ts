import { describe, it, expect, beforeEach } from "vitest";
import { useStore, parseScreen, selectMode, nextWorkflowStep, WORKFLOW_STEPS } from "./index";
import { filterDetections } from "@/features/screen0/filter";
import { DEMO_DETECTIONS } from "@/adapters";
import { sceneConfig } from "@/contracts";

beforeEach(() => useStore.getState().reset());
describe("store", () => {
  it("valeurs initiales : vue 0, seuil « À définir », mode démo", () => {
    const s = useStore.getState();
    expect(s.view).toBe(0); expect(s.threshold).toBeNull(); expect(s.sensitivity).toBeNull(); expect(selectMode(s)).toBe("demo");
  });
  it("setView / toasts (max 4) / dismiss", () => {
    const s = useStore.getState(); s.setView(6); expect(useStore.getState().view).toBe(6);
    for (let i = 0; i < 6; i++) useStore.getState().pushToast(`t${i}`);
    const ts = useStore.getState().toasts; expect(ts).toHaveLength(4);
    useStore.getState().dismissToast(ts[0]!.id); expect(useStore.getState().toasts).toHaveLength(3);
  });
  it("parseScreen", () => {
    expect(parseScreen("3")).toBe(3); expect(parseScreen(undefined)).toBeNull(); expect(parseScreen("12")).toBeNull(); expect(parseScreen("x")).toBeNull();
  });
});
describe("filtrage des détections", () => {
  it("8 détections démo P01..P08 marquées simulation", () => {
    expect(DEMO_DETECTIONS.map((d) => d.id)).toEqual(["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08"]);
    expect(DEMO_DETECTIONS.every((d) => d.simulation)).toBe(true);
  });
  it("seuil null = pas de filtre ; seuil défini = filtre", () => {
    expect(filterDetections(DEMO_DETECTIONS, null)).toHaveLength(8);
    expect(filterDetections(DEMO_DETECTIONS, 0.8).map((d) => d.id)).toEqual(["P01", "P02", "P03", "P04"]);
    expect(filterDetections(DEMO_DETECTIONS, 1)).toHaveLength(0);
  });
  it("confiance absente masquée dès qu'un seuil existe", () => {
    expect(filterDetections([{ confidence: null }], 0)).toHaveLength(0);
  });
});
describe("scene-config", () => {
  it("accepte le fichier réel et un objet vide", async () => {
    const { readFileSync } = await import("node:fs");
    const j = JSON.parse(readFileSync("public/scene-config.json", "utf8"));
    const p = sceneConfig.safeParse(j); expect(p.success).toBe(true);
    if (p.success) expect(p.data.hotspots?.filter((h) => h.screen).length).toBe(9);
    expect(sceneConfig.safeParse({}).success).toBe(true);
  });
});

describe("workflow et seuil", () => {
  it("5 étapes ; Lancer la simulation les parcourt puis s'arrête", () => {
    expect(WORKFLOW_STEPS).toHaveLength(5);
    let s: number | null = null; const seen: (number | null)[] = [];
    for (let i = 0; i < 6; i++) { s = nextWorkflowStep(s); seen.push(s); }
    expect(seen).toEqual([0, 1, 2, 3, 4, null]);
  });
  it("seuil : « À définir » (null) même après « Définir (simulation) » tant que le curseur n'a pas bougé", () => {
    useStore.getState().setThresholdEditing(true);
    expect(useStore.getState().threshold).toBeNull();
    useStore.getState().setThreshold(0.7); expect(useStore.getState().threshold).toBe(0.7);
  });
});

describe("barre du bas (stageMode)", () => {
  it("setView revient à la vue générale ; zone / écran IA se règlent après", () => {
    const st = useStore.getState(); st.setView(0); st.setStageMode("zone");
    expect(useStore.getState().stageMode).toBe("zone");
    useStore.getState().setView(1); expect(useStore.getState().stageMode).toBe("overview");
  });
});

describe("tiroirs Pro (rails 4+4 & caméra murale)", () => {
  it("fermé par défaut, toggleDrawer bascule l'état et Escape/closeDrawer ferme", () => {
    expect(useStore.getState().activeDrawer).toBeNull();
    useStore.getState().toggleDrawer("params");
    expect(useStore.getState().activeDrawer).toBe("params");
    useStore.getState().toggleDrawer("params");
    expect(useStore.getState().activeDrawer).toBeNull();
    useStore.getState().openDrawer("wallcam");
    expect(useStore.getState().activeDrawer).toBe("wallcam");
    useStore.getState().closeDrawer();
    expect(useStore.getState().activeDrawer).toBeNull();
  });

  it("gère l'URL directe de la caméra USB Vision IA (sans scan QR)", () => {
    useStore.getState().setUsbVisionUrl("http://100.107.26.55:8080/video");
    expect(useStore.getState().usbVisionUrl).toBe("http://100.107.26.55:8080/video");
  });

  it("paramètres Workflows F-Automation (onglet, passerelle, timeouts, M07/M08)", () => {
    const st = useStore.getState();
    expect(st.workflowsTab).toBe("params");
    expect(st.wfGatewayMode).toBe("test_webhook");
    expect(st.wfAgeMode).toBe("service_2s");
    expect(st.wfM07StopPolicy).toBe("arret_liste");
    expect(st.wfHttpTimeoutMs).toBe(10000);
    expect(st.wfExecTimeoutMs).toBe(60000);
    st.setWorkflowsTab("nodes");
    st.setWorkflowSetting("wfGatewayMode", "fastapi_live");
    st.setWorkflowSetting("wfAgeMode", "test_illimite");
    st.setWorkflowSetting("wfM07AlertChannel", "slack");
    st.setWorkflowSetting("wfM08UseLlm", true);
    const next = useStore.getState();
    expect(next.workflowsTab).toBe("nodes");
    expect(next.wfGatewayMode).toBe("fastapi_live");
    expect(next.wfAgeMode).toBe("test_illimite");
    expect(next.wfM07AlertChannel).toBe("slack");
    expect(next.wfM08UseLlm).toBe(true);
  });
});

describe("sources de vision", () => {
  it("bascule entre Jetson et PC en conservant le lien modèle", () => {
    const s = useStore.getState();
    expect(s.visionSourceMode).toBe("url");
    s.setVisionSourceMode("pc_usb");
    expect(useStore.getState()).toMatchObject({ visionSourceMode: "pc_usb", usbVisionUrl: s.usbVisionUrl });
    s.setVisionSourceMode("url");
    expect(useStore.getState().visionSourceMode).toBe("url");
  });
  it("appliquer un lien réactive la source URL", () => {
    const s = useStore.getState();
    s.setVisionSourceMode("pc_usb");
    s.setUsbVisionUrl(" https://example.test/video ");
    expect(useStore.getState()).toMatchObject({ visionSourceMode: "url", usbVisionUrl: "https://example.test/video" });
  });
  it("sélectionne la caméra USB", () => {
    const s = useStore.getState();
    expect(s.pcCameraDeviceId).toBeNull();
    s.setPcCameraDeviceId("usb-externe");
    expect(useStore.getState()).toMatchObject({ pcCameraDeviceId: "usb-externe" });
    s.setPcCameraDeviceId(null);
    expect(useStore.getState().pcCameraDeviceId).toBeNull();
  });
});
