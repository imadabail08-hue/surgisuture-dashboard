import type { StageMode, TwinCameraPreset, View } from "@/store";
import { CRADLE_NEEDLE_GRAB_WORLD, SUTURE_KEYFRAMES } from "./suture-timeline";

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface Hotspot3D {
  screen: Exclude<View, 0>;
  label: string;
  position: [number, number, number];
}

// Coordonnées Three.js (x = Blender X, y = Blender Z, z = -Blender Y) calibrées sur SURGISUTURE_V21_Closure_Demo.blend
export const CAMERA_PRESETS: Record<"overview" | "zone" | "wall" | "v12" | "v19", CameraPose> = {
  overview: { position: [3.9, 1.491, 2.849], target: [3.9, 1.402, -5.4], fov: 38 },
  zone: { position: [2.98, 1.07, -1.78], target: [2.66, 0.89, -2.02], fov: 34 },
  wall: { position: [3.44, 2.14, -3.35], target: [3.44, 2.14, -5.365], fov: 38 },
  v12: { position: [2.645, 1.04, -2.021], target: [2.645, 0.88, -2.022], fov: 23 },
  v19: { position: [3.514, 1.206, -1.934], target: [2.74, 0.94, -2.1], fov: 40 },
};

export function resolveActiveCameraPose(stageMode: StageMode, twinCamera: TwinCameraPreset): CameraPose {
  if (stageMode === "zone") return CAMERA_PRESETS.zone;
  if (stageMode === "wall") return CAMERA_PRESETS.wall;
  if (twinCamera === "Camera_Suture_Zoom") return CAMERA_PRESETS.zone;
  if (twinCamera === "V12 • Progression") return CAMERA_PRESETS.v12;
  if (twinCamera === "V19_Cam_Robot") return CAMERA_PRESETS.v19;
  return CAMERA_PRESETS.overview;
}

/** Calcule les poids Closure_01..09 [0..1] et la visibilité Thread_01..09 à partir de Suture_Progress [0..9]. */
export function computeClosureState(progress: number): {
  closures: number[];
  threadsVisible: boolean[];
} {
  const clamped = Math.max(0, Math.min(9, progress));
  const closures: number[] = [];
  const threadsVisible: boolean[] = [];
  for (let i = 0; i < 9; i++) {
    const w = Math.max(0, Math.min(1, clamped - i));
    closures.push(w);
    threadsVisible.push(clamped >= i + 0.2);
  }
  return { closures, threadsVisible };
}

/**
 * Calcule les poids Closure_01..09 [index 0 = Closure_01 .. index 8 = Closure_09] alignés
 * sur le sens réel du surjet Blender V3 (Closure_09 côté robot se ferme en 1er -> Closure_01 en 9e).
 */
export function computeClosureWeightsDescending(closureProg: number): number[] {
  const c = Math.max(0, Math.min(9, closureProg));
  const out: number[] = [];
  for (let ci = 1; ci <= 9; ci++) {
    out.push(Math.max(0, Math.min(1, c - (9 - ci))));
  }
  return out;
}

export interface SurgicalArmPose {
  jointsDeg: [number, number, number, number];
  gripper: number;
  held: boolean;
  stitchU: number;
  needlePosThree: [number, number, number];
  needleQuatBlender: [number, number, number, number];
  closureProg: number;
  frameFloat: number;
}

/**
 * Calcule la cinématique 4-DOF (J1, J2, J3, J6) + pose exacte de l'aiguille :
 * préhension sur berceau (`web_cradle.glb`), transfert, nœud initial puis surjet continu 9 points synchronisé sur Closure_09..01.
 */
export function computeSurgicalStitchPose(progress: number): SurgicalArmPose {
  const p = Math.max(0, Math.min(9, progress));
  const lastIdx = SUTURE_KEYFRAMES.length - 1;
  if (lastIdx <= 0) {
    return {
      jointsDeg: [0, 0, 0, 0],
      gripper: 0.2978,
      held: false,
      stitchU: 0,
      needlePosThree: [...CRADLE_NEEDLE_GRAB_WORLD],
      needleQuatBlender: [-0.48897, 0.51079, 0.48897, 0.51079],
      closureProg: 0,
      frameFloat: 0,
    };
  }

  const fIdx = (p / 9) * lastIdx;
  const i0 = Math.min(lastIdx, Math.max(0, Math.floor(fIdx)));
  const i1 = Math.min(lastIdx, i0 + 1);
  const t = i1 === i0 ? 0 : fIdx - i0;

  const k0 = SUTURE_KEYFRAMES[i0]!;
  const k1 = SUTURE_KEYFRAMES[i1]!;

  const jointsDeg = k0[1].map((v0, j) => {
    const v1 = k1[1][j] ?? v0;
    return Number((v0 + (v1 - v0) * t).toFixed(2));
  }) as [number, number, number, number];

  const gripper = Number((k0[2] + (k1[2] - k0[2]) * t).toFixed(3));
  // Discret : `held` bascule exactement à la frame-clé où le solveur l'a posé (SUTURE_TIMELINE_META.pickupFrame), sans interpolation ni seuil.
  const held = k0[3] >= 1;
  const stitchU = Number((k0[4] + (k1[4] - k0[4]) * t).toFixed(3));

  const np0 = k0[5];
  const np1 = k1[5];
  const needlePosThree: [number, number, number] = [
    np0[0] + (np1[0] - np0[0]) * t,
    np0[1] + (np1[1] - np0[1]) * t,
    np0[2] + (np1[2] - np0[2]) * t,
  ];

  // Nlerp shortest-path sur le quaternion Blender [x, y, z, w]
  const q0 = k0[6];
  const q1 = k1[6];
  const dot = q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3];
  const s1 = dot < 0 ? -1 : 1;
  const qx = q0[0] + (s1 * q1[0] - q0[0]) * t;
  const qy = q0[1] + (s1 * q1[1] - q0[1]) * t;
  const qz = q0[2] + (s1 * q1[2] - q0[2]) * t;
  const qw = q0[3] + (s1 * q1[3] - q0[3]) * t;
  const qLen = Math.hypot(qx, qy, qz, qw) || 1;
  const needleQuatBlender: [number, number, number, number] = [
    qx / qLen,
    qy / qLen,
    qz / qLen,
    qw / qLen,
  ];

  const closureProg = Number((k0[7] + (k1[7] - k0[7]) * t).toFixed(3));

  return {
    jointsDeg,
    gripper,
    held,
    stitchU,
    needlePosThree,
    needleQuatBlender,
    closureProg,
    frameFloat: fIdx,
  };
}

/** Applique la cinématique 4-DOF + mors + progression suture d'un instant `progress` [0..9] au store du jumeau 3D. */
export function applyStitchPoseToTwin(
  progress: number,
  actions: {
    setTwinJoint: (idx: number, deg: number) => void;
    setTwinGripper: (v: number) => void;
    setSutureProgress: (v: number) => void;
    syncTwinPose?: (jointsDeg: [number, number, number, number], gripper: number, sutureProgress: number) => void;
  },
): SurgicalArmPose {
  const pose = computeSurgicalStitchPose(progress);
  if (actions.syncTwinPose) {
    actions.syncTwinPose(pose.jointsDeg, pose.gripper, progress);
  } else {
    pose.jointsDeg.forEach((deg, idx) => actions.setTwinJoint(idx, deg));
    actions.setTwinGripper(pose.gripper);
    actions.setSutureProgress(progress);
  }
  return pose;
}

export const HOTSPOTS_3D: Hotspot3D[] = [
  { screen: 1, label: "Vision IA", position: [4.62, 2.22, -5.36] },
  { screen: 2, label: "Zone de suture", position: [2.95, 0.96, -2.02] },
  { screen: 3, label: "Bras robotique", position: [2.75, 1.24, -2.35] },
  { screen: 4, label: "Workflows", position: [0.85, 2.12, -4.1] },
  { screen: 5, label: "Accord opérateur", position: [5.25, 1.05, -2.1] },
  { screen: 6, label: "Paramètres", position: [6.05, 2.48, -4.8] },
  { screen: 7, label: "Incidents", position: [6.85, 0.72, -3.55] },
  { screen: 8, label: "Bilans & cours", position: [5.45, 0.42, -1.25] },
  { screen: 9, label: "Connexions", position: [1.15, 0.65, -2.0] },
];
