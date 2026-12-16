import * as THREE from "three";
import {
  BLENDER_NEEDLE_PARAMS,
  CRADLE_REST_TAIL_THREE,
  SUTURE_STITCH_SITES,
  type StitchSite,
} from "./suture-timeline";

const Q_RX_MINUS_90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const smoothstep = (a: number, b: number, x: number): number => {
  const span = b - a;
  const t = Math.abs(span) > 1e-8 ? Math.max(0, Math.min(1, (x - a) / span)) : x >= b ? 1 : 0;
  return t * t * (3 - 2 * t);
};

const easeOutPow = (a: number, b: number, x: number, p = 1.55): number => {
  const span = b - a;
  const t = Math.abs(span) > 1e-8 ? Math.max(0, Math.min(1, (x - a) / span)) : x >= b ? 1 : 0;
  return 1 - Math.pow(1 - t, p);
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
  const N = 32;
  for (let i = 0; i < N; i++) {
    const a = (1 - i / (N - 1)) * ARC_SPAN;
    pts.push(new THREE.Vector3(0, R * Math.sin(a), -R * Math.cos(a)));
  }

  const tubeGeom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, WIRE_R, 10, false);
  const tubeMesh = new THREE.Mesh(tubeGeom, mat);
  tubeMesh.castShadow = true;
  needleInner.add(tubeMesh);

  // Pointe conique effilée identique à build_pro_needle() dans Blender (axe -Y Blender)
  const coneGeom = new THREE.ConeGeometry(WIRE_R * 1.12, 0.0038, 12);
  const coneMesh = new THREE.Mesh(coneGeom, mat);
  coneMesh.position.set(0, -0.0017, -R);
  coneMesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  coneMesh.castShadow = true;
  needleInner.add(coneMesh);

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
    color: "#0522B8",
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.25,
    bumpMap: bump,
    bumpScale: 0.00018,
  });

  return {
    material,
    dispose: () => {
      bump.dispose();
      material.dispose();
    },
  };
}

/** Construit le nœud chirurgical d'arrêt double-passe 3D réel au point E_0 (point d'entrée côté robot). */
export function buildStarterKnotMesh(material: THREE.Material): {
  knotMesh: THREE.Mesh;
  dispose: () => void;
} {
  const first = SUTURE_STITCH_SITES[0];
  const k0 = first ? new THREE.Vector3(first.E[0], first.E[1] + 0.0003, first.E[2]) : new THREE.Vector3(2.7178, 0.8798, -2.0276);
  // Coordonnées relatives converties Blender (dx, dy, dz) -> Three.js (dx, dz, -dy)
  const offsets: [number, number, number][] = [
    [0.0018, 0.0001, -0.0008],
    [0.0006, 0.0006, -0.0015],
    [-0.0008, 0.0008, -0.0004],
    [-0.0012, 0.0004, 0.0009],
    [0.0006, 0.0007, 0.0012],
    [0.0014, 0.0003, -0.0003],
    [0.0, 0.0002, 0.0],
  ];
  const pts = offsets.map((o) => new THREE.Vector3(k0.x + o[0], k0.y + o[1], k0.z + o[2]));
  const geom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.00048, 7, false);
  const knotMesh = new THREE.Mesh(geom, material);
  knotMesh.name = "SURGISUTURE_Starter_Knot";
  knotMesh.visible = false;
  knotMesh.castShadow = true;

  return {
    knotMesh,
    dispose: () => {
      knotMesh.removeFromParent();
      geom.dispose();
    },
  };
}

/**
 * Ajoute au maillage silicone `V10 • Ouverture du silicone` :
 * 1) érythème micro-vasculaire aux points d'entrée/sortie & chaleur le long des berges (vertex colors),
 * 2) micro-pores dermiques en roughness/bump,
 * 3) indentation Pucker (-0,42 mm) intégrée directement dans les morph targets Closure_09..01.
 */
export function enhanceSiliconeDermalRealism(sil: THREE.Mesh): (() => void) | null {
  const geom = sil.geometry;
  if (!geom || geom.userData.__v3DermalEnhanced) return null;
  geom.userData.__v3DermalEnhanced = true;

  sil.updateMatrixWorld(true);
  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return null;

  const vCount = posAttr.count;
  const worldPos = new Array<THREE.Vector3>(vCount);
  const v = new THREE.Vector3();
  const colors = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(sil.matrixWorld);
    worldPos[i] = v.clone();

    let dPunct = 1.0;
    for (const st of SUTURE_STITCH_SITES) {
      const dE = Math.hypot(v.x - st.E[0], v.y - st.E[1], v.z - st.E[2]);
      const dX = Math.hypot(v.x - st.X[0], v.y - st.X[1], v.z - st.X[2]);
      dPunct = Math.min(dPunct, dE, dX);
    }
    const pTint = dPunct < 0.0024 ? Math.pow(Math.max(0, 1 - dPunct / 0.0024), 1.6) : 0;
    const inX = v.x >= 2.565 && v.x <= 2.725;
    const dSlit = inX ? Math.abs(v.z + 2.022) : 0.05;
    const lipTint = inX && dSlit < 0.0055 ? Math.pow(Math.max(0, 1 - dSlit / 0.0055), 2.0) : 0;

    colors[i * 3] = 1.0 - 0.1 * lipTint - 0.18 * pTint;
    colors[i * 3 + 1] = 1.0 - 0.34 * lipTint - 0.55 * pTint;
    colors[i * 3 + 2] = 1.0 - 0.36 * lipTint - 0.55 * pTint;
  }

  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  // Injecter le léger pincement dermique (-0,42 mm) dans Closure_01..09 (sans consommer de slot morph supplémentaire)
  const dict = sil.morphTargetDictionary;
  const morphPositions = geom.morphAttributes.position as THREE.BufferAttribute[] | undefined;
  if (dict && morphPositions) {
    const invMat3 = new THREE.Matrix3().setFromMatrix4(sil.matrixWorld.clone().invert());
    const deltaW = new THREE.Vector3();
    const deltaL = new THREE.Vector3();
    for (const st of SUTURE_STITCH_SITES) {
      const mIdx = dict[`Closure_${String(st.ci).padStart(2, "0")}`];
      const attr = mIdx !== undefined ? morphPositions[mIdx] : undefined;
      if (!attr) continue;
      for (let i = 0; i < vCount; i++) {
        const wp = worldPos[i]!;
        const dE = Math.hypot(wp.x - st.E[0], wp.y - st.E[1], wp.z - st.E[2]);
        const dX = Math.hypot(wp.x - st.X[0], wp.y - st.X[1], wp.z - st.X[2]);
        const dMin = Math.min(dE, dX);
        if (dMin < 0.0065) {
          const fall = 0.5 * (1 + Math.cos((Math.PI * dMin) / 0.0065));
          const midZ = (st.E[2] + st.X[2]) * 0.5;
          deltaW.set(0, -0.00042 * fall, (midZ - wp.z) * 0.06 * fall);
          deltaL.copy(deltaW).applyMatrix3(invMat3);
          attr.setXYZ(
            i,
            attr.getX(i) + deltaL.x,
            attr.getY(i) + deltaL.y,
            attr.getZ(i) + deltaL.z,
          );
        }
      }
      attr.needsUpdate = true;
    }
  }

  // Texture micro-pores dermiques 128x128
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
  poreTex.repeat.set(14, 14);

  const mats = Array.isArray(sil.material) ? sil.material : [sil.material];
  for (const m of mats) {
    if (m instanceof THREE.MeshStandardMaterial) {
      m.vertexColors = true;
      m.roughness = 0.62;
      m.bumpMap = poreTex;
      m.bumpScale = 0.00018;
      m.needsUpdate = true;
    }
  }

  return () => poreTex.dispose();
}

/** Calcule les points 3D exacts du fil bleu continu (berceau -> 9 points surjet) synchronisés sur Blender V3. */
export function computeContinuousThreadPoints(frameFloat: number, swageWorld: THREE.Vector3): THREE.Vector3[] {
  const f = frameFloat + 1; // 1..360 identique à animate_suture_v3.py
  const pts: THREE.Vector3[] = [];

  if (f <= 74) {
    const kFree = smoothstep(45, 56, f);
    const restTail = new THREE.Vector3(...CRADLE_REST_TAIL_THREE);
    const freeTail = new THREE.Vector3(
      swageWorld.x + 0.05,
      Math.max(0.786, swageWorld.y - 0.048),
      swageWorld.z - 0.02,
    );
    const tEnd = restTail.lerp(freeTail, kFree);
    const c1 = swageWorld.clone().add(new THREE.Vector3(0.012, -0.028, -0.008));
    const c2 = tEnd.clone().add(new THREE.Vector3(-0.018, 0.012, 0.005));
    for (let si = 0; si < 12; si++) {
      const bt = si / 11;
      const omt = 1 - bt;
      const pt = new THREE.Vector3()
        .addScaledVector(tEnd, omt * omt * omt)
        .addScaledVector(c2, 3 * omt * omt * bt)
        .addScaledVector(c1, 3 * omt * bt * bt)
        .addScaledVector(swageWorld, bt * bt * bt);
      pt.y = Math.max(0.785, pt.y);
      pts.push(pt);
    }
    return pts;
  }

  const STITCH_FRAMES = 30;
  let sIdx = 0;
  let uIdx = 0;
  if (f > 344) {
    sIdx = 8;
    uIdx = 1;
  } else {
    const relF = Math.min(9 * STITCH_FRAMES - 1, Math.max(0, f - 75));
    sIdx = Math.min(8, Math.floor(relF / STITCH_FRAMES));
    uIdx = (relF - sIdx * STITCH_FRAMES) / (STITCH_FRAMES - 1);
  }

  if (sIdx === 0 && uIdx < 0.13) {
    return computeContinuousThreadPoints(73, swageWorld);
  }

  const sites: StitchSite[] = SUTURE_STITCH_SITES;
  const s0 = sites[0]!;
  pts.push(new THREE.Vector3(s0.E[0], s0.E[1] + 0.0002, s0.E[2]));

  for (let k = 0; k < sIdx; k++) {
    const st = sites[k]!;
    const nx = sites[k + 1]!;
    const pE = new THREE.Vector3(st.E[0], st.E[1] + 0.0007, st.E[2]);
    const pM = new THREE.Vector3(st.M[0], st.zs - 0.0032, st.M[2]);
    const pX = new THREE.Vector3(st.X[0], st.X[1] + 0.0007, st.X[2]);
    pts.push(pE, pM, pX);

    const nxE = new THREE.Vector3(nx.E[0], nx.E[1] + 0.0007, nx.E[2]);
    for (const frac of [0.15, 0.35, 0.5, 0.65, 0.85]) {
      const pt = pX.clone().lerp(nxE, frac);
      const skinY = Math.max(st.zs + (nx.zs - st.zs) * frac, pX.y + (nxE.y - pX.y) * frac);
      pt.y = skinY + 0.0012 + 0.0015 * Math.sin(frac * Math.PI);
      pts.push(pt);
    }
  }

  const curSt = sites[sIdx]!;
  if (uIdx < 0.13) {
    const lastPt = pts[pts.length - 1]!;
    const midSlack = lastPt.clone().lerp(swageWorld, 0.5).add(new THREE.Vector3(0, -0.003, -0.003));
    pts.push(midSlack, swageWorld);
  } else if (uIdx < 0.76) {
    pts.push(new THREE.Vector3(curSt.E[0], curSt.E[1] + 0.0007, curSt.E[2]));
    if (uIdx > 0.28) pts.push(new THREE.Vector3(curSt.M[0], curSt.zs - 0.0032, curSt.M[2]));
    if (uIdx > 0.48) pts.push(new THREE.Vector3(curSt.X[0], curSt.X[1] + 0.0007, curSt.X[2]));
    const p0 = pts[pts.length - 1]!.clone();
    const span = p0.distanceTo(swageWorld);
    const archH = Math.min(0.0045, Math.max(0.0018, 0.22 * span));
    const c1 = p0.clone().lerp(swageWorld, 0.3).add(new THREE.Vector3(0, archH, -0.0012));
    const c2 = p0.clone().lerp(swageWorld, 0.7).add(new THREE.Vector3(0, archH * 0.75, -0.0018));
    for (let idx = 1; idx <= 5; idx++) {
      const t = idx / 5;
      const mt = 1 - t;
      const pt = new THREE.Vector3()
        .addScaledVector(p0, mt * mt * mt)
        .addScaledVector(c1, 3 * mt * mt * t)
        .addScaledVector(c2, 3 * mt * t * t)
        .addScaledVector(swageWorld, t * t * t);
      pts.push(pt);
    }
  } else {
    const tautK = easeOutPow(0.76, 0.9, uIdx, 1.55);
    const pE = new THREE.Vector3(curSt.E[0], curSt.E[1] + 0.0007, curSt.E[2]);
    const pM = new THREE.Vector3(curSt.M[0], curSt.zs - 0.0032, curSt.M[2]);
    const pX = new THREE.Vector3(curSt.X[0], curSt.X[1] + 0.0008, curSt.X[2]);
    pts.push(pE, pM, pX);
    const pullMid = pX.clone().lerp(swageWorld, 0.5);
    pullMid.y += 0.002 * (1 - tautK);
    pts.push(pullMid, swageWorld);
  }

  return pts;
}
