import { z } from "zod";
import { received, pxPoint } from "./common";
// S1-14 motifs de rejet perception (Hajar)
export const perceptionRejectReason = z.enum([
  "horodatage_absent", "image_perimee", "flux_perdu", "image_absente",
  "bord_A_manquant", "bord_B_manquant", "calibration_absente",
]);
// S1-17 : contrat volontairement permissif (Mustapha, en attente)
export const detection = z.object({
  id: z.string(),                        // P01…P08
  label: z.string().optional(),
  box: z.object({ x: z.number(), y: z.number(), w: z.number().optional(), h: z.number().optional() }).optional(),
  point: pxPoint.optional(),
  confidence: z.number().optional(),     // S1-16 : échelle (0–1 ou %) à définir
}).passthrough();
export const aiObservation = z.object({
  obs_key: z.string(),                                  // S1-15
  model: received(z.string()),                          // S1-05 (U-Net++ à confirmer)
  classes: received(z.array(z.object({ id: z.number().int(), name: z.string() }))), // S1-06 (0 Fond, 1 Bord interne, 2 Bord externe)
  mask: received(z.unknown()),                          // S1-03 : format à définir
  confidence: received(z.number()),                     // S1-16
  detections: received(z.array(detection)),             // S1-17
  inference_ms: received(z.number().nonnegative()),     // S1-18
  valid: received(z.boolean()),                         // S1-13
  reject_reasons: z.array(perceptionRejectReason),      // S1-14
}).passthrough();
export type AiObservation = z.infer<typeof aiObservation>;
export type Detection = z.infer<typeof detection>;
