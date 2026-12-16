import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Html, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useStore } from "@/store";
import { JOINT_NAMES } from "@/contracts";
import { VISION_LIVE_URL } from "@/config/live-urls";
import { filterDetections } from "@/features/screen0/filter";
import { WallMonitorTexture } from "./WallCanvasTexture";
import { fitCurvedMonitorScreen } from "./curved-screen";
import { computeClosureWeightsDescending, computeSurgicalStitchPose, resolveActiveCameraPose } from "./scene-math";
import {
  buildStarterKnotMesh,
  buildSurgicalNeedleRig,
  computeContinuousThreadPoints,
  createBraidedSutureMaterial,
  enhanceSiliconeDermalRealism,
} from "./suture-realism";

useGLTF.setDecoderPath("/draco/");

const DEFAULT_MODELS = {
  salle: "/models/web_salle.glb",
  robot: "/models/web_robot.glb",
  patient: "/models/web_patient.glb",
  cradle: "/models/web_cradle.glb",
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const TABLE_CAMERA_POS: [number, number, number] = [2.731, 1.556, -2.051];
const TABLE_CAMERA_TARGET: [number, number, number] = [2.731, 0.88, -2.052];

const isForegroundShadowCaster = (name: string): boolean => {
  const n = name.toLowerCase();
  if (
    n.includes("muscular_") ||
    n.includes("female_") ||
    n.startsWith("body_") ||
    n.includes("salle_architecture") ||
    n.includes("cadre") ||
    n.includes("vitrine") ||
    n.includes("armoire") ||
    n.includes("plafond") ||
    n.includes("mur") ||
    n.includes("plinthe") ||
    n.includes("podium") ||
    n === "sol"
  ) {
    return false;
  }
  return (
    n.includes("infirmi") ||
    n.includes("uniform") ||
    n.includes("doct") ||
    n.includes("chaise") ||
    n.includes("chair") ||
    n.includes("plateau") ||
    n.includes("table") ||
    n.includes("chariot") ||
    n.includes("main gauche") ||
    n.includes("hand") ||
    n.includes("foot") ||
    n.includes("coussin") ||
    n.includes("accoudoir") ||
    n.includes("cube.001") ||
    n.includes("mesh_0") ||
    n.includes("clavier")
  );
};

function SurgicalRoomModels() {
  const sceneConfig = useStore((s) => s.scene);
  const adapter = useStore((s) => s.adapter);
  const threshold = useStore((s) => s.threshold);
  const sensitivity = useStore((s) => s.sensitivity);
  const annotations = useStore((s) => s.annotations);
  const sutureProgress = useStore((s) => s.sutureProgress);
  const twinJoints = useStore((s) => s.twinJoints);
  const twinGripper = useStore((s) => s.twinGripper);
  const visionRgb = useStore((s) => s.snapshot.visionImages?.rgb ?? null);
  const cameraFps = useStore((s) => s.snapshot.camera.fps ?? null);

  const urls = {
    salle: sceneConfig?.models?.salle ?? DEFAULT_MODELS.salle,
    robot: sceneConfig?.models?.robot ?? DEFAULT_MODELS.robot,
    patient: sceneConfig?.models?.patient ?? DEFAULT_MODELS.patient,
  };

  const salle = useGLTF(urls.salle);
  const robot = useGLTF(urls.robot);
  const patient = useGLTF(urls.patient);
  const cradle = useGLTF(DEFAULT_MODELS.cradle);
  const lmBase = useTexture("/models/lm_salle.png");
  const tableScreenRef = useRef<THREE.Mesh | null>(null);
  const wallGroupRef = useRef<THREE.Group | null>(null);
  const liveUntilRef = useRef<number>(0);
  const lastFeedRenderRef = useRef<number>(0);

  const tableFeed = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(768, 404, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    // Les UV glTF ont v=0 en haut, et wallLiveGeo inverse ses UVs pour partager le même framebuffer
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rt.texture.repeat.set(1, -1);
    rt.texture.offset.set(0, 1);
    rt.texture.needsUpdate = true;
    const cam = new THREE.PerspectiveCamera(27.5, 0.518 / 0.272, 0.05, 8);
    cam.up.set(0, 0, -1);
    cam.position.set(...TABLE_CAMERA_POS);
    cam.lookAt(...TABLE_CAMERA_TARGET);
    cam.updateMatrixWorld(true);
    const mat = new THREE.MeshBasicMaterial({
      map: rt.texture,
      toneMapped: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    return { rt, cam, mat };
  }, []);

  const wallLiveGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.77125, 0.99682);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setY(i, 1 - uv.getY(i));
      }
      uv.needsUpdate = true;
    }
    return g;
  }, []);

  useEffect(() => () => wallLiveGeo.dispose(), [wallLiveGeo]);

  useEffect(() => {
    return () => {
      tableFeed.rt.dispose();
      tableFeed.mat.dispose();
    };
  }, [tableFeed]);

  const { lmCh0, lmCh1 } = useMemo(() => {
    lmBase.flipY = false;
    lmBase.colorSpace = THREE.SRGBColorSpace;
    lmBase.anisotropy = 4;
    lmBase.needsUpdate = true;
    const ch0 = lmBase.clone();
    ch0.channel = 0;
    ch0.needsUpdate = true;
    const ch1 = lmBase.clone();
    ch1.channel = 1;
    ch1.needsUpdate = true;
    return { lmCh0: ch0, lmCh1: ch1 };
  }, [lmBase]);

  // Calibration matériaux + Lightmap GI Cycles Option 2 + flux caméra live sur moniteur table
  useMemo(() => {
    tableScreenRef.current = null;
    let monitorBodyMesh: THREE.Mesh | null = null;
    const applyMaterials = (root: THREE.Object3D, enableLm: boolean, isSalle: boolean) => {
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (isSalle && obj.name === "Mesh_0") {
          monitorBodyMesh = obj;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        let isGlass = false;
        let isEmitter = false;
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m) continue;
          const mn = m.name ?? "";
          if (
            mn.includes("Vitrage") ||
            mn.includes("Vitre") ||
            mn.includes("Verre") ||
            mn === "Tableau_Circ_Verre"
          ) {
            isGlass = true;
            if ("transparent" in m) {
              m.transparent = true;
              m.opacity = mn.includes("Vitre") ? 0.14 : 0.2;
              m.depthWrite = false;
            }
            if ("roughness" in m && typeof m.roughness === "number") m.roughness = 0.05;
            if ("metalness" in m && typeof m.metalness === "number") m.metalness = 0.08;
            if ("envMapIntensity" in m) m.envMapIntensity = 1.6;
            m.needsUpdate = true;
          } else if (mn.startsWith("DefaultMaterial")) {
            if ("transparent" in m) m.transparent = false;
            if ("depthWrite" in m) m.depthWrite = true;
            if ("alphaTest" in m) m.alphaTest = 0.45;
            if ("side" in m) m.side = THREE.DoubleSide;
            if ("envMapIntensity" in m) m.envMapIntensity = 0.85;
            m.needsUpdate = true;
          } else if (
            mn.includes("Diffuseur_Plafond") ||
            mn.includes("Diffuseur_Sous_Armoires") ||
            mn === "Plafond_Dalles_Gris_Clair"
          ) {
            isEmitter = true;
            if ("emissiveIntensity" in m) m.emissiveIntensity = 1.15;
          } else if (mn.includes("Illustration pédagogique") || obj.name.includes("illustration fixe")) {
            isEmitter = true;
            tableScreenRef.current = obj;
            if (Array.isArray(obj.material)) {
              obj.material[i] = tableFeed.mat;
            } else {
              obj.material = tableFeed.mat;
            }
          } else {
            if (enableLm && "aoMap" in m && m.aoMap && "lightMap" in m) {
              const std = m as THREE.MeshStandardMaterial;
              const ch = std.aoMap?.channel ?? 0;
              std.aoMap = null;
              std.lightMap = ch === 1 ? lmCh1 : lmCh0;
              std.lightMapIntensity = 1.5;
              if (std.metalness < 0.5) std.envMapIntensity = 0.35;
              std.needsUpdate = true;
            } else if (
              obj.name.includes("Coulisseau_et_mors") &&
              m instanceof THREE.MeshStandardMaterial &&
              m.color.r < 0.08
            ) {
              // Acier chirurgical usiné identique à Blender V3 (évite les mors noirs bouchés)
              m.color.setRGB(0.15, 0.17, 0.2);
              m.metalness = 0.88;
              m.roughness = 0.26;
              m.envMapIntensity = 1.3;
              m.needsUpdate = true;
            } else if ("metalness" in m && typeof m.metalness === "number" && m.metalness > 0.7) {
              if ("envMapIntensity" in m) m.envMapIntensity = 1.25;
            } else if ("envMapIntensity" in m) {
              m.envMapIntensity = 0.78;
            }
          }
        }
        obj.castShadow = !isGlass && !isEmitter && (!isSalle || isForegroundShadowCaster(obj.name));
        obj.receiveShadow = !isGlass && !isEmitter;
      });
    };
    applyMaterials(salle.scene, true, true);
    if (tableScreenRef.current && monitorBodyMesh) {
      fitCurvedMonitorScreen(tableScreenRef.current, monitorBodyMesh);
    }
    applyMaterials(robot.scene, false, false);
    applyMaterials(patient.scene, false, false);
    applyMaterials(cradle.scene, false, false);
  }, [salle.scene, robot.scene, patient.scene, cradle.scene, lmCh0, lmCh1, tableFeed]);

  // Calcule la position exacte du moniteur mural 2,18 × 1,18 m depuis Tableau_Circ_Backplate
  const wallPos = useMemo<[number, number, number]>(() => {
    let found: THREE.Object3D | undefined;
    salle.scene.traverse((obj) => {
      const nm = obj.name;
      if (
        nm === "Tableau_Anatomie_Circulatoire" ||
        nm === "Tableau_Circ_Vitre" ||
        nm.startsWith("circulatory_system_Anatomy") ||
        nm.startsWith("Arrows_M_circulatory")
      ) {
        obj.visible = false;
      }
      if (nm === "Tableau_Circ_Backplate") found = obj;
    });
    if (found) {
      salle.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(found);
      const c = new THREE.Vector3();
      box.getCenter(c);
      return [c.x, c.y, c.z + 0.125];
    }
    return [3.44, 2.14, -5.365];
  }, [salle.scene]);

  // Texture dynamique temps réel de l'écran mural
  const wallMonitor = useMemo(() => new WallMonitorTexture(), []);
  useEffect(() => () => wallMonitor.dispose(), [wallMonitor]);

  useEffect(() => {
    const all = adapter.getWallDetections();
    const shown = filterDetections(all, threshold, sensitivity);
    const snap = adapter.getSnapshot();
    wallMonitor.update({
      detections: shown,
      totalCount: all.length,
      threshold,
      annotations,
      simulation: adapter.kind === "mock",
      modelName: snap.observation.model,
      sutureProgress,
      liveRgbUrl: visionRgb,
      liveFps: cameraFps,
      transparentCutout: true,
      visionLiveHtml: !visionRgb,
    });
  }, [adapter, threshold, sensitivity, annotations, sutureProgress, wallMonitor, visionRgb, cameraFps]);

  // Références robot : pivots J1..J6 (axe local calculé depuis axis_world du GLB), pince, silicone morphs, fils Thread_01..09
  const robotRefs = useMemo(() => {
    const pivots: { obj: THREE.Object3D; baseQuat: THREE.Quaternion; localAxis: THREE.Vector3 }[] = [];
    const threads: (THREE.Object3D | null)[] = Array(9).fill(null);
    const siliconeMeshes: THREE.Mesh[] = [];
    let pinceCtrl: THREE.Object3D | null = null;
    let jaw1: { obj: THREE.Object3D; basePos: THREE.Vector3 } | null = null;
    let jaw2: { obj: THREE.Object3D; basePos: THREE.Vector3 } | null = null;

    robot.scene.updateMatrixWorld(true);
    const map = new Map<string, THREE.Object3D>();
    robot.scene.traverse((o) => {
      map.set(o.name, o);
      if (o instanceof THREE.Mesh && o.morphTargetDictionary && "Closure_01" in o.morphTargetDictionary) {
        siliconeMeshes.push(o);
      }
    });

    // Restaurer d'abord la pose CAD zéro sur le singleton useGLTF (évite toute double-rotation lors d'un remount/HMR)
    for (const jn of JOINT_NAMES) {
      const o = map.get(jn);
      if (!o) continue;
      if (!o.userData.__v3RestQuat) {
        o.userData.__v3RestQuat = o.quaternion.clone();
      } else {
        o.quaternion.copy(o.userData.__v3RestQuat as THREE.Quaternion);
      }
    }
    const j1Obj = map.get("P_12_Coulisseau_et_mors_1");
    const j2Obj = map.get("P_12_Coulisseau_et_mors_2");
    for (const jObj of [j1Obj, j2Obj]) {
      if (!jObj) continue;
      if (!jObj.userData.__v3RestPos) {
        jObj.userData.__v3RestPos = jObj.position.clone();
      } else {
        jObj.position.copy(jObj.userData.__v3RestPos as THREE.Vector3);
      }
    }
    robot.scene.updateMatrixWorld(true);

    const wQuat = new THREE.Quaternion();
    for (const jn of JOINT_NAMES) {
      const o = map.get(jn);
      if (!o) continue;
      const baseQuat = (o.userData.__v3RestQuat as THREE.Quaternion).clone();
      let localAxis = o.userData.__v3LocalAxis as THREE.Vector3 | undefined;
      if (!localAxis) {
        localAxis = new THREE.Vector3(0, 1, 0);
        const aw = o.userData?.axis_world as [number, number, number] | undefined;
        if (Array.isArray(aw) && aw.length === 3) {
          // Conversion axe monde Blender (X, Y, Z) -> Three.js (X, Z, -Y), puis projection dans le repère local du pivot au repos
          const worldThree = new THREE.Vector3(aw[0], aw[2], -aw[1]).normalize();
          o.getWorldQuaternion(wQuat);
          localAxis = worldThree.applyQuaternion(wQuat.invert()).normalize();
        }
        o.userData.__v3LocalAxis = localAxis.clone();
      }
      pivots.push({ obj: o, baseQuat, localAxis: localAxis.clone() });
    }
    for (let i = 1; i <= 9; i++) {
      threads[i - 1] = map.get(`Thread_${String(i).padStart(2, "0")}`) ?? null;
    }
    pinceCtrl = map.get("Pince_Controller") ?? null;
    if (j1Obj) jaw1 = { obj: j1Obj, basePos: (j1Obj.userData.__v3RestPos as THREE.Vector3).clone() };
    if (j2Obj) jaw2 = { obj: j2Obj, basePos: (j2Obj.userData.__v3RestPos as THREE.Vector3).clone() };

    // Mesure monde réelle des faces internes des mors (évite le signe local inversé J1/J2)
    let j1Sign = -1;
    let restPadGap = 0.00505;
    if (j1Obj && j2Obj) {
      const b1 = new THREE.Box3().setFromObject(j1Obj);
      const b2 = new THREE.Box3().setFromObject(j2Obj);
      j1Sign = b1.max.x < b2.min.x ? -1 : 1;
      restPadGap = Math.max(0.0015, Math.abs(b2.min.x - b1.max.x));
    }

    const dermalCleanups: (() => void)[] = [];
    for (const sil of siliconeMeshes) {
      const clean = enhanceSiliconeDermalRealism(sil);
      if (clean) dermalCleanups.push(clean);
    }

    const needleRig = buildSurgicalNeedleRig();
    const braidedThread = createBraidedSutureMaterial();
    const starterKnot = buildStarterKnotMesh(braidedThread.material);

    const cradleRestParts: THREE.Object3D[] = [];
    cradle.scene.traverse((o) => {
      if (o.name.includes("Aiguille") || o.name.includes("Fil_Suture")) {
        cradleRestParts.push(o);
      }
    });

    const heldThreadMesh = new THREE.Mesh(new THREE.BufferGeometry(), braidedThread.material);
    heldThreadMesh.name = "SURGISUTURE_Dynamic_Thread";
    heldThreadMesh.visible = false;
    heldThreadMesh.castShadow = true;

    return {
      pivots,
      threads,
      siliconeMeshes,
      pinceCtrl,
      jaw1,
      jaw2,
      j1Sign,
      restPadGap,
      needleRig,
      starterKnot,
      braidedThread,
      dermalCleanups,
      cradleRestParts,
      heldThreadMesh,
    };
  }, [robot.scene, cradle.scene]);

  useEffect(
    () => () => {
      robotRefs.pivots.forEach((p) => p.obj.quaternion.copy(p.baseQuat));
      if (robotRefs.jaw1) robotRefs.jaw1.obj.position.copy(robotRefs.jaw1.basePos);
      if (robotRefs.jaw2) robotRefs.jaw2.obj.position.copy(robotRefs.jaw2.basePos);
      robotRefs.needleRig.dispose();
      robotRefs.starterKnot.dispose();
      robotRefs.heldThreadMesh.geometry.dispose();
      robotRefs.braidedThread.dispose();
      robotRefs.dermalCleanups.forEach((fn) => fn());
    },
    [robotRefs],
  );

  // Applique J1..J6, préhension berceau, aiguille + nœud + fil continu V3, Closure_09..01 et mors calibrés
  useEffect(() => {
    const qDelta = new THREE.Quaternion();
    robotRefs.pivots.forEach((p, idx) => {
      const deg = twinJoints[idx] ?? 0;
      qDelta.setFromAxisAngle(p.localAxis, THREE.MathUtils.degToRad(deg));
      p.obj.quaternion.copy(p.baseQuat).multiply(qDelta);
    });
    robot.scene.updateMatrixWorld(true);

    const pose = computeSurgicalStitchPose(sutureProgress);
    // Aligné sur Blender V3: held dès f=45 (progress >= 1.10)
    const isHeld = pose.held && sutureProgress >= 1.1;

    // Fermeture synchronisée dans l'ordre du surjet réel (Closure_09 côté robot en 1er -> Closure_01 en 9e)
    const closures = computeClosureWeightsDescending(pose.closureProg);
    for (const sil of robotRefs.siliconeMeshes) {
      if (sil.morphTargetDictionary && sil.morphTargetInfluences) {
        for (let i = 1; i <= 9; i++) {
          const key = `Closure_${String(i).padStart(2, "0")}`;
          const mIdx = sil.morphTargetDictionary[key];
          if (mIdx !== undefined) sil.morphTargetInfluences[mIdx] = closures[i - 1] ?? 0;
        }
      }
    }
    // Masquer les fils statiques Thread_01..09 quand le fil continu dynamique bleu est tracé
    robotRefs.threads.forEach((t) => {
      if (t) t.visible = false;
    });

    // Bascule propre berceau (Cradle_Aiguille_Courbe + Fil) <-> aiguille + nœud + fil V3
    robotRefs.cradleRestParts.forEach((part) => {
      part.visible = !isHeld;
    });
    robotRefs.needleRig.needleRoot.visible = isHeld;
    robotRefs.starterKnot.knotMesh.visible = isHeld && pose.frameFloat >= 78;

    if (isHeld) {
      const swageWorld = new THREE.Vector3();
      robotRefs.needleRig.swageWorldForPose(pose.needlePosThree, pose.needleQuatBlender, swageWorld);
      const pts = computeContinuousThreadPoints(pose.frameFloat, swageWorld);
      if (pts.length >= 2) {
        const prevGeom = robotRefs.heldThreadMesh.geometry;
        robotRefs.heldThreadMesh.geometry = new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pts),
          Math.max(24, pts.length * 3),
          0.00072,
          6,
          false,
        );
        prevGeom.dispose();
        robotRefs.heldThreadMesh.visible = true;
      } else {
        robotRefs.heldThreadMesh.visible = false;
      }
    } else {
      robotRefs.heldThreadMesh.visible = false;
    }

    if (robotRefs.pinceCtrl) {
      robotRefs.pinceCtrl.userData.Ouverture = twinGripper;
    }
    const targetGap = 0.00128 * (1 - twinGripper) + 0.0124 * twinGripper;
    const jawSlide = 0.5 * (targetGap - robotRefs.restPadGap);
    if (robotRefs.jaw1) {
      robotRefs.jaw1.obj.position.set(
        robotRefs.jaw1.basePos.x + robotRefs.j1Sign * jawSlide,
        robotRefs.jaw1.basePos.y,
        robotRefs.jaw1.basePos.z,
      );
    }
    if (robotRefs.jaw2) {
      robotRefs.jaw2.obj.position.set(
        robotRefs.jaw2.basePos.x - robotRefs.j1Sign * jawSlide,
        robotRefs.jaw2.basePos.y,
        robotRefs.jaw2.basePos.z,
      );
    }
    liveUntilRef.current = Math.max(liveUntilRef.current, performance.now() + 350);
  }, [robot.scene, robotRefs, twinJoints, sutureProgress, twinGripper]);

  useEffect(() => {
    liveUntilRef.current = Math.max(liveUntilRef.current, performance.now() + 2500);
  }, [salle.scene, robot.scene, patient.scene, cradle.scene]);

  useFrame(({ gl, scene }) => {
    const scr = tableScreenRef.current;
    const wallGrp = wallGroupRef.current;
    const now = performance.now();
    const minInterval = now <= liveUntilRef.current ? 45 : 140;
    if (now - lastFeedRenderRef.current < minInterval) return;
    lastFeedRenderRef.current = now;
    const prevTarget = gl.getRenderTarget();
    const prevShadowAuto = gl.shadowMap.autoUpdate;
    if (scr) scr.visible = false;
    if (wallGrp) wallGrp.visible = false;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(tableFeed.rt);
    gl.clear();
    gl.render(scene, tableFeed.cam);
    gl.setRenderTarget(prevTarget);
    gl.shadowMap.autoUpdate = prevShadowAuto;
    if (scr) scr.visible = true;
    if (wallGrp) wallGrp.visible = true;
  });

  return (
    <group>
      <primitive object={salle.scene} />
      <primitive object={robot.scene} />
      <primitive object={patient.scene} />
      <primitive object={cradle.scene} />
      <primitive object={robotRefs.needleRig.needleRoot} />
      <primitive object={robotRefs.starterKnot.knotMesh} />
      <primitive object={robotRefs.heldThreadMesh} />
      {/* Écran mural numérique 2,18 × 1,18 m cliquable → flux 3D direct ou Isaac Sim RGB */}
      <group
        ref={wallGroupRef}
        position={wallPos}
        name="SURGISUTURE_Wall_Monitor"
        onClick={(e) => {
          e.stopPropagation();
          useStore.getState().openDrawer("wallcam");
          useStore.getState().pushToast("Flux Caméra RGB Robot (/suture/analyze_frame) ouvert.");
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <mesh position={[0, 0, 0.003]}>
          <planeGeometry args={[2.18, 1.18]} />
          <meshBasicMaterial map={wallMonitor.texture} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {!visionRgb && (
          <Html
            transform
            distanceFactor={0.8516}
            position={[0, -0.00639, 0.004]}
            zIndexRange={[2, 1]}
            pointerEvents="none"
            style={{
              width: "824px",
              height: "460px",
              borderRadius: "12px",
              overflow: "hidden",
              pointerEvents: "none",
              background: "#040E14",
              border: "1px solid rgba(20, 195, 142, 0.55)",
              boxSizing: "border-box",
            }}
          >
            <div
              id="suture-live-view-wall"
              style={{
                width: "824px",
                height: "460px",
                borderRadius: "12px",
                overflow: "hidden",
                pointerEvents: "none",
                background: "#040E14",
                position: "relative",
              }}
            >
              <iframe
                src={`${VISION_LIVE_URL}?display=wall`}
                title="SurgiSuture live view"
                scrolling="no"
                allow="autoplay; fullscreen; picture-in-picture"
                style={{
                  width: "1280px",
                  height: "720px",
                  border: 0,
                  overflow: "hidden",
                  transform: "scale(0.64375)",
                  transformOrigin: "top left",
                  pointerEvents: "none",
                  background: "#040E14",
                }}
              />
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

function CameraRig() {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const stageMode = useStore((s) => s.stageMode);
  const twinCamera = useStore((s) => s.twinCamera);
  const sceneZoom = useStore((s) => s.sceneZoom);

  const desiredPos = useRef(new THREE.Vector3(3.9, 1.491, 2.849));
  const desiredTarget = useRef(new THREE.Vector3(3.9, 1.402, -5.4));
  const animating = useRef(false);

  useEffect(() => {
    const pose = resolveActiveCameraPose(stageMode, twinCamera);
    const t = new THREE.Vector3(...pose.target);
    const p = new THREE.Vector3(...pose.position);
    // Applique sceneZoom (+ / -) en rapprochant la caméra de la cible
    if (stageMode === "overview" && sceneZoom !== 1) {
      const offset = p.clone().sub(t).divideScalar(sceneZoom);
      p.copy(t).add(offset);
    }
    desiredPos.current.copy(p);
    desiredTarget.current.copy(t);

    if (camera instanceof THREE.PerspectiveCamera && pose.fov) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }

    if (prefersReducedMotion()) {
      camera.position.copy(desiredPos.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTarget.current);
        controlsRef.current.update();
      }
      animating.current = false;
    } else {
      animating.current = true;
    }
  }, [stageMode, twinCamera, sceneZoom, camera]);

  useFrame((_, delta) => {
    if (!animating.current || !controlsRef.current) return;
    const step = 1 - Math.exp(-5 * Math.min(delta, 0.1));
    camera.position.lerp(desiredPos.current, step);
    controlsRef.current.target.lerp(desiredTarget.current, step);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(desiredPos.current) < 0.01 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.01
    ) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.35}
      maxDistance={11}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

/** Éclairage studio Blender V21 : clé plafond avec ombres douces, remplissage latéral, bandeaux chauds sous armoires et vitrine. */
function RoomLighting() {
  const keyTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(3.5, 0.85, -2.3);
    return o;
  }, []);

  return (
    <>
      <primitive object={keyTarget} />
      <ambientLight intensity={0.06} color="#F4F8FB" />
      <hemisphereLight args={["#F8FBFE", "#7C868C", 0.16]} />

      {/* Boîte à lumière principale + grilles plafond (ombres douces ciblées sur le poste de suture, zéro shadow acne sur vitrine) */}
      <directionalLight
        position={[3.9, 4.6, 2.6]}
        target={keyTarget}
        intensity={1.32}
        color="#FFFDF8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-3.4}
        shadow-camera-right={3.4}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
        shadow-camera-near={0.5}
        shadow-camera-far={13}
        shadow-bias={-0.0005}
        shadow-normalBias={0.045}
        shadow-radius={4}
      />

      {/* Modelé latéral doux + boîte à lumière arrière pour les personnages & robot */}
      <directionalLight position={[1.1, 2.75, 2.2]} target={keyTarget} intensity={0.38} color="#F2F8FD" />
      <directionalLight position={[6.4, 2.6, -0.8]} target={keyTarget} intensity={0.28} color="#F6F9FC" />

      {/* Bandeaux chauds Area_Sous_Armoire_Gauche / Droit (complément dynamique sur flacons/dosseret) */}
      <pointLight position={[1.12, 1.43, -5.28]} color="#FF8E42" intensity={0.9} distance={2.5} decay={2} />
      <pointLight position={[5.97, 1.43, -5.28]} color="#FF8E42" intensity={1.05} distance={2.7} decay={2} />

      {/* Éclairage intérieur vitrine anatomique gauche */}
      <pointLight position={[0.45, 2.15, -1.95]} color="#FFE6C8" intensity={1.0} distance={3.2} decay={2} />
    </>
  );
}

/** Scène 3D interactive SURGISUTURE AI (GLB PBR Blender V21 + Lightmap GI Option 2 + HDRI 360° + AgX). */
export function SurgiScene3D() {
  return (
    <div className="relative w-full h-full" data-testid="surgi-scene-3d">
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        camera={{ position: [3.9, 1.491, 2.849], fov: 38, near: 0.05, far: 60 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.AgXToneMapping,
          toneMappingExposure: 1.0,
        }}
      >
        <color attach="background" args={["#D7DFE3"]} />
        <RoomLighting />

        <Suspense fallback={null}>
          <Environment files="/models/room_env.hdr" environmentIntensity={0.55} />
        </Suspense>

        <Suspense
          fallback={
            <Html center position={[3.9, 1.4, -2.5]}>
              <div className="rounded-2xl bg-glass border border-white/60 backdrop-blur-md px-5 py-3 text-sm font-bold text-ink shadow-lg whitespace-nowrap">
                Chargement du jumeau numérique 3D…
              </div>
            </Html>
          }
        >
          <SurgicalRoomModels />
        </Suspense>

        <CameraRig />
      </Canvas>
    </div>
  );
}
