import { JOINT_NAMES, type JointStates } from "@/contracts";

export interface JointDisplayRow {
  name: (typeof JOINT_NAMES)[number];
  rosText: string;
  simDeg: number;
  reductionBlender: string;
  reductionV20: string;
}

const REDUCTION_BLENDER = ["direct (à conf.)", "4:1", "7:1", "direct (à conf.)", "4:1", "direct (à conf.)"] as const;
const REDUCTION_V20 = ["direct", "1,7:1", "1:1", "direct", "2:1", "direct"] as const;

/** Formate les 6 articulations J1..J6 sans inventer de mesure ROS 2 (S3-16, S3-18, T-01). */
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
