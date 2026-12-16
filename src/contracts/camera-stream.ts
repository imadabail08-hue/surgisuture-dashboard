import { z } from "zod";
import { received, isoDate } from "./common";
// S6-01 (Simulation / USB-PC / RGB-D), S6-02 (Blender), S1-08 source de l'image
export const cameraSource = z.enum(["simulation", "usb_pc", "rgb", "rgbd", "blender"]);
// S6-03 état du flux (défaut « Non connecté »)
export const cameraStreamState = z.enum(["non_connecte", "connecte", "erreur"]);
export const cameraStream = z.object({
  source: cameraSource,                                 // S1-08
  state: cameraStreamState,                             // S6-03
  url: received(z.string().url()),                      // S9-16 (Blender 127.0.0.1) : en attente
  resolution: received(z.object({ w: z.number().int().positive(), h: z.number().int().positive() })), // S6-06 (Blender 640×360 à confirmer)
  fps: received(z.number().positive()),                 // S6-06 (Blender 5–10 img/s)
  image_ref: received(z.string()),                      // S1-11
  timestamp_image: received(isoDate),                   // S1-09
  age_image_s: received(z.number().nonnegative()),      // S1-10
  calibration_id: received(z.string()),                 // S1-12
  calibration_state: received(z.string()),              // S6-04 (« À valider »)
});
export type CameraStream = z.infer<typeof cameraStream>;
