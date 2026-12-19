import { describe, it, expect } from "vitest";
import {
  cameraStream, aiObservation, stitchPairs, executionState, incident, stopState, journalEntry,
  connectionsState, jointStates, deriveMode, JOINT_NAMES,
} from "./index";
import { createMockSnapshot, MockAdapter } from "@/adapters";

describe("contrats zod ↔ instantané mock", () => {
  const s = createMockSnapshot();
  it("valide chaque contrat", () => {
    expect(cameraStream.safeParse(s.camera).success).toBe(true);
    expect(aiObservation.safeParse(s.observation).success).toBe(true);
    expect(stitchPairs.safeParse(s.pairs).success).toBe(true);
    expect(executionState.safeParse(s.execution).success).toBe(true);
    expect(stopState.safeParse(s.stop).success).toBe(true);
    expect(jointStates.safeParse(s.joints).success).toBe(true);
    expect(connectionsState.safeParse({ mode: "demo", connections: s.connections }).success).toBe(true);
  });
  it("rejette un type d'incident inconnu et accepte un incident valide", () => {
    const base = { incident_id: "i1", motif: "m", gravite: null, action_conseillee: null, statut_alerte: null, run_id: "run-demo-01", horodatage: "2026-01-01T00:00:00Z" };
    expect(incident.safeParse({ ...base, type: "collision" }).success).toBe(true);
    expect(incident.safeParse({ ...base, type: "inconnu" }).success).toBe(false);
  });
  it("journal : une entrée valide", () => {
    expect(journalEntry.safeParse({ at: "2026-01-01T00:00:00Z", run_id: "r", stop_confirmation: null, message: "x", source: "demo" }).success).toBe(true);
  });
  it("joint_states : 4 pivots canoniques J1, J2, J3, J6", () => {
    expect(JOINT_NAMES).toHaveLength(4);
    expect(JOINT_NAMES).toEqual(["J1_Pivot", "J2_Pivot", "J3_Pivot", "J6_Pivot"]);
    expect(jointStates.safeParse({ ...s.joints, names: ["J1_Pivot"] }).success).toBe(false);
  });
  it("reprise automatique interdite (S7-14)", () => {
    expect(stopState.safeParse({ ...s.stop, auto_resume_allowed: true }).success).toBe(false);
  });
  it("mode : Démo tant qu'une connexion manque (G01)", () => {
    expect(deriveMode(s.connections)).toBe("demo");
    const live = s.connections.map((c) => ({ ...c, mode: "live" as const, state: "connecte" as const }));
    expect(deriveMode(live)).toBe("live");
    expect(deriveMode([{ ...live[0]!, state: "erreur" }, ...live.slice(1)])).toBe("demo");
  });
  it("mock : aucune commande réelle", async () => {
    const r = await new MockAdapter().requestStop();
    expect(r.sent).toBe(false);
  });
});
