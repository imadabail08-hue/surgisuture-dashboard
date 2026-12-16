import { useStore, type CameraSourceChoice, type ParamsTab } from "@/store";
import { glass, navBtn, navBtnActive, primaryBtn, secondaryBtn } from "@/design";

const TABS: { id: ParamsTab; label: string }[] = [
  { id: "source", label: "Source caméra" },
  { id: "geometry", label: "Géométrie" },
  { id: "model", label: "Modèle IA" },
];

const SOURCES: { id: CameraSourceChoice; label: string; note: string }[] = [
  { id: "simulation", label: "Simulation / image du dossier", note: "S6-01 · Mode démo actif" },
  { id: "blender", label: "Blender (scène) · 127.0.0.1", note: "S6-02 / S9-16 · 640×360, 5–10 img/s (en attente)" },
  { id: "usb_pc", label: "Caméra USB / PC (getUserMedia)", note: "S6-01 / S6-07 · Périphérique en attente" },
  { id: "rgbd", label: "Caméra RGB-D (ROS 2)", note: "S6-01 / S6-05 · Mètres optiques, web_video_server" },
];

const Pending = () => (
  <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-warnbg text-warntext">
    en attente
  </span>
);

/** Écran 6 · Paramètres (S6-01..S6-33, J-11..J-14). */
export function Screen6() {
  const {
    adapter, snapshot: snap, paramsTab, setParamsTab,
    cameraSource, setCameraSource,
    sessionNbPoints, sessionErrorMm, sessionStepMm,
    sessionMaxAgeS, sessionMarginMm, sessionAuthDelayS,
    setSessionSetting, threshold, sensitivity,
    setView, pushToast,
  } = useStore();
  const sim = adapter.kind === "mock";

  return (
    <section aria-label="Paramètres" className="space-y-3">
      {/* Onglets */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Catégories de paramètres" className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={paramsTab === t.id}
              className={paramsTab === t.id ? navBtnActive : navBtn}
              onClick={() => setParamsTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {sim && <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-warnbg text-warntext">Mode démo</span>}
      </div>

      {/* Onglet Source caméra + Réglages de session */}
      {paramsTab === "source" && (
        <div className="grid gap-3 lg:grid-cols-12 items-start">
          <div className={`${glass} p-4 lg:col-span-6 space-y-3`}>
            <h2 className="text-base font-bold text-ink">Source et calibration {/* S6-01..S6-07 */}</h2>
            <div className="space-y-2" role="radiogroup" aria-label="Source caméra">
              {SOURCES.map((s) => {
                const active = cameraSource === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => { setCameraSource(s.id); pushToast(`Source caméra sélectionnée : ${s.label}`); }}
                    className={`w-full text-left rounded-xl p-3 border transition-colors ${
                      active ? "bg-mint border-brand text-brandtext" : "bg-surface/80 border-line text-ink hover:bg-mint/50"
                    }`}
                  >
                    <p className="text-sm font-bold">{s.label}</p>
                    <p className="text-xs text-muted mt-0.5">{s.note}</p>
                  </button>
                );
              })}
            </div>

            <dl className="divide-y divide-line text-sm pt-2">
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Flux caméra</dt><dd className="font-bold">{snap.camera.state === "non_connecte" ? "Non connecté" : snap.camera.state} {/* S6-03 */}</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Calibration</dt><dd className="font-bold">{snap.camera.calibration_state ?? "À valider"} {/* S6-04 */}</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Résolution / cadence</dt><dd className="font-bold">{cameraSource === "blender" ? "640×360 · 5–10 img/s (annoncé)" : "À définir"}<Pending /></dd></div>
            </dl>
            <p className="text-xs text-muted">RGB : pixels · RGB-D valide : mètres optiques (S6-05).</p>
          </div>

          <div className={`${glass} p-4 lg:col-span-6 space-y-3`}>
            <h2 className="text-base font-bold text-ink">Réglages de session {/* S6-10..S6-16 */}</h2>
            <div className="grid gap-2.5 sm:grid-cols-2 text-sm">
              <label className="block">
                <span className="text-xs text-muted font-bold">Nombre de points (A-03)</span>
                <input type="number" min={1} max={9} value={sessionNbPoints} onChange={(e) => setSessionSetting("sessionNbPoints", Number(e.target.value) || 3)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-bold">Seuil d’erreur (mm, A-03)</span>
                <input type="number" step={0.1} min={0.1} value={sessionErrorMm} onChange={(e) => setSessionSetting("sessionErrorMm", Number(e.target.value) || 2)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-bold">Écart de pas max (mm, A-03)</span>
                <input type="number" step={0.1} min={0.1} value={sessionStepMm} onChange={(e) => setSessionSetting("sessionStepMm", Number(e.target.value) || 1.5)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-bold">Âge image max (s · provisoire)</span>
                <input type="number" step={0.5} min={0.5} value={sessionMaxAgeS} onChange={(e) => setSessionSetting("sessionMaxAgeS", Number(e.target.value) || 2)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-bold">Marge au bord (mm · provisoire)</span>
                <input type="number" step={0.1} min={0.1} value={sessionMarginMm} onChange={(e) => setSessionSetting("sessionMarginMm", Number(e.target.value) || 1)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-bold">Délai autorisation (s · provisoire)</span>
                <input type="number" step={10} min={10} value={sessionAuthDelayS} onChange={(e) => setSessionSetting("sessionAuthDelayS", Number(e.target.value) || 120)} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-1.5 font-bold" />
              </label>
            </div>

            <dl className="divide-y divide-line text-xs pt-1">
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Seuil de confiance IA (S1-19)</dt><dd className="font-bold">{threshold === null ? "À définir" : threshold.toFixed(2)}<Pending /></dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Sensibilité IA (S1-20)</dt><dd className="font-bold">{sensitivity === null ? "À définir" : sensitivity}<Pending /></dd></div>
            </dl>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={primaryBtn} onClick={() => pushToast("Réglages appliqués à la session démo locale (S6-16).")}>
                Appliquer à la démo
              </button>
              <button type="button" className={secondaryBtn} onClick={() => setView(9)}>
                Voir les connexions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onglet Géométrie (S6-17, S6-33, J-04..J-10) */}
      {paramsTab === "geometry" && (
        <div className={`${glass} p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Géométrie & correspondance Jumeau / Robot</h2>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-warnbg text-warntext">S6-17 · en attente</span>
          </div>
          <p className="text-sm text-muted">
            Le contenu détaillé de l’onglet Géométrie (matrice de calibration pixel → mm S2-15, paramètres géométriques de Mustapha S6-33, limites/sens/offsets J1..J6 J-04..J-07) reste en attente de validation.
          </p>
          <dl className="divide-y divide-line text-sm">
            <div className="py-2 flex justify-between"><dt className="text-muted">Conversion pixel → mm (S2-15)</dt><dd className="font-bold">À recevoir<Pending /></dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Axe pivots Blender (T-01 / J-08)</dt><dd className="font-bold">+Z local · pose zéro = pose CAD</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Réductions Blender V21 (S3-18)</dt><dd className="font-bold">J2 4:1, J3 7:1, J5 4:1 (J1/J4/J6 direct à conf.)</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Hypothèses de portée V20 (en conflit)</dt><dd className="font-bold text-warntext">J2 1,7:1, J3 1:1, J5 2:1 (à confirmer)</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Paramètres géométrie Mustapha (S6-33)</dt><dd className="font-bold">À recevoir<Pending /></dd></div>
          </dl>
        </div>
      )}

      {/* Onglet Modèle IA (S6-20..S6-32) */}
      {paramsTab === "model" && (
        <div className="grid gap-3 lg:grid-cols-12 items-start">
          <div className={`${glass} p-4 lg:col-span-6 space-y-2`}>
            <h2 className="text-base font-bold text-ink">Modèle et entrée {/* S6-20..S6-24 */}</h2>
            <dl className="divide-y divide-line text-sm">
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Architecture (S6-20)</dt><dd className="font-bold">U-Net++ · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Entrée (S6-21)</dt><dd className="font-bold">512 × 512 pixels · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Classes (S6-22)</dt><dd className="font-bold">Fond / bord 1 / bord 2 · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Inférence (S6-23)</dt><dd className="font-bold">FP32 · DGX · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Espacement E/X (S2-14)</dt><dd className="font-bold">60 px par défaut · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Version / checkpoint (S6-30)</dt><dd className="font-bold">À recevoir<Pending /></dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Paramètres Mustapha (S6-31/32)</dt><dd className="font-bold">À recevoir<Pending /></dd></div>
            </dl>
          </div>

          <div className={`${glass} p-4 lg:col-span-6 space-y-2`}>
            <h2 className="text-base font-bold text-ink">Résultats mesurés dans le dossier {/* S6-25..S6-29 */}</h2>
            <dl className="divide-y divide-line text-sm">
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Dice validation mixte (S6-25)</dt><dd className="font-bold">0,886 · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Test réel (S6-26)</dt><dd className="font-bold">39 images · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Dice interne / externe (S6-27)</dt><dd className="font-bold">0,522 / 0,516 · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Temps p50 / p95 (S6-28)</dt><dd className="font-bold">35,1 / 39,8 ms · provisoire</dd></div>
              <div className="py-1.5 flex justify-between"><dt className="text-muted">Moyenne sur DGX (S6-29)</dt><dd className="font-bold">28,7 images/s · provisoire</dd></div>
            </dl>
            <p className="text-xs text-muted pt-1">
              Résultats de segmentation · annotations réelles à revoir · aucune mesure de cadence de bout en bout.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
