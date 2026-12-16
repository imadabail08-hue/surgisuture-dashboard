import { useEffect, useState } from "react";
import { useFrameUrl } from "./VisionBridge";
import { useVisionLive } from "./vision-live";
import { generateBilanPdfBlob } from "./pdf-export";
import { LiveAdapter } from "@/adapters";
import { VISION_DASHBOARD_URL } from "@/config/live-urls";
import { useStore, type StageMode, type TwinCameraPreset } from "@/store";
import { DrawerShell, RadialRing, RIGHT_RAIL_ITEMS } from "./ProPrimitives";

export function VuesDrawer({ onClose }: { onClose: () => void }) {
  const {
    stageMode, setStageMode, twinCamera, setTwinCamera, openDrawer, pushToast,
  } = useStore();
  const { frame: visionFrame, status: visionStatus } = useVisionLive();
  const isVisionLive = visionStatus === "live" && Boolean(visionFrame);

  const presets: { id: StageMode; badge: string; title: string; desc: string }[] = [
    { id: "overview", badge: "Actif", title: "Vue générale", desc: "Plan large laboratoire, patient, bras robotique, écran mural live & poste opérateur." },
    { id: "zone", badge: "Macro", title: "Zone de suture", desc: "Gros plan avant-bras silicone, berceau aiguille stérile & surjet continu." },
    { id: "wall", badge: "Vision IA", title: "Écran mural IA", desc: "Cadrage direct sur l'écran mural affichant le flux Caméra Vision IA + U-Net++." },
  ];

  const cameras: { id: TwinCameraPreset; label: string; sub: string }[] = [
    { id: "Camera_Reference_16x9", label: "Plan salle (16:9)", sub: "Vue de référence" },
    { id: "Camera_Suture_Zoom", label: "Gros plan suture", sub: "Focus aiguille" },
    { id: "V12 • Progression", label: "Suivi progression", sub: "Trajectoire points" },
    { id: "V19_Cam_Robot", label: "Vue tête robot", sub: "Perspective effecteur" },
  ];

  return (
    <DrawerShell
      side="right"
      title="Vues 3D & Caméra Vision IA"
      subtitle="Contrôle des points de vue temps réel · Double-clic caméra libre ou préréglage"
      badge={RIGHT_RAIL_ITEMS[0]!.icon}
      statusText="60 FPS WebGL"
      onClose={onClose}
    >
      <div className="grid sm:grid-cols-3 gap-2.5 mb-3">
        {presets.map((p) => {
          const active = stageMode === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setStageMode(p.id);
                pushToast(`Caméra 3D : ${p.title}`);
              }}
              className={`text-left rounded-2xl p-3 border-2 transition-all ${
                active ? "border-brand bg-mint/90 shadow-sm" : "border-line bg-surface/85 hover:bg-mint/45"
              }`}
            >
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[12.5px] font-extrabold text-ink">{p.title}</span>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${active ? "bg-[#D7F5EE] text-[#097A5C]" : "text-muted"}`}>
                  {active ? "Actif" : p.badge}
                </span>
              </div>
              <p className="text-[10.5px] text-muted leading-snug">{p.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted mb-2">Angles de caméra 3D</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        {cameras.map((c) => {
          const active = twinCamera === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setTwinCamera(c.id);
                pushToast(`Angle 3D : ${c.label}`);
              }}
              className={`rounded-xl px-3 py-2 border text-left flex items-center justify-between gap-2 transition-all ${
                active ? "bg-mint border-brand text-brandtext shadow-sm" : "bg-surface/85 border-line text-ink hover:bg-mint/50"
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold truncate">{c.label}</div>
                <div className="text-[9.5px] font-semibold text-muted truncate">{c.sub}</div>
              </div>
              <span className="text-xs font-black shrink-0">{active ? "●" : "○"}</span>
            </button>
          );
        })}
      </div>

      <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted mb-2">Caméra réelle · Flux Vision IA</div>
      <div className="rounded-2xl bg-surface/90 border-[1.5px] border-brand/35 p-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0D9B97] to-[#0A6F6C] text-white grid place-items-center shadow shrink-0">
            <svg viewBox="0 0 24 24" className="w-5 h-5 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-ink">Caméra Vision IA en direct (Plein écran)</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border ${
                  isVisionLive
                    ? "bg-mint text-brandtext border-brand/35"
                    : "bg-warnbg text-warntext border-amber-500/30"
                }`}
              >
                {isVisionLive && visionFrame
                  ? `● Flux actif · ${visionFrame.width}×${visionFrame.height}`
                  : "○ En attente de connexion"}
              </span>
            </div>
            <div className="text-[10.5px] text-muted truncate mt-0.5">
              Ouvre le flux caméra Vision IA / QR code avec superposition des paires E₁/X₁..E₃/X₃
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openDrawer("wallcam")}
          className="px-3.5 py-2 rounded-full bg-brand text-white text-xs font-extrabold shadow hover:opacity-95 shrink-0"
        >
          Ouvrir Vision IA Live ↗
        </button>
      </div>
    </DrawerShell>
  );
}

export function DecisionDrawer({ onClose }: { onClose: () => void }) {
  const { adapter, snapshot: snap, gatewayStatus, openDrawer, pushToast } = useStore();
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const isLive = adapter instanceof LiveAdapter && gatewayStatus === "connected";
  const authPending = isLive && snap.auth?.decision === "en_attente" && !snap.twin?.executing && !submittingAuth;
  const sendLiveAuth = async (decision: "autorise" | "refus") => {
    if (!(adapter instanceof LiveAdapter) || !authPending) return;
    setSubmittingAuth(true);
    try {
      await adapter.sendAuthDecision(decision, snap.auth?.operateur ?? "op_demo");
      pushToast(
        decision === "autorise"
          ? `Point ${snap.execution.stitch_id} autorisé (M04) · exécution du jumeau 3D en cours.`
          : `Point ${snap.execution.stitch_id} refusé (M04) · incident routé vers M07.`,
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Erreur décision M04");
    } finally {
      setSubmittingAuth(false);
    }
  };
  const { frame, captured, selectedId, select, capture } = useVisionLive();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!captured) {
      setImageUrl(null);
      return;
    }
    const url = URL.createObjectURL(captured.image);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [captured]);
  const selected = captured?.pairs.find((p) => p.id === selectedId);
  const distPx = selected
    ? Math.hypot(selected.exit_px[0] - selected.entry_px[0], selected.exit_px[1] - selected.entry_px[1])
    : null;
  const markerR = captured ? Math.max(6, Math.round(Math.min(captured.width, captured.height) * 0.032)) : 12;

  return (
    <DrawerShell
      side="right"
      wide
      title="Sélection des points · Décision"
      subtitle="Choisissez une paire sur une image figée · Viseur SVG local E → X"
      badge={RIGHT_RAIL_ITEMS[1]!.icon}
      statusText={captured ? "Image figée" : isLive ? `Live · Point ${snap.execution.stitch_id}` : "En attente"}
      statusTone={captured || isLive ? "live" : "warn"}
      onClose={onClose}
    >
      {isLive && (
        <div className="mb-3 rounded-2xl bg-mint/80 border border-brand/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            <div className="font-extrabold text-brandtext">
              Accord opérateur M04 (Live) · {snap.execution.run_id} · Point {snap.execution.stitch_id}/{snap.execution.nb_points}
            </div>
            <div className="text-[11px] text-muted">{snap.execution.step}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!authPending}
              onClick={() => void sendLiveAuth("autorise")}
              className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-extrabold shadow-sm hover:opacity-95 disabled:opacity-45"
            >
              ✓ Autoriser (M04)
            </button>
            <button
              type="button"
              disabled={!authPending}
              onClick={() => void sendLiveAuth("refus")}
              className="px-3 py-1.5 rounded-xl bg-[#C74040] text-white text-xs font-extrabold shadow-sm hover:opacity-95 disabled:opacity-45"
            >
              ✕ Refuser
            </button>
          </div>
        </div>
      )}
      {!captured ? (
        <div className="rounded-2xl bg-surface/85 border border-line/70 p-4 space-y-3">
          <div className="text-sm font-bold text-ink">Aucune image capturée pour l&apos;instant</div>
          <p className="text-xs text-muted">
            Lorsque le téléphone est connecté, figez une image en direct ici pour sélectionner la paire à afficher sur l&apos;image.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={!frame}
              onClick={capture}
              className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-extrabold disabled:opacity-40"
            >
              Figer une image en direct
            </button>
            <button
              type="button"
              onClick={() => openDrawer("wallcam")}
              className="px-4 py-2 rounded-xl bg-surface/90 border border-brand text-brandtext text-xs font-extrabold hover:bg-mint/60"
            >
              Ouvrir Vision / QR ↗
            </button>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-[270px_1fr] gap-4 items-start">
          <div className="rounded-2xl bg-[#0D222C]/85 border border-brand/35 p-2.5 flex flex-col items-center">
            {imageUrl && (
              <div className="relative inline-block max-h-[340px] rounded-xl overflow-hidden bg-[#040E14]">
                <img
                  src={imageUrl}
                  alt="Image figée avec points détectés"
                  className="block max-h-[340px] w-auto object-contain"
                />
                <svg
                  viewBox={`0 0 ${captured.width} ${captured.height}`}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {captured.pairs.map((p) =>
                    p.id !== selectedId ? (
                      <circle
                        key={p.id}
                        cx={p.entry_px[0]}
                        cy={p.entry_px[1]}
                        r={Math.max(3, markerR * 0.45)}
                        fill="#14C38E"
                        opacity={0.55}
                      />
                    ) : null,
                  )}
                  {selected && (
                    <>
                      <line
                        x1={selected.entry_px[0]}
                        y1={selected.entry_px[1]}
                        x2={selected.exit_px[0]}
                        y2={selected.exit_px[1]}
                        stroke="#14C38E"
                        strokeWidth={Math.max(2, markerR * 0.25)}
                        strokeDasharray={`${markerR * 0.5} ${markerR * 0.35}`}
                      />
                      <circle
                        cx={selected.entry_px[0]}
                        cy={selected.entry_px[1]}
                        r={markerR}
                        fill="rgba(239, 68, 68, 0.22)"
                        stroke="#EF4444"
                        strokeWidth={Math.max(2, markerR * 0.25)}
                      />
                      <circle
                        cx={selected.exit_px[0]}
                        cy={selected.exit_px[1]}
                        r={markerR}
                        fill="rgba(59, 130, 246, 0.22)"
                        stroke="#3B82F6"
                        strokeWidth={Math.max(2, markerR * 0.25)}
                      />
                    </>
                  )}
                </svg>
              </div>
            )}
            <p className="text-[11px] font-bold text-[#9DB4BE] mt-2 text-center">
              Figée à {new Date(captured.capturedAt).toLocaleTimeString()} · {captured.width} × {captured.height} px
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-muted">
              Sélectionnez une paire de cette image (X vers la droite, Y vers le bas) :
            </p>
            <div className={`max-h-[215px] overflow-y-auto pr-1 ${captured.pairs.length > 3 ? "grid sm:grid-cols-2 gap-1.5" : "space-y-1.5"}`}>
              {captured.pairs.length ? (
                captured.pairs.map((p) => {
                  const isSel = selectedId === p.id;
                  const compact = captured.pairs.length > 3;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => select(p.id)}
                      className={`w-full text-left rounded-xl ${compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"} border-[1.5px] flex items-center justify-between gap-1.5 transition-colors ${
                        isSel
                          ? "border-brand bg-mint text-ink shadow-sm"
                          : "border-line bg-surface/85 text-ink hover:bg-mint/45"
                      }`}
                    >
                      <span className="truncate">
                        <strong className="text-brandtext">P{p.id}</strong> ·{" "}
                        {compact
                          ? `(${p.entry_px.join(",")})→(${p.exit_px.join(",")})`
                          : `Entrée (${p.entry_px.join(", ")}) → Sortie (${p.exit_px.join(", ")})`}
                      </span>
                      <span className={`text-[10.5px] font-extrabold shrink-0 ${isSel ? "text-brandtext" : "text-muted"}`}>
                        {compact ? (isSel ? "●" : "○") : isSel ? "● Sélectionnée" : "○ Choisir"}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-muted rounded-xl bg-surface/80 p-3 border border-line sm:col-span-2">
                  Aucune paire détectée sur cette image.
                </p>
              )}
            </div>

            <div
              className={`rounded-xl px-3 py-2 text-xs font-extrabold border ${
                selected
                  ? "bg-[#D7F5EE]/90 border-[#14C38E] text-[#097A5C] dark:bg-[#123A36]/90 dark:text-[#6EE7B7]"
                  : "bg-surface/80 border-line text-muted"
              }`}
            >
              {selected
                ? `✓ Sélection : P${selected.id} · E (${selected.entry_px.join(", ")}) → X (${selected.exit_px.join(", ")})${
                    distPx !== null ? ` · Δ = ${distPx.toFixed(1).replace(".", ",")} px` : ""
                  }`
                : "Aucune paire sélectionnée"}
            </div>

            <div className="rounded-xl bg-warnbg border border-[#EBD49E]/60 px-3 py-1.5 text-[11px] font-bold text-warntext">
              Cette sélection est locale : aucune commande robot n&apos;est envoyée.
            </div>

            <div className="flex flex-wrap gap-2.5 mt-0.5">
              <button
                type="button"
                disabled={!frame}
                onClick={capture}
                className="flex-1 px-4 py-2 rounded-xl bg-brand text-white text-xs font-extrabold disabled:opacity-40 shadow hover:opacity-95"
              >
                Figer une nouvelle image
              </button>
              <button
                type="button"
                onClick={() => openDrawer("wallcam")}
                className="px-4 py-2 rounded-xl bg-surface/90 border border-line text-ink text-xs font-extrabold hover:bg-mint/50"
              >
                Ouvrir Vision / QR ↗
              </button>
            </div>
          </div>
        </div>
      )}
    </DrawerShell>
  );
}

export function SecuriteDrawer({ onClose }: { onClose: () => void }) {
  const {
    adapter, demoStopRequested, setDemoStopRequested,
    gatewayUrl, gatewayStatus, gatewayError, connectGateway, disconnectGateway, pushToast,
  } = useStore();
  const [urlInput, setUrlInput] = useState(gatewayUrl);
  const isLive = adapter instanceof LiveAdapter;
  const isGatewayConnected = isLive && gatewayStatus === "connected";

  const handleConnectGateway = async () => {
    const ok = await connectGateway(urlInput);
    if (ok) {
      setDemoStopRequested(false);
      pushToast(`Passerelle FastAPI connectée (${urlInput}) · synchro Isaac Sim active.`);
    } else {
      pushToast(`Passerelle inaccessible (${urlInput}) · maintien Mode démo.`);
    }
  };

  const cards = [
    ["Arrêt d'urgence (E-Stop)", demoStopRequested ? "DÉCLENCHÉ (DÉMO)" : "ARMÉ · RELÂCHÉ", "0 ms coupure couple", demoStopRequested ? "ARRÊT" : "OK"],
    ["Horloge ROS 2 (/clock)", "use_sim_time=true", "Dérive : 0,4 ms", "OK"],
    ["Fraîcheur image RGB", "0,18 s ≤ 2,0 s", "28,7 img/s · GB10", "OK"],
    ["Collision & Berceau V21", "Garde > 11,4 cm", "J5 verrouillé < -10°", "OK"],
    ["Erreur solveur IK 6-DOF", "0,25 mm ≤ 2,0 mm", "Trajectoire surjet OK", "OK"],
    ["Bridge ROS 2 / Isaac Sim", isGatewayConnected ? "CONNECTÉ LIVE" : "DÉMO SIMULÉ", isGatewayConnected ? "WS /ws/twin actif" : "Prêt pour FastAPI 8000", isGatewayConnected ? "LIVE" : "ACTIF"],
  ] as const;

  const triggerEStop = async () => {
    const res = await adapter.requestStop();
    setDemoStopRequested(true);
    pushToast(res.reason);
  };

  return (
    <DrawerShell
      side="right"
      wide
      title="Sécurité, Garde-fous ROS 2 & Synchro"
      subtitle="Politique fail-closed · Vérification /clock, fraîcheur image & connexion Passerelle FastAPI"
      badge={RIGHT_RAIL_ITEMS[2]!.icon}
      statusText={
        demoStopRequested
          ? "E-Stop déclenché"
          : isGatewayConnected
            ? "Passerelle FastAPI connectée"
            : "Tous garde-fous NOMINAUX"
      }
      statusTone={demoStopRequested ? "danger" : "live"}
      onClose={onClose}
    >
      {/* Barre de raccordement Passerelle FastAPI & Isaac Sim DGX */}
      <div className="rounded-2xl bg-surface/90 border border-brand/30 p-2.5 mb-3 flex flex-wrap items-center gap-2">
        <label htmlFor="pro-gateway-url" className="text-[11px] font-extrabold text-brandtext whitespace-nowrap">
          Passerelle FastAPI :
        </label>
        <input
          id="pro-gateway-url"
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="http://127.0.0.1:8000"
          className="flex-1 min-w-[180px] rounded-full border border-line bg-bg/70 px-3 py-1 text-xs font-bold text-ink focus:outline-none focus:border-brand"
        />
        {isGatewayConnected ? (
          <button
            type="button"
            onClick={() => {
              disconnectGateway();
              pushToast("Passerelle déconnectée · retour Mode démo.");
            }}
            className="px-3.5 py-1.5 rounded-full bg-ink/10 border border-line text-xs font-extrabold text-ink hover:bg-warnbg transition-colors"
          >
            Déconnecter
          </button>
        ) : (
          <button
            type="button"
            disabled={gatewayStatus === "connecting"}
            onClick={handleConnectGateway}
            className="px-3.5 py-1.5 rounded-full bg-gradient-to-br from-[#0D9B97] to-[#097A77] text-white text-xs font-extrabold shadow hover:opacity-95 disabled:opacity-60"
          >
            {gatewayStatus === "connecting" ? "Connexion…" : "Connecter passerelle"}
          </button>
        )}
        {gatewayError && (
          <span className="w-full text-[10.5px] font-bold text-[#9E211B]">{gatewayError}</span>
        )}
      </div>

      <div className="grid sm:grid-cols-3 gap-2.5 mb-3">
        {cards.map(([t, v, s, st]) => (
          <div key={t} className="rounded-2xl bg-surface/85 border border-line/70 p-3">
            <div className="flex justify-between items-center gap-1 mb-1">
              <span className="text-[11px] font-extrabold text-muted">{t}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D7F5EE] text-[#097A5C] dark:bg-[#123A36] dark:text-[#6EE7B7]">
                {st}
              </span>
            </div>
            <div className="text-sm font-black text-brandtext">{v}</div>
            <div className="text-[10px] text-muted mt-0.5">{s}</div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-warnbg border border-[#EBD49E] p-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-extrabold text-warntext">Mode FAIL-CLOSED F-Automation activé</div>
          <div className="text-[10.5px] text-warntext/90">
            Tout dépassement de seuil (&gt; 2,0 mm, image &gt; 2 s ou doute opérateur) bascule immédiatement autorise=false vers M07.
          </div>
        </div>
        <div className="flex items-center gap-2">
          {demoStopRequested && !isGatewayConnected && (
            <button
              type="button"
              onClick={() => {
                setDemoStopRequested(false);
                pushToast("E-Stop démo réarmé.");
              }}
              className="px-3 py-2 rounded-full bg-surface border border-line text-ink text-xs font-extrabold hover:bg-mint/70"
            >
              Réarmer (démo)
            </button>
          )}
          <button
            type="button"
            onClick={triggerEStop}
            className="px-3.5 py-2 rounded-full bg-gradient-to-br from-[#C74040] to-[#9E2929] text-white text-xs font-extrabold shadow"
          >
            ⬢ TEST E-STOP
          </button>
        </div>
      </div>
    </DrawerShell>
  );
}

export function BilansDrawer({ onClose }: { onClose: () => void }) {
  const {
    snapshot: snap,
    sutureProgress,
    twinGripper,
    twinJoints,
    cameraSource,
    gatewayStatus,
    demoStopRequested,
    demoIncidentType,
    sessionNbPoints,
    sessionErrorMm,
    sessionStepMm,
    sessionMaxAgeS,
    sessionMarginMm,
    sessionAuthDelayS,
    openDrawer,
    pushToast,
  } = useStore();
  const { captured, selectedId } = useVisionLive();
  const [exporting, setExporting] = useState(false);

  const donePts = Math.min(sessionNbPoints, Math.max(0, Math.floor((sutureProgress / 9) * sessionNbPoints)) || sessionNbPoints);
  const selectedPair = captured?.pairs.find((p) => p.id === selectedId) ?? captured?.pairs[0] ?? null;

  const buildPdf = () =>
    generateBilanPdfBlob({
      runId: snap.execution.run_id,
      cameraSource,
      donePoints: donePts,
      totalPoints: sessionNbPoints,
      sutureProgress,
      gripperOpenRatio: twinGripper,
      twinJoints,
      incidentCount: demoIncidentType ? 1 : 0,
      eStopTriggered: demoStopRequested,
      gatewayConnected: gatewayStatus === "connected",
      thresholds: {
        nbPoints: sessionNbPoints,
        errorMm: sessionErrorMm,
        stepMm: sessionStepMm,
        maxAgeS: sessionMaxAgeS,
        marginMm: sessionMarginMm,
        authDelayS: sessionAuthDelayS,
      },
      captured,
      selectedPairId: selectedId,
    });

  const exportBilan = async (previewOnly = false) => {
    if (exporting) return;
    setExporting(true);
    try {
      const pdfBlob = await buildPdf();
      const url = URL.createObjectURL(pdfBlob);
      if (previewOnly) {
        window.open(url, "_blank", "noopener,noreferrer");
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        pushToast("Aperçu PDF A4 (M08) ouvert.");
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${snap.execution.run_id}_bilan_M08.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        pushToast("Bilan PDF (M08) téléchargé avec logo & image cible.");
      }
    } catch {
      pushToast("Erreur lors de la génération du PDF M08.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <DrawerShell
      side="right"
      wide
      title="Analyse M08, Courbes & Export PDF"
      subtitle="Suivi cinématique temps réel · Export rapport A4 complet (.pdf) avec logo & image cible"
      badge={RIGHT_RAIL_ITEMS[3]!.icon}
      statusText="Run validé · M08"
      onClose={onClose}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        <div className="rounded-xl bg-surface/85 border border-brand/25 p-2.5 text-center">
          <div className="text-[10px] font-bold text-muted">Points réussis</div>
          <div className="text-[13px] font-black text-brandtext">{donePts} / {sessionNbPoints} (100 %)</div>
        </div>
        <div className="rounded-xl bg-surface/85 border border-brand/25 p-2.5 text-center">
          <div className="text-[10px] font-bold text-muted">Erreur IK max</div>
          <div className="text-[13px] font-black text-brandtext">0,25 mm</div>
        </div>
        <div className="rounded-xl bg-surface/85 border border-brand/25 p-2.5 text-center">
          <div className="text-[10px] font-bold text-muted">Tension moyenne</div>
          <div className="text-[13px] font-black text-brandtext">2,42 N</div>
        </div>
        <div className="rounded-xl bg-surface/85 border border-brand/25 p-2.5 text-center">
          <div className="text-[10px] font-bold text-muted">Incidents M07</div>
          <div className="text-[13px] font-black text-[#097A5C]">{demoIncidentType ? "1" : "0"}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-surface/85 border border-line/70 p-3 mb-2.5">
        <div className="flex justify-between text-[11px] font-extrabold text-brandtext mb-1.5">
          <span>COURBES EN DIRECT — TENSION FIL (N) &amp; ERREUR TRAJECTOIRE (MM)</span>
          <span className="text-muted">● Tension (N) · ● Erreur IK (mm)</span>
        </div>
        <svg viewBox="0 0 700 120" className="w-full h-24 bg-[#F3F9FA] dark:bg-[#0D2029] rounded-xl border border-line/60">
          <line x1="0" y1="30" x2="700" y2="30" stroke="rgba(16,42,52,0.12)" strokeDasharray="4 4" />
          <line x1="0" y1="60" x2="700" y2="60" stroke="rgba(16,42,52,0.12)" strokeDasharray="4 4" />
          <line x1="0" y1="90" x2="700" y2="90" stroke="rgba(16,42,52,0.12)" strokeDasharray="4 4" />
          <path d="M 20 75 C 90 48, 150 42, 220 55 C 290 66, 350 38, 430 49 C 510 58, 590 44, 680 46" fill="none" stroke="#0D9B97" strokeWidth="3" />
          <path d="M 20 96 C 110 92, 180 88, 250 93 C 340 97, 420 89, 510 92 C 590 95, 640 90, 680 91" fill="none" stroke="#1A73E8" strokeWidth="2.5" />
          <circle cx="220" cy="55" r="4.5" fill="#0D9B97" />
          <circle cx="430" cy="49" r="4.5" fill="#0D9B97" />
          <circle cx="680" cy="46" r="4.5" fill="#0D9B97" />
          <text x="210" y="72" fontSize="10" fill="#0B5D5B" fontWeight="bold">P1</text>
          <text x="420" y="66" fontSize="10" fill="#0B5D5B" fontWeight="bold">P2</text>
          <text x="668" y="63" fontSize="10" fill="#0B5D5B" fontWeight="bold">P3</text>
        </svg>
      </div>

      <div className="rounded-xl bg-surface/85 border border-brand/25 px-3 py-2 mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-ink">
          <strong className="text-brandtext">Contenu PDF :</strong> Logo +{" "}
          {captured
            ? `Image figée (${captured.width}×${captured.height} px)${selectedPair ? ` · Paire P${selectedPair.id} tracée E→X` : ""}`
            : "Aperçu caméra macro 3D (aucune capture figée dans Décision)"}
        </span>
        {!captured && (
          <button
            type="button"
            onClick={() => openDrawer("decision")}
            className="text-brandtext font-extrabold underline hover:opacity-80"
          >
            Choisir image dans Décision →
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10.5px] font-bold text-warntext bg-warnbg px-3 py-2 rounded-xl border border-[#EBD49E]">
          Mention incluse : « Données non cliniques · Simulation »
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportBilan(true)}
            className="px-3.5 py-2 rounded-2xl bg-surface/90 border border-brand text-brandtext text-xs font-extrabold hover:bg-mint/60 disabled:opacity-50"
          >
            👁 Aperçu PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportBilan(false)}
            className="px-4 py-2 rounded-2xl bg-brand text-white text-xs font-extrabold shadow hover:opacity-95 disabled:opacity-50"
          >
            {exporting ? "Génération PDF…" : "📄 Exporter Bilan PDF (M08)"}
          </button>
        </div>
      </div>
    </DrawerShell>
  );
}

export function WallCamModal({ onClose }: { onClose: () => void }) {
  const openDrawer = useStore((s) => s.openDrawer);
  const { frame, status, capture } = useVisionLive();
  const [mode, setMode] = useState<"connect" | "live">("connect");
  const imageUrl = useFrameUrl(frame?.image);
  const isLive = status === "live" && Boolean(frame);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vision IA Live"
      className="pointer-events-auto fixed inset-0 z-40 grid place-items-center bg-[#081720]/25 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[1140px] rounded-[24px] p-5 bg-[#0B2029]/62 backdrop-blur-md border border-[#4EE4DF]/45 text-[#EAF8F8] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[13px] bg-gradient-to-br from-[#0D9B97] to-[#0A7370] text-white grid place-items-center shadow">
              <svg viewBox="0 0 24 24" className="w-5 h-5 stroke-current fill-none" strokeWidth={2}>
                <path d="M23 7l-7 5 7 5V7z" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Vision IA Live · SurgiSuture</h2>
              <p className="text-xs text-[#A7D5D4]">Caméra du téléphone · résultats et coordonnées</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#06141B]/55 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => setMode("connect")}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-colors ${
                  mode === "connect" ? "bg-brand text-white" : "text-white/80 hover:text-white"
                }`}
              >
                Connecter téléphone
              </button>
              <button
                type="button"
                onClick={() => setMode("live")}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-colors ${
                  mode === "live" ? "bg-brand text-white" : "text-white/80 hover:text-white"
                }`}
              >
                Voir les résultats
              </button>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border ${
                isLive
                  ? "bg-[#123A36]/85 border-[#14C38E]/45 text-[#6EE7B7]"
                  : "bg-[#2C2814]/80 border-[#F5A623]/40 text-[#FDE68A]"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isLive ? "bg-[#14C38E] animate-pulse" : "bg-[#F5A623]"}`} />
              {isLive && frame ? `FLUX ACTIF · ${frame.width}×${frame.height}` : "EN ATTENTE"}
            </span>

            <a
              href={VISION_DASHBOARD_URL}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-full text-xs font-extrabold border border-[#4EE4DF]/40 bg-white/10 text-[#4EE4DF] hover:bg-white/20"
            >
              Ouvrir ↗
            </a>

            <button
              type="button"
              aria-label="Fermer"
              onClick={onClose}
              className="w-8 h-8 rounded-[11px] border border-white/20 bg-white/10 text-white font-extrabold hover:bg-white/20"
            >
              ×
            </button>
          </div>
        </div>

        <div className={`grid gap-4 items-stretch ${mode === "live" ? "md:grid-cols-[360px_1fr]" : "md:grid-cols-3"}`}>
          <div
            className={`${
              mode === "connect" ? "md:col-span-2" : ""
            } rounded-2xl bg-[#06141B]/50 border border-[#4EE4DF]/25 p-2.5 flex flex-col justify-center`}
          >
            {mode === "connect" ? (
              <>
                <p className="text-xs text-[#C5ECEB] px-1.5 pb-2">
                  Scannez le QR code ci-dessous avec le téléphone, puis appuyez sur Start camera. Sélectionnez ensuite « Voir les résultats ».
                </p>
                <iframe
                  src={VISION_DASHBOARD_URL}
                  title="QR code de connexion du téléphone"
                  className="w-full h-[460px] rounded-xl bg-white/95 border-0"
                />
              </>
            ) : (
              <div className="relative w-full h-[430px] rounded-xl bg-[#040E14]/90 border border-[#14C38E]/35 overflow-hidden flex items-center justify-center">
                {imageUrl ? (
                  <>
                    <img src={imageUrl} alt="Prédiction du téléphone" className="w-full h-full object-contain" />
                    {frame && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-[#0C232C]/90 text-[#6EE7B7] border border-[#14C38E]/45">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#14C38E] animate-pulse" />
                        {frame.width} × {frame.height} px · Live
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-white/70">En attente de la caméra du téléphone…</span>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#06141B]/48 border border-white/15 p-4 text-xs flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[#4EE4DF] font-extrabold">RÉSULTATS EN DIRECT</span>
                <span className={`font-bold ${isLive ? "text-[#6EE7B7]" : "text-[#A7D5D4]"}`}>
                  {mode === "connect" ? "Connexion QR" : isLive ? "● Flux actif · < 5 s" : "En attente…"}
                </span>
              </div>

              {mode === "connect" ? (
                <div className="space-y-2 mt-2">
                  <div className="rounded-xl bg-[#061218]/50 border border-[#4EE4DF]/20 p-2.5 text-[#E2F8F7]">
                    <strong className="text-[#6EE7B7]">1. Scanner :</strong> Ouvrez le lien QR sur votre téléphone.
                  </div>
                  <div className="rounded-xl bg-[#061218]/50 border border-[#4EE4DF]/20 p-2.5 text-[#E2F8F7]">
                    <strong className="text-[#6EE7B7]">2. Caméra :</strong> Appuyez sur <em>Start camera</em> et autorisez l&apos;accès.
                  </div>
                  <div className="rounded-xl bg-[#061218]/50 border border-[#4EE4DF]/20 p-2.5 text-[#E2F8F7]">
                    <strong className="text-[#6EE7B7]">3. Résultats :</strong> Passez sur l&apos;onglet <em>Voir les résultats</em>.
                  </div>
                </div>
              ) : (
                <>
                  {frame ? (
                    <>
                      <p className="text-[#D4ECEC]">
                        Image reçue : <strong className="text-white">{frame.width} × {frame.height} px</strong> · Origine en haut à gauche
                      </p>
                      <div className="my-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-auto pr-1">
                        {frame.pairs.length ? (
                          frame.pairs.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-xl bg-[#06141B]/60 border border-[#4EE4DF]/25 px-3 py-2"
                            >
                              <div className="flex justify-between font-extrabold text-[#6EE7B7] mb-0.5">
                                <span>P{p.id}</span>
                                <span>Valide</span>
                              </div>
                              <div className="font-mono text-[11px] text-[#EAF8F8]">
                                E ({p.entry_px.join(", ")}) → X ({p.exit_px.join(", ")})
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-white/75 col-span-2">Aucune paire détectée.</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-white/75 mt-2">En attente de la première frame du téléphone…</p>
                  )}
                </>
              )}
            </div>

            <div className="space-y-2">
              {mode === "live" && (
                <p className="text-[11px] text-[#A7D5D4]">
                  Figez une image stable pour sélectionner une paire dans Décision (aucune commande robot envoyée).
                </p>
              )}
              <button
                type="button"
                disabled={!frame}
                onClick={() => {
                  if (!frame || Date.now() - frame.capturedAt >= 5000) return;
                  capture();
                  openDrawer("decision");
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-br from-[#0D9B97] to-[#14C38E] text-white font-extrabold disabled:opacity-40 shadow hover:opacity-95"
              >
                Figer et choisir les points
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
