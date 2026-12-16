import type { StitchPair, StitchPairs } from "@/contracts";

export interface PairRow {
  stitchId: number;
  label: string;
  opticText: string;
  supportText: string;
  statusLabel: string;
  admissible: boolean | null;
  rejectReason: string | null;
}

/** Formate les paires E_i / X_i sans inventer de coordonnées (S2-02..S2-05, S2-13). */
export function buildPairRows(data: StitchPairs): PairRow[] {
  const byId = new Map<number, StitchPair>();
  for (const p of data.pairs) byId.set(p.stitch_id, p);

  const rows: PairRow[] = [];
  for (let i = 1; i <= data.nb_points; i++) {
    const p = byId.get(i);
    if (!p) {
      rows.push({
        stitchId: i,
        label: `E${i} / X${i}`,
        opticText: "À recevoir · px",
        supportText: "À recevoir · m",
        statusLabel: "À recevoir",
        admissible: null,
        rejectReason: null,
      });
      continue;
    }
    const opticText = `E(${p.E.x}, ${p.E.y}) → X(${p.X.x}, ${p.X.y}) px`;
    const supportText = p.target_support_m
      ? `(${p.target_support_m.x.toFixed(3)}, ${p.target_support_m.y.toFixed(3)}${
          p.target_support_m.z !== undefined ? `, ${p.target_support_m.z.toFixed(3)}` : ""
        }) m`
      : "À recevoir · m";
    const statusLabel =
      p.admissible === null ? "À recevoir" : p.admissible ? "Admissible" : `Rejetée (${p.reject_reason ?? "motif à recevoir"})`;
    rows.push({
      stitchId: i,
      label: `E${i} / X${i}`,
      opticText,
      supportText,
      statusLabel,
      admissible: p.admissible,
      rejectReason: p.reject_reason,
    });
  }
  return rows;
}
