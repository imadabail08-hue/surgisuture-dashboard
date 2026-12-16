import { z } from "zod";
import { received } from "./common";
export const pointStatus = z.enum(["a_faire", "cible_validee", "termine", "reobserve"]); // S3-02
export const executionStatus = z.enum(["termine", "echec", "annule"]);                   // S3-05
export const sequenceStep = z.string();  // S3-03 : libellés non figés (défaut « En attente · démo »)
export const executionState = z.object({
  run_id: z.string(),                                    // G03
  stitch_id: z.number().int().positive(),                // G04
  point_courant: z.number().int().positive(),            // S3-01
  nb_points: z.number().int().positive(),                // S3-01 / S2-05
  point_status: pointStatus,                             // S3-02
  step: sequenceStep,                                    // S3-03
  authorization: received(z.string()),                   // S3-04 (« À journaliser »)
  status: received(executionStatus),                     // S3-05
  erreur_cible_mm: received(z.number()),                 // S3-06
  erreur_passage_mm: received(z.number()),               // S3-07
  duree_s: received(z.number()),                         // S3-08
  ouverture_avant_mm: received(z.number()),              // S3-09
  ouverture_apres_mm: received(z.number()),              // S3-10
  timeout_ms: z.number().int().positive(),               // S3-12 (60000)
  arm_state_label: received(z.string()),                 // S3-15
});
export type ExecutionState = z.infer<typeof executionState>;
