import { useEffect, useRef, useState } from "react";
import { LiveAdapter } from "@/adapters/live";
import { useStore, selectMode, WORKFLOW_STEPS } from "@/store";
import { glass } from "@/design";
import { applyStitchPoseToTwin } from "@/three/scene-math";
import { SceneStage } from "@/features/screen0/SceneStage";
import {
  BilansDrawer,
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
  const snap = useStore((s) => s.snapshot);

  return (
    <header className={`${glass} pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2 shadow-lg`}>
      {/* Gauche : Logo + identifiant run + horloge ROS 2 */}
      <div className="flex items-center gap-3 shrink-0">
        <img src="/logo.png" alt="SURGISUTURE AI" className="h-11 w-auto -my-1 object-contain" />
        <div className="leading-tight">
          <p className="text-[15px] font-extrabold text-ink tracking-wide">SURGISUTURE AI</p>
          <p className="text-[11px] font-semibold text-muted">Jumeau numérique · Suture robotisée</p>
        </div>
        <div className="hidden xl:flex items-center gap-2 ml-2 pl-3 border-l border-line text-[11px] font-bold text-muted">
          <code className="px-2.5 py-0.5 rounded-full bg-mint text-brandtext font-mono">
            {snap.execution.run_id}
          </code>
          <span>{mode === "demo" ? "/clock simulée · use_sim_time=true" : "/clock live ROS 2"}</span>
        </div>
      </div>

      {/* Centre : Commandes simulation & arrêt d'urgence */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onLaunchSim}
          className="px-4 py-2 rounded-full text-[12.5px] font-extrabold text-white bg-gradient-to-br from-[#0D9B97] to-[#087875] shadow-[0_6px_18px_rgba(11,139,136,0.30)] hover:opacity-95 transition-opacity"
        >
          ▶ Lancer la simulation
        </button>
        <button
          type="button"
          onClick={onToggleSuture3D}
          className={`px-4 py-2 rounded-full text-[12.5px] font-extrabold border-[1.5px] transition-colors ${
            animatingStitch
              ? "bg-mint border-brand text-brandtext"
              : "bg-surface/95 border-brand text-brandtext hover:bg-mint/60"
          }`}
        >
          {animatingStitch ? "⏸ Pause 3D" : "▶ Suture 3D"}
        </button>
        <button
          type="button"
          onClick={onPause}
          className="px-3.5 py-2 rounded-full text-xs font-bold bg-surface/90 border border-line text-ink hover:bg-mint/60 transition-colors"
        >
          ⏸ Pause
        </button>
        <button
          type="button"
          onClick={onEmergencyStop}
          className="px-4 py-2 rounded-full text-xs font-extrabold text-white bg-gradient-to-br from-[#C74040] to-[#9E2929] shadow-[0_5px_14px_rgba(184,58,58,0.28)] hover:opacity-95 transition-opacity"
        >
          ⬢ Arrêt d'urgence
        </button>
      </div>

      {/* Droite : Mode + bascule 3D/2D + thème */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="rounded-full px-3 py-1 text-[11px] font-extrabold bg-warnbg text-warntext border border-[#EBD49E]" data-testid="mode-badge">
          {mode === "demo" ? "MODE DÉMO" : "LIVE"}
        </span>
        {scene?.models?.salle && (
          <button
            type="button"
            onClick={toggleForce2D}
            className="px-3 py-1.5 rounded-full text-xs font-bold bg-surface/90 border border-line text-ink hover:bg-mint/70 transition-colors"
            title="Basculer entre la scène 3D interactive et l'aperçu 2D Blender"
          >
            {force2D ? "Aperçu 2D · 3D" : "3D Temps réel"}
          </button>
        )}
        <button
          type="button"
          className="px-3 py-1.5 rounded-full text-xs font-bold bg-surface/90 border border-line text-ink hover:bg-mint/70 transition-colors"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label="Basculer le thème clair / sombre"
        >
          {theme === "light" ? "Sombre" : "Clair"}
        </button>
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
      className={`${glass} pointer-events-auto w-[90px] rounded-[22px] p-2 flex flex-col gap-2 shadow-xl`}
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
            className={`relative h-[88px] w-full rounded-[15px] border px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-center transition-all ${
              active
                ? "bg-gradient-to-br from-[#0D9B97] to-[#097A77] border-[#086865] text-white shadow-[0_10px_22px_rgba(11,139,136,0.38)]"
                : "bg-surface/80 border-line/70 text-brandtext hover:bg-mint/80"
            }`}
          >
            <span className={`absolute right-2 top-2 w-[7px] h-[7px] rounded-full ring-2 ring-white/90 ${dotColor}`} />
            <span className={active ? "text-white" : "text-brandtext"}>{item.icon}</span>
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
  const mode = useStore(selectMode);

  return (
    <footer className="pointer-events-none flex items-end justify-between gap-2 px-3 pb-3">
      {/* Zoom + / - bas gauche */}
      <div className={`${glass} pointer-events-auto flex flex-col overflow-hidden rounded-[14px] shadow-lg`}>
        <button
          type="button"
          aria-label="Zoomer dans la scène"
          onClick={() => setSceneZoom(sceneZoom + 0.2)}
          className="w-9 h-9 font-extrabold text-base text-ink hover:bg-mint border-b border-line transition-colors"
        >
          +
        </button>
        <button
          type="button"
          aria-label="Dézoomer la scène"
          onClick={() => setSceneZoom(sceneZoom - 0.2)}
          className="w-9 h-9 font-extrabold text-base text-ink hover:bg-mint transition-colors"
        >
          −
        </button>
      </div>

      {/* Bannière centrale non clinique */}
      <div className="pointer-events-auto px-4 py-1 rounded-full text-[11px] font-bold bg-warnbg/95 text-warntext border border-[#EBD49E] shadow-sm">
        {mode === "demo"
          ? "Démonstration · Données non cliniques · Aucune commande réelle"
          : "Passerelle Live connectée · Données non cliniques"}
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
          <button type="button" aria-label="Fermer" onClick={() => dismiss(t.id)} className="text-muted hover:text-ink">×</button>
        </div>
      ))}
    </div>
  );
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

  const stopStitchAnim = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAnimatingStitch(false);
  };

  useEffect(() => () => stopStitchAnim(), []);

  const runStitchAnimation = (fromProg: number, toProg: number, durationMs: number, resetAtEnd = false) => {
    stopStitchAnim();
    setAnimatingStitch(true);
    const t0 = performance.now();
    const tick = (now: number) => {
      const ratio = Math.min(1, (now - t0) / durationMs);
      const curProg = fromProg + (toProg - fromProg) * ratio;
      applyStitchPoseToTwin(curProg, useStore.getState());
      if (ratio < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setAnimatingStitch(false);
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
    if (n === null) {
      stopStitchAnim();
      st.resetTwinPose();
    } else {
      const target = [0, 2, 4.5, 7, 9][n] ?? 0;
      if (target > st.sutureProgress) {
        runStitchAnimation(st.sutureProgress, target, Math.max(1200, (target - st.sutureProgress) * 900), false);
      } else {
        applyStitchPoseToTwin(target, st);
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
      stopStitchAnim();
      pushToast("Animation suture 3D mise en pause.");
      return;
    }
    if (adapter instanceof LiveAdapter) {
      openDrawer("decision");
      pushToast("Mode LIVE connecté : le bras attend votre accord M04 pour suturer 3 points par 3 points.");
      return;
    }
    setStageMode("zone");
    runStitchAnimation(0, 9, 14500, false);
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

      <Toasts />
    </div>
  );
}
