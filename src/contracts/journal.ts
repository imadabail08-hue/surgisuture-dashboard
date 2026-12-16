import { z } from "zod";
import { received, isoDate } from "./common";
// S9-13 clés de corrélation ; S9-14 confirmation d'arrêt ; S9-15 dernière réponse
export const journalEntry = z.object({
  at: isoDate,
  run_id: z.string(),                    // G03
  stitch_id: z.number().int().positive().optional(), // G04
  obs_key: z.string().optional(),        // S1-15
  auth_key: z.string().optional(),       // S9-13
  stop_confirmation: received(z.enum(["recue", "non_recue"])), // S9-14
  message: z.string(),
  source: z.enum(["demo", "live"]),
});
export const lastResponse = z.object({ at: received(isoDate), code: received(z.number().int()) }); // S9-15 (« Aucune connexion »)
export type JournalEntry = z.infer<typeof journalEntry>;
export type LastResponse = z.infer<typeof lastResponse>;
