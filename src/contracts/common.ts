import { z } from "zod";
/** Règle G07 : aucune valeur inventée. Une donnée absente vaut null ; l'interface affiche « À recevoir » / « Mesure non reçue ». */
export const received = <T extends z.ZodTypeAny>(s: T) => s.nullable();
export const ABSENT_LABELS = { absent: "À recevoir", measure: "Mesure non reçue", provisional: "provisoire / à valider" } as const;
export const isoDate = z.string().datetime({ offset: true }); // S1-09 : format exact à valider
export const pxPoint = z.object({ x: z.number(), y: z.number() });
export type PxPoint = z.infer<typeof pxPoint>;
