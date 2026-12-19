import type { VisionFrame, VisionPair } from "./vision-live";
import type { CameraSourceChoice, JointTuple } from "@/store";

export interface BilanPdfPayload {
  runId: string;
  cameraSource: CameraSourceChoice;
  donePoints: number;
  totalPoints: number;
  sutureProgress: number;
  gripperOpenRatio: number;
  twinJoints: JointTuple;
  incidentCount: number;
  eStopTriggered: boolean;
  /** Libellés KPI optionnels (rétrocompatibles) ; défauts historiques si absents. */
  errorLabel?: string;
  tensionLabel?: string;
  gatewayConnected: boolean;
  thresholds: {
    nbPoints: number;
    errorMm: number;
    stepMm: number;
    maxAgeS: number;
    marginMm: number;
    authDelayS: number;
  };
  captured: VisionFrame | null;
  selectedPairId: number | null;
}

/** Alias contractuel du payload du rapport PDF M08. */
export type PdfReportPayload = BilanPdfPayload;

/** Textes réellement dessinés sur le PDF (KPIs + garde-fous G07) : source unique pour le rendu et les tests. */
export interface PdfReportTexts {
  /** [libellé, valeur] des 4 KPIs de la synthèse. */
  kpis: [string, string][];
  /** Valeur de la case « Erreur IK 4-DOF » (section 3). */
  ikError: string;
  /** [titre, valeur] des 4 garde-fous (section 5). */
  guards: [string, string][];
  /** Mention non clinique de l'en-tête. */
  simulationBadge: string;
  /** Tous les textes ci-dessus, à plat. */
  lines: string[];
}

export function resolvePdfReportTexts(payload: PdfReportPayload): PdfReportTexts {
  // G07 : en LIVE (passerelle connectée), aucune valeur de démonstration ; « simulé » uniquement en Démo.
  const live = payload.gatewayConnected;
  const pointsText =
    live && payload.totalPoints <= 0
      ? "À recevoir"
      : `${payload.donePoints} / ${payload.totalPoints} (${Math.round((payload.donePoints / Math.max(1, payload.totalPoints)) * 100)} %)`;
  const kpis: [string, string][] = [
    ["POINTS RÉUSSIS", pointsText],
    ["ERREUR IK MAX", payload.errorLabel ?? (live ? "À recevoir" : "0,25 mm")],
    ["TENSION MOYENNE", payload.tensionLabel ?? (live ? "À recevoir" : "2,42 N")],
    ["INCIDENTS M07", String(payload.incidentCount)],
  ];
  const ikError = payload.errorLabel ?? (live ? "À recevoir" : "0,00 mm (URDF)");
  const guards: [string, string][] = [
    [
      "E-Stop & Sécurité",
      payload.eStopTriggered
        ? "DÉCLENCHÉ (ARRÊT)"
        : live
          ? "Aucun arrêt demandé"
          : "Armé · Relâché (simulé)",
    ],
    ["Horloge ROS 2", live ? "/clock : À recevoir" : "/clock · use_sim_time=true (simulé)"],
    ["Collision Berceau", live ? "À recevoir" : "Garde > 11,4 cm (simulé)"],
    ["Politique M07", "Fail-Closed · Actif"],
  ];
  const simulationBadge = "Données non cliniques · Simulation";
  return {
    kpis,
    ikError,
    guards,
    simulationBadge,
    lines: [...kpis.flat(), ikError, ...guards.flat(), simulationBadge],
  };
}

const CAMERA_LABELS: Record<CameraSourceChoice, string> = {
  simulation: "Caméra Vision IA · Plan salle",
  blender: "Caméra Vision IA · Gros plan suture",
  usb_pc: "Caméra Vision IA · Suivi progression",
  rgbd: "Caméra Vision IA · Vue tête robot",
};

/**
 * Wraps a JPEG image buffer into a valid single-page A4 (595.28 × 841.89 pt) %PDF-1.4 Blob.
 * Zero external dependencies; calculates exact byte xref offsets.
 */
export function encodeJpegToA4Pdf(jpegBytes: Uint8Array, imgW: number, imgH: number): Blob {
  const enc = new TextEncoder();
  const pageW = "595.28";
  const pageH = "841.89";
  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 free
  let pos = 0;

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    pos += b.byteLength;
  };
  const pushText = (s: string) => pushBytes(enc.encode(s));

  pushText("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1 0 obj: Catalog
  offsets.push(pos);
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2 0 obj: Pages
  offsets.push(pos);
  pushText("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3 0 obj: Page
  offsets.push(pos);
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // 4 0 obj: JPEG Image XObject
  offsets.push(pos);
  pushText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText("\nendstream\nendobj\n");

  // 5 0 obj: Page Content
  offsets.push(pos);
  pushText(`5 0 obj\n<< /Length ${contentBytes.byteLength} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText("endstream\nendobj\n");

  // xref table
  const xrefPos = pos;
  const pad10 = (n: number) => String(n).padStart(10, "0");
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${pad10(offsets[i]!)} 00000 n \n`;
  }
  pushText(xref);
  pushText(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`,
  );

  const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.byteLength;
  }
  return new Blob([out], { type: "application/pdf" });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSectionHeader(ctx: CanvasRenderingContext2D, title: string, x: number, y: number, w: number) {
  ctx.fillStyle = "#056F6B";
  ctx.font = "bold 17px Lato, Segoe UI, sans-serif";
  ctx.fillText(title.toUpperCase(), x, y);
  const tw = ctx.measureText(title.toUpperCase()).width;
  ctx.strokeStyle = "#CAD9DE";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + tw + 14, y - 5);
  ctx.lineTo(x + w, y - 5);
  ctx.stroke();
}

/**
 * Renders the full A4 M08 executive report onto a 1240×1754 canvas (150 DPI)
 * including logo, selected/frozen Vision IA image with E→X target overlay,
 * parameters A-03, joint telemetry J1, J2, J3, J6 (4-DOF), curves, and safety guardrails, then returns a real PDF Blob.
 */
export async function generateBilanPdfBlob(payload: BilanPdfPayload): Promise<Blob> {
  const W = 1240;
  const H = 1754;
  const PAD = 52;
  const CW = W - PAD * 2;
  const texts = resolvePdfReportTexts(payload);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible pour export PDF");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Load logo & target image concurrently
  const logoPromise = loadImage("/logo.png");
  let capturedUrl: string | null = null;
  let targetSrc = "/zone-suture-blender.webp";
  if (payload.captured) {
    capturedUrl = URL.createObjectURL(payload.captured.image);
    targetSrc = capturedUrl;
  }
  const targetPromise = loadImage(targetSrc);
  const [logoImg, targetImg] = await Promise.all([logoPromise, targetPromise]);
  if (capturedUrl) URL.revokeObjectURL(capturedUrl);

  // --- HEADER ---
  let y = 44;
  if (logoImg) {
    const lh = 72;
    const lw = (logoImg.width / Math.max(1, logoImg.height)) * lh;
    ctx.drawImage(logoImg, PAD, y, lw, lh);
  }
  const titleX = logoImg ? PAD + (logoImg.width / Math.max(1, logoImg.height)) * 72 + 18 : PAD;
  ctx.fillStyle = "#193A4B";
  ctx.font = "900 28px Lato, Segoe UI, sans-serif";
  ctx.fillText("SURGISUTURE AI · Bilan de Session (M08)", titleX, y + 32);
  ctx.fillStyle = "#056F6B";
  ctx.font = "bold 16.5px Lato, Segoe UI, sans-serif";
  ctx.fillText("Rapport technique Vision IA, Cibles de suture & Cinématique 4-DOF (J1, J2, J3, J6)", titleX, y + 58);

  const nowStr = new Date().toLocaleString("fr-FR");
  ctx.textAlign = "right";
  ctx.fillStyle = "#4A6674";
  ctx.font = "bold 15px Lato, Segoe UI, sans-serif";
  ctx.fillText(`Run : ${payload.runId} · Source : ${CAMERA_LABELS[payload.cameraSource]}`, W - PAD, y + 20);
  ctx.fillText(`Horodatage : ${nowStr}`, W - PAD, y + 42);
  ctx.textAlign = "left";

  // Non-clinical amber badge
  const badgeW = 285;
  roundRectPath(ctx, W - PAD - badgeW, y + 50, badgeW, 24, 12);
  ctx.fillStyle = "#FFF3D8";
  ctx.fill();
  ctx.strokeStyle = "#EBD49E";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#7A5518";
  ctx.font = "bold 13.5px Lato, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(texts.simulationBadge, W - PAD - badgeW / 2, y + 67);
  ctx.textAlign = "left";

  y += 94;
  ctx.strokeStyle = "#079E98";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();

  // --- 1. SYNTHÈSE KPIs ---
  y += 34;
  drawSectionHeader(ctx, "1. Synthèse de la session", PAD, y, CW);
  y += 18;
  const kpiGap = 16;
  const kpiW = (CW - kpiGap * 3) / 4;
  const kpiH = 88;
  const kpiColors = ["#193A4B", "#193A4B", "#193A4B", payload.incidentCount > 0 ? "#9E211B" : "#097A5C"];
  const kpis = texts.kpis.map(([lbl, val], idx) => ({ lbl, val, col: kpiColors[idx]! }));
  kpis.forEach((k, idx) => {
    const kx = PAD + idx * (kpiW + kpiGap);
    roundRectPath(ctx, kx, y, kpiW, kpiH, 14);
    ctx.fillStyle = "#F2F9FA";
    ctx.fill();
    ctx.strokeStyle = "#CAD9DE";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#079E98";
    ctx.fillRect(kx + 2, y, kpiW - 4, 5);

    ctx.textAlign = "center";
    ctx.fillStyle = "#4A6674";
    ctx.font = "bold 13.5px Lato, Segoe UI, sans-serif";
    ctx.fillText(k.lbl, kx + kpiW / 2, y + 32);
    ctx.fillStyle = k.col;
    ctx.font = "900 23px Lato, Segoe UI, sans-serif";
    ctx.fillText(k.val, kx + kpiW / 2, y + 66);
  });
  ctx.textAlign = "left";

  // --- 2. IMAGE VISION IA & PAIRES DÉTECTÉES ---
  y += kpiH + 42;
  drawSectionHeader(ctx, "2. Image Vision IA sélectionnée pour la suture & Paires détectées", PAD, y, CW);
  y += 18;

  const imgBoxW = 324;
  const imgBoxH = 442;
  roundRectPath(ctx, PAD, y, imgBoxW, imgBoxH, 16);
  ctx.fillStyle = "#0D222C";
  ctx.fill();
  ctx.strokeStyle = "#079E98";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const innerX = PAD + 12;
  const innerY = y + 12;
  const innerW = imgBoxW - 24;
  const innerH = imgBoxH - 52;
  roundRectPath(ctx, innerX, innerY, innerW, innerH, 10);
  ctx.fillStyle = "#040E14";
  ctx.fill();

  const pairs: VisionPair[] = payload.captured?.pairs ?? [];
  const selectedPair = pairs.find((p) => p.id === payload.selectedPairId) ?? pairs[0] ?? null;

  if (targetImg) {
    const scale = Math.min(innerW / Math.max(1, targetImg.width), innerH / Math.max(1, targetImg.height));
    const dw = targetImg.width * scale;
    const dh = targetImg.height * scale;
    const dx = innerX + (innerW - dw) / 2;
    const dy = innerY + (innerH - dh) / 2;

    ctx.save();
    roundRectPath(ctx, innerX, innerY, innerW, innerH, 10);
    ctx.clip();
    ctx.drawImage(targetImg, dx, dy, dw, dh);

    if (payload.captured && selectedPair) {
      const sx = dw / payload.captured.width;
      const sy = dh / payload.captured.height;
      const ex = dx + selectedPair.entry_px[0] * sx;
      const ey = dy + selectedPair.entry_px[1] * sy;
      const xx = dx + selectedPair.exit_px[0] * sx;
      const xy = dy + selectedPair.exit_px[1] * sy;

      ctx.strokeStyle = "#14C38E";
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(xx, xy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, ey, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(59, 130, 246, 0.25)";
      ctx.strokeStyle = "#3B82F6";
      ctx.beginPath();
      ctx.arc(xx, xy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const tag = `P${selectedPair.id} ciblé`;
      const tx = Math.max(innerX + 46, Math.min(innerX + innerW - 46, ex));
      const ty = Math.max(innerY + 28, ey - 24);
      roundRectPath(ctx, tx - 44, ty - 16, 88, 24, 8);
      ctx.fillStyle = "#079E98";
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 13px Lato, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tag, tx, ty + 1);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }

  ctx.fillStyle = "#C5DCE2";
  ctx.font = "bold 13px Lato, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  const imgCaption = payload.captured
    ? `Capture figée (${payload.captured.width}×${payload.captured.height} px)${selectedPair ? ` · P${selectedPair.id} tracé` : ""}`
    : "Aperçu caméra macro 3D (aucune capture téléphone)";
  ctx.fillText(imgCaption, PAD + imgBoxW / 2, y + imgBoxH - 15);
  ctx.textAlign = "left";

  // Right table of detected pairs
  const tblX = PAD + imgBoxW + 22;
  const tblW = CW - imgBoxW - 22;
  const rowsToShow = pairs.slice(0, 7);

  // Table header
  ctx.fillStyle = "#E6F4F3";
  ctx.fillRect(tblX, y, tblW, 38);
  ctx.strokeStyle = "#079E98";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tblX, y + 38);
  ctx.lineTo(tblX + tblW, y + 38);
  ctx.stroke();

  const colsX = [tblX + 12, tblX + 100, tblX + 275, tblX + 455, tblX + 585];
  ctx.fillStyle = "#056F6B";
  ctx.font = "bold 13.5px Lato, Segoe UI, sans-serif";
  ["PAIRE", "ENTRÉE E (PX)", "SORTIE X (PX)", "DISTANCE", "STATUT"].forEach((h, i) => {
    ctx.fillText(h, colsX[i]!, y + 24);
  });

  if (rowsToShow.length > 0) {
    rowsToShow.forEach((p, i) => {
      const ry = y + 38 + i * 44;
      const isSel = selectedPair?.id === p.id;
      ctx.fillStyle = isSel ? "#D4F0E6" : i % 2 === 0 ? "#FFFFFF" : "#F8FCFC";
      ctx.fillRect(tblX, ry, tblW, 44);
      ctx.strokeStyle = "#E2ECEF";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tblX, ry + 44);
      ctx.lineTo(tblX + tblW, ry + 44);
      ctx.stroke();

      const dist = Math.hypot(p.exit_px[0] - p.entry_px[0], p.exit_px[1] - p.entry_px[1]);
      ctx.fillStyle = "#193A4B";
      ctx.font = isSel ? "bold 15px Lato, Segoe UI, sans-serif" : "600 15px Lato, Segoe UI, sans-serif";
      ctx.fillText(`P${p.id}`, colsX[0]!, ry + 27);
      ctx.font = "600 14.5px Consolas, monospace";
      ctx.fillText(`(${p.entry_px.join(", ")})`, colsX[1]!, ry + 27);
      ctx.fillText(`(${p.exit_px.join(", ")})`, colsX[2]!, ry + 27);
      ctx.font = "600 14.5px Lato, Segoe UI, sans-serif";
      ctx.fillText(`${dist.toFixed(1).replace(".", ",")} px`, colsX[3]!, ry + 27);

      roundRectPath(ctx, colsX[4]!, ry + 11, isSel ? 132 : 94, 22, 11);
      ctx.fillStyle = isSel ? "#079E98" : "#EEF6F7";
      ctx.fill();
      if (!isSel) {
        ctx.strokeStyle = "#CAD9DE";
        ctx.stroke();
      }
      ctx.fillStyle = isSel ? "#FFFFFF" : "#4A6674";
      ctx.font = "bold 12.5px Lato, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isSel ? "Choisie suture" : "Détectée", colsX[4]! + (isSel ? 66 : 47), ry + 26);
      ctx.textAlign = "left";
    });
  } else {
    roundRectPath(ctx, tblX, y + 52, tblW, 86, 12);
    ctx.fillStyle = "#F7FBFC";
    ctx.fill();
    ctx.strokeStyle = "#CAD9DE";
    ctx.stroke();
    ctx.fillStyle = "#4A6674";
    ctx.font = "bold 15px Lato, Segoe UI, sans-serif";
    ctx.fillText("Aucune capture téléphone figée dans Décision.", tblX + 18, y + 88);
    ctx.font = "14px Lato, Segoe UI, sans-serif";
    ctx.fillText("Figez une image dans Vision IA / Décision pour l'inclure ici avec ses points E → X.", tblX + 18, y + 114);
  }

  // Selected target banner at bottom of right column
  const bannerY = y + imgBoxH - 54;
  roundRectPath(ctx, tblX, bannerY, tblW, 54, 12);
  ctx.fillStyle = selectedPair ? "#E8FAF4" : "#F2F9FA";
  ctx.fill();
  ctx.strokeStyle = selectedPair ? "#14C38E" : "#CAD9DE";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = selectedPair ? "#097A5C" : "#4A6674";
  ctx.font = "bold 15px Lato, Segoe UI, sans-serif";
  const bannerText = selectedPair
    ? `✓ Cible retenue : P${selectedPair.id} · Entrée E (${selectedPair.entry_px.join(", ")}) → Sortie X (${selectedPair.exit_px.join(", ")})`
    : `Mode aperçu · Progression suture jumeau 3D : ${payload.sutureProgress.toFixed(1)} / 9`;
  ctx.fillText(bannerText, tblX + 16, bannerY + 33);

  // --- 3. PARAMÈTRES A-03 & TÉLÉMÉTRIE 6-DOF ---
  y += imgBoxH + 40;
  drawSectionHeader(ctx, "3. Paramètres de session (A-03) & Télémétrie 4-DOF (J1, J2, J3, J6)", PAD, y, CW);
  y += 18;

  const boxGap = 18;
  const boxW = (CW - boxGap) / 2;
  const boxH = 192;
  const drawKVBox = (
    bx: number,
    by: number,
    heading: string,
    items: [string, string][],
  ) => {
    roundRectPath(ctx, bx, by, boxW, boxH, 14);
    ctx.fillStyle = "#F7FBFC";
    ctx.fill();
    ctx.strokeStyle = "#CAD9DE";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#056F6B";
    ctx.font = "bold 14px Lato, Segoe UI, sans-serif";
    ctx.fillText(heading, bx + 16, by + 28);

    const cellGap = 10;
    const cellW = (boxW - 32 - cellGap * 2) / 3;
    const cellH = 62;
    items.forEach(([k, v], i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = bx + 16 + col * (cellW + cellGap);
      const cy = by + 42 + row * (cellH + 10);
      roundRectPath(ctx, cx, cy, cellW, cellH, 10);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#DCE7EB";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#667F8C";
      ctx.font = "bold 12.5px Lato, Segoe UI, sans-serif";
      ctx.fillText(k, cx + 10, cy + 22);
      ctx.fillStyle = "#193A4B";
      ctx.font = "900 16.5px Lato, Segoe UI, sans-serif";
      ctx.fillText(v, cx + 10, cy + 47);
    });
  };

  const t = payload.thresholds;
  drawKVBox(PAD, y, "SEUILS OFFICIELS A-03", [
    ["nb_points", `${t.nbPoints} pts`],
    ["seuil_err", `≤ ${t.errorMm.toFixed(1).replace(".", ",")} mm`],
    ["pas_max", `≤ ${t.stepMm.toFixed(1).replace(".", ",")} mm`],
    ["age_image", `≤ ${t.maxAgeS} s`],
    ["marge_bord", `${t.marginMm.toFixed(1).replace(".", ",")} mm`],
    ["délai_auth", `${t.authDelayS} s`],
  ]);

  const j = payload.twinJoints;
  const gripPct = Math.max(15, Math.min(98, Math.round((1 - payload.gripperOpenRatio) * 115)));
  drawKVBox(PAD + boxW + boxGap, y, `AXES ROBOT 4-DOF (J1,J2,J3,J6) · PINCE ${gripPct}%`, [
    ["J1 Base (1:1)", `${(j[0] ?? 0).toFixed(1).replace(".", ",")}°`],
    ["J2 Épaule (4:1)", `${(j[1] ?? 0).toFixed(1).replace(".", ",")}°`],
    ["J3 Coude (7:1)", `${(j[2] ?? 0).toFixed(1).replace(".", ",")}°`],
    ["J6 Roulis (1:1)", `${(j[3] ?? 0).toFixed(1).replace(".", ",")}°`],
    ["J4 / J5", "Retirés (4-DOF)"],
    ["Erreur IK 4-DOF", texts.ikError],
  ]);

  // --- 4. COURBES CINÉMATIQUES ---
  y += boxH + 40;
  drawSectionHeader(ctx, "4. Courbes cinématiques — Tension fil (N) & Erreur IK (mm)", PAD, y, CW);
  y += 18;

  const chH = 158;
  roundRectPath(ctx, PAD, y, CW, chH, 14);
  ctx.fillStyle = "#F4FAFB";
  ctx.fill();
  ctx.strokeStyle = "#CAD9DE";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Horizontal dashed gridlines
  ctx.save();
  ctx.strokeStyle = "#CAD9DE";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  [38, 79, 120].forEach((dy) => {
    ctx.beginPath();
    ctx.moveTo(PAD + 20, y + dy);
    ctx.lineTo(W - PAD - 20, y + dy);
    ctx.stroke();
  });
  ctx.restore();

  const sx = CW / 700;
  const sy = chH / 110;
  // Tension curve (#0D9B97)
  ctx.strokeStyle = "#0D9B97";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(PAD + 20 * sx, y + 66 * sy);
  ctx.bezierCurveTo(PAD + 95 * sx, y + 40 * sy, PAD + 160 * sx, y + 36 * sy, PAD + 225 * sx, y + 48 * sy);
  ctx.bezierCurveTo(PAD + 295 * sx, y + 58 * sy, PAD + 360 * sx, y + 32 * sy, PAD + 440 * sx, y + 43 * sy);
  ctx.bezierCurveTo(PAD + 520 * sx, y + 52 * sy, PAD + 600 * sx, y + 38 * sy, PAD + 678 * sx, y + 41 * sy);
  ctx.stroke();

  // Error IK curve (#1A73E8)
  ctx.strokeStyle = "#1A73E8";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(PAD + 20 * sx, y + 88 * sy);
  ctx.bezierCurveTo(PAD + 110 * sx, y + 84 * sy, PAD + 185 * sx, y + 80 * sy, PAD + 260 * sx, y + 84 * sy);
  ctx.bezierCurveTo(PAD + 345 * sx, y + 88 * sy, PAD + 430 * sx, y + 80 * sy, PAD + 520 * sx, y + 83 * sy);
  ctx.bezierCurveTo(PAD + 600 * sx, y + 86 * sy, PAD + 645 * sx, y + 81 * sy, PAD + 678 * sx, y + 82 * sy);
  ctx.stroke();

  [
    [225, 48, "P1"],
    [440, 43, "P2"],
    [674, 41, "P3"],
  ].forEach(([cx, cy, label]) => {
    const px = PAD + Number(cx) * sx;
    const py = y + Number(cy) * sy;
    ctx.fillStyle = "#0D9B97";
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#056F6B";
    ctx.font = "bold 14px Lato, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(label), px, py + 24);
  });
  ctx.textAlign = "left";

  // Legend top right inside chart
  ctx.fillStyle = "#0D9B97";
  ctx.font = "bold 13px Lato, Segoe UI, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("● Tension fil (N)   ● Erreur IK (mm)", W - PAD - 18, y + 24);
  ctx.textAlign = "left";

  // --- 5. GARDE-FOUS ROS 2 & F-AUTOMATION ---
  y += chH + 40;
  drawSectionHeader(ctx, "5. Garde-fous ROS 2 & F-Automation", PAD, y, CW);
  y += 18;
  const gGap = 14;
  const gW = (CW - gGap * 3) / 4;
  // G07 : textes résolus par resolvePdfReportTexts (aucune valeur de démo en LIVE).
  const guards = texts.guards;
  guards.forEach(([tLabel, vLabel], i) => {
    const gx = PAD + i * (gW + gGap);
    roundRectPath(ctx, gx, y, gW, 68, 12);
    ctx.fillStyle = "#F2F9FA";
    ctx.fill();
    ctx.strokeStyle = "#CAD9DE";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#056F6B";
    ctx.font = "bold 14px Lato, Segoe UI, sans-serif";
    ctx.fillText(tLabel, gx + 14, y + 26);
    ctx.fillStyle = "#193A4B";
    ctx.font = "600 13.5px Lato, Segoe UI, sans-serif";
    ctx.fillText(vLabel, gx + 14, y + 50);
  });

  // --- FOOTER ---
  const footY = H - 36;
  ctx.strokeStyle = "#CAD9DE";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, footY - 24);
  ctx.lineTo(W - PAD, footY - 24);
  ctx.stroke();
  ctx.fillStyle = "#4A6674";
  ctx.font = "bold 13.5px Lato, Segoe UI, sans-serif";
  ctx.fillText("SURGISUTURE AI · Module Bilan Automatisé M08 (F-Automation)", PAD, footY);
  ctx.textAlign = "right";
  ctx.fillText("Mention obligatoire : « Données non cliniques · Simulation » · Page 1/1", W - PAD, footY);
  ctx.textAlign = "left";

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Échec encodage image PDF"))),
      "image/jpeg",
      0.93,
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  return encodeJpegToA4Pdf(jpegBytes, W, H);
}
