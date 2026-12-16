import { describe, it, expect } from "vitest";
import { buildJointRows, formatExecutionStatus } from "./arm";
import { JOINT_NAMES } from "@/contracts";

describe("Screen 3 — supervision du bras (arm.ts)", () => {
  it("affiche « À recevoir » quand ROS 2 ne fournit pas encore joint_states", () => {
    const rows = buildJointRows(
      { names: [...JOINT_NAMES], position: [null, null, null, null, null, null], unit: null, stamp: null },
      [0, 15, -10, 0, 5, 0],
    );
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.rosText === "À recevoir")).toBe(true);
    expect(rows[1]!.simDeg).toBe(15);
    expect(rows[1]!.reductionBlender).toBe("4:1");
    expect(rows[1]!.reductionV20).toBe("1,7:1");
  });

  it("formate les valeurs ROS 2 quand présentes et les statuts d'exécution", () => {
    const rows = buildJointRows(
      { names: [...JOINT_NAMES], position: [12.5, 0, 0, 0, 0, 0], unit: "deg", stamp: "2026-12-09T12:00:00Z" },
      [0, 0, 0, 0, 0, 0],
    );
    expect(rows[0]!.rosText).toBe("12.50 deg");
    expect(formatExecutionStatus(null)).toBe("En attente");
    expect(formatExecutionStatus("termine")).toBe("Terminé");
  });
});
