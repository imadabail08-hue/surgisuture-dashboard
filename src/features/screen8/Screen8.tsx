import { useStore } from "@/store";
import { glass, navBtn, navBtnActive, primaryBtn, secondaryBtn } from "@/design";
import { DEBRIEF_STEPS, DEMO_BILAN_ROWS } from "./debrief";

/** Écran 8 · Bilans & cours (M08, S8-01..S8-14). */
export function Screen8() {
  const { adapter, reportTab, setReportTab, debriefStep, setDebriefStep, setView } = useStore();
  const sim = adapter.kind === "mock";
  const currentStep = DEBRIEF_STEPS.find((s) => s.step === debriefStep) ?? DEBRIEF_STEPS[1]!;

  return (
    <section aria-label="Bilans et cours" className="space-y-3">
      {/* Onglets */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Onglets bilan" className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={reportTab === "bilan"}
            className={reportTab === "bilan" ? navBtnActive : navBtn}
            onClick={() => setReportTab("bilan")}
          >
            Bilan de session
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={reportTab === "cours"}
            className={reportTab === "cours" ? navBtnActive : navBtn}
            onClick={() => setReportTab("cours")}
          >
            Retour pédagogique
          </button>
        </div>
        {sim && <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-warnbg text-warntext">Session d’exemple · démo</span>}
      </div>

      {/* Onglet Bilan */}
      {reportTab === "bilan" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`${glass} p-3.5`}>
              <p className="text-xs text-muted">Points terminés (S8-01)</p>
              <p className="text-xl font-bold text-ink mt-1">1 / 3</p>
              <p className="text-[11px] text-muted">Exemple de bilan partiel</p>
            </div>
            <div className={`${glass} p-3.5`}>
              <p className="text-xs text-muted">Refus (S8-02)</p>
              <p className="text-xl font-bold text-ink mt-1">1</p>
              <p className="text-[11px] text-muted">Décision conservée</p>
            </div>
            <div className={`${glass} p-3.5`}>
              <p className="text-xs text-muted">Erreur médiane (S8-04)</p>
              <p className="text-xl font-bold text-ink mt-1">—</p>
              <p className="text-[11px] text-warntext font-bold">Mesure non reçue</p>
            </div>
            <div className={`${glass} p-3.5`}>
              <p className="text-xs text-muted">Durée par point (S8-05)</p>
              <p className="text-xl font-bold text-ink mt-1">—</p>
              <p className="text-[11px] text-warntext font-bold">Mesure non reçue</p>
            </div>
          </div>

          <div className={`${glass} p-4 overflow-x-auto`}>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-ink">Tableau par point (inclut les échecs · S8-07)</h2>
              <span className="text-xs text-muted">Indicateurs calculés par code (S8-08)</span>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-3">Point</th>
                  <th className="py-2 pr-3">État</th>
                  <th className="py-2 pr-3">Autorisation</th>
                  <th className="py-2">Mesures</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {DEMO_BILAN_ROWS.map((r) => (
                  <tr key={r.point}>
                    <td className="py-2 pr-3 font-bold">{r.point}</td>
                    <td className="py-2 pr-3 font-bold text-ink">{r.state}</td>
                    <td className="py-2 pr-3 text-muted">{r.auth}</td>
                    <td className="py-2 text-muted">{r.measures}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className={`${glass} p-3`}>
              <span className="font-bold text-ink">Ouverture avant / après (S8-06) :</span>{" "}
              <span className="text-muted">À recevoir · indicateur géométrique sans valeur clinique.</span>
            </div>
            <div className={`${glass} p-3`}>
              <span className="font-bold text-ink">Synthèse rédigée LLM (S8-09) :</span>{" "}
              <span className="text-warntext font-bold">facultative · en attente de validation</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-brandtext">
              Comprendre les bords → vérifier les repères → expliquer la décision → lire le bilan
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primaryBtn} onClick={() => setReportTab("cours")}>Ouvrir le cours</button>
              <button type="button" className={secondaryBtn} onClick={() => setView(1)}>Revoir les observations</button>
              <button type="button" className={navBtn} onClick={() => setView(9)}>Voir les traces</button>
            </div>
          </div>
        </div>
      )}

      {/* Onglet Cours (parcours pédagogique en 5 étapes S8-12 / S8-13) */}
      {reportTab === "cours" && (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-12 items-start">
            <div className={`${glass} p-4 lg:col-span-5 space-y-2`}>
              <h2 className="text-base font-bold text-ink">Parcours de débrief · Comprendre la session</h2>
              <ol className="space-y-2">
                {DEBRIEF_STEPS.map((s) => {
                  const active = s.step === currentStep.step;
                  return (
                    <li key={s.step}>
                      <button
                        type="button"
                        onClick={() => setDebriefStep(s.step)}
                        aria-current={active ? "step" : undefined}
                        className={`w-full text-left rounded-xl p-2.5 border flex items-center gap-3 text-sm font-bold transition-colors ${
                          active ? "bg-mint border-brand text-brandtext" : "bg-surface/80 border-line text-ink hover:bg-mint/50"
                        }`}
                      >
                        <span className="text-xs font-bold text-brandtext">0{s.step}</span>
                        <span>{s.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            <article className={`${glass} p-5 lg:col-span-7 space-y-3`}>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-mint text-brandtext">
                Étape 0{currentStep.step} / 05 · provisoire
              </span>
              <h2 className="text-lg font-bold text-ink">{currentStep.headline}</h2>
              <p className="text-sm text-ink leading-relaxed">{currentStep.body}</p>
              <p className="text-xs font-bold text-brandtext bg-mint/70 p-3 rounded-xl">{currentStep.note}</p>
              <p className="text-xs text-muted">
                Ce contenu est une proposition de retour pédagogique à alimenter par les traces réelles du run (S8-13).
              </p>
            </article>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} onClick={() => setReportTab("bilan")}>Retour au bilan</button>
            <button type="button" className={secondaryBtn} onClick={() => setView(1)}>Revoir la vision</button>
          </div>
        </div>
      )}
    </section>
  );
}
