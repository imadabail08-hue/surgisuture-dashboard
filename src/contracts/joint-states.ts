import { z } from "zod";
import { received } from "./common";
// Robot 4-DOF canonique aligné sur surgisuture_arm_4dof.urdf (J1, J2, J3, J6 — J4 & J5 retirés).
export const JOINT_NAMES = ["J1_Pivot", "J2_Pivot", "J3_Pivot", "J6_Pivot"] as const;
export const jointName = z.enum(JOINT_NAMES);
export const jointStates = z.object({
  names: z.array(jointName).length(4),
  position: z.array(received(z.number())).length(4),
  unit: received(z.enum(["rad", "deg"])),
  stamp: received(z.string()),
});
export type JointStates = z.infer<typeof jointStates>;
