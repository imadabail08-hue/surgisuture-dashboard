import { JOINT_NAMES, type JointStates } from "@/contracts";

export interface JointDisplayRow {
  name: (typeof JOINT_NAMES)[number];
  rosText: string;
  simDeg: number;
  reductionBlender: string;
  reductionV20: string;
}

const REDUCTION_BLENDER = ["1:1 (direct)", "4:1 (20T/60T)", "7:1 (12T/72T)", "1:1 (roulis)"] as const;
const REDUCTION_V20 = ["1:1", "4:1", "7:1", "1:1"] as const;

/** Formate les 4 articulations actives J1, J2, J3, J6 sans inventer de mesure ROS 2 (J4 & J5 retirés). */
export function buildJointRows(joints: JointStates, simDegs: readonly number[]): JointDisplayRow[] {
  return JOINT_NAMES.map((name, i) => {
    const val = joints.position[i];
    const unit = joints.unit ? ` ${joints.unit}` : "";
    return {
      name,
      rosText: val === null || val === undefined ? "À recevoir" : `${val.toFixed(2)}${unit}`,
      simDeg: simDegs[i] ?? 0,
      reductionBlender: REDUCTION_BLENDER[i]!,
      reductionV20: REDUCTION_V20[i]!,
    };
  });
}

export function formatExecutionStatus(status: "termine" | "echec" | "annule" | null): string {
  if (status === null) return "En attente";
  if (status === "termine") return "Terminé";
  if (status === "echec") return "Échec";
  return "Annulé";
}
