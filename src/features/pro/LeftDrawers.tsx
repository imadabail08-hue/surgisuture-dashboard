import { VISION_DASHBOARD_URL } from "@/config/live-urls";
import { CameraSourceSwitch, PcCameraPanel } from "./PcCameraPanel";
import { ArrowRightIcon, CameraIcon, CheckCircleIcon, CircleIcon, CloseIcon, LinkIcon, PlayIcon, RefreshIcon, SettingsIcon, SwapIcon, WorkflowIcon } from "@/design/icons";
import { useState } from "react";
import { useVisionLive } from "./vision-live";
import { useFrameUrl } from "./VisionBridge";
import { LiveAdapter } from "@/adapters";
import { useStore } from "@/store";
import { WORKFLOW_METAS, WORKFLOW_NODES, WORKFLOW_LINKS } from "@/features/screen4/nodes-data";
import { ABAFUSION_GRAPHS } from "@/features/screen4/abafusion-graphs";
import {
  AIRTABLE_BASE_URL,
  computeHajarWorkflowMetrics,
  LIVE_WEBHOOK_URLS,
} from "@/features/screen4/abafusion-helpers";
import { AbaFusionCanvas } from "@/features/screen4/AbaFusionCanvas";
import { buildJointRows } from "@/features/screen3/arm";
import { applyStitchPoseToTwin } from "@/three/scene-math";
import { DrawerShell, LEFT_RAIL_ITEMS, RadialRing, SectionTitle } from "./ProPrimitives";

export function ParamsDrawer({ onClose }: { onClose: () => void }) {
  const {
    adapter, snapshot: snap, twinGripper, sutureProgress, activePointIndex,
    openDrawer,
    sessionNbPoints, sessionErrorMm, sessionStepMm, sessionMaxAgeS, sessionMarginMm, sessionAuthDelayS,
    setSessionSetting,
  } = useStore();
  const isLive = adapter instanceof LiveAdapter;
  const { frame: visionFrame, status: visionStatus } = useVisionLive();
  const isVisionLive = visionStatus === "live" && Boolean(visionFrame);
  const gripperClosePct = sutureProgress > 0 ? Math.max(15, Math.min(98, Math.round((1 - twinGripper) * 115))) : 85;
  const needleRotDeg = sutureProgress > 0 ? Math.round((sutureProgress % 1) * 180) || 145 : 145;
  const tensionN = sutureProgress > 0 ? (2.1 + Math.sin(sutureProgress * 1.3) * 0.4).toFixed(1).replace(".", ",") : "2,4";
  const threadLeftCm = Math.max(3.5, 18.2 - sutureProgress * 1.4).toFixed(1).replace(".", ",");
  const threadPct = Math.max(15, Math.min(95, Math.round(((18.2 - sutureProgress * 1.4) / 25) * 100)));

  const thresholds = [
    { key: "sessionNbPoints" as const, label: "nb_points", val: sessionNbPoints, disp: `${sessionNbPoints} pts`, min: 1, max: 9, step: 1 },
    { key: "sessionErrorMm" as const, label: "seuil_err", val: sessionErrorMm, disp: `≤ ${sessionErrorMm.toFixed(1).replace(".", ",")} mm`, min: 0.5, max: 5, step: 0.5 },
    { key: "sessionStepMm" as const, label: "pas_max", val: sessionStepMm, disp: `≤ ${sessionStepMm.toFixed(1).replace(".", ",")} mm`, min: 0.5, max: 3, step: 0.5 },
    { key: "sessionMaxAgeS" as const, label: "age_image", val: sessionMaxAgeS, disp: `≤ ${sessionMaxAgeS} s`, min: 1, max: 10, step: 1 },
    { key: "sessionMarginMm" as const, label: "marge_bord", val: sessionMarginMm, disp: `${sessionMarginMm.toFixed(1).replace(".", ",")} mm`, min: 0.5, max: 3, step: 0.5 },
    { key: "sessionAuthDelayS" as const, label: "délai_auth", val: sessionAuthDelayS, disp: `${sessionAuthDelayS} s`, min: 30, max: 300, step: 15 },
  ];

  return (
    <DrawerShell
      side="left"
      title="Paramètres essentiels & Session (A-03)"
      subtitle={`Mesures cinématiques temps réel · ${twinGripper < 0.2 ? "Pince serrée" : "Pince fermée"} · P${activePointIndex} en cours`}
      badge={LEFT_RAIL_ITEMS[0]!.icon}
      statusText={isLive ? "Flux Live" : "Animation temps réel"}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-surface/85 border border-line/70 p-3 flex flex-col items-center text-center shadow-sm">
          <RadialRing ratio={gripperClosePct / 100} valueText={`${gripperClosePct}%`} />
          <p className="text-[11px] font-bold text-muted mt-1.5">Fermeture pince</p>
          <span className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-warnbg text-warntext">Démo · Actif</span>
        </div>

        <div className="rounded-2xl bg-surface/85 border border-line/70 p-3 flex flex-col items-center text-center shadow-sm">
          <RadialRing ratio={needleRotDeg / 180} valueText={`${needleRotDeg}°`} color="#1A73E8" />
          <p className="text-[11px] font-bold text-muted mt-1.5">Rotation aiguille</p>
          <span className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-warnbg text-warntext">
            Arc {Math.max(1, Math.min(8, Math.round(sutureProgress) || 3))}/8
          </span>
        </div>

        <div className="rounded-2xl bg-surface/85 border border-line/70 p-3 flex flex-col items-center justify-center text-center shadow-sm">
          <p className="text-[22px] font-black text-brandtext leading-none">
            {tensionN} <span className="text-xs font-extrabold">N</span>
          </p>
          <div className="w-full h-2 rounded-full bg-ink/10 overflow-hidden my-2.5">
            <div className="h-full rounded-full bg-gradient-to-r from-[#0D9B97] to-[#1A73E8]" style={{ width: "54%" }} />
          </div>
          <p className="text-[11px] font-bold text-muted">Tension du fil</p>
          <p className="text-[9.5px] text-muted mt-0.5">Plage optimale 1,5–3,5 N</p>
        </div>

        <div className="rounded-2xl bg-surface/85 border border-line/70 p-3 flex flex-col items-center justify-center text-center shadow-sm">
          <p className="text-[22px] font-black text-ink leading-none">
            {threadLeftCm} <span className="text-xs font-extrabold">cm</span>
          </p>
          <div className="w-full h-2 rounded-full bg-ink/10 overflow-hidden my-2.5">
            <div className="h-full rounded-full bg-gradient-to-r from-[#14C38E] to-[#0D9B97]" style={{ width: `${threadPct}%` }} />
          </div>
          <p className="text-[11px] font-bold text-muted">Fil restant (bobine)</p>
          <p className="text-[9.5px] text-muted mt-0.5">Force / Pos. : {snap.camera.calibration_state ? "Prêt" : "— (capteur off)"}</p>
        </div>
      </div>

      <SectionTitle label="Seuils officiels F-Automation & Cahier des charges (A-03)" />
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {thresholds.map((t) => (
          <div key={t.key} className="rounded-xl bg-surface/85 border border-brand/25 px-2 py-2 text-center">
            <div className="text-[10px] font-bold text-muted">{t.label}</div>
            <div className="text-[13px] font-black text-brandtext mt-0.5">{t.disp}</div>
            <input
              type="range"
              aria-label={t.label}
              min={t.min}
              max={t.max}
              step={t.step}
              value={t.val}
              onChange={(e) => setSessionSetting(t.key, Number(e.target.value))}
              className="w-full mt-1 h-1 accent-[var(--c-brand)] cursor-pointer"
            />
          </div>
        ))}
      </div>

      <SectionTitle label="Caméra Vision IA · Source unique active" />
      <div className="rounded-2xl bg-surface/90 border-[1.5px] border-brand/35 p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0D9B97] to-[#0A6F6C] text-white grid place-items-center shadow-md shrink-0">
            <CameraIcon size={20} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-black text-ink">Caméra Vision IA (U-Net++ Live)</span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                  isVisionLive
                    ? "bg-mint text-brandtext border-brand/35"
                    : "bg-warnbg text-warntext border-amber-500/30"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isVisionLive ? "bg-[#14C38E] animate-pulse" : "bg-[#E79C26]"}`} />
                {isVisionLive && visionFrame
                  ? `Flux actif · ${visionFrame.width}×${visionFrame.height}`
                  : "En attente de connexion"}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-muted leading-snug">
              Flux vidéo temps réel &amp; détection automatique des points d&apos;entrée / sortie (E₁/X₁..E₃/X₃)
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[9.5px] font-extrabold text-ink">
                Points détectés : {visionFrame ? visionFrame.pairs.length : 0} / {sessionNbPoints}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[9.5px] font-extrabold text-ink">
                Mode : Caméra Live / QR
              </span>
              <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[9.5px] font-extrabold text-ink">
                Passerelle : {isLive ? "Connectée" : "Prête"} (/api/ingest/camera)
              </span>
            </div>
          </div>
        </div>
        <div className="flex sm:flex-col gap-1.5 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => openDrawer("wallcam")}
            className="hud-action hud-primary flex-1 sm:flex-initial px-3.5 py-2 text-[11px] font-extrabold hover:opacity-95"
          >
            Ouvrir Caméra / QR <LinkIcon size={13} />
          </button>
          <button
            type="button"
            onClick={() => openDrawer("vision")}
            className="hud-action flex-1 sm:flex-initial px-3.5 py-1.5 text-[11px] font-extrabold"
          >
            Points &amp; Coordonnées
          </button>
        </div>
      </div>
    </DrawerShell>
  );
}

type NodeFilter = "all" | "Webhook" | "Code" | "IF" | "HTTP" | "Airtable";

function matchesNodeFilter(type: string, filter: NodeFilter): boolean {
  if (filter === "all") return true;
  if (filter === "Code") return type.includes("Code") || type.includes("Set") || type.includes("LLM");
  return type.includes(filter);
}

export function WorkflowsDrawer({ onClose }: { onClose: () => void }) {
  const {
    snapshot,
    activeWorkflow,
    setActiveWorkflow,
    selectedNodeId,
    setSelectedNodeId,
    workflowsTab,
    setWorkflowsTab,
    sessionNbPoints,
    sessionMaxAgeS,
    sessionAuthDelayS,
    setSessionSetting,
    wfGatewayMode,
    wfWebhookAuth,
    wfFusionBaseUrl,
    wfAgeMode,
    wfHttpTimeoutMs,
    wfExecTimeoutMs,
    wfM07StopPolicy,
    wfM07AlertChannel,
    wfM08DataSource,
    wfM08UseLlm,
    setWorkflowSetting,
    adapter,
    gatewayUrl,
    gatewayStatus,
    connectGateway,
    pushToast,
  } = useStore();
  const isLive = adapter instanceof LiveAdapter && gatewayStatus === "connected";
  const syncOrConnectGateway = async () => {
    const ok = isLive ? true : await connectGateway(gatewayUrl);
    if (!ok) {
      pushToast(`Passerelle inaccessible (${gatewayUrl}) · vérifiez FastAPI 8000.`);
      return;
    }
    const currentAdapter = useStore.getState().adapter;
    if (currentAdapter instanceof LiveAdapter) {
      await currentAdapter.syncWorkflowConfig({
        gateway_mode: wfGatewayMode,
        webhook_auth: wfWebhookAuth,
        age_mode: wfAgeMode,
        auth_delay_s: sessionAuthDelayS,
        http_timeout_ms: wfHttpTimeoutMs,
        exec_timeout_ms: wfExecTimeoutMs,
        m07_stop_policy: wfM07StopPolicy,
        m07_alert_channel: wfM07AlertChannel,
        m08_data_source: wfM08DataSource,
        m08_use_llm: wfM08UseLlm,
        f_automation_base_url: wfFusionBaseUrl,
      });
      pushToast("Paramètres & URL Fusion AI synchronisés avec FastAPI.");
    }
  };
  const launchWf01Fusion = async () => {
    await syncOrConnectGateway();
    const currentAdapter = useStore.getState().adapter;
    if (currentAdapter instanceof LiveAdapter) {
      const res = await currentAdapter.triggerWf01Fusion("hajar");
      pushToast(
        res.sent
          ? "WF01 (/surgisuture-start) déclenché sur Fusion AI."
          : "URL Fusion AI enregistrée (vérifiez tunnel HTTPS si échec réseau).",
      );
    }
  };
  const [nodeFilter, setNodeFilter] = useState<NodeFilter>("all");
  const [nodesViewMode, setNodesViewMode] = useState<"canvas" | "cards">("canvas");
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [showTechConfig, setShowTechConfig] = useState(false);

  const m07Url = LIVE_WEBHOOK_URLS["96e0abaa-6f4a-4aec-9afd-08a49274b9a4"];
  const simulateCollisionM07 = async () => {
    if (!m07Url) return;
    const liveSnap = useStore.getState().snapshot;
    try {
      const resp = await fetch(m07Url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          run_id: liveSnap.execution.run_id || "run-test",
          stitch_id: liveSnap.execution.stitch_id || 1,
          type: "collision",
          motif: "contact simulé depuis Dashboard",
        }),
      });
      pushToast(
        resp.ok
          ? "Collision M07 envoyée à Fusion AI (WF04) → Arrêt d'urgence + Airtable."
          : `M07 HTTP ${resp.status} reçu de Fusion AI.`,
      );
    } catch {
      pushToast("Impossible de joindre le webhook M07 Fusion AI.");
    }
  };

  const nodes = WORKFLOW_NODES[activeWorkflow] ?? [];
  const filteredNodes = nodes.filter((n) => matchesNodeFilter(n.type, nodeFilter));
  const selectedNode = filteredNodes.find((n) => n.id === selectedNodeId) ?? filteredNodes[0] ?? nodes[0];
  const totalNodes = Object.values(WORKFLOW_NODES).reduce((s, arr) => s + arr.length, 0);

  const hajarCards = computeHajarWorkflowMetrics(snapshot, isLive, {
    sessionNbPoints,
    sessionMaxAgeS,
    sessionAuthDelayS,
    wfExecTimeoutMs,
    wfAgeMode,
  });

  const filterChips: { id: NodeFilter; label: string }[] = [
    { id: "all", label: `Tous (${nodes.length})` },
    { id: "Webhook", label: `Webhook (${nodes.filter((n) => matchesNodeFilter(n.type, "Webhook")).length})` },
    { id: "Code", label: `Code / Switch (${nodes.filter((n) => matchesNodeFilter(n.type, "Code")).length})` },
    { id: "IF", label: `IF Garde (${nodes.filter((n) => matchesNodeFilter(n.type, "IF")).length})` },
    { id: "HTTP", label: `HTTP (${nodes.filter((n) => matchesNodeFilter(n.type, "HTTP")).length})` },
    { id: "Airtable", label: `Airtable (${nodes.filter((n) => matchesNodeFilter(n.type, "Airtable")).length})` },
  ];

  const statusPill =
    wfGatewayMode === "fastapi_live"
      ? "Passerelle FastAPI (Live)"
      : "En test · Passerelle en attente";

  const optBtn = (active: boolean) =>
    `hud-action rounded-xl px-2.5 py-2 border text-[11px] font-extrabold transition-all text-center ${
      active
        ? "hud-primary bg-mint border-brand text-brandtext shadow-sm"
        : "bg-surface/80 border-line text-ink hover:bg-mint/45"
    }`;

  return (
    <DrawerShell
      side="left"
      wide
      title="Pipeline Workflows F-Automation"
      subtitle={`4 workflows interconnectés · 8 modules (M01..M08) · ${totalNodes} nœuds`}
      badge={LEFT_RAIL_ITEMS[1]!.icon}
      statusText={workflowsTab === "params" ? statusPill : undefined}
      onClose={onClose}
    >
      {/* Onglets + chaîne d'enchaînement */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="inline-flex gap-1 bg-surface/85 p-1 rounded-2xl border border-line/80">
          <button
            type="button"
            onClick={() => setWorkflowsTab("params")}
            className={`hud-action px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all ${
              workflowsTab === "params" ? "hud-primary" : ""
            }`}
          >
            <SettingsIcon /> Paramètres Workflows
          </button>
          <button
            type="button"
            onClick={() => setWorkflowsTab("nodes")}
            className={`hud-action px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all ${
              workflowsTab === "nodes" ? "hud-primary" : ""
            }`}
          >
            <WorkflowIcon /> Nœuds &amp; Liaisons ({totalNodes})
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="text-[10px] font-extrabold text-brandtext bg-mint/85 px-2.5 py-1 rounded-full border border-brand/25">
            {workflowsTab === "params"
              ? "Chaîne : 01 → 02 → 03 ⇄ 02 · Incidents → 04 (M07) · Fin 3e pt → 04 (M08)"
              : `Liaisons §5 : ${WORKFLOW_LINKS.length} routes inter-workflows`}
          </div>
          {workflowsTab === "nodes" && (
            <a
              href={ABAFUSION_GRAPHS[activeWorkflow].automationUrl}
              target="_blank"
              rel="noreferrer"
              className="hud-action hud-primary px-3 py-1.5 text-[11px] font-extrabold hover:opacity-95"
            >
              Ouvrir dans Fusion AI (WF{activeWorkflow}) <LinkIcon size={13} />
            </a>
          )}
        </div>
      </div>

      {/* Bandeau des 4 workflows */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 mb-2.5">
        {WORKFLOW_METAS.map((wf, idx) => {
          const isActive = activeWorkflow === wf.id;
          const isDone = wf.id === "01" && !isActive;
          return (
            <div key={wf.id} className="contents">
              <button
                type="button"
                onClick={() => {
                  setActiveWorkflow(wf.id);
                  setNodeFilter("all");
                }}
                className={`flex-1 min-w-[145px] text-left rounded-2xl p-2.5 border-[1.5px] transition-all ${
                  isActive
                    ? "border-brand bg-mint/90 shadow-md"
                    : isDone
                      ? "border-[#14C38E] bg-[#E8FAF4]/80 dark:bg-[#12353A]/70"
                      : "border-line bg-surface/85 hover:bg-mint/40"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-extrabold text-brandtext uppercase">
                  <span>{wf.title}</span>
                  <span>{isActive ? <><CircleIcon size={10} /> Actif</> : isDone ? <><CheckCircleIcon /> Testé</> : wf.status}</span>
                </div>
                <div className="text-[13px] font-black text-ink mt-0.5">{wf.modules}</div>
              </button>
              {idx < WORKFLOW_METAS.length - 1 && (
                <span className="hidden sm:inline text-base font-black text-brand shrink-0">
                  {idx === 1 ? <SwapIcon /> : <ArrowRightIcon />}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {workflowsTab === "params" ? (
        <>
          {/* 4 cartes Pro Hajar : seuils validés + métriques temps réel / Airtable */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {hajarCards.map((card) => {
              const isTeal = card.accent === "teal";
              return (
                <div
                  key={card.id}
                  className="relative rounded-2xl bg-surface/90 border border-line/85 p-3 pl-4 shadow-sm flex flex-col justify-between gap-2 overflow-hidden"
                >
                  <span
                    className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${
                      isTeal
                        ? "bg-gradient-to-b from-[#14C38E] to-[#0E9384]"
                        : "bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]"
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-lg text-[10.5px] font-black grid place-items-center ${
                          isTeal
                            ? "bg-mint text-brandtext"
                            : "bg-blue-500/15 text-blue-600 dark:text-blue-300"
                        }`}
                      >
                        {card.id}
                      </span>
                      <span className="text-[12px] font-black tracking-wide text-ink">
                        {card.title}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                        isTeal
                          ? "bg-mint/85 text-brandtext border-brand/25"
                          : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
                      }`}
                    >
                      {card.modules}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {card.items.map((item) => {
                      const isParam = item.kind === "param";
                      return (
                        <div
                          key={item.label}
                          className={`rounded-xl px-2.5 py-2 flex flex-col justify-between gap-1 ${
                            isParam
                              ? isTeal
                                ? "bg-mint/55 border border-brand/25"
                                : "bg-blue-500/5 border border-blue-500/20"
                              : "bg-surface/60 border border-dashed border-line"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-muted truncate" title={item.label}>
                              {item.label}
                            </span>
                            <span
                              className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                                isParam
                                  ? isTeal
                                    ? "bg-brand/15 text-brandtext"
                                    : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                  : "bg-line/45 text-muted"
                              }`}
                            >
                              {isParam ? "Paramètre" : "Live / AT"}
                            </span>
                          </div>
                          {isParam ? (
                            <div className="text-[18px] font-black text-ink leading-none tabular-nums">
                              {item.value}
                              {item.unit && (
                                <span
                                  className={`text-[11px] font-extrabold ml-1 ${
                                    isTeal ? "text-brand" : "text-blue-600 dark:text-blue-400"
                                  }`}
                                >
                                  {item.unit}
                                </span>
                              )}
                            </div>
                          ) : item.pending ? (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-surface border border-line text-[11px] font-extrabold text-muted w-fit">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                              À calculer
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-mint border border-brand/30 text-[12px] font-black text-brandtext w-fit tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#14C38E]" />
                              {item.value}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-line/60">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-muted truncate">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" className="shrink-0" aria-hidden="true">
                        <path d="M11.3 2.3L3.1 5.6c-.5.2-.5.9 0 1.1l8.2 3.3c.4.2 1 .2 1.4 0l8.2-3.3c.5-.2.5-.9 0-1.1l-8.2-3.3c-.4-.2-1-.2-1.4 0z" fill="#FCB400" />
                        <path d="M12.7 11.7v9.1c0 .5.5.8 1 .6l8.6-3.4c.3-.1.5-.4.5-.8V8.1c0-.5-.5-.8-1-.6l-8.6 3.4c-.3.1-.5.4-.5.8z" fill="#18BFFF" />
                        <path d="M10.7 12.1L2.2 8.7c-.5-.2-1 .1-1 .6v8.9c0 .3.2.6.5.8l8.5 3.4c.5.2 1-.1 1-.6v-8.9c0-.4-.2-.7-.5-.8z" fill="#F82B60" />
                      </svg>
                      {card.sourceText}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {card.tableLinks.map((tbl) => (
                        <a
                          key={tbl.url}
                          href={tbl.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hud-action text-[9.5px] font-extrabold px-2 py-0.5"
                        >
                          {tbl.label} <LinkIcon size={13} />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Barre basse épurée */}
          <div className="mt-2.5 rounded-2xl bg-surface/85 border border-line/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTechConfig(true)}
                className="hud-action px-3 py-1.5 text-[11px] font-extrabold"
              >
                <SettingsIcon /> Config Technique (Passerelle / Auth / M07)
              </button>
              <a
                href={AIRTABLE_BASE_URL}
                target="_blank"
                rel="noreferrer"
                className="hud-action gap-1.5 px-3 py-1.5 text-[11px] font-extrabold"
              >
                Ouvrir Airtable (6 tables) <LinkIcon size={13} />
              </a>
              <span className="hidden md:inline text-[10px] font-semibold text-muted">
                ● En mode Live, « À calculer » se met à jour depuis FastAPI
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void syncOrConnectGateway()}
                className="hud-action px-3 py-1.5 text-[11px] font-extrabold"
              >
                <RefreshIcon /> {isLive ? "Sync FastAPI" : "Synchroniser"}
              </button>
              <button
                type="button"
                onClick={() => void launchWf01Fusion()}
                className="hud-action hud-primary px-3.5 py-1.5 text-[11px] font-extrabold hover:opacity-95"
              >
                <PlayIcon /> Lancer WF01
              </button>
            </div>
          </div>

          {/* Sous-modale Config Technique (Passerelle, Timeouts, M07, M08) */}
          {showTechConfig && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Config Technique Workflows"
              className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowTechConfig(false)}
            >
              <div
                className="w-full max-w-[840px] max-h-[88vh] overflow-y-auto rounded-[22px] bg-glass border border-[color:var(--c-glass-border)] backdrop-blur-xl shadow-2xl p-4 space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-line/70">
                  <div>
                    <h3 className="text-[14px] font-black text-ink">
                      <SettingsIcon /> Config Technique (Passerelle · Timeouts · Incidents · Bilan)
                    </h3>
                    <p className="text-[10.5px] font-semibold text-muted">
                      Réglages réseau &amp; sécurité synchronisés avec FastAPI (cachés de la vue principale)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTechConfig(false)}
                    aria-label="Fermer Config Technique"
                    className="hud-orb"
                  >
                    <CloseIcon />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 1. Passerelle & Authentification */}
                  <div className="rounded-2xl bg-surface/90 border border-line/80 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-brandtext">1. Passerelle &amp; Fusion AI</span>
                      <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-mint text-brandtext">stg-orch</span>
                    </div>
                    <input
                      type="text"
                      aria-label="URL base Fusion AI"
                      value={wfFusionBaseUrl}
                      onChange={(e) => setWorkflowSetting("wfFusionBaseUrl", e.target.value)}
                      placeholder="https://stg-orch-api.abafusion.ai/webhook"
                      className="w-full px-2.5 py-1.5 rounded-xl bg-surface border border-line text-[10.5px] font-mono text-ink"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkflowSetting("wfGatewayMode", "test_webhook");
                          pushToast("Orchestration : Mode Test (webhook.site / Postman)");
                        }}
                        className={optBtn(wfGatewayMode === "test_webhook")}
                      >
                        {wfGatewayMode === "test_webhook" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Mode Test (webhook.site)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkflowSetting("wfGatewayMode", "fastapi_live");
                          pushToast("Orchestration : Passerelle FastAPI (Live)");
                        }}
                        className={optBtn(wfGatewayMode === "fastapi_live")}
                      >
                        {wfGatewayMode === "fastapi_live" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Passerelle FastAPI (Live)
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfWebhookAuth", "none")}
                        className={optBtn(wfWebhookAuth === "none")}
                      >
                        {wfWebhookAuth === "none" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Auth : Aucun (test)
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfWebhookAuth", "bearer")}
                        className={optBtn(wfWebhookAuth === "bearer")}
                      >
                        {wfWebhookAuth === "bearer" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Token Bearer
                      </button>
                    </div>
                  </div>

                  {/* 2. Timeouts, Âge & Garde Anti-rejeu */}
                  <div className="rounded-2xl bg-surface/90 border border-line/80 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-brandtext">2. Timeouts, Âge &amp; Anti-rejeu</span>
                      <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-mint text-brandtext">Sécurité</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfAgeMode", "service_2s")}
                        className={optBtn(wfAgeMode === "service_2s")}
                      >
                        {wfAgeMode === "service_2s" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}AGE_MAX_S : Service (2 s)
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfAgeMode", "test_illimite")}
                        className={optBtn(wfAgeMode === "test_illimite")}
                      >
                        {wfAgeMode === "test_illimite" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Test (31536000 s)
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between text-[10.5px] font-bold text-ink">
                        <span>Délai accord opérateur (M04)</span>
                        <span className="font-black text-brandtext">{sessionAuthDelayS} s</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Délai accord opérateur M04"
                        min={30}
                        max={300}
                        step={10}
                        value={sessionAuthDelayS}
                        onChange={(e) => setSessionSetting("sessionAuthDelayS", Number(e.target.value))}
                        className="w-full h-1.5 accent-[var(--c-brand)] cursor-pointer mt-1"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[10px] font-bold text-ink">
                          <span>HTTP std</span>
                          <span className="font-black text-brandtext">{Math.round(wfHttpTimeoutMs / 1000)} s</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Timeout HTTP standard"
                          min={5000}
                          max={30000}
                          step={1000}
                          value={wfHttpTimeoutMs}
                          onChange={(e) => setWorkflowSetting("wfHttpTimeoutMs", Number(e.target.value))}
                          className="w-full h-1.5 accent-[var(--c-brand)] cursor-pointer mt-1"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] font-bold text-ink">
                          <span>Exécution M05</span>
                          <span className="font-black text-brandtext">{Math.round(wfExecTimeoutMs / 1000)} s</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Timeout exécution M05"
                          min={20000}
                          max={120000}
                          step={5000}
                          value={wfExecTimeoutMs}
                          onChange={(e) => setWorkflowSetting("wfExecTimeoutMs", Number(e.target.value))}
                          className="w-full h-1.5 accent-[var(--c-brand)] cursor-pointer mt-1"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-mint/70 border border-brand/25 px-2.5 py-1 text-[10px] font-extrabold text-[#097A5C] dark:text-[#6EE7B7]">
                      <span>Garde anti-rejeu : ACTIF</span>
                      <span>Relance M05 : 0 (verrouillé)</span>
                    </div>
                  </div>

                  {/* 3. Gestion Incidents & Arrêt (WF04 · M07) */}
                  <div className="rounded-2xl bg-surface/90 border border-line/80 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-brandtext">3. Gestion Incidents &amp; Arrêt (M07)</span>
                      <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-mint text-brandtext">JS Classer</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfM07StopPolicy", "arret_liste")}
                        className={optBtn(wfM07StopPolicy === "arret_liste")}
                      >
                        {wfM07StopPolicy === "arret_liste" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Arrêt ARRET (collision/échec…)
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfM07StopPolicy", "all_incidents")}
                        className={optBtn(wfM07StopPolicy === "all_incidents")}
                      >
                        {wfM07StopPolicy === "all_incidents" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Arrêt sur tout incident
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "telegram", label: "Telegram" },
                          { id: "slack", label: "Slack" },
                          { id: "email", label: "E-mail" },
                        ] as const
                      ).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setWorkflowSetting("wfM07AlertChannel", ch.id);
                            pushToast(`Canal alerte M07 : ${ch.label}`);
                          }}
                          className={optBtn(wfM07AlertChannel === ch.id)}
                        >
                          {wfM07AlertChannel === ch.id ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}
                          {ch.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-ink pt-0.5">
                      <span>GET/POST /suture/stop_confirm</span>
                      <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[9.5px] font-black">OBLIGATOIRE</span>
                    </div>
                  </div>

                  {/* 4. Bilan & Source de données (WF04 · M08) */}
                  <div className="rounded-2xl bg-surface/90 border border-line/80 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-brandtext">4. Bilan &amp; Source de données (M08)</span>
                      <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-mint text-brandtext">Code JS</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfM08DataSource", "test_data")}
                        className={optBtn(wfM08DataSource === "test_data")}
                      >
                        {wfM08DataSource === "test_data" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Données de test
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfM08DataSource", "airtable_live")}
                        className={optBtn(wfM08DataSource === "airtable_live")}
                      >
                        {wfM08DataSource === "airtable_live" ? <CheckCircleIcon size={12} /> : <CircleIcon size={12} />}Airtable Live (run_id)
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-ink pt-0.5">
                      <span>Calcul indicateurs &amp; Rédiger bilan</span>
                      <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[9.5px] font-black">CODE JS DÉTERMINISTE</span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-ink">
                      <span>Option LLM narratif additionnel</span>
                      <button
                        type="button"
                        onClick={() => setWorkflowSetting("wfM08UseLlm", !wfM08UseLlm)}
                        className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-black transition-all ${
                          wfM08UseLlm ? "bg-brand text-white" : "bg-surface border border-line text-muted"
                        }`}
                      >
                        {wfM08UseLlm ? "OPTIONNEL · ON" : "OPTIONNEL · OFF"}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void syncOrConnectGateway();
                      setShowTechConfig(false);
                    }}
                    className="hud-action hud-primary px-4 py-1.5 text-[11px] font-extrabold hover:opacity-95"
                  >
                    Enregistrer &amp; Fermer
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : nodesViewMode === "canvas" ? (
        <AbaFusionCanvas
          workflowId={activeWorkflow}
          focusNodeId={focusNodeId}
          onSwitchToCards={() => setNodesViewMode("cards")}
          onJumpToWorkflowNode={(targetWf, targetNodeId) => {
            setActiveWorkflow(targetWf);
            setFocusNodeId(targetNodeId);
          }}
          onTriggerWf01={() => void launchWf01Fusion()}
          onSimulateCollisionM07={() => void simulateCollisionM07()}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
            <div className="flex flex-wrap gap-1.5">
              {filterChips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setNodeFilter(c.id)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border transition-all ${
                    nodeFilter === c.id
                      ? "bg-brand text-white border-brand shadow-sm"
                      : "bg-surface/85 text-ink border-line hover:bg-mint/50"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setNodesViewMode("canvas")}
              className="hud-action px-2.5 py-1 text-[10.5px] font-extrabold hover:opacity-90"
            >
              <WorkflowIcon /> Graphe Fusion AI 1:1
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[215px] overflow-y-auto pr-1">
            {filteredNodes.map((n) => {
              const isSel = selectedNode?.id === n.id;
              const isGate =
                n.type === "IF" ||
                n.label.toLowerCase().includes("strict") ||
                n.label.toLowerCase().includes("valide") ||
                n.label.toLowerCase().includes("nécessaire");
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNodeId(n.id)}
                  className={`text-left rounded-xl p-2.5 border border-line border-l-[3.5px] transition-all ${
                    isGate ? "border-l-[#E79C26]" : "border-l-brand"
                  } ${isSel ? "bg-mint/90 ring-1 ring-brand" : "bg-surface/85 hover:bg-mint/50"}`}
                >
                  <div className="flex justify-between text-[10px] font-extrabold text-brandtext mb-0.5">
                    <span>#{String(n.id).padStart(2, "0")} · {n.type}</span>
                  </div>
                  <div className="text-xs font-extrabold text-ink truncate">{n.label}</div>
                  <div className="text-[10px] text-muted truncate mt-0.5">{n.role}</div>
                </button>
              );
            })}
          </div>

          {selectedNode && (
            <div className="mt-2.5 rounded-xl bg-surface/90 border border-line px-3 py-2 text-xs">
              <span className="font-extrabold text-brandtext">
                #{String(selectedNode.id).padStart(2, "0")} {selectedNode.label} :{" "}
              </span>
              <span className="text-ink">
                {selectedNode.role} — {selectedNode.settings}
              </span>
            </div>
          )}
        </>
      )}
    </DrawerShell>
  );
}

export function VisionDrawer({ onClose }: { onClose: () => void }) {
  const openDrawer = useStore((s) => s.openDrawer);
  const pc = useStore(s => s.visionSourceMode === "pc_usb");
  const usbVisionUrl = useStore((s) => s.usbVisionUrl);
  const setUsbVisionUrl = useStore((s) => s.setUsbVisionUrl);
  const snap = useStore((s) => s.snapshot);
  const pushToast = useStore((s) => s.pushToast);
  const visionRgb = snap.visionImages?.rgb ?? null;
  const { frame, status, capture } = useVisionLive();
  const frameUrl = useFrameUrl(frame?.image);
  const displayUrl = frameUrl ?? visionRgb;
  const isLive = (status === "live" && Boolean(frame)) || Boolean(visionRgb);
  const [urlInput, setUrlInput] = useState(usbVisionUrl);

  const pairsList = frame?.pairs.length
    ? frame.pairs
    : snap.pairs.pairs.map((p) => ({
        id: p.stitch_id,
        entry_px: [p.E.x, p.E.y] as [number, number],
        exit_px: [p.X.x, p.X.y] as [number, number],
      }));
  const width = frame?.width ?? snap.camera.resolution?.w ?? 640;
  const height = frame?.height ?? snap.camera.resolution?.h ?? 480;

  return (
    <DrawerShell
      side="left"
      wide
      title="Vision IA · Caméra USB Directe"
      subtitle={pc ? "Caméra locale · Vidéo directe" : "Caméra USB robot (Mustapha) · Détection IA temps réel (E → X)"}
      badge={LEFT_RAIL_ITEMS[2]!.icon}
      statusText={pc ? "Caméra PC (USB)" : isLive ? "Flux USB actif" : "En attente"}
      statusTone={isLive ? "live" : "warn"}
      onClose={onClose}
    >
      <CameraSourceSwitch />
      <div className="flex flex-wrap gap-2 mb-3">
        <input
          type="url"
          aria-label="URL flux caméra USB Mustapha"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          className="flex-1 min-w-[220px] rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-mono text-ink"
          placeholder="http://100.x.x.x:8080/..."
        />
        <button
          type="button"
          onClick={() => {
            setUsbVisionUrl(urlInput);
            pushToast("URL Caméra USB Mustapha mise à jour.");
          }}
          className="hud-action px-3.5 py-1.5 text-xs font-extrabold"
        >
          Appliquer URL
        </button>
        <button type="button" className="hud-action px-3.5 py-1.5 text-xs font-extrabold"
          onClick={() => {
            setUrlInput(VISION_DASHBOARD_URL);
            setUsbVisionUrl(VISION_DASHBOARD_URL);
          }}>
          Défaut
        </button>
      </div>
      {pc ? <PcCameraPanel /> : displayUrl ? (
        <div className="grid md:grid-cols-[240px_1fr] gap-4 items-stretch">
          <div className="rounded-2xl bg-[#081820]/85 border border-brand/35 p-2 flex flex-col gap-1.5">
            <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#040E14]">
              <img src={displayUrl} alt="Caméra USB Mustapha en direct" className="w-full h-full object-contain" />
              <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0C232C]/90 text-[#6EE7B7] border border-[#14C38E]/50">
                <span className="w-1.5 h-1.5 rounded-full bg-[#14C38E] animate-pulse" />
                USB LIVE · {width}×{height}
              </span>
            </div>
            <div className="flex justify-between text-[10px] font-bold text-[#9DB4BE] px-1">
              <span>Modèle {snap.observation.model}</span>
              <span>Origine haut-gauche</span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2.5">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface/85 border border-line/70 px-3 py-2">
                <div className="text-[10px] font-extrabold uppercase text-muted">Résolution</div>
                <div className="text-[13px] font-black text-brandtext mt-0.5">{width} × {height} px</div>
              </div>
              <div className="rounded-xl bg-surface/85 border border-line/70 px-3 py-2">
                <div className="text-[10px] font-extrabold uppercase text-muted">Paires détectées</div>
                <div className="text-[13px] font-black text-brandtext mt-0.5">{pairsList.length} paire(s)</div>
              </div>
              <div className="rounded-xl bg-surface/85 border border-line/70 px-3 py-2">
                <div className="text-[10px] font-extrabold uppercase text-muted">Source</div>
                <div className="text-[13px] font-black text-brandtext mt-0.5">Caméra USB IA</div>
              </div>
            </div>

            <div className={`max-h-[210px] overflow-y-auto pr-1 ${pairsList.length > 3 ? "grid sm:grid-cols-2 gap-1.5" : "space-y-1.5"}`}>
              {pairsList.length ? (
                pairsList.map((p) => {
                  const compact = pairsList.length > 3;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl bg-surface/85 border border-line/70 ${compact ? "px-2.5 py-1.5" : "px-3 py-2"} flex flex-wrap items-center justify-between gap-1.5 text-xs`}
                    >
                      <div className="flex items-center gap-1.5 font-extrabold text-ink">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-mint text-brandtext">
                          P{p.id}
                        </span>
                        {!compact && <span>Point de suture #{p.id}</span>}
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
                        <span className="px-1.5 py-0.5 rounded-lg bg-[#FCE8E6] text-[#9E211B] dark:bg-[#3B181C] dark:text-[#FCA5A5]">
                          {compact ? `(${p.entry_px.join(",")})` : `E (${p.entry_px.join(", ")})`}
                        </span>
                        <span className="text-muted"><ArrowRightIcon /></span>
                        <span className="px-1.5 py-0.5 rounded-lg bg-[#E3F0FC] text-[#1557B0] dark:bg-[#102944] dark:text-[#93C5FD]">
                          {compact ? `(${p.exit_px.join(",")})` : `X (${p.exit_px.join(", ")})`}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl bg-surface/85 border border-line/70 px-3 py-2.5 text-xs text-muted sm:col-span-2">
                  Flux USB actif · Aucune paire détectée sur cette frame.
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openDrawer("wallcam")}
                className="hud-action px-4 py-2 text-xs font-extrabold"
              >
                Ouvrir Caméra USB IA <LinkIcon size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (frame && Date.now() - frame.capturedAt < 5000) capture();
                  openDrawer("decision");
                }}
                className="hud-action hud-primary flex-1 px-4 py-2 text-xs font-extrabold hover:opacity-95"
              >
                Figer l&apos;image <ArrowRightIcon /> Décision <CheckCircleIcon />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-surface/85 border border-line/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-brandtext">Flux direct Caméra USB (Mustapha + Modèle IA)</div>
              <p className="text-xs text-muted mt-0.5">
                La caméra USB embarque directement le modèle de détection : aucun scan QR requis.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-warnbg text-warntext">
              En attente de flux USB
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-surface/80 border border-line/60 p-2.5">
              <strong className="text-brandtext">1. Caméra USB Robot</strong>
              <p className="text-[11px] text-muted mt-0.5">Flux vidéo direct avec le modèle déjà chargé chez Mustapha.</p>
            </div>
            <div className="rounded-xl bg-surface/80 border border-line/60 p-2.5">
              <strong className="text-brandtext">2. Paires E → X</strong>
              <p className="text-[11px] text-muted mt-0.5">Détection en temps réel affichée sur l&apos;écran mural 3D.</p>
            </div>
            <div className="rounded-xl bg-surface/80 border border-line/60 p-2.5">
              <strong className="text-brandtext">3. Validation M04</strong>
              <p className="text-[11px] text-muted mt-0.5">Autorisation point par point sans scan téléphone.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openDrawer("wallcam")}
            className="hud-action hud-primary px-4 py-2 text-xs font-extrabold hover:opacity-95"
          >
            Ouvrir le flux Caméra USB Live <LinkIcon size={13} />
          </button>
        </div>
      )}
    </DrawerShell>
  );
}

export function TelemetrieDrawer({ onClose }: { onClose: () => void }) {
  const {
    snapshot: snap, twinJoints, setTwinJoint, twinGripper, setTwinGripper, syncTwinPose, resetTwinPose, sutureProgress, setSutureProgress,
  } = useStore();
  const rows = buildJointRows(snap.joints, twinJoints);
  const [efforts] = useState(["1,0 Nm", "3,4 Nm", "5,9 Nm", "1,0 Nm"]);
  const baseTargets = [0.0, -22.95, 48.75, 0.0];
  const limits: readonly [number, number][] = [
    [-90, 90],
    [-90, 90],
    [-90, 120],
    [-90, 90],
  ];

  return (
    <DrawerShell
      side="left"
      wide
      title="Télémétrie articulaire 4-DOF · /joint_states"
      subtitle="Suivi visuel temps réel des 4 axes (J1, J2, J3, J6) · J4/J5 retirés · Solveur IK 4-DOF"
      badge={LEFT_RAIL_ITEMS[3]!.icon}
      statusText="60 FPS · Synchronisé"
      onClose={onClose}
    >
      <div className="grid grid-cols-[110px_64px_64px_54px_1fr_64px_54px] items-center gap-2 px-3 py-1 text-[10px] font-extrabold text-muted uppercase">
        <span>Axe</span>
        <span>Cible</span>
        <span>Actuel</span>
        <span>Err.</span>
        <span>Course articulaire (limite à limite)</span>
        <span>Effort</span>
        <span>État</span>
      </div>

      <div className="space-y-1.5">
        {rows.map((j, idx) => {
          const deg = twinJoints[idx] ?? 0;
          const isZero = Math.abs(deg) < 0.05 && sutureProgress === 0;
          const targetVal = isZero ? (baseTargets[idx] ?? 0) : deg;
          const actualVal = deg;
          const errVal = isZero ? 0.0 : actualVal - targetVal;
          const [minDeg, maxDeg] = limits[idx] ?? [-90, 90];
          const pct = Math.max(4, Math.min(96, ((actualVal - minDeg) / (maxDeg - minDeg)) * 100));
          const shortLabels = ["J1 Base (1:1)", "J2 Épaule (4:1)", "J3 Coude (7:1)", "J6 Pince (1:1)"];

          return (
            <div
              key={j.name}
              className="grid grid-cols-[110px_64px_64px_54px_1fr_64px_54px] items-center gap-2 rounded-xl bg-surface/85 border border-line/70 px-3 py-2 text-[11.5px] font-bold"
            >
              <span className="text-brandtext font-extrabold">{shortLabels[idx] ?? j.name}</span>
              <span className="text-ink">{targetVal.toFixed(1).replace(".", ",")}°</span>
              <span className="text-ink">{actualVal.toFixed(1).replace(".", ",")}°</span>
              <span className="text-brandtext">{errVal >= 0 ? `+${errVal.toFixed(1).replace(".", ",")}` : errVal.toFixed(1).replace(".", ",")}°</span>
              <div className="relative flex items-center">
                <div className="w-full h-2 rounded-full bg-ink/10 relative">
                  <div
                    className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-ink/25"
                    style={{ left: `${((0 - minDeg) / (maxDeg - minDeg)) * 100}%` }}
                  />
                  <div
                    className="absolute -top-1 w-3.5 h-3.5 rounded-full bg-brand border-2 border-white shadow -translate-x-1/2 pointer-events-none"
                    style={{ left: `${pct}%` }}
                  />
                </div>
                <input
                  type="range"
                  aria-label={shortLabels[idx] ?? j.name}
                  min={minDeg}
                  max={maxDeg}
                  step={0.5}
                  value={deg}
                  onChange={(e) => setTwinJoint(idx, Number(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
              <span className="text-ink">{efforts[idx] ?? "1,0 Nm"}</span>
              <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D7F5EE] text-[#097A5C] dark:bg-[#123A36] dark:text-[#6EE7B7]">
                OK
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface/85 border border-line/70 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <span className="font-extrabold text-brandtext whitespace-nowrap">Avancement suture 3D :</span>
          <input
            type="range"
            aria-label="Avancement suture 3D"
            min={0}
            max={9}
            step={0.1}
            value={sutureProgress}
            onChange={(e) =>
              applyStitchPoseToTwin(Number(e.target.value), { setTwinJoint, setTwinGripper, setSutureProgress, syncTwinPose })
            }
            className="flex-1 accent-[var(--c-brand)] cursor-pointer"
          />
          <span className="font-black text-ink w-12 text-right">{sutureProgress.toFixed(1)} / 9</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => syncTwinPose([0, -22.95, 48.75, 0], twinGripper, sutureProgress)}
            className="hud-action px-3 py-1 font-extrabold text-[11px]"
          >
            Pose CAO
          </button>
          <button
            type="button"
            onClick={resetTwinPose}
            className="hud-action px-3 py-1 font-extrabold text-[11px] hover:opacity-90"
          >
            Pose Zéro (L)
          </button>
        </div>
      </div>
    </DrawerShell>
  );
}
