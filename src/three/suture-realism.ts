import * as THREE from "three";
import {
  BLENDER_NEEDLE_PARAMS,
  CRADLE_REST_TAIL_THREE,
  SUTURE_STITCH_SITES,
  SUTURE_TIMELINE_META,
  type StitchSite,
} from "./suture-timeline";

const Q_RX_MINUS_90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const smoothstep = (a: number, b: number, x: number): number => {
  const span = b - a;
  const t = Math.abs(span) > 1e-8 ? Math.max(0, Math.min(1, (x - a) / span)) : x >= b ? 1 : 0;
  return t * t * (3 - 2 * t);
};

/** Identique à `smootherstep` de solve_4dof_suture_ik.py (synchro 1:1 tension du fil <-> Closure_ci). */
const smootherstep01 = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Construit l'aiguille chirurgicale courbée (rayon 15,5 mm, fil Ø 1,36 mm, pointe conique) en coordonnées locales Blender. */
export function buildSurgicalNeedleRig(): {
  needleRoot: THREE.Group;
  swageWorldForPose: (posThree: [number, number, number], quatBlender: [number, number, number, number], out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
} {
  const { radiusM: R, wireRadiusM: WIRE_R, arcSpanRad: ARC_SPAN } = BLENDER_NEEDLE_PARAMS;
  const needleRoot = new THREE.Group();
  needleRoot.name = "SURGISUTURE_Held_Needle";
  needleRoot.visible = false;

  const needleInner = new THREE.Group();
  needleRoot.add(needleInner);

  const mat = new THREE.MeshStandardMaterial({
    color: "#E8ECF4",
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.35,
  });

  const pts: THREE.Vector3[] = [];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = (1 - i / (N - 1)) * ARC_SPAN;
    pts.push(new THREE.Vector3(0, R * Math.sin(a), -R * Math.cos(a)));
  }

  const tubeGeom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, WIRE_R, 12, false);
  const tubeMesh = new THREE.Mesh(tubeGeom, mat);
  tubeMesh.castShadow = true;
  needleInner.add(tubeMesh);

  // Pointe conique effilée alignée dans le prolongement -Y (tangente -T à a=0)
  const coneGeom = new THREE.ConeGeometry(WIRE_R * 1.05, 0.0036, 12);
  const coneMesh = new THREE.Mesh(coneGeom, mat);
  coneMesh.position.set(0, -0.0017, -R);
  coneMesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  coneMesh.castShadow = true;
  needleInner.add(coneMesh);

  // Manchon de sertissage (swage) usiné où s'insère le fil bleu Prolene (a = ARC_SPAN)
  const swageLen = 0.0022;
  const swageAngle = ARC_SPAN - (swageLen * 0.45) / R;
  const swageCollarGeom = new THREE.CylinderGeometry(WIRE_R * 1.02, WIRE_R * 1.18, swageLen, 12);
  const swageCollarMesh = new THREE.Mesh(swageCollarGeom, mat);
  swageCollarMesh.position.set(0, R * Math.sin(swageAngle), -R * Math.cos(swageAngle));
  swageCollarMesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), swageAngle);
  swageCollarMesh.castShadow = true;
  needleInner.add(swageCollarMesh);

  const swageLocal = new THREE.Vector3(0, R * Math.sin(ARC_SPAN), -R * Math.cos(ARC_SPAN));
  const tmpQuat = new THREE.Quaternion();

  const swageWorldForPose = (
    posThree: [number, number, number],
    quatBlender: [number, number, number, number],
    out: THREE.Vector3,
  ): THREE.Vector3 => {
    needleRoot.position.set(posThree[0], posThree[1], posThree[2]);
    tmpQuat.set(quatBlender[0], quatBlender[1], quatBlender[2], quatBlender[3]);
    needleRoot.quaternion.copy(Q_RX_MINUS_90).multiply(tmpQuat);
    needleRoot.updateMatrixWorld(true);
    return out.copy(swageLocal).applyMatrix4(needleInner.matrixWorld);
  };

  const dispose = () => {
    needleRoot.removeFromParent();
    tubeGeom.dispose();
    coneGeom.dispose();
    swageCollarGeom.dispose();
    mat.dispose();
  };

  return { needleRoot, swageWorldForPose, dispose };
}

/** Crée le matériau 3-0 polypropylène bleu cobalt tressé avec micro-relief hélicoïdal et reflets réalistes. */
export function createBraidedSutureMaterial(): {
  material: THREE.MeshPhysicalMaterial;
  dispose: () => void;
} {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    ctx.lineWidth = 4;
    for (let i = -size; i < size * 2; i += 10) {
      ctx.strokeStyle = "#DCDCDC";
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      ctx.strokeStyle = "#505050";
      ctx.beginPath();
      ctx.moveTo(i + 4, 0);
      ctx.lineTo(i + size + 4, size);
      ctx.stroke();
    }
  }
  const bump = new THREE.CanvasTexture(canvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 28);

  const material = new THREE.MeshPhysicalMaterial({
    color: "#0A248F",
    roughness: 0.3,
    metalness: 0.04,
    clearcoat: 0.2,
    clearcoatRoughness: 0.3,
    bumpMap: bump,
    bumpScale: 0.00014,
  });

  return {
    material,
    dispose: () => {
      bump.dispose();
      material.dispose();
    },
  };
}

/** Construit un nœud chirurgical compact ancré au ras du derme sans flotter. */
function buildKnotAtWorld(
  name: string,
  anchor: THREE.Vector3,
  material: THREE.Material,
): { knotMesh: THREE.Mesh; dispose: () => void } {
  const offsets: [number, number, number][] = [
    [0.0012, 0.00005, -0.0005],
    [0.0004, 0.00035, -0.001],
    [-0.0006, 0.00042, -0.0003],
    [-0.0008, 0.00025, 0.0006],
    [0.0004, 0.00038, 0.0008],
    [0.0009, 0.00018, -0.0002],
    [0.0, 0.00005, 0.0],
  ];
  const pts = offsets.map((o) => new THREE.Vector3(anchor.x + o[0], anchor.y + o[1], anchor.z + o[2]));
  const geom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5), 24, 0.00036, 7, false);
  const knotMesh = new THREE.Mesh(geom, material);
  knotMesh.name = name;
  knotMesh.visible = false;
  knotMesh.castShadow = true;
  knotMesh.renderOrder = 3;

  return {
    knotMesh,
    dispose: () => {
      knotMesh.removeFromParent();
      geom.dispose();
    },
  };
}

/** Construit le nœud chirurgical d'arrêt double-passe 3D réel au point E_0 (point d'entrée côté robot). */
export function buildStarterKnotMesh(material: THREE.Material): {
  knotMesh: THREE.Mesh;
  dispose: () => void;
} {
  const first = SUTURE_STITCH_SITES[0];
  const k0 = first
    ? new THREE.Vector3(first.E[0], first.closedEy + 0.00022, first.E[2])
    : new THREE.Vector3(2.7178, 0.8816, -2.0276);
  return buildKnotAtWorld("SURGISUTURE_Starter_Knot", k0, material);
}

/** Construit le nœud d'arrêt final ancré au dernier point de sortie (Stitch 1). */
export function buildFinishingKnotMesh(material: THREE.Material): {
  knotMesh: THREE.Mesh;
  dispose: () => void;
} {
  const last = SUTURE_STITCH_SITES[SUTURE_STITCH_SITES.length - 1];
  const kEnd = last
    ? new THREE.Vector3(last.X[0], last.closedXy + 0.00022, last.X[2])
    : new THREE.Vector3(2.5719, 0.9005, -2.0152);
  return buildKnotAtWorld("SURGISUTURE_Finishing_Knot", kEnd, material);
}

/**
 * Aligne la peau `V10 • Ouverture du silicone` sur le matériau du patient (`Silicone_Peau_Humanoide_Hybrid`) :
 * rugosité mate organique, micro-ponctions discrètes, et aucun halo rouge permanent après fermeture.
 */
export function enhanceSiliconeDermalRealism(
  sil: THREE.Mesh,
  patientSkinMat?: THREE.MeshStandardMaterial | null,
): (() => void) | null {
  const geom = sil.geometry;
  if (!geom || geom.userData.__v3DermalEnhanced) return null;
  geom.userData.__v3DermalEnhanced = true;

  sil.updateMatrixWorld(true);
  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return null;

  const vCount = posAttr.count;
  const v = new THREE.Vector3();
  const colors = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(sil.matrixWorld);

    let dPunct = 1.0;
    for (const st of SUTURE_STITCH_SITES) {
      const dE = Math.hypot(v.x - st.E[0], v.y - st.closedEy, v.z - st.E[2]);
      const dX = Math.hypot(v.x - st.X[0], v.y - st.closedXy, v.z - st.X[2]);
      dPunct = Math.min(dPunct, dE, dX);
    }
    const pTint = dPunct < 0.00095 ? Math.pow(Math.max(0, 1 - dPunct / 0.00095), 2.0) : 0;

    colors[i * 3] = 1.0 - 0.06 * pTint;
    colors[i * 3 + 1] = 1.0 - 0.17 * pTint;
    colors[i * 3 + 2] = 1.0 - 0.19 * pTint;
  }

  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  // Texture micro-pores dermiques mate 128x128
  const pCanvas = document.createElement("canvas");
  pCanvas.width = 128;
  pCanvas.height = 128;
  const pCtx = pCanvas.getContext("2d");
  if (pCtx) {
    const img = pCtx.createImageData(128, 128);
    let seed = 1337;
    for (let i = 0; i < 128 * 128; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const vNorm = 138 + ((seed >>> 24) & 0x3f);
      img.data[i * 4] = vNorm;
      img.data[i * 4 + 1] = vNorm;
      img.data[i * 4 + 2] = vNorm;
      img.data[i * 4 + 3] = 255;
    }
    pCtx.putImageData(img, 0, 0);
  }
  const poreTex = new THREE.CanvasTexture(pCanvas);
  poreTex.wrapS = THREE.RepeatWrapping;
  poreTex.wrapT = THREE.RepeatWrapping;
  poreTex.repeat.set(16, 16);

  const mats = Array.isArray(sil.material) ? sil.material : [sil.material];
  for (const m of mats) {
    if (m instanceof THREE.MeshStandardMaterial) {
      m.vertexColors = true;
      m.roughness = 0.72;
      m.metalness = 0.0;
      m.transparent = false;
      m.depthWrite = true;
      m.envMapIntensity = patientSkinMat?.envMapIntensity ?? 0.62;
      m.bumpMap = poreTex;
      m.bumpScale = 0.00014;
      m.needsUpdate = true;
    }
  }
  sil.renderOrder = 1;

  return () => poreTex.dispose();
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Fil Prolene bleu : physique d'extraction courbe (zéro téléportation vers X)
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const THREAD_SURF = 0.00015; // fil posé sur le derme
/** Prolene 4-0 chirurgical : rayon du fil bleu (à utiliser aussi pour le tube du fil dans SurgiScene3D). */
export const SUTURE_THREAD_RADIUS_M = 0.0003;
const GRAVITY_STRAND_POINTS = 10;
const STRAND_SKIN_CLEARANCE = 0.0006; // le brin libre repose à +0.6 mm au-dessus de la peau
const THREAD_IN = 0.00055; // fil juste sous le derme (E_in / X_in)
const THREAD_M_DEPTH = 0.004; // passage sous M
const SURJET_LIFT = 0.00035; // surjet plaqué sur closedCross + 0.35 mm

// ── Avancée du chas dans le tunnel E -> M -> X, calculée sur la géométrie EXACTE de l'extraction circulaire pure ──
// Même cercle que solve_4dof_suture_ik.py (rayon R passant par E et X, plan YZ Blender) ; angle monde du chas : phi = a + theta.
interface SiteExtractionAngles {
  phiEDeg: number;
  phiXDeg: number;
  thetaExitDeg: number;
}
const RAD2DEG = 180 / Math.PI;
const extractionAnglesCache = new WeakMap<StitchSite, SiteExtractionAngles>();

function siteExtractionAngles(st: StitchSite): SiteExtractionAngles {
  const cached = extractionAnglesCache.get(st);
  if (cached) return cached;
  const R = BLENDER_NEEDLE_PARAMS.radiusM;
  const arcDeg = BLENDER_NEEDLE_PARAMS.arcSpanRad * RAD2DEG;
  // Three [x, z, -y] -> Blender (y, z)
  const eY = -st.E[2];
  const eZ = st.E[1];
  const xY = -st.X[2];
  const xZ = st.X[1];
  const dY = xY - eY;
  const dZ = xZ - eZ;
  const chord = Math.hypot(dY, dZ) || 1e-9;
  let pY = dZ / chord;
  let pZ = -dY / chord;
  if (pZ < 0) {
    pY = -pY;
    pZ = -pZ; // centre orienté vers +z (l'aiguille est au-dessus du centre)
  }
  const h = Math.sqrt(Math.max(0, R * R - (chord / 2) ** 2));
  const cY = (eY + xY) / 2 + h * pY;
  const cZ = (eZ + xZ) / 2 + h * pZ;
  const phi = (y: number, z: number): number => Math.atan2(y - cY, -(z - cZ)) * RAD2DEG;
  const phiX = phi(xY, xZ);
  const angles: SiteExtractionAngles = {
    phiEDeg: phi(eY, eZ),
    phiXDeg: phiX,
    thetaExitDeg: phiX - arcDeg - SUTURE_TIMELINE_META.thetaExitMarginDeg,
  };
  extractionAnglesCache.set(st, angles);
  return angles;
}

/**
 * Avancée du chas dans le tunnel sous-cutané : 0 = pas encore entré en E (a + theta >= phiE), 1 = arrivé en X (a + theta <= phiX).
 * `k` peut être fractionnaire ; même loi theta(k) que la Phase 4 du solveur (smootherstep, centre de courbure immobile).
 */
function extractionFeed(st: StitchSite, k: number): number {
  const M = SUTURE_TIMELINE_META;
  const a = siteExtractionAngles(st);
  const s = smootherstep01((k - (M.extractStartK - 1)) / (M.extractEndK - (M.extractStartK - 1)));
  const theta = M.thetaEmbedDeg + (a.thetaExitDeg - M.thetaEmbedDeg) * s;
  const phiSwage = BLENDER_NEEDLE_PARAMS.arcSpanRad * RAD2DEG + theta;
  return Math.max(0, Math.min(1, (a.phiEDeg - phiSwage) / (a.phiEDeg - a.phiXDeg)));
}

const skinE = (st: StitchSite, dy: number): THREE.Vector3 => new THREE.Vector3(st.E[0], st.closedEy + dy, st.E[2]);
const skinX = (st: StitchSite, dy: number): THREE.Vector3 => new THREE.Vector3(st.X[0], st.closedXy + dy, st.X[2]);
const underM = (st: StitchSite): THREE.Vector3 => new THREE.Vector3(st.M[0], st.closedRy - THREAD_M_DEPTH, st.M[2]);

/** Point complet E_surf -> E_in -> M -> X_in -> X_surf d'un point terminé. */
function pushStitchPath(pts: THREE.Vector3[], st: StitchSite): void {
  pts.push(skinE(st, THREAD_SURF), skinE(st, -THREAD_IN), underM(st), skinX(st, -THREAD_IN), skinX(st, THREAD_SURF));
}

/** Surjet tendu et continu plaqué au-dessus du dôme cutané refermé (5 échantillons closedCross + 0.35 mm). */
function pushSurjetLink(pts: THREE.Vector3[], from: StitchSite, to: StitchSite): void {
  const a = skinX(from, THREAD_SURF);
  const b = skinE(to, THREAD_SURF);
  for (let i = 1; i <= 5; i++) {
    const frac = i / 6;
    const pt = a.clone().lerp(b, frac);
    const surfY = from.closedCross?.[i] ?? from.closedXy + (to.closedEy - from.closedXy) * frac;
    pt.y = surfY + SURJET_LIFT;
    pts.push(pt);
  }
}

/** Points terminés 0..count-1 reliés par le surjet (le dernier point terminé finit en X_{count-1}). */
function pushCompletedStitches(pts: THREE.Vector3[], sites: StitchSite[], count: number): void {
  for (let j = 0; j < count; j++) {
    const st = sites[j]!;
    pushStitchPath(pts, st);
    if (j < count - 1) pushSurjetLink(pts, st, sites[j + 1]!);
  }
}

/**
 * Le brin libre « avance » dans le tissu le long de E_in -> M -> X_in -> X_surf (feed 0..1) :
 * pas de saut quand le chas progresse sous M puis sort en X.
 */
function pushFedStitchPath(pts: THREE.Vector3[], st: StitchSite, feed: number): void {
  pts.push(skinE(st, THREAD_SURF), skinE(st, -THREAD_IN));
  if (feed <= 0) return;
  const route = [skinE(st, -THREAD_IN), underM(st), skinX(st, -THREAD_IN), skinX(st, THREAD_SURF)];
  const segs = route.length - 1;
  const u = Math.min(1, feed) * segs;
  const full = Math.min(segs, Math.floor(u + 1e-9));
  for (let i = 1; i <= full; i++) pts.push(route[i]!);
  const rem = u - full;
  if (full < segs && rem > 1e-4) pts.push(route[full]!.clone().lerp(route[full + 1]!, rem));
}

/** Courbe souple (Bézier cubique) du dernier point vers `swageWorld` au-dessus de la peau. */
function appendSoftCurve(pts: THREE.Vector3[], swageWorld: THREE.Vector3): void {
  const last = pts[pts.length - 1];
  if (!last) {
    pts.push(swageWorld.clone());
    return;
  }
  const p0 = last.clone();
  const span = p0.distanceTo(swageWorld);
  const archH = Math.min(0.0032, Math.max(0.0012, 0.18 * span));
  const c1 = p0.clone().lerp(swageWorld, 0.3).add(new THREE.Vector3(0, archH, -0.001));
  const c2 = p0.clone().lerp(swageWorld, 0.7).add(new THREE.Vector3(0, archH * 0.7, -0.0014));
  for (let idx = 1; idx <= 5; idx++) {
    const t = idx / 5;
    const mt = 1 - t;
    pts.push(
      new THREE.Vector3()
        .addScaledVector(p0, mt * mt * mt)
        .addScaledVector(c1, 3 * mt * mt * t)
        .addScaledVector(c2, 3 * mt * t * t)
        .addScaledVector(swageWorld, t * t * t),
    );
  }
}

/**
 * Brin libre gravitaire (10 points) : repose près de la peau puis remonte doucement vers le chas.
 * y = max(skinY + 0.6 mm, yBezier - sag). `sagGain` 0 -> 1 : brin tendu -> détendu (pas de saut avec la tension précédente).
 */
function appendGravityStrand(pts: THREE.Vector3[], swageWorld: THREE.Vector3, sagGain: number): void {
  const last = pts[pts.length - 1];
  if (!last) {
    pts.push(swageWorld.clone());
    return;
  }
  const p0 = last.clone();
  const skinY = p0.y - THREAD_SURF;
  const span = p0.distanceTo(swageWorld);
  const sagAmp = Math.min(0.012, 0.45 * span) * Math.max(0, Math.min(1, sagGain));
  for (let i = 1; i <= GRAVITY_STRAND_POINTS; i++) {
    const t = i / GRAVITY_STRAND_POINTS;
    const pt = p0.clone().lerp(swageWorld, t);
    const yRise = p0.y + (swageWorld.y - p0.y) * Math.pow(t, 2.2); // reste bas puis remonte doucement vers le chas
    pt.y = Math.max(skinY + STRAND_SKIN_CLEARANCE, yRise - sagAmp * Math.sin(Math.PI * t));
    if (i === GRAVITY_STRAND_POINTS) pt.copy(swageWorld);
    pts.push(pt);
  }
}

/** Le nœud de départ n'apparaît qu'une fois le 1er point engagé/refermé (aucun point bleu isolé avant le passage du fil). */
export function isStarterKnotVisible(frameFloat: number, closureProg: number): boolean {
  const M = SUTURE_TIMELINE_META;
  return closureProg >= 0.75 || frameFloat >= M.stitchStartFrame + M.tensionStartK;
}

/** Brin libre tendu : `slack` 1 -> 0 en synchro avec Closure_ci. */
function appendTautStrand(pts: THREE.Vector3[], swageWorld: THREE.Vector3, slack: number): void {
  const last = pts[pts.length - 1]!;
  const mid = last.clone().lerp(swageWorld, 0.5);
  mid.y += 0.0011 * slack;
  pts.push(mid, swageWorld.clone());
}

/** Fil depuis le berceau (puis ancré au nœud E_0) jusqu'au chas : phase de prise / transfert, et point 0 avant extraction. */
function cradleThreadPoints(f: number, swageWorld: THREE.Vector3, anchorT: number): THREE.Vector3[] {
  const M = SUTURE_TIMELINE_META;
  const kFree = smoothstep(M.pickupFrame, M.liftEndFrame, f);
  const restTail = new THREE.Vector3(...CRADLE_REST_TAIL_THREE);
  const freeTail = new THREE.Vector3(
    swageWorld.x + 0.05,
    Math.max(0.786, swageWorld.y - 0.048),
    swageWorld.z - 0.02,
  );
  const tEnd = restTail.lerp(freeTail, kFree);
  const first = SUTURE_STITCH_SITES[0];
  if (first && anchorT > 0) {
    // Le brin libre se rattache progressivement au nœud d'arrêt E_0 (même ancrage que buildStarterKnotMesh).
    tEnd.lerp(new THREE.Vector3(first.E[0], first.closedEy + 0.00022, first.E[2]), anchorT);
  }
  const c1 = swageWorld.clone().add(new THREE.Vector3(0.012, -0.028, -0.008));
  const c2 = tEnd.clone().add(new THREE.Vector3(-0.018, 0.012, 0.005));
  const floorY = first && anchorT > 0 ? 0.785 + (first.closedEy + STRAND_SKIN_CLEARANCE - 0.785) * anchorT : 0.785;
  const pts: THREE.Vector3[] = [];
  for (let si = 0; si < 12; si++) {
    const bt = si / 11;
    const omt = 1 - bt;
    const pt = new THREE.Vector3()
      .addScaledVector(tEnd, omt * omt * omt)
      .addScaledVector(c2, 3 * omt * omt * bt)
      .addScaledVector(c1, 3 * omt * bt * bt)
      .addScaledVector(swageWorld, bt * bt * bt);
    pt.y = Math.max(floorY, pt.y);
    pts.push(pt);
  }
  return pts;
}

/**
 * Calcule les points 3D exacts du fil Prolene bleu (berceau -> 9 points surjet).
 * `frameFloat` est l'index de frame 0-based (même indexation que SUTURE_KEYFRAMES / scene-math `frameFloat`).
 *
 * Par point sIdx, avec k = frame locale (0..stitchLen-1) :
 *  - k < extractStartK : le fil relie le dernier point terminé X_{sIdx-1} (ou le nœud E_0 au point 0) à `swageWorld`
 *    par une courbe souple. X_{sIdx} n'est PAS inclus tant que le chas n'est pas passé.
 *  - extractStartK <= k <= extractEndK (rotation circulaire pure) : le fil plonge dans E quand le chas atteint E (a + theta = phiE,
 *    tExt ≈ 0.5), suit le tunnel E -> M -> X en se terminant EXACTEMENT sur `swageWorld` (aucune sortie prématurée en X),
 *    et ne ressort par X qu'une fois le chas arrivé en X (feed = 1) ; ensuite courbe souple vers `swageWorld`.
 *  - k > extractEndK : fil ancré E -> M -> X, brin libre X_surf -> chas qui se tend (slack -> 0) comme Closure_ci.
 */
export function computeContinuousThreadPoints(frameFloat: number, swageWorld: THREE.Vector3): THREE.Vector3[] {
  const M = SUTURE_TIMELINE_META;
  const sites: StitchSite[] = SUTURE_STITCH_SITES;
  const f = Math.max(0, Math.min(M.totalFrames - 1, frameFloat));

  if (sites.length === 0) return cradleThreadPoints(f, swageWorld, 0);

  // Prise du berceau + transfert : le brin libre se rattache au nœud E_0 à l'arrivée sur le premier point.
  if (f < M.stitchStartFrame) {
    return cradleThreadPoints(f, swageWorld, smoothstep(M.liftEndFrame, M.stitchStartFrame - 1, f));
  }

  const nSt = sites.length;
  let sIdx: number;
  let k: number;
  if (f >= M.finStartFrame) {
    sIdx = nSt - 1;
    k = M.stitchLen - 1;
  } else {
    const relF = f - M.stitchStartFrame;
    sIdx = Math.min(nSt - 1, Math.floor(relF / M.stitchLen));
    k = relF - sIdx * M.stitchLen;
  }

  const cur = sites[sIdx]!;
  const inTension = k >= M.tensionStartK;
  // Avancée RÉELLE du chas dans le tunnel E -> M -> X, déduite de l'angle exact a + theta (0 : pas encore en E, 1 : arrivé en X)
  const feed = inTension ? 1 : extractionFeed(cur, k);

  // ── chas pas encore entré en E (k < extractStartK et début d'extraction) : fil libre depuis le dernier point terminé ──
  if (!inTension && feed <= 0) {
    const sagGain = smoothstep(0, M.extractStartK - 1, k); // 0 au k=0 : continuité avec le brin tendu du transfert
    if (sIdx === 0) {
      const first = sites[0]!;
      const pts0: THREE.Vector3[] = [new THREE.Vector3(first.E[0], first.closedEy + 0.00022, first.E[2])];
      appendGravityStrand(pts0, swageWorld, sagGain);
      return pts0;
    }
    const pts: THREE.Vector3[] = [];
    pushCompletedStitches(pts, sites, sIdx);
    appendGravityStrand(pts, swageWorld, sagGain);
    return pts;
  }

  // ── Fil ancré dans le tissu : points terminés + lien de surjet vers E_{sIdx} + E -> M -> X selon l'avancée ──
  const pts: THREE.Vector3[] = [];
  pushCompletedStitches(pts, sites, sIdx);
  if (sIdx > 0) pushSurjetLink(pts, sites[sIdx - 1]!, cur);

  if (inTension) {
    // Tension / cinch : ancré E -> M -> X, brin libre qui se tend (slack -> 0) en synchro avec Closure_ci
    pushFedStitchPath(pts, cur, 1);
    const tension = smootherstep01((k - M.extractEndK) / (M.tensionEndK - M.extractEndK));
    appendTautStrand(pts, swageWorld, 1 - tension);
    return pts;
  }

  // Extraction circulaire pure : tant que le chas est dans le tunnel (feed < 1) le fil le suit sous la peau et se termine
  // EXACTEMENT sur le chas ; il ne ressort en X qu'une fois le chas arrivé en X, puis remonte en courbe souple vers lui.
  pushFedStitchPath(pts, cur, feed);
  if (feed < 1) pts.push(swageWorld.clone());
  else appendSoftCurve(pts, swageWorld);
  return pts;
}
