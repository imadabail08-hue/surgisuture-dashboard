import { useStore } from "@/store";
import { glass, dangerBtn, secondaryBtn, navBtn } from "@/design";
import { DEMO_INCIDENT_EXAMPLES, DEMO_INCIDENT_TYPES, describeStopState } from "./incidents";

/** Écran 7 · Incidents & arrêt (M07, S7-01..S7-16). */
export function Screen7() {
  const {
    adapter, snapshot: snap, activePointIndex,
    demoStopRequested, setDemoStopRequested,
    demoIncidentType, setDemoIncidentType,
    setView, pushToast,
  } = useStore();
  const sim = adapter.kind === "mock";
  const stopInfo = describeStopState(snap.stop, demoStopRequested);
  const items = snap.incidents.length > 0 ? snap.incidents : DEMO_INCIDENT_EXAMPLES;

  const handleStop = async () => {
    const res = await adapter.requestStop();
    setDemoStopRequested(true);
    pushToast(res.reason);
  };

  return (
    <section aria-label="Incidents et arrêt" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#FCE8E6] text-[#9E211B]">
          Arrêt non confirmé · aucune reprise automatique {/* S7-12 / S7-14 */}
        </span>
        {sim && <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-warnbg text-warntext">Exemples démo</span>}
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Gauche : Journal des incidents */}
        <div className={`${glass} p-4 lg:col-span-7 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Journal des incidents {/* S7-01 */}</h2>
            <select
              aria-label="Simuler un type d'incident (démo)"
              value={demoIncidentType ?? ""}
              onChange={(e) => {
                const v = e.target.value || null;
                setDemoIncidentType(v);
                if (v) pushToast(`Incident simulé (démo) : ${v}`);
              }}
              className="rounded-xl border border-line bg-surface px-2.5 py-1 text-xs font-bold"
            >
              <option value="">Tester type (démo)…</option>
              {DEMO_INCIDENT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {demoIncidentType && (
            <div className="rounded-xl border border-[#F5C2BE] bg-[#FCE8E6]/60 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold text-[#9E211B]">
                <span>Simulation locale : {demoIncidentType}</span>
                <span>Point {activePointIndex}</span>
              </div>
              <p className="text-ink">En production : déclenche M07 (/m07-incidents) et bloque le point suivant.</p>
            </div>
          )}

          <ul className="space-y-2" aria-label="Liste des incidents">
            {items.map((inc) => (
              <li key={inc.incident_id} className="rounded-xl border border-line bg-surface/80 p-3 text-sm space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink">{inc.type}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    inc.gravite === "critique" ? "bg-[#FCE8E6] text-[#9E211B]" : "bg-warnbg text-warntext"
                  }`}>
                    {inc.gravite ?? "gravité à définir"} · point {inc.stitch_id ?? activePointIndex}
                  </span>
                </div>
                <p className="text-xs text-muted">{inc.motif}</p>
                {inc.action_conseillee && <p className="text-xs text-brandtext font-bold">Action : {inc.action_conseillee}</p>}
              </li>
            ))}
          </ul>

          <p className="text-xs text-muted">
            Chaque incident conserve son contexte : session, point, observation et motif (S7-10). Écart connu S7-03 : le workflow 03 émet aussi « echec » et « statut_inconnu ».
          </p>
        </div>

        {/* Droite : État de l'arrêt (S7-11..S7-16) */}
        <div className={`${glass} p-4 lg:col-span-5 space-y-3`}>
          <h2 className="text-base font-bold text-ink">État de l’arrêt</h2>
          <dl className="divide-y divide-line text-sm">
            <div className="py-2 flex justify-between"><dt className="text-muted">run_id / stitch_id</dt><dd className="font-bold">{snap.execution.run_id} / {activePointIndex}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Motif</dt><dd className="font-bold">Confirmation absente</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Arrêt demandé (S7-11)</dt><dd className="font-bold">{stopInfo.requestedLabel}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Arrêt confirmé (S7-12)</dt><dd className="font-bold text-[#9E211B]">{stopInfo.confirmedLabel}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Point suivant (S7-13)</dt><dd className="font-bold">{stopInfo.nextPointLabel}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Reprise automatique (S7-14)</dt><dd className="font-bold text-brandtext">{stopInfo.autoResumeLabel}</dd></div>
          </dl>
          <p className="text-xs text-muted">
            Rappel sécurité (S7-16) : l’arrêt d’urgence réel reste côté ROS 2 et matériel.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={dangerBtn} onClick={handleStop}>
          Demander l’arrêt {sim ? "(illustré · démo)" : ""}
        </button>
        <button type="button" className={secondaryBtn} onClick={() => setView(9)}>Voir le journal</button>
        <button type="button" className={navBtn} onClick={() => setView(6)}>Contrôler la source</button>
      </div>
    </section>
  );
}
