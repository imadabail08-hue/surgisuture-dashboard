import { useState } from "react";
import { LiveAdapter } from "@/adapters";
import { useStore, selectMode } from "@/store";
import { glass, primaryBtn, secondaryBtn, dangerBtn, navBtn } from "@/design";

const CONN_LABELS: Record<string, string> = {
  camera: "Caméra / Flux vidéo",
  ai: "Modèle IA (U-Net++)",
  ros2: "ROS 2 (rosbridge / services)",
  automation: "F-Automation (n8n)",
  gateway: "Passerelle FastAPI",
};

/** Écran 9 · Connexions & journal (S9-01..S9-16, J-01..J-03). L'état affiché ne ment jamais (G01/G02). */
export function Screen9() {
  const {
    adapter, snapshot: snap, activePointIndex, demoStopRequested, setView,
    gatewayUrl, gatewayStatus, gatewayError, connectGateway, disconnectGateway, pushToast,
  } = useStore();
  const [urlInput, setUrlInput] = useState(gatewayUrl);
  const mode = useStore(selectMode);
  const ex = snap.execution;
  const isLiveGateway = adapter instanceof LiveAdapter && gatewayStatus === "connected";

  const handleConnect = async () => {
    const ok = await connectGateway(urlInput);
    if (ok) pushToast(`Passerelle FastAPI connectée (${urlInput}).`);
    else pushToast(`Passerelle inaccessible (${urlInput}) · maintien Mode démo.`);
  };

  const handleStartSession = async () => {
    if (!(adapter instanceof LiveAdapter)) return;
    try {
      const next = await adapter.startSession(3);
      pushToast(`Session Live démarrée (${next.execution.run_id}).`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Erreur démarrage session");
    }
  };

  return (
    <section aria-label="Connexions et journal" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${mode === "live" ? "bg-mint text-brandtext" : "bg-warnbg text-warntext"}`}>
          {mode === "demo" ? "Hors ligne · mode démonstration (S9-04)" : "Live connecté (5/5 adaptateurs)"}
        </span>
        <span className="ml-auto text-xs text-muted">
          Tout bascule automatiquement en Mode démo si une connexion manque (G01).
        </span>
      </div>

      {/* Barre de raccordement Passerelle FastAPI (S9-01) */}
      <div className={`${glass} p-3 flex flex-wrap items-center gap-2`}>
        <label htmlFor="gateway-url" className="text-xs font-bold text-ink">
          Passerelle FastAPI :
        </label>
        <input
          id="gateway-url"
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="http://127.0.0.1:8000"
          className="flex-1 min-w-[200px] rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:outline-none focus:border-brand"
        />
        {isLiveGateway ? (
          <>
            <button type="button" className={secondaryBtn} onClick={handleStartSession}>
              Démarrer session Live
            </button>
            <button
              type="button"
              className={dangerBtn}
              onClick={() => {
                disconnectGateway();
                pushToast("Passerelle déconnectée · retour Mode démo.");
              }}
            >
              Revenir en Démo
            </button>
          </>
        ) : (
          <button
            type="button"
            className={primaryBtn}
            disabled={gatewayStatus === "connecting"}
            onClick={handleConnect}
          >
            {gatewayStatus === "connecting" ? "Connexion…" : "Connecter passerelle"}
          </button>
        )}
        {gatewayError && <span className="w-full text-xs font-bold text-[#9E211B]">{gatewayError}</span>}
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Gauche : État des 5 adaptateurs + Services & interfaces */}
        <div className={`${glass} p-4 lg:col-span-7 space-y-3`}>
          <h2 className="text-base font-bold text-ink">Services et interfaces</h2>
          <ul className="space-y-2" aria-label="État des connexions">
            {snap.connections.map((c) => {
              const badgeClass =
                c.state === "connecte"
                  ? "bg-mint text-brandtext"
                  : c.state === "erreur"
                    ? "bg-[#FCE8E6] text-[#9E211B]"
                    : "bg-warnbg text-warntext";
              return (
                <li key={c.id} className="rounded-xl border border-line bg-surface/80 p-2.5 flex items-center justify-between text-sm">
                  <span className="font-bold text-ink">{CONN_LABELS[c.id] ?? c.id}</span>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${badgeClass}`}>
                    {c.detail ?? (c.state === "hors_ligne_demo" ? "Hors ligne · démo" : c.state)}
                  </span>
                </li>
              );
            })}
          </ul>

          <dl className="divide-y divide-line text-xs pt-1">
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Passerelle FastAPI (S9-01..03)</dt><dd className="font-bold">{isLiveGateway ? gatewayUrl : "URL et contrat configurables (.env)"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Analyse ROS 2 (S9-05)</dt><dd className="font-bold">/suture/analyze_frame</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Exécution ROS 2 (S9-06)</dt><dd className="font-bold">/suture/execute_stitch</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Flux Blender live (S9-16)</dt><dd className="font-bold">{snap.camera.url ?? "POST /api/ingest/camera"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">F-Automation (S9-10/11)</dt><dd className="font-bold">POST /api/webhooks/{"{nom}"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Airtable (S9-12)</dt><dd className="font-bold">6 tables via passerelle (aucun jeton frontend)</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Synchro Jumeau numérique (J-01..03)</dt><dd className="font-bold">{isLiveGateway ? "WebSocket /ws/twin actif" : "Prêt pour raccordement"}</dd></div>
          </dl>
        </div>

        {/* Droite : Journal de corrélation */}
        <div className={`${glass} p-4 lg:col-span-5 space-y-3`}>
          <h2 className="text-base font-bold text-ink">Journal de corrélation {/* S9-13..S9-15 */}</h2>
          <dl className="divide-y divide-line text-sm">
            <div className="py-2 flex justify-between"><dt className="text-muted">Session (run_id)</dt><dd className="font-bold">{ex.run_id}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Point</dt><dd className="font-bold">stitch_id = {activePointIndex}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Observation (obs_key)</dt><dd className="font-bold">{snap.observation.obs_key}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Autorisation (auth_key)</dt><dd className="font-bold">{snap.auth?.auth_key ?? "auth-demo-01"}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Confirmation arrêt (S9-14)</dt><dd className="font-bold text-[#9E211B]">{snap.stop.confirmed ? "Confirmé" : demoStopRequested || snap.stop.requested_at ? "Demandé · non confirmé" : "Non reçue"}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Dernière réponse (S9-15)</dt><dd className="font-bold">{snap.lastResponse.at ? `${snap.lastResponse.code} · ${snap.lastResponse.at}` : "Aucune connexion"}</dd></div>
          </dl>
          {snap.journal.length > 0 && (
            <ul className="max-h-36 overflow-auto space-y-1 text-[11px] border-t border-line pt-2">
              {snap.journal.slice(0, 6).map((j, i) => (
                <li key={`${j.at}-${i}`} className="flex justify-between gap-2 text-muted">
                  <span className="truncate text-ink">{j.message}</span>
                  <span className="shrink-0">{j.at.slice(11, 19)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondaryBtn} onClick={() => setView(6)}>Contrôler la source</button>
        <button type="button" className={navBtn} onClick={() => setView(5)}>Voir l’autorisation</button>
        <button type="button" className={navBtn} onClick={() => setView(7)}>Consulter les incidents</button>
      </div>
    </section>
  );
}
