import { z } from "zod";
// Schéma de public/scene-config.json (scène Blender). Tout est optionnel.
export const sceneHotspot = z.object({
  id: z.string(), label: z.string(), x: z.number(), y: z.number(),
  blenderObject: z.string().optional(),
  screen: z.string().optional(), // "0".."9" ; absent = non cliquable
});
export const sceneConfig = z.object({
  referenceSize: z.object({ w: z.number().positive(), h: z.number().positive() }).optional(),
  roomImage: z.string().optional(),
  zoneImage: z.string().optional(),
  models: z
    .object({
      robot: z.string().optional(),
      salle: z.string().optional(),
      patient: z.string().optional(),
    })
    .optional(),
  camera: z.string().optional(),
  wallRect: z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive(), blenderObject: z.string().optional() }).optional(),
  hotspots: z.array(sceneHotspot).optional(),
}).passthrough();
export type SceneConfig = z.infer<typeof sceneConfig>;
export type SceneHotspot = z.infer<typeof sceneHotspot>;
export const DEFAULT_REF = { w: 1920, h: 1080 } as const;
