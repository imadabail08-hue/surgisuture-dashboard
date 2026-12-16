import { describe, it, expect } from "vitest";
import { describeStopState, DEMO_INCIDENT_TYPES } from "./incidents";
import { DEBRIEF_STEPS, DEMO_BILAN_ROWS } from "@/features/screen8/debrief";
import { useStore } from "@/store";

describe("Screen 7 & Screen 8 — incidents, arrêt et débrief", () => {
  it("contient les 10 types d'incident (8 Hajar + echec/statut_inconnu) et interdit toujours la reprise auto (S7-14)", () => {
    expect(DEMO_INCIDENT_TYPES).toHaveLength(10);
    const info = describeStopState(
      { requested_at: null, confirmed: null, next_point_blocked: true, auto_resume_allowed: false },
      true,
    );
    expect(info.requestedLabel).toContain("Demandé");
    expect(info.confirmedLabel).toBe("NON REÇU");
    expect(info.autoResumeLabel).toContain("Interdite");
  });

  it("Screen 8 contient les 5 étapes du parcours de débrief et le tableau par point", () => {
    expect(DEBRIEF_STEPS).toHaveLength(5);
    expect(DEMO_BILAN_ROWS).toHaveLength(3);
    useStore.getState().reset();
    useStore.getState().setCameraSource("blender");
    useStore.getState().setSessionSetting("sessionNbPoints", 5);
    expect(useStore.getState().cameraSource).toBe("blender");
    expect(useStore.getState().sessionNbPoints).toBe(5);
  });
});
