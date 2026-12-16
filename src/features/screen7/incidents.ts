import type { Incident, StopState } from "@/contracts";

export const DEMO_INCIDENT_TYPES = [
  "perception",
  "cible",
  "refus_operateur",
  "delai_depasse",
  "annulation",
  "collision",
  "arret_non_confirme",
  "erreur",
  "echec",
  "statut_inconnu",
] as const;

export const DEMO_INCIDENT_EXAMPLES: Incident[] = [
  {
    incident_id: "inc-demo-01",
    type: "arret_non_confirme",
    gravite: "critique",
    motif: "Confirmation d'arrêt absente (exemple de maquette)",
    action_conseillee: "Vérifier l'arrêt matériel côté ROS 2",
    horodatage: "2026-12-09T12:00:00Z",
    statut_alerte: null,
    run_id: "run-demo-01",
    stitch_id: 1,
  },
  {
    incident_id: "inc-demo-02",
    type: "perception",
    gravite: "avertissement",
    motif: "image_perimee (> 2 s) — exemple",
    action_conseillee: "Contrôler la source caméra",
    horodatage: "2026-12-09T12:00:00Z",
    statut_alerte: null,
    run_id: "run-demo-01",
    stitch_id: 1,
    obs_key: "obs-demo-01",
  },
];

/** S7-12..S7-14 : la reprise automatique est toujours interdite (false). */
export function describeStopState(stop: StopState, demoRequested: boolean): {
  requestedLabel: string;
  confirmedLabel: string;
  nextPointLabel: string;
  autoResumeLabel: string;
} {
  return {
    requestedLabel: stop.requested_at ? stop.requested_at : demoRequested ? "Demandé (démo locale)" : "À tracer",
    confirmedLabel: stop.confirmed === true ? "CONFIRMÉ" : "NON REÇU",
    nextPointLabel: stop.next_point_blocked ? "Bloqué" : "À vérifier",
    autoResumeLabel: stop.auto_resume_allowed ? "Autorisée" : "Interdite (confirmation requise)",
  };
}
