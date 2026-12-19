import { describe, it, expect } from "vitest";
import {
  computeClosureState,
  computeClosureWeightsDescending,
  computeSurgicalStitchPose,
  resolveActiveCameraPose,
  CAMERA_PRESETS,
  HOTSPOTS_3D,
} from "./scene-math";
import * as THREE from "three";
import { computeContinuousThreadPoints } from "./suture-realism";
import {
  BLENDER_NEEDLE_PARAMS,
  CRADLE_NEEDLE_GRAB_WORLD,
  SUTURE_KEYFRAMES,
  SUTURE_STITCH_SITES,
  SUTURE_TIMELINE_META,
  type SutureKeyframe,
} from "./suture-timeline";

/** Point de l'arc aiguille (angle `aDeg`) en coordonnées Blender [x, y, z], depuis une keyframe (nLocThree = [x, z, -y] ; quaternion Blender xyzw). */
function needlePointBlender(kf: SutureKeyframe, aDeg: number): [number, number, number] {
  const [nx, nz, nyNeg] = kf[5];
  const [qx, qy, qz, qw] = kf[6];
  const a = (aDeg * Math.PI) / 180;
  const R = BLENDER_NEEDLE_PARAMS.radiusM;
  const v = [0, R * Math.sin(a), -R * Math.cos(a)];
  const u = [qx, qy, qz];
  const cross = (p: number[], q: number[]): number[] => [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
  const uv = cross(u, v);
  const uuv = cross(u, uv);
  // v' = v + 2w (u x v) + 2 u x (u x v)
  return [
    nx + v[0]! + 2 * (qw * uv[0]! + uuv[0]!),
    -nyNeg + v[1]! + 2 * (qw * uv[1]! + uuv[1]!),
    nz + v[2]! + 2 * (qw * uv[2]! + uuv[2]!),
  ];
}

const kfIndex = (sIdx: number, k: number): number => SUTURE_TIMELINE_META.stitchStartFrame + sIdx * SUTURE_TIMELINE_META.stitchLen + k;

describe("Three.js Digital Twin math (scene-math.ts)", () => {
  it("calcule Closure_01..09 et visibilité Thread_01..09 selon Suture_Progress", () => {
    const start = computeClosureState(0);
    expect(start.closures.every((v) => v === 0)).toBe(true);
    expect(start.threadsVisible.every((v) => !v)).toBe(true);

    const mid = computeClosureState(4.5);
    expect(mid.closures.slice(0, 4)).toEqual([1, 1, 1, 1]);
    expect(mid.closures[4]).toBeCloseTo(0.5);
    expect(mid.closures.slice(5)).toEqual([0, 0, 0, 0]);
    expect(mid.threadsVisible.filter(Boolean)).toHaveLength(5);

    const end = computeClosureState(9);
    expect(end.closures.every((v) => v === 1)).toBe(true);
    expect(end.threadsVisible.every(Boolean)).toBe(true);
  });

  it("synchronise Closure_09..01 dans le sens du surjet Blender V3", () => {
    const firstDone = computeClosureWeightsDescending(1.0);
    expect(firstDone[8]).toBeCloseTo(1.0); // Closure_09 fermé en 1er (côté robot)
    expect(firstDone[0]).toBe(0); // Closure_01 encore ouvert

    const allDone = computeClosureWeightsDescending(9.0);
    expect(allDone.every((v) => v === 1)).toBe(true);
  });

  it("sélectionne la bonne caméra selon stageMode et twinCamera", () => {
    expect(resolveActiveCameraPose("overview", "Camera_Reference_16x9")).toEqual(CAMERA_PRESETS.overview);
    expect(resolveActiveCameraPose("zone", "Camera_Reference_16x9")).toEqual(CAMERA_PRESETS.zone);
    expect(resolveActiveCameraPose("wall", "Camera_Reference_16x9")).toEqual(CAMERA_PRESETS.wall);
    expect(resolveActiveCameraPose("overview", "V19_Cam_Robot")).toEqual(CAMERA_PRESETS.v19);
    expect(HOTSPOTS_3D).toHaveLength(9);
  });

  it("génère la cinématique 4-DOF URDF berceau -> aiguille -> surjet continu 9 points le long de 0..9", () => {
    const start = computeSurgicalStitchPose(0);
    // Phases A/B (frames 0..74) occupent les 75 premières frames de la timeline (≈ 0..1.3 sur l'axe 0..9).
    const approach = computeSurgicalStitchPose(0.5);
    const clamp = computeSurgicalStitchPose(0.8);
    const mid = computeSurgicalStitchPose(5.0);
    const end = computeSurgicalStitchPose(9);

    expect(start.jointsDeg).toEqual([0, 0, 0, 0]);
    expect(start.held).toBe(false);
    expect(start.stitchU).toBe(0);
    expect(start.closureProg).toBe(0);

    expect(approach.jointsDeg[0]).toBeGreaterThan(60);
    expect(approach.gripper).toBeGreaterThan(0.9);
    expect(approach.held).toBe(false);

    expect(clamp.held).toBe(true);
    expect(clamp.gripper).toBeLessThan(0.05);
    expect(clamp.stitchU).toBe(0);

    expect(mid.jointsDeg).toHaveLength(4);
    expect(mid.jointsDeg[0]).toBeLessThan(0);
    expect(mid.held).toBe(true);
    expect(mid.stitchU).toBeGreaterThan(4);
    expect(mid.closureProg).toBeGreaterThanOrEqual(4);
    expect(mid.gripper).toBeGreaterThanOrEqual(0);
    expect(mid.gripper).toBeLessThanOrEqual(1);

    const qNorm = Math.hypot(...end.needleQuatBlender);
    expect(qNorm).toBeCloseTo(1, 3);
    expect(end.held).toBe(true);
    expect(end.stitchU).toBe(9);
    expect(end.closureProg).toBe(9);
  });

  it("bascule held 0 -> 1 exactement à pickupFrame (pince fermée, aiguille encore sur le berceau) puis reste à 1", () => {
    const { pickupFrame, liftStartFrame } = SUTURE_TIMELINE_META;
    const n = SUTURE_KEYFRAMES.length;
    const progressAt = (frame: number) => (9 * frame) / (n - 1);

    for (let f = 0; f < n; f++) {
      expect(SUTURE_KEYFRAMES[f]![3]).toBe(f >= pickupFrame ? 1 : 0);
    }

    const before = SUTURE_KEYFRAMES[pickupFrame - 1]!;
    const at = SUTURE_KEYFRAMES[pickupFrame]!;
    expect(before[2]).toBeGreaterThan(0); // pince encore ouverte la frame d'avant
    expect(at[2]).toBe(0); // pince fermée (open === 0) exactement à pickupFrame
    // nLoc encore sur le berceau : zéro décalage entre l'aiguille tenue et celle du berceau
    for (let a = 0; a < 3; a++) expect(at[5][a]).toBeCloseTo(CRADLE_NEEDLE_GRAB_WORLD[a]!, 4);
    // la montée verticale démarre après la prise (pas de montée à vide)
    expect(SUTURE_KEYFRAMES[liftStartFrame]![5][1]).toBeGreaterThan(at[5][1]);

    // computeSurgicalStitchPose : bascule exactement sur la frame-clé, puis held reste vrai jusqu'à la fin
    expect(computeSurgicalStitchPose(progressAt(pickupFrame - 0.01)).held).toBe(false);
    expect(computeSurgicalStitchPose(progressAt(pickupFrame + 1e-6)).held).toBe(true); // 1e-6 : évite l'arrondi flottant de p/9*(n-1)
    expect(computeSurgicalStitchPose(progressAt(pickupFrame + 0.5)).held).toBe(true);
    for (let f = pickupFrame; f < n; f++) {
      expect(computeSurgicalStitchPose(progressAt(f + 0.001)).held).toBe(true);
    }
  });

  it("aligne SUTURE_TIMELINE_META sur SUTURE_KEYFRAMES avec une progression 0..9 strictement croissante", () => {
    const meta = SUTURE_TIMELINE_META;
    expect(meta.totalFrames).toBe(SUTURE_KEYFRAMES.length);
    expect(meta.stitchStartFrame + 9 * meta.stitchLen).toBe(meta.finStartFrame);
    expect(meta.finStartFrame).toBeLessThan(meta.totalFrames);
    expect(meta.extractStartK).toBeLessThan(meta.extractEndK);
    expect(meta.tensionStartK).toBe(meta.extractEndK + 1);
    expect(meta.tensionStartK).toBeLessThan(meta.tensionEndK);
    expect(meta.tensionEndK).toBeLessThan(meta.stitchLen);
    expect(meta.pickupFrame).toBeLessThan(meta.liftStartFrame);
    expect(meta.liftEndFrame).toBeLessThan(meta.stitchStartFrame);

    expect(SUTURE_KEYFRAMES[0]![0]).toBe(0);
    expect(SUTURE_KEYFRAMES[SUTURE_KEYFRAMES.length - 1]![0]).toBe(9);
    for (let i = 1; i < SUTURE_KEYFRAMES.length; i++) {
      expect(SUTURE_KEYFRAMES[i]![0]).toBeGreaterThan(SUTURE_KEYFRAMES[i - 1]![0]);
    }
  });

  it("extraction circulaire pure : centre de courbure immobile, chas sous M puis sorti par X (0 glissement sur la peau)", () => {
    const M = SUTURE_TIMELINE_META;
    expect(SUTURE_STITCH_SITES).toHaveLength(9);
    SUTURE_STITCH_SITES.forEach((st, sIdx) => {
      const ref = SUTURE_KEYFRAMES[kfIndex(sIdx, M.extractStartK)]![5];
      let minSwageZ = Infinity;
      for (let k = M.extractStartK; k <= M.extractEndK; k++) {
        const kf = SUTURE_KEYFRAMES[kfIndex(sIdx, k)]!;
        expect(kf[5]).toEqual(ref); // dy = dz = 0 STRICT : le centre de courbure ne bouge pas d'un dixième de millimètre
        expect(kf[2]).toBe(0); // mâchoires fermées
        minSwageZ = Math.min(minSwageZ, needlePointBlender(kf, 175)[2]);
      }
      expect(minSwageZ).toBeLessThan(st.zs); // le chas passe réellement SOUS la peau (sous M)
      const end = needlePointBlender(SUTURE_KEYFRAMES[kfIndex(sIdx, M.extractEndK)]!, 175);
      expect(end[2]).toBeGreaterThanOrEqual(st.X[1] + 0.0009); // sorti de X (>= 1 mm dans le solveur ; tolérance d'arrondi 5 décimales)
      expect(Math.abs(end[1] - -st.X[2])).toBeLessThanOrEqual(0.005); // et au droit du trou X (|Δy| <= 5 mm)
    });
  });

  it("transfert : quaternion continu (dot >= 0) et aiguille jamais au contact de la peau (sauf frame d'arrivée)", () => {
    const M = SUTURE_TIMELINE_META;
    for (let i = 1; i < SUTURE_KEYFRAMES.length; i++) {
      const a = SUTURE_KEYFRAMES[i - 1]![6];
      const b = SUTURE_KEYFRAMES[i]![6];
      const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
      expect(dot).toBeGreaterThanOrEqual(0);
    }
    SUTURE_STITCH_SITES.forEach((st, sIdx) => {
      const zsRef = Math.max(st.zs, SUTURE_STITCH_SITES[sIdx + 1]?.zs ?? st.zs);
      for (let k = M.tensionEndK + 1; k < M.stitchLen - 1; k++) {
        const kf = SUTURE_KEYFRAMES[kfIndex(sIdx, k)]!;
        for (let aDeg = 0; aDeg <= 175; aDeg += 5) {
          expect(needlePointBlender(kf, aDeg)[2]).toBeGreaterThanOrEqual(zsRef + 0.002);
        }
      }
    });
  });

  it("fil : aucune sortie prématurée en X tant que le chas est dans le tunnel E -> M -> X, sortie par X ensuite", () => {
    const M = SUTURE_TIMELINE_META;
    for (const sIdx of [0, 4, 8]) {
      const st = SUTURE_STITCH_SITES[sIdx]!;
      const xSurf = new THREE.Vector3(st.X[0], st.closedXy + 0.00015, st.X[2]);
      let sawTunnelFrame = false;
      for (let k = M.extractStartK; k <= M.extractEndK; k++) {
        const kf = SUTURE_KEYFRAMES[kfIndex(sIdx, k)]!;
        const p = needlePointBlender(kf, 175);
        const swage = new THREE.Vector3(p[0], p[2], -p[1]); // Blender -> Three [x, z, -y]
        const pts = computeContinuousThreadPoints(kfIndex(sIdx, k), swage);
        expect(pts[pts.length - 1]!.distanceTo(swage)).toBeLessThan(1e-9); // le fil finit toujours sur le chas
        const reachedX = pts.some((q) => q.distanceTo(xSurf) < 1e-6);
        if (p[2] < st.X[1] - 1e-6) {
          expect(reachedX).toBe(false); // chas encore sous X.z : le fil ne peut pas être ressorti par X
          sawTunnelFrame = true;
        }
      }
      expect(sawTunnelFrame).toBe(true);
      const pEnd = needlePointBlender(SUTURE_KEYFRAMES[kfIndex(sIdx, M.extractEndK)]!, 175);
      const swageEnd = new THREE.Vector3(pEnd[0], pEnd[2], -pEnd[1]);
      const ptsEnd = computeContinuousThreadPoints(kfIndex(sIdx, M.extractEndK), swageEnd);
      expect(ptsEnd.some((q) => q.distanceTo(xSurf) < 1e-9)).toBe(true); // fil ressorti par X une fois le chas dehors
    }
  });
});
