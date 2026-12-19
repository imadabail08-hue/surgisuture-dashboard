import { describe, expect, it } from "vitest";
import { encodeJpegToA4Pdf, resolvePdfReportTexts, type PdfReportPayload } from "./pdf-export";

const makePayload = (over: Partial<PdfReportPayload> = {}): PdfReportPayload => ({
  runId: "run-test",
  cameraSource: "simulation",
  donePoints: 0,
  totalPoints: 0,
  sutureProgress: 0,
  gripperOpenRatio: 0.2978,
  twinJoints: [0, 0, 0, 0],
  incidentCount: 0,
  eStopTriggered: false,
  gatewayConnected: true,
  thresholds: { nbPoints: 3, errorMm: 2, stepMm: 1.5, maxAgeS: 2, marginMm: 1, authDelayS: 120 },
  captured: null,
  selectedPairId: null,
  ...over,
});

const kpi = (texts: ReturnType<typeof resolvePdfReportTexts>, label: string) =>
  texts.kpis.find(([l]) => l === label)?.[1];
const guard = (texts: ReturnType<typeof resolvePdfReportTexts>, title: string) =>
  texts.guards.find(([t]) => t === title)?.[1];

describe("pdf-export A4 encoder", () => {
  it("produces a structurally valid %PDF-1.4 A4 document with accurate xref byte offsets", async () => {
    // Minimal dummy JPEG SOI/EOI bytes
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xff, 0xd9]);
    const blob = encodeJpegToA4Pdf(fakeJpeg, 1240, 1754);
    expect(blob.type).toBe("application/pdf");

    const buf = new Uint8Array(await blob.arrayBuffer());
    const ascii = new TextDecoder("latin1").decode(buf);

    expect(ascii.startsWith("%PDF-1.4\n")).toBe(true);
    expect(ascii.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(ascii).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(ascii).toContain("/Width 1240 /Height 1754");
    expect(ascii).toContain(`/Length ${fakeJpeg.byteLength}`);

    // Verify startxref points directly to "xref"
    const mStart = ascii.match(/startxref\n(\d+)\n%%EOF/);
    expect(mStart).not.toBeNull();
    const xrefOffset = Number(mStart![1]);
    expect(ascii.slice(xrefOffset, xrefOffset + 4)).toBe("xref");

    // Verify every object offset in xref points to "<id> 0 obj"
    const lines = ascii.slice(xrefOffset).split("\n");
    expect(lines[1]).toBe("0 6");
    for (let id = 1; id <= 5; id++) {
      const off = Number(lines[2 + id]!.slice(0, 10));
      expect(ascii.slice(off, off + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
  });
});

describe("resolvePdfReportTexts — contrat G07 (textes réellement dessinés)", () => {
  it("LIVE sans télémétrie : « À recevoir » partout et aucune valeur de démo inventée", () => {
    const texts = resolvePdfReportTexts(
      makePayload({ gatewayConnected: true, errorLabel: undefined, tensionLabel: undefined, totalPoints: 0 }),
    );
    expect(kpi(texts, "POINTS RÉUSSIS")).toBe("À recevoir");
    expect(kpi(texts, "ERREUR IK MAX")).toBe("À recevoir");
    expect(kpi(texts, "TENSION MOYENNE")).toBe("À recevoir");
    expect(texts.ikError).toBe("À recevoir");
    expect(guard(texts, "Horloge ROS 2")).toBe("/clock : À recevoir");
    expect(guard(texts, "Collision Berceau")).toBe("À recevoir");
    expect(guard(texts, "E-Stop & Sécurité")).toBe("Aucun arrêt demandé");

    const all = texts.lines.join("\n");
    expect(all).toContain("À recevoir");
    for (const forbidden of ["0,25 mm", "2,42 N", "0 ms", "28,7", "11,4 cm", "0 / 0", "(simulé)"]) {
      expect(all).not.toContain(forbidden);
    }
  });

  it("Mode Démo : la mention simulée reste présente et les valeurs de démonstration inchangées", () => {
    const texts = resolvePdfReportTexts(
      makePayload({ gatewayConnected: false, donePoints: 1, totalPoints: 3 }),
    );
    expect(texts.simulationBadge).toBe("Données non cliniques · Simulation");
    expect(kpi(texts, "POINTS RÉUSSIS")).toBe("1 / 3 (33 %)");
    expect(kpi(texts, "ERREUR IK MAX")).toBe("0,25 mm");
    expect(kpi(texts, "TENSION MOYENNE")).toBe("2,42 N");
    expect(texts.ikError).toBe("0,00 mm (URDF)");
    expect(guard(texts, "E-Stop & Sécurité")).toBe("Armé · Relâché (simulé)");
    expect(guard(texts, "Horloge ROS 2")).toContain("(simulé)");
    expect(guard(texts, "Collision Berceau")).toBe("Garde > 11,4 cm (simulé)");
    expect(texts.lines.join("\n")).not.toContain("À recevoir");

    // « À recevoir » sur les points est réservé au LIVE : en Démo, l'ancien rendu est conservé
    const demoEmpty = resolvePdfReportTexts(makePayload({ gatewayConnected: false, totalPoints: 0 }));
    expect(kpi(demoEmpty, "POINTS RÉUSSIS")).toBe("0 / 0 (0 %)");
  });
});
