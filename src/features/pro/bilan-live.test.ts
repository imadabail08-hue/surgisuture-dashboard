import { describe, expect, it } from "vitest";
import { computeBilanKpis, type BilanInputs } from "./bilan-live";

const base: BilanInputs = {
  live: false,
  sutureProgress: 0,
  liveProgress: null,
  sessionNbPoints: 3,
  nbPoints: 3,
  pointCourant: 0,
  execStatus: null,
  executing: false,
  erreurCibleMm: null,
  erreurPassageMm: null,
  incidentsCount: 0,
  stopActive: false,
  demoIncident: false,
  demoStop: false,
};

describe("computeBilanKpis", () => {
  it("Démo au repos : 0 / 9 (0 %) et 0,00 N", () => {
    const k = computeBilanKpis(base);
    expect(k.pointsText).toBe("0 / 9 (0 %)");
    expect(k.tensionText).toBe("0,00 N");
    expect(k.errorText).toBe("0,00 mm");
    expect(k.statusText).toBe("En attente");
  });

  it("Démo en cours puis terminée : 9 / 9 (100 %)", () => {
    const mid = computeBilanKpis({ ...base, sutureProgress: 4.5 });
    expect(mid.done).toBe(4);
    expect(mid.statusText).toBe("Suture en cours · 50 %");

    const end = computeBilanKpis({ ...base, sutureProgress: 9 });
    expect(end.pointsText).toBe("9 / 9 (100 %)");
    expect(end.statusText).toBe("Run validé · M08");
    expect(end.alert).toBe(false);
  });

  it("LIVE : « À recevoir » sans mesure (G07), incident / stop → Incident M07", () => {
    const k = computeBilanKpis({ ...base, live: true });
    expect(k.errorText).toBe("À recevoir");
    expect(k.tensionText).toBe("À recevoir");
    expect(k.tensionN).toBeNull();

    const inc = computeBilanKpis({ ...base, live: true, incidentsCount: 1 });
    expect(inc.statusText).toBe("Incident M07");
    expect(inc.incidentCount).toBe(1);
    expect(inc.alert).toBe(true);

    const stop = computeBilanKpis({ ...base, live: true, stopActive: true });
    expect(stop.statusText).toBe("Incident M07");
    expect(stop.statusTone).toBe("danger");
  });
});
