import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { type ThreeEvent, Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Html, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { isLiveCourseChannel, useStore } from "@/store";
import { LiveAdapter } from "@/adapters/live";
import { tableRelay } from "@/features/pro/isaac-screen-relay";
import { JOINT_NAMES } from "@/contracts";
import { VISION_LIVE_URL } from "@/config/live-urls";
import { useVisionLive } from "@/features/pro/vision-live";
import { filterDetections } from "@/features/screen0/filter";
import { WallMonitorTexture } from "./WallCanvasTexture";
import { fitCurvedMonitorScreen } from "./curved-screen";
import { CAMERA_PRESETS, computeClosureWeightsDescending, computeSurgicalStitchPose, resolveActiveCameraPose } from "./scene-math";
import {
  buildVisionCourseComment,
  buildMidlineCourseComment,
  buildRobotMoveCourseComment,
  buildLiveRobotMoveCourseComment,
} from "@/features/pro/interactive-course";
import { BLENDER_NEEDLE_PARAMS, SUTURE_STITCH_SITES } from "./suture-timeline";
import {
  buildFinishingKnotMesh,
  buildStarterKnotMesh,
  buildSurgicalNeedleRig,
  computeContinuousThreadPoints,
  createBraidedSutureMaterial,
  enhanceSiliconeDermalRealism,
  isStarterKnotVisible,
  SUTURE_THREAD_RADIUS_M,
} from "./suture-realism";

useGLTF.setDecoderPath("/draco/");

// Temporaires réutilisés par la mise à jour de pose (alloués une seule fois, jamais dans le useFrame).
const _tmpSwageWorld = new THREE.Vector3();
const _tmpQDelta = new THREE.Quaternion();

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

function CourseMarkers() {
  const enabled = useStore((s) => s.courseEnabled);
  const comment = useStore((s) => s.activeCourseComment);
  const { midline, ring } = useMemo(() => {
    const points = SUTURE_STITCH_SITES.map(({ M: [x, y, z] }) => new THREE.Vector3(x, y + 0.0028, z));
    const midline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: "#14F1B2" }));
    midline.name = "SURGISUTURE_Course_Midline";
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0048, 0.0078, 24),
      new THREE.MeshBasicMaterial({ color: "#F59E0B", side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    ring.name = "SURGISUTURE_Course_ErrorRing";
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 6;
    return { midline, ring };
  }, []);
  useEffect(() => () => {
    midline.geometry.dispose();
    midline.material.dispose();
    ring.geometry.dispose();
    ring.material.dispose();
  }, [midline, ring]);

  const error = enabled && comment?.kind === "error_point";
  const site = useMemo(() => {
    const fallbackIdx = Math.round(useStore.getState().sutureProgress);
    return (
      SUTURE_STITCH_SITES.find(({ ci }) => ci === (comment?.focusPointIndex ?? -1) + 1) ??
      SUTURE_STITCH_SITES[Math.max(0, Math.min(SUTURE_STITCH_SITES.length - 1, fallbackIdx))]!
    );
  }, [comment]);
  useFrame(({ clock }) => {
    if (error) ring.scale.setScalar(1 + 0.08 * Math.sin(3 * clock.elapsedTime));
  });
  return <>
    <primitive object={midline} visible={error || (enabled && comment?.kind === "midline_plan")} />
    <primitive object={ring} visible={error} position={[site.E[0], site.E[1] + 0.0032, site.E[2]]} />
  </>;
}

function SurgicalRoomModels() {
  const sceneConfig = useStore((s) => s.scene);
  const adapter = useStore((s) => s.adapter);
  const threshold = useStore((s) => s.threshold);
  const sensitivity = useStore((s) => s.sensitivity);
  const annotations = useStore((s) => s.annotations);
  const visionRgb = useStore((s) => s.snapshot.visionImages?.rgb ?? null);
  const cameraFps = useStore((s) => s.snapshot.camera.fps ?? null);
  const usbVisionUrl = useStore((s) => s.usbVisionUrl) || VISION_LIVE_URL;
  const visionLiveStatus = useVisionLive((s) => s.status);
  const pc = useStore(s => s.visionSourceMode === "pc_usb");
  const hasLiveUsbHtml = !pc && !visionRgb && visionLiveStatus === "live";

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
    const rt = new THREE.WebGLRenderTarget(512, 270, {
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

  const relay = useRef<ReturnType<typeof tableRelay> | null>(null);
  useEffect(() => {
    if (!(adapter instanceof LiveAdapter)) return;
    relay.current = tableRelay(adapter, tableFeed.rt);
    return () => { relay.current?.stop(); relay.current = null; };
  }, [adapter, tableFeed]);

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
            } else if (mn.includes("Silicone_Peau_Humanoide") && m instanceof THREE.MeshStandardMaterial) {
              // Supprimer la brillance plastique (canal G = 0 dans metallicRoughnessTexture) -> peau organique mate
              m.roughnessMap = null;
              m.metalnessMap = null;
              m.roughness = 0.72;
              m.metalness = 0.0;
              m.envMapIntensity = 0.62;
              if (m.normalScale) m.normalScale.set(0.32, 0.32);
              m.needsUpdate = true;
            } else if (
              obj.name.includes("Coulisseau_et_mors") &&
              m instanceof THREE.MeshStandardMaterial
            ) {
              // Acier chirurgical brossé net (met en évidence le serrage 1,00 mm de l'aiguille)
              m.color.setRGB(0.72, 0.76, 0.8);
              m.metalness = 0.9;
              m.roughness = 0.24;
              m.envMapIntensity = 1.35;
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
    let foundBackplate: THREE.Object3D | undefined;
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
      if (nm === "Tableau_Circ_Backplate") foundBackplate = obj;
    });

    if (foundBackplate) {
      salle.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(foundBackplate);
      const c = new THREE.Vector3();
      box.getCenter(c);
      return [c.x, c.y, c.z + 0.125];
    }
    return [3.44, 2.14, -5.365];
  }, [salle.scene]);

  // Texture dynamique temps réel de l'écran mural
  const wallMonitor = useMemo(() => new WallMonitorTexture(), []);
  useEffect(() => () => wallMonitor.dispose(), [wallMonitor]);

  // Quantifié au demi-point : ne re-rend le composant qu'aux changements de palier, pas à 60 Hz
  const wallProgressStep = useStore((s) => Math.round(s.sutureProgress * 2) / 2);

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
      sutureProgress: wallProgressStep,
      pcCamera: pc,
      liveRgbUrl: pc ? null : visionRgb,
      liveFps: cameraFps,
      transparentCutout: true,
      visionLiveHtml: hasLiveUsbHtml,
    });
  }, [adapter, threshold, sensitivity, annotations, wallProgressStep, wallMonitor, visionRgb, cameraFps, hasLiveUsbHtml, pc]);

  useEffect(() => {
    if (!pc) return;
    const timer = window.setInterval(() => wallMonitor.drawPcCamera(), 100);
    return () => window.clearInterval(timer);
  }, [pc, wallMonitor]);

  // Références robot 4-DOF : pivots J1, J2, J3, J6 (axe local calculé depuis axis_world du GLB), pince URDF, silicone morphs, fils Thread_01..09
  const robotRefs = useMemo(() => {
    const pivots: { obj: THREE.Object3D; baseQuat: THREE.Quaternion; localAxis: THREE.Vector3 }[] = [];
    const threads: (THREE.Object3D | null)[] = Array(9).fill(null);
    const siliconeMeshes: THREE.Mesh[] = [];
    let pinceCtrl: THREE.Object3D | null = null;
    type JawRef = { obj: THREE.Object3D; basePos: THREE.Vector3; urdfSlideM: number | null; slideAxisThree: THREE.Vector3 };
    let jaw1: JawRef | null = null;
    let jaw2: JawRef | null = null;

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
    const makeJaw = (o: THREE.Object3D | undefined): JawRef | null => {
      if (!o) return null;
      const urdfM = typeof o.userData?.urdf_prismatic_m === "number" ? o.userData.urdf_prismatic_m : null;
      const axBl = o.userData?.slide_axis_bl as [number, number, number] | undefined;
      // Conversion repère Blender/URDF (X, Y, Z) -> Three.js glTF (X, Z, -Y)
      const slideAxisThree =
        Array.isArray(axBl) && axBl.length === 3
          ? new THREE.Vector3(axBl[0], axBl[2], -axBl[1]).normalize()
          : new THREE.Vector3(0, 0, -1);
      return {
        obj: o,
        basePos: (o.userData.__v3RestPos as THREE.Vector3).clone(),
        urdfSlideM: urdfM,
        slideAxisThree,
      };
    };
    jaw1 = makeJaw(j1Obj);
    jaw2 = makeJaw(j2Obj);

    // Mesure monde réelle des faces internes des mors (évite le signe local inversé J1/J2)
    let j1Sign = -1;
    let restPadGap = 0.00505;
    if (j1Obj && j2Obj) {
      const b1 = new THREE.Box3().setFromObject(j1Obj);
      const b2 = new THREE.Box3().setFromObject(j2Obj);
      j1Sign = b1.max.x < b2.min.x ? -1 : 1;
      restPadGap = Math.max(0.0015, Math.abs(b2.min.x - b1.max.x));
    }

    let patientSkinMat: THREE.MeshStandardMaterial | null = null;
    patient.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial && m.name.includes("Silicone_Peau_Humanoide")) {
          patientSkinMat = m;
        }
      }
    });

    const dermalCleanups: (() => void)[] = [];
    for (const sil of siliconeMeshes) {
      const clean = enhanceSiliconeDermalRealism(sil, patientSkinMat);
      if (clean) dermalCleanups.push(clean);
    }

    const needleRig = buildSurgicalNeedleRig();
    const braidedThread = createBraidedSutureMaterial();
    const starterKnot = buildStarterKnotMesh(braidedThread.material);
    const finishingKnot = buildFinishingKnotMesh(braidedThread.material);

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
    heldThreadMesh.renderOrder = 3;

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
      finishingKnot,
      braidedThread,
      dermalCleanups,
      cradleRestParts,
      heldThreadMesh,
    };
  }, [robot.scene, patient.scene, cradle.scene]);

  useEffect(
    () => () => {
      robotRefs.pivots.forEach((p) => p.obj.quaternion.copy(p.baseQuat));
      if (robotRefs.jaw1) robotRefs.jaw1.obj.position.copy(robotRefs.jaw1.basePos);
      if (robotRefs.jaw2) robotRefs.jaw2.obj.position.copy(robotRefs.jaw2.basePos);
      robotRefs.needleRig.dispose();
      robotRefs.starterKnot.dispose();
      robotRefs.finishingKnot.dispose();
      robotRefs.heldThreadMesh.geometry.dispose();
      robotRefs.braidedThread.dispose();
      robotRefs.dermalCleanups.forEach((fn) => fn());
    },
    [robotRefs],
  );

  // Applique J1..J6, préhension berceau, aiguille + nœud + fil continu V3, Closure_09..01 et mors calibrés.
  // Lu via getState() dans useFrame (aucun abonnement React à sutureProgress/twinJoints/twinGripper) ;
  // la signature légère évite de reconstruire le rig quand la pose n'a pas changé.
  const lastPoseSigRef = useRef<string>("");
  const syncRobotPose = useCallback(() => {
    const { sutureProgress, twinJoints, twinGripper } = useStore.getState();
    const sig = `${sutureProgress}|${twinGripper}|${twinJoints.join(",")}|${robot.scene.uuid}`;
    if (sig === lastPoseSigRef.current) return;
    lastPoseSigRef.current = sig;
    const qDelta = _tmpQDelta;
    robotRefs.pivots.forEach((p, idx) => {
      const deg = twinJoints[idx] ?? 0;
      qDelta.setFromAxisAngle(p.localAxis, THREE.MathUtils.degToRad(deg));
      p.obj.quaternion.copy(p.baseQuat).multiply(qDelta);
    });
    robot.scene.updateMatrixWorld(true);

    const pose = computeSurgicalStitchPose(sutureProgress);
    // `held` vient strictement des keyframes (0 -> 1 à SUTURE_TIMELINE_META.pickupFrame, pince fermée sur le berceau) :
    // aiguille tenue et aiguille du berceau sont exactement l'inverse booléen l'une de l'autre, sans seuil de progress ni de frame.
    const isHeld = pose.held;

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
    robotRefs.starterKnot.knotMesh.visible = isHeld && isStarterKnotVisible(pose.frameFloat, pose.closureProg);
    robotRefs.finishingKnot.knotMesh.visible = isHeld && pose.closureProg >= SUTURE_STITCH_SITES.length - 0.25;

    if (isHeld) {
      const swageWorld = _tmpSwageWorld;
      robotRefs.needleRig.swageWorldForPose(pose.needlePosThree, pose.needleQuatBlender, swageWorld);
      const pts = computeContinuousThreadPoints(pose.frameFloat, swageWorld);
      if (pts.length >= 2) {
        const prevGeom = robotRefs.heldThreadMesh.geometry;
        robotRefs.heldThreadMesh.geometry = new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5),
          Math.max(48, pts.length * 4),
          SUTURE_THREAD_RADIUS_M,
          8,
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
    const minSlide = isHeld ? BLENDER_NEEDLE_PARAMS.wireRadiusM : 0;
    if (robotRefs.jaw1) {
      const j = robotRefs.jaw1;
      if (j.urdfSlideM !== null) {
        const d = minSlide + (j.urdfSlideM - minSlide) * twinGripper;
        j.obj.position.copy(j.basePos).addScaledVector(j.slideAxisThree, d);
      } else {
        j.obj.position.set(j.basePos.x + robotRefs.j1Sign * jawSlide, j.basePos.y, j.basePos.z);
      }
    }
    if (robotRefs.jaw2) {
      const j = robotRefs.jaw2;
      if (j.urdfSlideM !== null) {
        const d = minSlide + (j.urdfSlideM - minSlide) * twinGripper;
        j.obj.position.copy(j.basePos).addScaledVector(j.slideAxisThree, d);
      } else {
        j.obj.position.set(j.basePos.x - robotRefs.j1Sign * jawSlide, j.basePos.y, j.basePos.z);
      }
    }
    liveUntilRef.current = Math.max(liveUntilRef.current, performance.now() + 350);
  }, [robot.scene, robotRefs]);

  // Passe initiale dès que robotRefs est prêt (signature réinitialisée pour forcer l'application)
  useEffect(() => {
    lastPoseSigRef.current = "";
    syncRobotPose();
  }, [syncRobotPose]);

  // Enregistré AVANT le useFrame du flux table/mur : l'écran est rendu avec la pose à jour de la même frame
  useFrame(() => {
    syncRobotPose();
  });

  useEffect(() => {
    liveUntilRef.current = Math.max(liveUntilRef.current, performance.now() + 2500);
  }, [salle.scene, robot.scene, patient.scene, cradle.scene]);

  useFrame(({ gl, scene }) => {
    const scr = tableScreenRef.current;
    const wallGrp = wallGroupRef.current;
    const now = performance.now();
    const minInterval = now <= liveUntilRef.current ? 110 : 400;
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
    void relay.current?.capture(gl, now);
  });

  return (
    <group>
      <primitive object={salle.scene} />
      <CourseMarkers />
      <primitive object={robot.scene} />
      {/* Hitboxes invisibles légères (12 triangles au lieu de raycaster 50k triangles du maillage robot/silicone) */}
      <mesh
        position={[2.645, 0.895, -2.022]}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          const state = useStore.getState();
          if (!state.courseEnabled || e.delta > 2) return;
          e.stopPropagation();
          state.setCourseComment(
            buildMidlineCourseComment({ pairsCount: state.snapshot.pairs.pairs.length, marginMm: state.sessionMarginMm }),
          );
        }}
        onPointerOver={() => {
          if (useStore.getState().courseEnabled) document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[0.24, 0.06, 0.14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh
        position={[2.88, 1.02, -2.3]}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          const state = useStore.getState();
          if (!state.courseEnabled || e.delta > 2) return;
          e.stopPropagation();
          // Ne jamais écraser une alerte active (erreur point / sécurité)
          if (
            state.activeCourseComment?.kind === "error_point" ||
            state.activeCourseComment?.kind === "error_safety"
          ) {
            return;
          }
          if (isLiveCourseChannel(state)) {
            state.setCourseComment(buildLiveRobotMoveCourseComment({ jointsDeg: state.twinJoints }));
            return;
          }
          state.setCourseComment({
            ...buildRobotMoveCourseComment({ progress: state.sutureProgress, jointsDeg: state.twinJoints }),
            source: "demo",
          });
        }}
        onPointerOver={() => {
          if (useStore.getState().courseEnabled) document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[0.42, 0.44, 0.42]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <primitive object={patient.scene} />
      <primitive object={cradle.scene} />
      <primitive object={robotRefs.needleRig.needleRoot} />
      <primitive object={robotRefs.starterKnot.knotMesh} />
      <primitive object={robotRefs.finishingKnot.knotMesh} />
      <primitive object={robotRefs.heldThreadMesh} />
      {/* Écran mural numérique 2,18 × 1,18 m cliquable → flux Caméra USB Mustapha */}
      <group
        ref={wallGroupRef}
        position={wallPos}
        name="SURGISUTURE_Wall_Monitor"
        onClick={(e) => {
          e.stopPropagation();
          const state = useStore.getState();
          state.openDrawer("wallcam");
          if (state.courseEnabled) {
            state.setCourseComment(buildVisionCourseComment({
              pairsCount: state.snapshot.pairs.pairs.length,
              stepMm: state.sessionStepMm, marginMm: state.sessionMarginMm,
              modelName: state.snapshot.observation.model ?? "le modèle IA",
            }));
          }
          useStore.getState().pushToast("Flux Caméra USB IA (Mustapha) ouvert.");
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        {!pc && !visionRgb && !hasLiveUsbHtml && (
          <mesh geometry={wallLiveGeo} material={tableFeed.mat} position={[0, -0.00639, 0.002]} />
        )}
        <mesh position={[0, 0, 0.003]}>
          <planeGeometry args={[2.18, 1.18]} />
          <meshBasicMaterial map={wallMonitor.texture} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {hasLiveUsbHtml && (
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
                src={`${usbVisionUrl}?display=wall`}
                title="SurgiSuture live view"
                scrolling="no"
                allow="camera; microphone; autoplay; fullscreen"
                allowFullScreen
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

  const courseEnabled = useStore((s) => s.courseEnabled);
  const autoZoom = useStore((s) => s.courseAutoZoom);
  const comment = useStore((s) => s.activeCourseComment);
  const preset = courseEnabled && autoZoom ? comment?.zoomPreset : undefined;
  // Seul un commentaire qui pilote le zoom doit relancer l'animation (sinon un commentaire sans auto-zoom
  // ramènerait la caméra de force alors que l'utilisateur oriente la vue).
  const zoomComment = preset ? comment : null;
  const previousComment = useRef(zoomComment);
  const manualOrbit = useRef(false);
  const desiredPos = useRef(new THREE.Vector3(3.9, 1.491, 2.849));
  const desiredTarget = useRef(new THREE.Vector3(3.9, 1.402, -5.4));
  const animating = useRef(false);

  useEffect(() => {
    // Nouveau commentaire (nouvelle référence) : on rend la main à l'animation, même si la souris a bougé avant.
    if (previousComment.current !== zoomComment) {
      previousComment.current = zoomComment;
      manualOrbit.current = false;
    }
    if (!preset) manualOrbit.current = false;
    if (preset && manualOrbit.current) return;
    const pose = preset ? CAMERA_PRESETS[preset] : resolveActiveCameraPose(stageMode, twinCamera);
    const t = new THREE.Vector3(...pose.target);
    const p = new THREE.Vector3(...pose.position);
    // Applique sceneZoom (+ / -) en rapprochant la caméra de la cible
    if (!preset && stageMode === "overview" && sceneZoom !== 1) {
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
  }, [stageMode, twinCamera, sceneZoom, camera, preset, zoomComment]);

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
      minDistance={preset === "v12" ? 0.15 : 0.35}
      maxDistance={11}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => {
        manualOrbit.current = true;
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
        shadow-mapSize={[1024, 1024]}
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
        dpr={[1, 1.25]}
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
