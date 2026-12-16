import { describe, it, expect } from "vitest";
import {
  computeClosureState,
  computeClosureWeightsDescending,
  computeSurgicalStitchPose,
  resolveActiveCameraPose,
  CAMERA_PRESETS,
  HOTSPOTS_3D,
} from "./scene-math";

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

  it("génère la cinématique 6-DOF V3 berceau -> aiguille -> surjet continu 9 points le long de 0..9", () => {
    const start = computeSurgicalStitchPose(0);
    const approach = computeSurgicalStitchPose(0.9);
    const clamp = computeSurgicalStitchPose(1.15);
    const mid = computeSurgicalStitchPose(5.0);
    const end = computeSurgicalStitchPose(9);

    expect(start.jointsDeg).toEqual([0, 0, 0, 0, 0, 0]);
    expect(start.held).toBe(false);
    expect(start.stitchU).toBe(0);
    expect(start.closureProg).toBe(0);

    expect(approach.jointsDeg[0]).toBeGreaterThan(60);
    expect(approach.gripper).toBeGreaterThan(0.9);
    expect(approach.held).toBe(false);

    expect(clamp.held).toBe(true);
    expect(clamp.gripper).toBeLessThan(0.05);
    expect(clamp.stitchU).toBe(0);

    expect(mid.jointsDeg).toHaveLength(6);
    expect(mid.jointsDeg[0]).toBeLessThan(-20);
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
});
