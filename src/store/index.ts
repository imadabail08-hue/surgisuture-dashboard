import { buildLiveConnectedCourseComment, type CourseComment } from "@/features/pro/interactive-course";
import { create } from "zustand";
import { LiveAdapter, MockAdapter, type SurgiAdapter, type SurgiSnapshot } from "@/adapters";
import { VISION_LIVE_URL } from "@/config/live-urls";
import { deriveMode, type SceneConfig } from "@/contracts";

const DEFAULT_GATEWAY_URL =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_GATEWAY_URL ?? "http://127.0.0.1:8000";

export type View = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const VIEW_TITLES: Record<View, string> = {
  0: "Vue générale",
  1: "Vision IA",
  2: "Zone de suture et cibles",
  3: "Supervision du bras",
  4: "Workflows",
  5: "Autorisation opérateur",
  6: "Paramètres",
  7: "Incidents et arrêt",
  8: "Bilans & cours",
  9: "Connexions et journal",
};

export const VIEW_SUBTITLES: Record<View, string> = {
  0: "Laboratoire virtuel",
  1: "M02 · Observer et segmenter les deux bords",
  2: "M03 · Examiner les paires entrée / sortie",
  3: "M05 / M06 · Suivre un point et réobserver",
  4: "4 workflows · 8 modules · 57 nœuds",
  5: "M04 · Décision limitée à un seul point",
  6: "Source, géométrie et réglages de session",
  7: "M07 · Traiter le blocage et confirmer l’arrêt",
  8: "M08 · Comprendre les résultats de la session",
  9: "Passerelle, ROS 2, F-Automation et journal",
};

/** « "3" » → 3 ; absent ou invalide → null (hotspot non cliquable). */
export function parseScreen(s?: string): View | null {
  if (s === undefined || !/^[0-9]$/.test(s)) return null;
  return Number(s) as View;
}

export const WORKFLOW_STEPS = [
  "Acquisition caméra",
  "Prétraitement",
  "Détection IA",
  "Analyse des points",
  "Retour pédagogique",
] as const; // S0-20..S0-24 (provisoire)

/** Étape suivante : aucune → 1re → … → 5e → aucune. */
export function nextWorkflowStep(cur: number | null): number | null {
  if (cur === null) return 0;
  return cur + 1 >= WORKFLOW_STEPS.length ? null : cur + 1;
}

export type StageMode = "overview" | "zone" | "wall"; // Vue générale / Zone / Écran IA
export type ProDrawerId =
  | "params"
  | "workflows"
  | "vision"
  | "telemetrie"
  | "vues"
  | "decision"
  | "securite"
  | "bilans"
  | "wallcam"
  | null;
export type VisionTab = "rgb" | "edges" | "mask";
export type TargetsTab = "zone" | "cibles";
export type ParamsTab = "source" | "geometry" | "model";
export type ReportTab = "bilan" | "cours";
export type CameraSourceChoice = "simulation" | "blender" | "usb_pc" | "rgbd";
export type WorkflowId = "01" | "02" | "03" | "04";
export type WorkflowsTab = "params" | "nodes";
export type WfGatewayMode = "test_webhook" | "fastapi_live";
export type WfWebhookAuth = "none" | "bearer";
export type WfAgeMode = "service_2s" | "test_illimite";
export type WfM07StopPolicy = "arret_liste" | "all_incidents";
export type WfM07AlertChannel = "telegram" | "slack" | "email";
export type WfM08DataSource = "test_data" | "airtable_live";
export const DEFAULT_FUSION_BASE_URL = "https://stg-orch-api.abafusion.ai/webhook";
export type AuthDecisionDemo = "en_attente" | "autorise" | "refus" | "expire";
export type TwinCameraPreset =
  | "Camera_Reference_16x9"
  | "Camera_Suture_Zoom"
  | "V12 • Progression"
  | "V19_Cam_Robot";

const SOURCE_TO_CAMERA: Record<CameraSourceChoice, TwinCameraPreset> = {
  simulation: "Camera_Reference_16x9",
  blender: "Camera_Suture_Zoom",
  usb_pc: "V12 • Progression",
  rgbd: "V19_Cam_Robot",
};

const CAMERA_TO_SOURCE: Record<TwinCameraPreset, CameraSourceChoice> = {
  Camera_Reference_16x9: "simulation",
  Camera_Suture_Zoom: "blender",
  "V12 • Progression": "usb_pc",
  V19_Cam_Robot: "rgbd",
};

export type JointTuple = [number, number, number, number];
export function toJointTuple4(arr?: readonly number[] | null): JointTuple {
  if (!arr) return [0, 0, 0, 0];
  if (arr.length === 4) return [arr[0] ?? 0, arr[1] ?? 0, arr[2] ?? 0, arr[3] ?? 0];
  if (arr.length === 6) return [arr[0] ?? 0, arr[1] ?? 0, arr[2] ?? 0, arr[5] ?? 0];
  return [0, 0, 0, 0];
}

export function isLiveStopActive(snap: SurgiSnapshot): boolean {
  return Boolean(snap.stop.next_point_blocked || snap.stop.confirmed === true || snap.stop.requested_at !== null);
}

export function hasLiveRobotActivity(prev: SurgiSnapshot | null, next: SurgiSnapshot): boolean {
  if (!prev) return false;
  if (next.twin?.executing && !prev.twin?.executing) return true;
  if (next.twin?.joints_deg && prev.twin?.joints_deg) {
    const prevJ = toJointTuple4(prev.twin.joints_deg);
    const nextJ = toJointTuple4(next.twin.joints_deg);
    for (let i = 0; i < 4; i++) {
      if (Math.abs((nextJ[i] ?? 0) - (prevJ[i] ?? 0)) > 1.5) return true;
    }
  }
  if (
    typeof next.twin?.gripper === "number" &&
    typeof prev.twin?.gripper === "number" &&
    Math.abs(next.twin.gripper - prev.twin.gripper) > 0.05
  ) {
    return true;
  }
  if (
    typeof next.twin?.suture_progress === "number" &&
    typeof prev.twin?.suture_progress === "number" &&
    Math.abs(next.twin.suture_progress - prev.twin.suture_progress) > 0.05
  ) {
    return true;
  }
  if (next.execution.point_courant !== prev.execution.point_courant) return true;
  if (next.execution.step !== prev.execution.step && next.execution.step.trim() !== "") return true;
  if (isLiveStopActive(next) && !isLiveStopActive(prev)) return true;
  if (next.incidents.length > prev.incidents.length) return true;
  return false;
}
/** Canal actif du cours interactif : LIVE (passerelle, hors démo locale) ou DÉMO. */
export const isLiveCourseChannel = (s: { adapter: SurgiAdapter; localDemoActive: boolean }) =>
  s.adapter instanceof LiveAdapter && !s.localDemoActive;

export interface Toast { id: number; text: string }
let toastSeq = 0;

interface State {
  courseEnabled: boolean;
  courseAutoZoom: boolean;
  courseVoice: boolean;
  activeCourseComment: CourseComment | null;
  toggleCourseEnabled(): void;
  toggleCourseAutoZoom(): void;
  toggleCourseVoice(): void;
  setCourseComment(comment: CourseComment | null): void;
  dismissCourseComment(): void;
  adapter: SurgiAdapter;
  snapshot: SurgiSnapshot;
  scene: SceneConfig | null;
  view: View;
  theme: "light" | "dark";
  annotations: boolean;
  threshold: number | null; // null = « À définir » (S1-19 en attente)
  sensitivity: number | null; // null = « À définir »
  toasts: Toast[];
  visionTab: VisionTab; // S1-04 (défaut Deux bords)
  targetsTab: TargetsTab; // S2-16
  stageMode: StageMode;
  sceneZoom: number;
  force2D: boolean;
  workflowOpen: boolean;
  paramsOpen: boolean;
  activeDrawer: ProDrawerId;
  workflowStep: number | null;
  thresholdEditing: boolean;

  // Contrôle Digital Twin & démo locale (aucune commande robot réelle)
  localDemoActive: boolean;
  setLocalDemoActive(active: boolean): void;
  twinJoints: JointTuple; // J1, J2, J3, J6 en degrés (Pose Zéro L = 0°)
  twinGripper: number; // Pince_Controller.Ouverture (défaut 0.2978, T-03)
  sutureProgress: number; // 0..9 (Suture_Progress.Progress → Closure_01..09, T-07)
  twinCamera: TwinCameraPreset; // T-04
  activePointIndex: 1 | 2 | 3; // S3-01
  demoReobserved: boolean;
  demoStopRequested: boolean;
  activeWorkflow: WorkflowId;
  selectedNodeId: number;
  workflowsTab: WorkflowsTab;
  wfGatewayMode: WfGatewayMode;
  wfWebhookAuth: WfWebhookAuth;
  wfFusionBaseUrl: string;
  wfAgeMode: WfAgeMode;
  wfHttpTimeoutMs: number;
  wfExecTimeoutMs: number;
  wfM07StopPolicy: WfM07StopPolicy;
  wfM07AlertChannel: WfM07AlertChannel;
  wfM08DataSource: WfM08DataSource;
  wfM08UseLlm: boolean;
  authDecision: AuthDecisionDemo; // S5-06
  authRemainingS: number; // S5-12 (120 s provisoire S5-07)
  paramsTab: ParamsTab; // S6
  cameraSource: CameraSourceChoice; // S6-01 / S6-02
  sessionNbPoints: number; // S6-10 (3)
  sessionErrorMm: number; // S6-11 (2)
  sessionStepMm: number; // S6-12 (1.5)
  sessionMaxAgeS: number; // S6-13 (2, provisoire)
  sessionMarginMm: number; // S6-14 (1, provisoire)
  sessionAuthDelayS: number; // S6-15 (120, provisoire)
  reportTab: ReportTab; // S8-14
  debriefStep: number; // S8-12 (1..5)
  demoIncidentType: string | null; // S7-03 (simulation locale)
  visionSourceMode: "url" | "pc_usb";
  pcCameraDeviceId: string | null;
  pcInferenceEnabled: boolean;
  togglePcInference(): void;
  setVisionSourceMode(mode: "url" | "pc_usb"): void;
  setPcCameraDeviceId(id: string | null): void;
  usbVisionUrl: string;

  setStageMode(m: StageMode): void;
  setUsbVisionUrl(url: string): void;
  setSceneZoom(z: number): void;
  toggleForce2D(): void;
  toggleWorkflowOpen(): void;
  toggleParamsOpen(): void;
  toggleDrawer(id: Exclude<ProDrawerId, null>): void;
  openDrawer(id: Exclude<ProDrawerId, null>): void;
  closeDrawer(): void;
  setWorkflowStep(n: number | null): void;
  advanceWorkflow(): void;
  setThresholdEditing(b: boolean): void;
  setVisionTab(t: VisionTab): void;
  setTargetsTab(t: TargetsTab): void;
  setView(v: View): void;
  setScene(c: SceneConfig | null): void;
  setTheme(t: "light" | "dark"): void;
  toggleAnnotations(): void;
  setThreshold(v: number | null): void;
  setSensitivity(v: number | null): void;
  setTwinJoint(idx: number, deg: number): void;
  resetTwinPose(): void;
  setTwinGripper(v: number): void;
  setSutureProgress(v: number): void;
  syncTwinPose(jointsDeg: JointTuple, gripper: number, sutureProgress: number): void;
  setTwinCamera(c: TwinCameraPreset): void;
  setActivePointIndex(p: 1 | 2 | 3): void;
  setDemoReobserved(b: boolean): void;
  setDemoStopRequested(b: boolean): void;
  setActiveWorkflow(w: WorkflowId): void;
  setSelectedNodeId(id: number): void;
  setWorkflowsTab(t: WorkflowsTab): void;
  setWorkflowSetting<
    K extends
      | "wfGatewayMode"
      | "wfWebhookAuth"
      | "wfFusionBaseUrl"
      | "wfAgeMode"
      | "wfHttpTimeoutMs"
      | "wfExecTimeoutMs"
      | "wfM07StopPolicy"
      | "wfM07AlertChannel"
      | "wfM08DataSource"
      | "wfM08UseLlm",
  >(k: K, v: State[K]): void;
  setAuthDecision(d: AuthDecisionDemo): void;
  tickAuthTimer(): void;
  resetAuthDemo(): void;
  setParamsTab(t: ParamsTab): void;
  setCameraSource(s: CameraSourceChoice): void;
  setSessionSetting(k: "sessionNbPoints" | "sessionErrorMm" | "sessionStepMm" | "sessionMaxAgeS" | "sessionMarginMm" | "sessionAuthDelayS", v: number): void;
  setReportTab(t: ReportTab): void;
  setDebriefStep(n: number): void;
  setDemoIncidentType(t: string | null): void;
  pushToast(text: string): void;
  dismissToast(id: number): void;
  reset(): void;

  // Passerelle Live (Phase 2)
  gatewayUrl: string;
  gatewayStatus: "disconnected" | "connecting" | "connected" | "error";
  gatewayError: string | null;
  connectGateway(url?: string): Promise<boolean>;
  disconnectGateway(): void;
}

let liveUnsub: (() => void) | null = null;
/**
 * P1-1 : pose live de référence fixée au 1er snapshot reçu pendant la démo locale.
 * Permet de détecter une série de petits pas lents (cumul > 1,5°) qu'une comparaison snapshot-à-snapshot rate.
 * Réinitialisée dès que localDemoActive repasse à false (ou à chaque nouvelle démo).
 */
let demoBaselineLiveSnap: SurgiSnapshot | null = null;
const defaultAdapter = new MockAdapter();
const initial = () => ({
  courseEnabled: true,
  courseAutoZoom: true,
  courseVoice: false,
  activeCourseComment: null as CourseComment | null,
  adapter: defaultAdapter as SurgiAdapter,
  snapshot: defaultAdapter.getSnapshot(),
  gatewayUrl: DEFAULT_GATEWAY_URL,
  gatewayStatus: "disconnected" as const,
  gatewayError: null as string | null,
  scene: null as SceneConfig | null,
  view: 0 as View,
  theme: "light" as const,
  annotations: true,
  threshold: null as number | null,
  sensitivity: null as number | null,
  toasts: [] as Toast[],
  visionTab: "edges" as VisionTab,
  targetsTab: "zone" as TargetsTab,
  workflowStep: null as number | null,
  thresholdEditing: false,
  stageMode: "overview" as StageMode,
  sceneZoom: 1,
  force2D: false,
  workflowOpen: false,
  paramsOpen: false,
  activeDrawer: null as ProDrawerId,
  localDemoActive: false,
  twinJoints: [0, 0, 0, 0] as JointTuple,
  twinGripper: 0.2978,
  sutureProgress: 0,
  twinCamera: "Camera_Reference_16x9" as TwinCameraPreset,
  activePointIndex: 1 as const,
  demoReobserved: false,
  demoStopRequested: false,
  activeWorkflow: "01" as WorkflowId,
  selectedNodeId: 1,
  workflowsTab: "params" as WorkflowsTab,
  wfGatewayMode: "test_webhook" as WfGatewayMode,
  wfWebhookAuth: "none" as WfWebhookAuth,
  wfFusionBaseUrl: DEFAULT_FUSION_BASE_URL,
  wfAgeMode: "service_2s" as WfAgeMode,
  wfHttpTimeoutMs: 10000,
  wfExecTimeoutMs: 60000,
  wfM07StopPolicy: "arret_liste" as WfM07StopPolicy,
  wfM07AlertChannel: "telegram" as WfM07AlertChannel,
  wfM08DataSource: "test_data" as WfM08DataSource,
  wfM08UseLlm: false,
  authDecision: "en_attente" as AuthDecisionDemo,
  authRemainingS: 120,
  paramsTab: "source" as ParamsTab,
  cameraSource: "simulation" as CameraSourceChoice,
  sessionNbPoints: 3,
  sessionErrorMm: 2,
  sessionStepMm: 1.5,
  sessionMaxAgeS: 2,
  sessionMarginMm: 1,
  sessionAuthDelayS: 120,
  reportTab: "bilan" as ReportTab,
  debriefStep: 2,
  demoIncidentType: null as string | null,
  visionSourceMode: "url" as const,
  pcCameraDeviceId: null,
  pcInferenceEnabled: true,
  usbVisionUrl: VISION_LIVE_URL,
});

export const useStore = create<State>((set) => ({
  ...initial(),
  toggleCourseEnabled: () => set((s) => ({ courseEnabled: !s.courseEnabled, activeCourseComment: null })),
  toggleCourseAutoZoom: () => set((s) => ({ courseAutoZoom: !s.courseAutoZoom })),
  toggleCourseVoice: () => set((s) => ({ courseVoice: !s.courseVoice })),
  setCourseComment: (comment) =>
    set((s) => {
      if (!s.courseEnabled) return { activeCourseComment: null };
      const ch = isLiveCourseChannel(s) ? "live" : "demo";
      if (comment && comment.source && comment.source !== ch) return s;
      return { activeCourseComment: comment };
    }),
  dismissCourseComment: () => set({ activeCourseComment: null }),
  setView: (view) => set({ view, stageMode: "overview", activeDrawer: null }),
  setStageMode: (stageMode) => set({ stageMode }),
  setSceneZoom: (z) => set({ sceneZoom: Math.max(1, Math.min(2.2, Number(z.toFixed(2)))) }),
  toggleForce2D: () => set((s) => ({ force2D: !s.force2D })),
  toggleWorkflowOpen: () => set((s) => ({ workflowOpen: !s.workflowOpen })),
  toggleParamsOpen: () => set((s) => ({ paramsOpen: !s.paramsOpen })),
  toggleDrawer: (id) => set((s) => ({ activeDrawer: s.activeDrawer === id ? null : id })),
  openDrawer: (id) => set({ activeDrawer: id }),
  closeDrawer: () => set({ activeDrawer: null }),
  setVisionTab: (visionTab) => set({ visionTab }),
  setTargetsTab: (targetsTab) => set({ targetsTab }),
  setWorkflowStep: (workflowStep) => set({ workflowStep }),
  advanceWorkflow: () => set((s) => ({ workflowStep: nextWorkflowStep(s.workflowStep) })),
  setThresholdEditing: (thresholdEditing) => set({ thresholdEditing }),
  setScene: (scene) => set({ scene }),
  setTheme: (theme) => set({ theme }),
  toggleAnnotations: () => set((s) => ({ annotations: !s.annotations })),
  setThreshold: (threshold) => set({ threshold }),
  setSensitivity: (sensitivity) => set({ sensitivity }),
  setLocalDemoActive: (localDemoActive) => {
    if (!localDemoActive || !useStore.getState().localDemoActive) demoBaselineLiveSnap = null;
    set((s) =>
      localDemoActive !== s.localDemoActive
        ? { localDemoActive, activeCourseComment: null }
        : { localDemoActive },
    );
  },
  setTwinJoint: (idx, deg) =>
    set((s) => {
      const next = [...s.twinJoints] as JointTuple;
      if (idx >= 0 && idx < 4) next[idx] = Math.max(-180, Math.min(180, deg));
      if (!s.localDemoActive && s.adapter instanceof LiveAdapter) s.adapter.sendTwinPose({ joints_deg: next });
      return { twinJoints: next };
    }),
  resetTwinPose: () =>
    set((s) => {
      const zero: JointTuple = [0, 0, 0, 0];
      if (!s.localDemoActive && s.adapter instanceof LiveAdapter) {
        s.adapter.sendTwinPose({ joints_deg: zero, gripper: 0.2978, suture_progress: 0 });
      }
      return { twinJoints: zero, twinGripper: 0.2978, sutureProgress: 0 };
    }),
  setTwinGripper: (v) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(1, v));
      if (!s.localDemoActive && s.adapter instanceof LiveAdapter) s.adapter.sendTwinPose({ gripper: clamped });
      return { twinGripper: clamped };
    }),
  setSutureProgress: (v) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(9, v));
      if (!s.localDemoActive && s.adapter instanceof LiveAdapter) s.adapter.sendTwinPose({ suture_progress: clamped });
      return { sutureProgress: clamped };
    }),
  syncTwinPose: (jointsDeg, gripper, sutureProgress) =>
    set((s) => {
      const clampedJoints = jointsDeg.map((d) => Math.max(-180, Math.min(180, d))) as JointTuple;
      const clampedGrip = Math.max(0, Math.min(1, gripper));
      const clampedProg = Math.max(0, Math.min(9, sutureProgress));
      if (!s.localDemoActive && s.adapter instanceof LiveAdapter) {
        s.adapter.sendTwinPose({
          joints_deg: clampedJoints,
          gripper: clampedGrip,
          suture_progress: clampedProg,
        });
      }
      return { twinJoints: clampedJoints, twinGripper: clampedGrip, sutureProgress: clampedProg };
    }),
  setTwinCamera: (twinCamera) => set({ twinCamera, cameraSource: CAMERA_TO_SOURCE[twinCamera] }),
  setActivePointIndex: (activePointIndex) => set({ activePointIndex }),
  setDemoReobserved: (demoReobserved) => set({ demoReobserved }),
  setDemoStopRequested: (demoStopRequested) => set({ demoStopRequested }),
  setActiveWorkflow: (activeWorkflow) => set({ activeWorkflow, selectedNodeId: 1 }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  setWorkflowsTab: (workflowsTab) => set({ workflowsTab }),
  setWorkflowSetting: (k, v) => set({ [k]: v } as Partial<State>),
  setAuthDecision: (authDecision) => set({ authDecision }),
  tickAuthTimer: () =>
    set((s) => {
      if (s.authDecision !== "en_attente") return s;
      if (s.authRemainingS <= 1) return { authRemainingS: 0, authDecision: "expire" };
      return { authRemainingS: s.authRemainingS - 1 };
    }),
  resetAuthDemo: () => set({ authDecision: "en_attente", authRemainingS: 120 }),
  setParamsTab: (paramsTab) => set({ paramsTab }),
  setCameraSource: (cameraSource) => set({ cameraSource, twinCamera: SOURCE_TO_CAMERA[cameraSource] }),
  setSessionSetting: (k, v) => set({ [k]: v } as Partial<State>),
  setReportTab: (reportTab) => set({ reportTab }),
  setDebriefStep: (debriefStep) => set({ debriefStep }),
  setDemoIncidentType: (demoIncidentType) => set({ demoIncidentType }),
  setVisionSourceMode: (mode) => set({ visionSourceMode: mode }),
  setPcCameraDeviceId: (id) => set({ pcCameraDeviceId: id }),
  togglePcInference: () => set((s) => ({ pcInferenceEnabled: !s.pcInferenceEnabled })),
  setUsbVisionUrl: (url) => set({ visionSourceMode: "url", usbVisionUrl: url.trim() || VISION_LIVE_URL }),
  pushToast: (text) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts, { id, text }].slice(-4) }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => useStore.getState().dismissToast(id), 3500);
    }
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  connectGateway: async (url) => {
    const targetUrl = (url ?? useStore.getState().gatewayUrl).trim() || DEFAULT_GATEWAY_URL;
    if (liveUnsub) {
      liveUnsub();
      liveUnsub = null;
    }
    const prevAdapter = useStore.getState().adapter;
    if (prevAdapter instanceof LiveAdapter) prevAdapter.dispose();

    const live = new LiveAdapter(targetUrl);
    demoBaselineLiveSnap = null;
    set({ gatewayUrl: targetUrl, gatewayStatus: "connecting", gatewayError: null });
    try {
      await live.connect();
      let prevLiveSnap: SurgiSnapshot | null = live.getSnapshot();
      liveUnsub = live.subscribe((snap) => {
        const demoNow = useStore.getState().localDemoActive;
        if (!demoNow) demoBaselineLiveSnap = null;
        else if (demoBaselineLiveSnap === null) demoBaselineLiveSnap = prevLiveSnap ?? snap;
        const liveMoved =
          hasLiveRobotActivity(prevLiveSnap, snap) ||
          (demoNow && hasLiveRobotActivity(demoBaselineLiveSnap, snap));
        if (liveMoved && demoNow) demoBaselineLiveSnap = null;
        prevLiveSnap = snap;
        let shouldNotifyHandover = false;
        set((prev) => {
          const patch: Partial<State> = { snapshot: snap };
          const hasValidTwin =
            Boolean(snap.twin?.joints_deg) &&
            (snap.twin!.joints_deg.length === 4 || snap.twin!.joints_deg.length === 6);

          if (prev.localDemoActive) {
            if (liveMoved) {
              patch.localDemoActive = false;
              patch.activeCourseComment = null;
              shouldNotifyHandover = true;
              if (hasValidTwin) {
                patch.twinJoints = toJointTuple4(snap.twin!.joints_deg);
                patch.twinGripper = snap.twin!.gripper;
                patch.sutureProgress = snap.twin!.suture_progress;
              }
            }
          } else if (hasValidTwin) {
            patch.twinJoints = toJointTuple4(snap.twin!.joints_deg);
            patch.twinGripper = snap.twin!.gripper;
            patch.sutureProgress = snap.twin!.suture_progress;
          }

          if (snap.auth?.decision) patch.authDecision = snap.auth.decision;
          const pt = snap.execution.point_courant;
          if (pt === 1 || pt === 2 || pt === 3) patch.activePointIndex = pt;
          if (live.getConnection("gateway").state === "erreur") {
            patch.gatewayStatus = "error";
            patch.gatewayError = live.getConnection("gateway").detail ?? "Passerelle déconnectée";
          } else {
            patch.gatewayStatus = "connected";
            patch.gatewayError = null;
          }
          return patch;
        });
        if (shouldNotifyHandover) {
          useStore.getState().pushToast("Simulation live Mustapha détectée · Démo locale arrêtée.");
        }
      });
      const snap = live.getSnapshot();
      set({
        adapter: live,
        snapshot: snap,
        localDemoActive: false,
        gatewayStatus: "connected",
        gatewayError: null,
        twinJoints: toJointTuple4(snap.twin?.joints_deg),
        twinGripper: snap.twin?.gripper ?? 0.2978,
        sutureProgress: snap.twin?.suture_progress ?? 0,
        authDecision: snap.auth?.decision ?? "en_attente",
        workflowStep: null,
        demoStopRequested: false,
        demoIncidentType: null,
        activeCourseComment: null,
      });
      if (useStore.getState().courseEnabled) {
        useStore.getState().setCourseComment(buildLiveConnectedCourseComment());
      }
      return true;
    } catch (err) {
      live.dispose();
      const mock = new MockAdapter();
      const msg = err instanceof Error ? err.message : "Passerelle inaccessible";
      set({
        adapter: mock,
        snapshot: mock.getSnapshot(),
        localDemoActive: false,
        gatewayStatus: "error",
        gatewayError: msg,
      });
      return false;
    }
  },
  disconnectGateway: () => {
    demoBaselineLiveSnap = null;
    if (liveUnsub) {
      liveUnsub();
      liveUnsub = null;
    }
    const prevAdapter = useStore.getState().adapter;
    if (prevAdapter instanceof LiveAdapter) prevAdapter.dispose();
    const mock = new MockAdapter();
    set({
      adapter: mock,
      snapshot: mock.getSnapshot(),
      localDemoActive: false,
      gatewayStatus: "disconnected",
      gatewayError: null,
      activeCourseComment: null,
      workflowStep: null,
    });
  },
  reset: () => {
    demoBaselineLiveSnap = null;
    if (liveUnsub) {
      liveUnsub();
      liveUnsub = null;
    }
    const prev = useStore.getState().adapter;
    if (prev instanceof LiveAdapter) prev.dispose();
    set(initial());
  },
}));

/** G01 : le badge reflète l'état réel des connexions. */
export const selectMode = (s: State) => deriveMode(s.snapshot.connections);
