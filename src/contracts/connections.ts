import { z } from "zod";
// G01 mode ; G02 état par connexion (libellés d'état provisoires : « jamais connecté en démo »)
export const adapterId = z.enum(["camera", "ai", "ros2", "automation", "gateway"]);
export const adapterMode = z.enum(["demo", "live"]);
export const connectionState = z.enum(["hors_ligne_demo", "connecte", "erreur"]);
export const connectionStatus = z.object({
  id: adapterId,
  mode: adapterMode,
  state: connectionState,
  detail: z.string().optional(),   // ex. S9-04 « Hors ligne · mode démonstration » ; S9-10 « Liaisons à raccorder »
});
export const connectionsState = z.object({
  mode: adapterMode,               // G01 : Démo dès qu'une connexion manque
  connections: z.array(connectionStatus).length(5),
});
export type AdapterId = z.infer<typeof adapterId>;
export type ConnectionStatus = z.infer<typeof connectionStatus>;
export type ConnectionsState = z.infer<typeof connectionsState>;
/** G01 : l'état affiché ne ment jamais — Live seulement si les 5 connexions sont live ET connectées. */
export function deriveMode(conns: ConnectionStatus[]): "demo" | "live" {
  return conns.length === 5 && conns.every((c) => c.mode === "live" && c.state === "connecte") ? "live" : "demo";
}
