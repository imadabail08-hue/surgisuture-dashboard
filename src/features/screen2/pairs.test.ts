import { describe, it, expect } from "vitest";
import { buildPairRows } from "./pairs";
import type { StitchPairs } from "@/contracts";

describe("Screen 2 — paires E/X (pairs.ts)", () => {
  it("produit 3 lignes E1/X1..E3/X3 à « À recevoir » quand aucune paire n'est reçue", () => {
    const data: StitchPairs = { nb_points: 3, pairs: [], px_to_mm: null };
    const rows = buildPairRows(data);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.label)).toEqual(["E1 / X1", "E2 / X2", "E3 / X3"]);
    expect(rows.every((r) => r.opticText === "À recevoir · px" && r.supportText === "À recevoir · m")).toBe(true);
  });

  it("sépare le repère optique (px) du repère support (m) quand une paire est fournie", () => {
    const data: StitchPairs = {
      nb_points: 2,
      px_to_mm: null,
      pairs: [
        {
          stitch_id: 1,
          E: { x: 100, y: 200 },
          X: { x: 160, y: 200 },
          frame: "support",
          target_support_m: { x: 2.65, y: 2.02, z: 0.89 },
          visible: true,
          calibrated: true,
          accessible: true,
          spacing_error_mm: 0.4,
          margin_to_edge_mm: 2.1,
          in_sutured_zone: false,
          admissible: true,
          reject_reason: null,
        },
      ],
    };
    const rows = buildPairRows(data);
    expect(rows[0]!.opticText).toContain("E(100, 200) → X(160, 200) px");
    expect(rows[0]!.supportText).toContain("(2.650, 2.020, 0.890) m");
    expect(rows[0]!.statusLabel).toBe("Admissible");
    expect(rows[1]!.statusLabel).toBe("À recevoir");
  });
});
