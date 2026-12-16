import { z } from "zod";
import { received, isoDate } from "./common";
// S7-03 : les 8 types de Hajar + écart connu (le workflow 03 émet aussi echec et statut_inconnu)
export const incidentType = z.enum([
  "perception", "cible", "refus_operateur", "delai_depasse", "annulation", "collision", "arret_non_confirme", "erreur",
  "echec", "statut_inconnu",
]);
export const incidentSeverity = z.enum(["avertissement", "critique"]); // S7-04 (table type→gravité : S7-05 en attente)
export const incident = z.object({
  incident_id: z.string(),                       // S7-02
  type: incidentType,                            // S7-03
  gravite: received(incidentSeverity),           // S7-04
  motif: z.string(),                             // S7-06
  action_conseillee: received(z.string()),       // S7-07
  horodatage: isoDate,                           // S7-08
  statut_alerte: received(z.string()),           // S7-09 : valeurs non définies
  run_id: z.string(), stitch_id: z.number().int().positive().optional(), obs_key: z.string().optional(), // S7-10
});
export type Incident = z.infer<typeof incident>;
// S7-11..S7-14 : arrêt (illustré seulement en démo ; l'arrêt d'urgence réel reste côté ROS 2 / matériel, S7-16)
export const stopState = z.object({
  requested_at: received(isoDate),               // S7-11
  confirmed: received(z.boolean()),              // S7-12 (« NON REÇU »)
  next_point_blocked: z.boolean(),               // S7-13
  auto_resume_allowed: z.literal(false),         // S7-14 : interdite
});
export type StopState = z.infer<typeof stopState>;
