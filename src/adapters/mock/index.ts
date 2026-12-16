import type { SurgiAdapter, SurgiSnapshot, WallDetection } from "../types";
import { JOINT_NAMES, type AdapterId, type ConnectionStatus } from "@/contracts";

const ADAPTERS: AdapterId[] = ["camera", "ai", "ros2", "automation", "gateway"];
const DETAIL: Partial<Record<AdapterId, string>> = {
  gateway: "Hors ligne · mode démonstration", // S9-04
  automation: "Liaisons à raccorder",          // S9-10
};
const NOW = "1970-01-01T00:00:00Z"; // jamais exposé : les horodatages absents restent null

/** Instantané de démo : valeurs par défaut de la fiche ; tout le reste = null (« À recevoir »). */
export function createMockSnapshot(): SurgiSnapshot {
  void NOW;
  return {
    connections: ADAPTERS.map((id): ConnectionStatus => ({ id, mode: "demo", state: "hors_ligne_demo", detail: DETAIL[id] })),
    camera: {
      source: "simulation", state: "non_connecte", url: null, resolution: null, fps: null,
      image_ref: null, timestamp_image: null, age_image_s: null, calibration_id: null, calibration_state: "À valider",
    },
    observation: {
      obs_key: "obs-demo-01", model: "U-Net++", classes: [{ id: 0, name: "Fond" }, { id: 1, name: "Bord interne" }, { id: 2, name: "Bord externe" }], mask: null, confidence: null,
      detections: null, inference_ms: null, valid: null, reject_reasons: [],
    },
    pairs: { nb_points: 3, pairs: [], px_to_mm: null },
    execution: {
      run_id: "run-demo-01", stitch_id: 1, point_courant: 1, nb_points: 3, point_status: "a_faire",
      step: "En attente · démo", authorization: "À journaliser", status: null,
      erreur_cible_mm: null, erreur_passage_mm: null, duree_s: null, ouverture_avant_mm: null, ouverture_apres_mm: null,
      timeout_ms: 60000, arm_state_label: null,
    },
    incidents: [],
    stop: { requested_at: null, confirmed: null, next_point_blocked: true, auto_resume_allowed: false },
    journal: [],
    lastResponse: { at: null, code: null },
    joints: { names: [...JOINT_NAMES], position: [null, null, null, null, null, null], unit: null, stamp: null },
  };
}

/** Détections de DÉMONSTRATION P01..P08 (valeurs de simulation, jamais présentées comme mesures). */
export const DEMO_DETECTIONS: WallDetection[] = [
  [0.50, 0.14, 0.95], [0.50, 0.30, 0.91], [0.42, 0.42, 0.88], [0.58, 0.42, 0.84],
  [0.50, 0.55, 0.79], [0.38, 0.62, 0.72], [0.62, 0.62, 0.66], [0.50, 0.85, 0.58],
].map(([x, y, c], i) => ({ id: `P0${i + 1}`, label: "Simulation", point: { x: x!, y: y! }, space: "wall_norm" as const, confidence: c!, simulation: true }));

export class MockAdapter implements SurgiAdapter {
  readonly kind = "mock" as const;
  private snap = createMockSnapshot();
  private listeners = new Set<(s: SurgiSnapshot) => void>();
  getSnapshot() { return this.snap; }
  subscribe(l: (s: SurgiSnapshot) => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  getConnection(id: AdapterId) { return this.snap.connections.find((c) => c.id === id)!; }
  getVisionImages() { return { rgb: null, edges: null, mask: null }; } // aucune image inventée
  getWallDetections() { return DEMO_DETECTIONS; }
  async requestStop() { return { sent: false as const, reason: "Mode démonstration : aucune commande réelle." }; }
  dispose() { this.listeners.clear(); }
}
