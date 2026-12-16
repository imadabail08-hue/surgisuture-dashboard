import { useStore } from "@/store";
import { glass, navBtn, navBtnActive, primaryBtn, secondaryBtn } from "@/design";
import { ZoomPane } from "@/features/screen1/ZoomPane";
import { buildPairRows } from "./pairs";

/** Écran 2 · Zone de suture & cibles (M03) — données via SurgiAdapter, aucune coordonnée inventée. */
export function Screen2() {
  const { adapter, snapshot: snap, scene, targetsTab, setTargetsTab, setView } = useStore();
  const sim = adapter.kind === "mock";
  const rows = buildPairRows(snap.pairs);
  const zoneSrc = scene?.zoneImage ?? null;

  return (
    <section aria-label="Zone de suture et cibles" className="space-y-3">
      {/* Barre d'onglets et statut repère */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Vue cibles" className="flex gap-1">
          <button type="button" role="tab" aria-selected={targetsTab === "zone"} className={targetsTab === "zone" ? navBtnActive : navBtn} onClick={() => setTargetsTab("zone")}>
            Zone de travail
          </button>
          <button type="button" role="tab" aria-selected={targetsTab === "cibles"} className={targetsTab === "cibles" ? navBtnActive : navBtn} onClick={() => setTargetsTab("cibles")}>
            Cibles E/X
          </button>
        </div>
        <span className="ml-auto text-xs font-bold px-3 py-1 rounded-full bg-warnbg text-warntext">
          Repère à valider {/* S2-04 */}
        </span>
        {sim && <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-warnbg text-warntext">Simulation</span>}
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Gauche : image zone de suture (cadrage agrandi Blender) */}
        <div className={`${glass} p-4 lg:col-span-7 space-y-2`}>
          <ZoomPane
            title={targetsTab === "zone" ? "Zone de suture · cadrage agrandi" : "Cibles E/X sur zone de suture"}
            src={zoneSrc}
            simulation={sim}
          />
          <div className="pt-1">
            <p className="text-sm font-bold text-ink">Zone de suture · même scène, cadrage agrandi {/* S2-01 */}</p>
            <p className="text-xs text-muted">Le repère support reste distinct du repère optique. {/* S2-04 */}</p>
          </div>
        </div>

        {/* Droite : paires E/X et admissibilité */}
        <div className={`${glass} p-4 lg:col-span-5 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Paires et admissibilité</h2>
            <span className="text-xs font-bold text-brandtext">Objectif : {snap.pairs.nb_points} paires {/* S2-05 */}</span>
          </div>

          <ul className="space-y-2" aria-label="Liste des paires E/X">
            {rows.map((r) => (
              <li key={r.stitchId} className="rounded-xl border border-line bg-surface/70 p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">{r.label}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${r.admissible ? "bg-mint text-brandtext" : "bg-warnbg text-warntext"}`}>
                    {r.statusLabel}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted">
                  <span>Repère optique :</span>
                  <span className="font-bold text-ink">{r.opticText}</span>
                </div>
                <div className="flex justify-between text-xs text-muted">
                  <span>Repère support :</span>
                  <span className="font-bold text-ink">{r.supportText}</span>
                </div>
              </li>
            ))}
          </ul>

          <dl className="space-y-1.5 text-sm border-t border-line pt-3">
            <div className="flex justify-between">
              <dt className="text-muted">Validation métrique</dt>
              <dd className="font-bold text-warntext">À intégrer {/* S2-06..S2-13 */}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Espacement E/X par défaut</dt>
              <dd className="font-bold text-ink">60 px · provisoire {/* S2-14 */}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Conversion pixel → mm</dt>
              <dd className="font-bold text-ink">
                {snap.pairs.px_to_mm === null ? "À recevoir" : String(snap.pairs.px_to_mm)}
                <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-warnbg text-warntext">en attente</span> {/* S2-15 */}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Pied d'actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold px-3 py-1.5 rounded-xl bg-warnbg text-warntext">
          Visibilité · calibration · accessibilité · espacement · marge (S2-06..S2-12)
        </p>
        <div className="flex gap-2">
          <button type="button" className={secondaryBtn} onClick={() => setView(1)}>Revoir la vision</button>
          <button type="button" className={primaryBtn} onClick={() => setView(5)}>Accord démo</button>
        </div>
      </div>
    </section>
  );
}
