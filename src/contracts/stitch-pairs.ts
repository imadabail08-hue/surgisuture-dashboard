import { z } from "zod";
import { received, pxPoint } from "./common";
// S2-12 motifs de rejet de cible
export const targetRejectReason = z.enum([
  "paire_absente", "cible_non_visible", "non_calibree", "inaccessible",
  "espacement_invalide", "marge_insuffisante", "zone_deja_suturee",
]);
export const referenceFrame = z.enum(["support", "optique"]); // S2-04 (« Repère à valider »)
export const stitchPair = z.object({
  stitch_id: z.number().int().positive(),                // G04
  E: pxPoint,                                            // S2-02 (px)
  X: pxPoint,                                            // S2-02 (px)
  frame: received(referenceFrame),                       // S2-04
  target_support_m: received(z.object({ x: z.number(), y: z.number(), z: z.number().optional() })), // S2-03 (m)
  visible: received(z.boolean()),                        // S2-06
  calibrated: received(z.boolean()),                     // S2-07
  accessible: received(z.boolean()),                     // S2-08
  spacing_error_mm: received(z.number()),                // S2-09
  margin_to_edge_mm: received(z.number()),               // S2-10
  in_sutured_zone: received(z.boolean()),                // S2-11
  admissible: received(z.boolean()),                     // S2-13
  reject_reason: received(targetRejectReason),           // S2-13 / S2-12
});
export const stitchPairs = z.object({
  nb_points: z.number().int().positive(),                // S2-05 (défaut 3)
  pairs: z.array(stitchPair),
  px_to_mm: received(z.unknown()),                       // S2-15 : en attente
});
export type StitchPair = z.infer<typeof stitchPair>;
export type StitchPairs = z.infer<typeof stitchPairs>;
