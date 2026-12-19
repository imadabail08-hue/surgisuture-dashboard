import { CloseIcon, MinusIcon, PlusIcon } from "@/design/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { LiveAdapter } from "@/adapters/live";
import { isLiveStopActive, toJointTuple4, useStore, selectMode, WORKFLOW_STEPS } from "@/store";
import { glass } from "@/design";
import { applyStitchPoseToTwin } from "@/three/scene-math";
import { SceneStage } from "@/features/screen0/SceneStage";
import { filterDetections } from "@/features/screen0/filter";
import {
  buildCompleteCourseComment,
  buildLiveCompleteCourseComment,
  buildLivePointCourseComment,
  buildLiveRobotMoveCourseComment,
  buildLiveWf01CourseComment,
  buildMidlineCourseComment,
  buildRobotMoveCourseComment,
  buildSuturePointCourseComment,
  buildVisionCourseComment,
  evaluateCourseErrors,
  type CourseComment,
} from "@/features/pro/interactive-course";
import {
  BilansDrawer,
  CourseCommentaryCard,
  DecisionDrawer,
  LEFT_RAIL_ITEMS,
  ParamsDrawer,
  RIGHT_RAIL_ITEMS,
  SecuriteDrawer,
  TelemetrieDrawer,
  VisionDrawer,
  VuesDrawer,
  WallCamModal,
  WorkflowsDrawer,
  type RailItemDef,
} from "@/features/pro";
import { PcCameraLifecycle } from "@/features/pro/PcCameraLifecycle";

/** Durée de la démo suture 3D (9 points) : 28 s (~2,6 s par point, 56 frames) pour que chaque geste (piqûre → pointe en X → reprise avant → extraction courbe → fil tendu → transfert) reste lisible. */
const SUTURE_DEMO_DURATION_MS = 28000;

/** Publie un commentaire tagué par canal (le store ignore tout commentaire du mauvais canal). */
const sayLive = (c: CourseComment) => useStore.getState().setCourseComment({ ...c, source: "live" });
const sayDemo = (c: CourseComment) => useStore.getState().setCourseComment({ ...c, source: "demo" });

const topBarIcons = {
  play: <path fill="currentColor" d="m5 3 12 7-12 7Z" />,
  pause: <g fill="currentColor" strokeWidth="1"><rect x="4" y="3" width="4" height="14" rx="1" /><rect x="12" y="3" width="4" height="14" rx="1" /></g>,
  stop: <><path d="m7 1.8 6 0 5.2 5.2v6L13 18.2H7L1.8 13V7Z" /><path fill="#fda4a4" strokeWidth=".7" d="M8 5h4l3 3v4l-3 3H8l-3-3V8Z" /></>,
  cube: <><path fill="currentColor" fillOpacity=".28" d="m10 1.8 7.5 4.1v8.2L10 18.2l-7.5-4.1V5.9Z" /><path d="m2.5 5.9 7.5 4.2 7.5-4.2M10 10.1v8.1" /></>,
  course: <><path fill="currentColor" fillOpacity=".6" d="M5 9v5q5 4 10 0V9" /><path fill="currentColor" d="m1 7 9-4.2L19 7l-9 4.2Z" /><path d="M18 8v6" /></>,
  globe: <g strokeWidth="1.3"><circle cx="9" cy="10" r="6.8" /><ellipse cx="9" cy="10" rx="3.2" ry="6.8" /><path d="M2.2 10h13.6M3.5 6.3q5.5 2 11 0" /><ellipse cx="10" cy="10" rx="10" ry="3.4" transform="rotate(-44 10 10)" /></g>,
  moon: <path fill="currentColor" d="M17.4 12.4A8 8 0 0 1 7.6 2.6a8 8 0 1 0 9.8 9.8Z" />,
  sun: <><circle cx="10" cy="10" r="4" fill="currentColor" /><path d="M10 1v2m0 14v2M1 10h2m14 0h2M3.6 3.6 5 5m10 10 1.4 1.4M3.6 16.4 5 15M15 5l1.4-1.4" /></>,
  clock: <><circle cx="10" cy="11.5" r="6.8" /><path d="M8 1.5h4M10 2v2.5m5.2 1.8 1.5-1.5M10 7.5v4l2.7 2" /></>,
  mode: <path d="M9 2.6a1.2 1.2 0 0 1 2 0l7.3 12.9a1.2 1.2 0 0 1-1 1.8H2.7a1.2 1.2 0 0 1-1-1.8Z M10 7v4.4m0 2.6v.2" />,
};

function TopBarIcon({ name }: { name: keyof typeof topBarIcons }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none"
      stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      {topBarIcons[name]}
    </svg>
  );
}

function PillLabel({ text }: { text: string }) {
  return <span className="topbar-reveal"><span><span className="pl-1.5">{text}</span></span></span>;
}

function NamePill({ icon, label, description = label, pressed, onClick }: {
  icon: keyof typeof topBarIcons;
  label: string;
  description?: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`topbar-pill topbar-name topbar-${icon}`}
      onClick={onClick} aria-label={description} title={description} aria-pressed={pressed}>
      <TopBarIcon name={icon} />
      <PillLabel text={label} />
    </button>
  );
}

function TopBar({
  animatingStitch,
  onLaunchSim,
  onToggleSuture3D,
  onPause,
  onEmergencyStop,
}: {
  animatingStitch: boolean;
  onLaunchSim: () => void;
  onToggleSuture3D: () => void;
  onPause: () => void;
  onEmergencyStop: () => void;
}) {
  const mode = useStore(selectMode);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const force2D = useStore((s) => s.force2D);
  const toggleForce2D = useStore((s) => s.toggleForce2D);
  const scene = useStore((s) => s.scene);
  const runId = useStore((s) => s.snapshot.execution.run_id);
  const courseEnabled = useStore((s) => s.courseEnabled);
  const toggleCourseEnabled = useStore((s) => s.toggleCourseEnabled);
  const localDemoActive = useStore((s) => s.localDemoActive);
  const isLiveAdapter = useStore((s) => s.adapter instanceof LiveAdapter);
  const gatewayStatus = useStore((s) => s.gatewayStatus);
  const ros2Ready = useStore(
    (s) => s.snapshot.connections.find((c) => c.id === "ros2")?.state === "connecte",
  );
  const liveUi = mode === "live" || (isLiveAdapter && gatewayStatus === "connected");
  const badgeLabel = !liveUi
    ? "MODE DÉMO"
    : localDemoActive
      ? "LIVE · DÉMO LOCALE"
      : ros2Ready
        ? "LIVE · ROS 2"
        : "LIVE · Attente ROS 2";
  const badgeClass = !liveUi ? "topbar-demo" : !localDemoActive && !ros2Ready ? "topbar-livewait" : "topbar-live";
  const badgeTitle = liveUi && !localDemoActive && !ros2Ready
    ? "Passerelle FastAPI connectée · En attente du flux /joint_states ROS 2 de Mustapha"
    : undefined;

  return (
    <header data-topbar-theme={theme} className="topbar pointer-events-auto flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="" className="h-9 w-auto object-contain" />
          <div className="leading-tight">
            <p className="text-[13.5px] font-extrabold tracking-wide">SURGISUTURE AI</p>
            <p className="text-[10px] font-semibold topbar-secondary">Jumeau numérique · Suture robotisée</p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2 topbar-divided">
          <code title={runId} className="topbar-run inline-flex shrink-0 items-center gap-1.5 h-[30px] whitespace-nowrap px-2.5 text-[10.5px] font-bold">
            <i aria-hidden="true" />{runId}
          </code>
          <span className="flex items-center gap-1.5 topbar-clock shrink-0 h-[30px] whitespace-nowrap px-2.5">
            <TopBarIcon name="clock" />
            <span className="grid text-[10.5px] font-bold leading-tight">
              {mode === "demo" ? "Horloge simulée" : "Horloge live ROS 2"}
              <small className="text-[10px] font-normal topbar-secondary">{mode === "demo" ? "(use_sim_time=true)" : "/clock ROS 2"}</small>
            </span>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onLaunchSim}
            className="topbar-pill topbar-launch gap-2"
            title={isLiveAdapter ? "Déclencher le workflow WF01 (Perception & Planification) puis valider dans Décision M04" : undefined}
          >
            <TopBarIcon name="play" /> {isLiveAdapter ? "Lancer WF01" : "Lancer la simulation"}
          </button>
          <NamePill icon="pause" label="Pause" description="Pause de la simulation" onClick={onPause} />
          <NamePill icon="stop" label="Arrêt d'urgence" onClick={onEmergencyStop} />
        </div>
        <div className="flex items-center gap-1.5 topbar-divided">
          <NamePill icon="cube"
            label={isLiveAdapter ? (animatingStitch ? "Arrêter Démo 3D" : "Démo 3D locale") : (animatingStitch ? "Pause 3D" : "Suture 3D")}
            description={isLiveAdapter ? "Lancer la démonstration 3D locale isolée (arrêt automatique dès que Mustapha démarre)" : "Suture 3D"}
            pressed={animatingStitch} onClick={onToggleSuture3D} />
          <NamePill icon="course" label="Cours" description="Cours interactif" pressed={courseEnabled} onClick={toggleCourseEnabled} />
        </div>
      </div>

      <div className="flex items-center gap-1.5 topbar-divided">
        <span data-testid="mode-badge" tabIndex={0} title={badgeTitle} className={`topbar-pill topbar-name ${badgeClass}`}>
          <TopBarIcon name="mode" />
          <PillLabel text={badgeLabel} />
        </span>
        {scene?.models?.salle && (
          <NamePill icon="globe" label={force2D ? "Aperçu 2D" : "Vue 3D"} description="Basculer entre la scène 3D et l’aperçu 2D"
            pressed={force2D} onClick={toggleForce2D} />
        )}
        <NamePill icon={theme === "light" ? "moon" : "sun"} label={theme === "light" ? "Sombre" : "Clair"}
          description="Basculer le thème clair / sombre" pressed={theme === "dark"} onClick={() => setTheme(theme === "light" ? "dark" : "light")} />
      </div>
    </header>
  );
}

function EdgeRail({ items, side }: { items: RailItemDef[]; side: "left" | "right" }) {
  const activeDrawer = useStore((s) => s.activeDrawer);
  const toggleDrawer = useStore((s) => s.toggleDrawer);
  const authDecision = useStore((s) => s.authDecision);
  const demoStopRequested = useStore((s) => s.demoStopRequested);

  return (
    <aside
      aria-label={side === "left" ? "Panneaux paramètres et supervision" : "Panneaux vues, décision et sécurité"}
      className={`${glass} hud-glass pointer-events-auto w-[90px] rounded-[22px] p-2 flex flex-col gap-2 shadow-xl`}
    >
      {items.map((item) => {
        const active = activeDrawer === item.id;
        const dotColor =
          item.id === "decision" && authDecision === "en_attente"
            ? "bg-[#E79C26]"
            : item.id === "securite" && demoStopRequested
              ? "bg-[#C74040]"
              : "bg-[#14C38E]";

        return (
          <button
            key={item.id}
            type="button"
            aria-expanded={active}
            onClick={() => toggleDrawer(item.id)}
            className="hud-tile relative h-[88px] w-full rounded-[15px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-center"
          >
            <span className={`absolute right-2 top-2 w-[7px] h-[7px] rounded-full hud-dot ${dotColor}`} />
            {item.icon}
            <span className={`text-[10.5px] font-extrabold leading-tight ${active ? "text-white" : "text-ink"}`}>
              {item.label}
            </span>
            <span className={`text-[9px] font-bold leading-none ${active ? "text-white/90" : "text-muted"}`}>
              {item.tag}
            </span>
          </button>
        );
      })}
    </aside>
  );
}

function BottomBar() {
  const sceneZoom = useStore((s) => s.sceneZoom);
  const setSceneZoom = useStore((s) => s.setSceneZoom);
  const liveUi = useStore(
    (s) => selectMode(s) === "live" || (s.adapter instanceof LiveAdapter && s.gatewayStatus === "connected"),
  );
  const ros2Ready = useStore(
    (s) => s.snapshot.connections.find((c) => c.id === "ros2")?.state === "connecte",
  );

  return (
    <footer className="pointer-events-none flex items-end justify-between gap-2 px-3 pb-3">
      {/* Zoom + / - bas gauche */}
      <div className={`${glass} hud-glass pointer-events-auto flex flex-col gap-1 p-1 !rounded-full`}>
        <button
          type="button"
          aria-label="Zoomer dans la scène"
          onClick={() => setSceneZoom(sceneZoom + 0.2)}
          className="hud-orb"
        >
          <PlusIcon />
        </button>
        <button
          type="button"
          aria-label="Dézoomer la scène"
          onClick={() => setSceneZoom(sceneZoom - 0.2)}
          className="hud-orb"
        >
          <MinusIcon />
        </button>
      </div>

      {/* Bannière centrale : avertissement non clinique */}
      <div data-mode={liveUi ? "live" : "demo"} className="hud-banner pointer-events-auto px-4 py-1 rounded-full text-[11px] font-bold">
        {!liveUi
          ? "Démonstration · Données non cliniques · Aucune commande réelle"
          : ros2Ready
            ? "Passerelle Live connectée · ROS 2 actif · Données non cliniques"
            : "Passerelle Live connectée · En attente ROS 2 · Données non cliniques"}
      </div>

      <div className="w-9 shrink-0" />
    </footer>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div role="status" aria-live="polite" className="fixed right-28 top-[76px] space-y-1.5 z-20 pointer-events-auto">
      {toasts.slice(-2).map((t) => (
        <div key={t.id} className={`${glass} px-3.5 py-1.5 text-xs font-bold flex items-center gap-3 shadow-lg`}>
          <span>{t.text}</span>
          <button type="button" aria-label="Fermer" onClick={() => dismiss(t.id)} className="hud-orb"><CloseIcon /></button>
        </div>
      ))}
    </div>
  );
}

function CourseErrorWatcher() {
  const adapter = useStore((s) => s.adapter);
  const courseEnabled = useStore((s) => s.courseEnabled);
  const localDemoActive = useStore((s) => s.localDemoActive);
  const liveStopActive = useStore(
    (s) => !s.localDemoActive && s.adapter instanceof LiveAdapter && isLiveStopActive(s.snapshot),
  );
  const liveIncidentTitle = useStore((s) =>
    !s.localDemoActive && s.adapter instanceof LiveAdapter
      ? (s.snapshot.incidents[0]?.motif || s.snapshot.incidents[0]?.type || null)
      : null,
  );
  const sessionMarginMm = useStore((s) => s.sessionMarginMm);
  const sessionStepMm = useStore((s) => s.sessionStepMm);
  const authDecision = useStore((s) => s.authDecision);
  const demoIncidentType = useStore((s) => s.demoIncidentType);
  const demoStopRequested = useStore((s) => s.demoStopRequested);
  const threshold = useStore((s) => s.threshold);
  const sensitivity = useStore((s) => s.sensitivity);
  const prevErrIdRef = useRef<string | null>(null);
  const prevChannelRef = useRef<boolean | null>(null);
  const liveChannel = adapter instanceof LiveAdapter && !localDemoActive;

  useEffect(() => {
    if (prevChannelRef.current !== liveChannel) {
      prevChannelRef.current = liveChannel;
      prevErrIdRef.current = null;
    }
    if (!courseEnabled) {
      prevErrIdRef.current = null;
      return;
    }
    const st = useStore.getState();
    const filteredCount = filterDetections(adapter.getWallDetections(), threshold, sensitivity).length;
    const focusPointIndex = Math.max(0, Math.min(8, Math.floor(st.sutureProgress)));
    const err = evaluateCourseErrors({
      demoStopRequested: liveChannel ? false : demoStopRequested,
      demoIncidentType: liveChannel ? null : demoIncidentType,
      liveStopActive: liveChannel ? liveStopActive : false,
      liveIncidentTitle: liveChannel ? liveIncidentTitle : null,
      authDecision,
      sessionMarginMm,
      sessionStepMm,
      threshold,
      filteredCount,
      focusPointIndex,
    });
    if (err && err.id !== prevErrIdRef.current) {
      st.setCourseComment({ ...err, source: liveChannel ? "live" : "demo" });
    } else if (!err && prevErrIdRef.current !== null) {
      const curKind = st.activeCourseComment?.kind;
      if (curKind === "error_point" || curKind === "error_safety") {
        st.dismissCourseComment();
      }
    }
    prevErrIdRef.current = err?.id ?? null;
  }, [
    courseEnabled,
    localDemoActive,
    liveChannel,
    liveStopActive,
    liveIncidentTitle,
    sessionMarginMm,
    sessionStepMm,
    authDecision,
    demoIncidentType,
    demoStopRequested,
    threshold,
    sensitivity,
    adapter,
  ]);

  return null;
}

function LiveCourseWatcher() {
  const adapter = useStore((s) => s.adapter);
  const courseEnabled = useStore((s) => s.courseEnabled);
  const localDemoActive = useStore((s) => s.localDemoActive);
  const snapshot = useStore((s) => s.snapshot);

  const prevPairsSigRef = useRef<string | null>(null);
  const prevJointsRef = useRef<[number, number, number, number] | null>(null);
  const prevPointRef = useRef<number | null>(null);
  const prevStitchFloorRef = useRef<number>(0);
  const prevCompletedRef = useRef<boolean>(false);
  const lastRobotMoveAtRef = useRef<number>(0);
  const prevExecutingRef = useRef<boolean>(false);

  useEffect(() => {
    const executing = Boolean(snapshot.twin?.executing);
    const wasExecuting = prevExecutingRef.current;
    prevExecutingRef.current = executing;
    const liveProg = snapshot.twin?.suture_progress ?? 0;
    const progFloor = Math.floor(liveProg);
    const pt = snapshot.execution.point_courant;
    const nextJoints = toJointTuple4(snapshot.twin?.joints_deg);
    const pairsSig = `${snapshot.pairs.pairs.length}:${snapshot.visionImages?.rgb ?? ""}:${snapshot.observation.model ?? ""}`;

    if (!(adapter instanceof LiveAdapter) || !courseEnabled || localDemoActive) {
      prevPairsSigRef.current = pairsSig;
      prevJointsRef.current = nextJoints;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      prevCompletedRef.current = liveProg >= 8.95 || snapshot.execution.status === "termine";
      return;
    }

    const st = useStore.getState();
    const curKind = st.activeCourseComment?.kind;
    if (
      curKind === "error_safety" ||
      curKind === "error_point" ||
      isLiveStopActive(snapshot) ||
      snapshot.incidents.length > 0
    ) {
      prevPairsSigRef.current = pairsSig;
      prevJointsRef.current = nextJoints;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      return;
    }

    const isDone = liveProg >= 8.95 || snapshot.execution.status === "termine";
    if (isDone && !prevCompletedRef.current) {
      prevCompletedRef.current = true;
      const totalPoints = snapshot.execution.nb_points || st.sessionNbPoints || 3;
      const pointsDone = Math.max(1, Math.min(totalPoints, Math.round(liveProg) || totalPoints));
      sayLive(buildLiveCompleteCourseComment({ pointsDone, totalPoints }));
      prevPairsSigRef.current = pairsSig;
      prevJointsRef.current = nextJoints;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      return;
    }
    if (!isDone) {
      prevCompletedRef.current = false;
    }

    // Le bras live démarre : on quitte l'écran mural et on zoome sur le bras.
    if (executing && !wasExecuting) {
      prevPairsSigRef.current = pairsSig;
      prevJointsRef.current = nextJoints;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      st.setStageMode("zone");
      sayLive(buildLiveRobotMoveCourseComment({ jointsDeg: nextJoints }));
      return;
    }

    if (
      !executing &&
      st.visionSourceMode !== "pc_usb" &&
      prevPairsSigRef.current !== null &&
      pairsSig !== prevPairsSigRef.current &&
      snapshot.pairs.pairs.length > 0
    ) {
      prevPairsSigRef.current = pairsSig;
      prevJointsRef.current = nextJoints;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      sayLive(
        buildVisionCourseComment({
          pairsCount: snapshot.pairs.pairs.length,
          stepMm: st.sessionStepMm,
          marginMm: st.sessionMarginMm,
          modelName: snapshot.observation.model || "U-Net++",
        }),
      );
      return;
    }
    prevPairsSigRef.current = pairsSig;

    if (
      (prevPointRef.current !== null && pt !== prevPointRef.current && pt >= 1) ||
      (progFloor > prevStitchFloorRef.current && progFloor >= 1)
    ) {
      const totalPoints = snapshot.execution.nb_points || st.sessionNbPoints || 3;
      const pointNumber = progFloor > prevStitchFloorRef.current ? Math.max(1, Math.min(totalPoints, progFloor)) : pt;
      prevPointRef.current = pt;
      prevStitchFloorRef.current = progFloor;
      prevJointsRef.current = nextJoints;
      sayLive(
        buildLivePointCourseComment({
          pointNumber,
          totalPoints,
          stepMm: st.sessionStepMm,
          marginMm: st.sessionMarginMm,
        }),
      );
      return;
    }
    prevPointRef.current = pt;
    prevStitchFloorRef.current = progFloor;

    const prevJ = prevJointsRef.current;
    prevJointsRef.current = nextJoints;
    if (prevJ) {
      const maxDelta = Math.max(
        Math.abs(nextJoints[0] - prevJ[0]),
        Math.abs(nextJoints[1] - prevJ[1]),
        Math.abs(nextJoints[2] - prevJ[2]),
        Math.abs(nextJoints[3] - prevJ[3]),
      );
      const now = Date.now();
      if (maxDelta > 2.5 && now - lastRobotMoveAtRef.current > 4000) {
        lastRobotMoveAtRef.current = now;
        if (st.stageMode === "wall") st.setStageMode("zone");
        sayLive(buildLiveRobotMoveCourseComment({ jointsDeg: nextJoints }));
      }
    }
  }, [adapter, courseEnabled, localDemoActive, snapshot]);

  return null;
}

export function Shell() {
  const activeDrawer = useStore((s) => s.activeDrawer);
  const closeDrawer = useStore((s) => s.closeDrawer);
  const adapter = useStore((s) => s.adapter);
  const advance = useStore((s) => s.advanceWorkflow);
  const setStageMode = useStore((s) => s.setStageMode);
  const openDrawer = useStore((s) => s.openDrawer);
  const setDemoStopRequested = useStore((s) => s.setDemoStopRequested);
  const pushToast = useStore((s) => s.pushToast);

  const [animatingStitch, setAnimatingStitch] = useState(false);
  const rafRef = useRef<number | null>(null);
  const localDemoActive = useStore((s) => s.localDemoActive);

  const getPairsCount = () => Math.max(1, useStore.getState().snapshot.pairs.pairs.length || 3);
  // Lecture stable (aucun re-render) : le bras 3D est-il en train de suturer ?
  const isAnimating = useCallback(() => rafRef.current !== null, []);

  const stopStitchAnim = (clearLocalFlag = true) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAnimatingStitch(false);
    if (clearLocalFlag && useStore.getState().localDemoActive) {
      useStore.getState().setLocalDemoActive(false);
    }
  };

  useEffect(() => () => stopStitchAnim(), []);

  useEffect(() => {
    if (!localDemoActive && rafRef.current !== null && useStore.getState().adapter instanceof LiveAdapter) {
      stopStitchAnim(false);
    }
  }, [localDemoActive]);

  const runStitchAnimation = (fromProg: number, toProg: number, durationMs: number, resetAtEnd = false) => {
    stopStitchAnim(false);
    setAnimatingStitch(true);
    const t0 = performance.now();
    let lastMilestone = -1;
    const tick = (now: number) => {
      const st = useStore.getState();
      if (st.adapter instanceof LiveAdapter && !st.localDemoActive) {
        stopStitchAnim(false);
        return;
      }
      const ratio = Math.min(1, (now - t0) / durationMs);
      const curProg = fromProg + (toProg - fromProg) * ratio;
      applyStitchPoseToTwin(curProg, st);
      if (st.courseEnabled) {
        const curKind = st.activeCourseComment?.kind;
        const hasErr = curKind === "error_point" || curKind === "error_safety";
        if (!hasErr) {
          const fl = Math.floor(curProg);
          for (const m of [1, 3, 5, 7]) {
            if (fl >= m && lastMilestone < m) {
              lastMilestone = m;
              sayDemo(
                buildSuturePointCourseComment({
                  pointNumber: m,
                  totalPoints: 9,
                  stepMm: st.sessionStepMm,
                  marginMm: st.sessionMarginMm,
                }),
              );
            }
          }
          if (curProg >= 8.95 && lastMilestone < 9) {
            lastMilestone = 9;
            sayDemo(buildCompleteCourseComment({ pointsDone: 9 }));
          }
        }
      }
      if (ratio < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setAnimatingStitch(false);
        if (st.localDemoActive) {
          st.setLocalDemoActive(false);
        }
        if (resetAtEnd) {
          useStore.getState().setTwinGripper(0.2978);
          [0, 0, 0, 0, 0, 0].forEach((d, idx) => useStore.getState().setTwinJoint(idx, d));
        }
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleLaunchSim = () => {
    if (adapter instanceof LiveAdapter) {
      stopStitchAnim();
      setStageMode("zone");
      openDrawer("decision");
      const stLive = useStore.getState();
      if (stLive.courseEnabled) {
        sayLive(
          buildLiveWf01CourseComment({
            totalPoints: stLive.snapshot.execution.nb_points || stLive.sessionNbPoints || 3,
          }),
        );
      }
      void adapter.triggerWf01Fusion("hajar").then((res) => {
        pushToast(
          res.sent
            ? "WF01 lancé · aucune suture avant votre décision M04 (point 1/3)."
            : "Mode LIVE actif · validez chaque point dans Décision (M04).",
        );
      });
      return;
    }
    advance();
    const n = useStore.getState().workflowStep;
    const st = useStore.getState();
    let armLaunched = false;
    if (n === null) {
      stopStitchAnim();
      st.resetTwinPose();
    } else {
      const target = [0, 2, 4.5, 7, 9][n] ?? 0;
      if (target > st.sutureProgress) {
        runStitchAnimation(st.sutureProgress, target, Math.max(1200, (target - st.sutureProgress) * 900), false);
        armLaunched = true;
      } else {
        applyStitchPoseToTwin(target, st);
      }
    }
    // Le bras part : on quitte immédiatement l'écran mural pour zoomer sur la suture.
    if (armLaunched) setStageMode("zone");
    if (st.courseEnabled) {
      const pairsCount = getPairsCount();
      if (armLaunched && n !== 2) {
        sayDemo(buildRobotMoveCourseComment({ progress: st.sutureProgress, jointsDeg: st.twinJoints }));
      } else if (n === 0 || n === 1) {
        sayDemo(
          buildVisionCourseComment({
            pairsCount,
            stepMm: st.sessionStepMm,
            marginMm: st.sessionMarginMm,
            modelName: st.snapshot.observation.model || "U-Net++",
          }),
        );
      } else if (n === 2) {
        sayDemo(buildMidlineCourseComment({ pairsCount, marginMm: st.sessionMarginMm }));
      } else if (n === 3) {
        sayDemo(buildRobotMoveCourseComment({ progress: st.sutureProgress, jointsDeg: st.twinJoints }));
      } else if (n === 4 || n === null) {
        sayDemo(buildCompleteCourseComment({ pointsDone: Math.round(st.sutureProgress) }));
      }
    }
    pushToast(
      n === null
        ? "Simulation terminée (démonstration, aucune commande réelle)."
        : `Simulation · étape ${n + 1} : ${WORKFLOW_STEPS[n]} (démonstration, aucune commande réelle)`,
    );
  };

  const handleToggleSuture3D = () => {
    if (animatingStitch) {
      stopStitchAnim(true);
      pushToast("Animation suture 3D mise en pause.");
      return;
    }
    if (adapter instanceof LiveAdapter) {
      useStore.getState().setLocalDemoActive(true);
      setStageMode("zone");
      const stLive = useStore.getState();
      if (stLive.courseEnabled) {
        sayDemo(buildRobotMoveCourseComment({ progress: 0, jointsDeg: stLive.twinJoints }));
      }
      runStitchAnimation(0, 9, SUTURE_DEMO_DURATION_MS, false);
      pushToast("Démo 3D locale lancée (isolée de la passerelle · arrêt auto dès que Mustapha démarre).");
      return;
    }
    setStageMode("zone");
    const st = useStore.getState();
    if (st.courseEnabled) {
      sayDemo(buildRobotMoveCourseComment({ progress: 0, jointsDeg: st.twinJoints }));
    }
    runStitchAnimation(0, 9, SUTURE_DEMO_DURATION_MS, false);
    pushToast("Démonstration suture 3D V3 (9 points · cinématique Blender IK, aucune commande réelle).");
  };

  const handlePause = () => {
    stopStitchAnim();
    pushToast("Simulation en pause.");
  };

  const handleEmergencyStop = async () => {
    stopStitchAnim();
    const res = await adapter.requestStop();
    setDemoStopRequested(true);
    const st = useStore.getState();
    if (st.courseEnabled) {
      const err = evaluateCourseErrors({
        demoStopRequested: true,
        demoIncidentType: st.demoIncidentType,
        authDecision: st.authDecision,
        sessionMarginMm: st.sessionMarginMm,
        sessionStepMm: st.sessionStepMm,
        threshold: st.threshold,
        filteredCount: filterDetections(adapter.getWallDetections(), st.threshold, st.sensitivity).length,
        focusPointIndex: Math.max(0, Math.min(8, Math.floor(st.sutureProgress))),
      });
      if (err) st.setCourseComment(err);
    }
    pushToast(res.reason);
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden">
      {/* Scène 3D plein écran */}
      <main className="absolute inset-0 z-0">
        <SceneStage variant="room" />
      </main>

      {/* HUD flottant verre dépoli */}
      <div className="relative z-10 h-full flex flex-col justify-between pointer-events-none">
        <div className="p-2.5">
          <TopBar
            animatingStitch={animatingStitch}
            onLaunchSim={handleLaunchSim}
            onToggleSuture3D={handleToggleSuture3D}
            onPause={handlePause}
            onEmergencyStop={handleEmergencyStop}
          />
        </div>

        {/* Rails latéraux 4 + 4 symétriques (fermés par défaut, ouvrent le panneau Pro au clic) */}
        <div className="relative flex-1 flex items-center justify-between px-3">
          <EdgeRail items={LEFT_RAIL_ITEMS} side="left" />

          {activeDrawer === "params" && <ParamsDrawer onClose={closeDrawer} />}
          {activeDrawer === "workflows" && <WorkflowsDrawer onClose={closeDrawer} />}
          {activeDrawer === "vision" && <VisionDrawer onClose={closeDrawer} />}
          {activeDrawer === "telemetrie" && <TelemetrieDrawer onClose={closeDrawer} />}
          {activeDrawer === "vues" && <VuesDrawer onClose={closeDrawer} />}
          {activeDrawer === "decision" && <DecisionDrawer onClose={closeDrawer} />}
          {activeDrawer === "securite" && <SecuriteDrawer onClose={closeDrawer} />}
          {activeDrawer === "bilans" && <BilansDrawer onClose={closeDrawer} />}
          {activeDrawer === "wallcam" && <WallCamModal onClose={closeDrawer} />}

          <EdgeRail items={RIGHT_RAIL_ITEMS} side="right" />
        </div>

        <BottomBar />
      </div>

      <PcCameraLifecycle moving={isAnimating} />
      <CourseErrorWatcher />
      <LiveCourseWatcher />
      <CourseCommentaryCard onNextStep={handleLaunchSim} />
      <Toasts />
    </div>
  );
}
