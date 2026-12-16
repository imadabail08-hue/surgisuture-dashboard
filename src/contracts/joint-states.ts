import { z } from "zod";
import { received } from "./common";
// S3-16 / T-01 : noms vérifiés dans Blender V21. Unité, limites, sens, source ROS 2 : à confirmer.
export const JOINT_NAMES = ["J1_Pivot", "J2_Pivot", "J3_Pivot", "J4_Pivot", "J5_Pivot", "J6_Pivot"] as const;
export const jointName = z.enum(JOINT_NAMES);
export const jointStates = z.object({
  names: z.array(jointName).length(6),
  position: z.array(received(z.number())).length(6), // unité à définir (S3-16)
  unit: received(z.enum(["rad", "deg"])),            // à confirmer
  stamp: received(z.string()),
});
export type JointStates = z.infer<typeof jointStates>;
