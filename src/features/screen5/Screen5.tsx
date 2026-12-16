import { useEffect } from "react";
import { LiveAdapter } from "@/adapters";
import { useStore } from "@/store";
import { glass, primaryBtn, secondaryBtn, dangerBtn, navBtn } from "@/design";
import { ZoomPane } from "@/features/screen1/ZoomPane";
import { describeAuthDecision } from "./auth";

/** Écran 5 · Autorisation opérateur (M04) — portée stricte : un seul run_id et un seul stitch_id (S5-01..S5-14). */
export function Screen5() {
  const {
    adapter, snapshot: snap, scene, activePointIndex,
    authDecision, setAuthDecision, authRemainingS, tickAuthTimer, resetAuthDemo,
    setView, pushToast,
  } = useStore();
  const isLive = adapter instanceof LiveAdapter;
  const sim = !isLive;
  const ex = snap.execution;
  const info = describeAuthDecision(authDecision, authRemainingS);

  useEffect(() => {
    if (authDecision !== "en_attente") return;
    const id = window.setInterval(tickAuthTimer, 1000);
    return () => window.clearInterval(id);
  }, [authDecision, tickAuthTimer]);

  const handleDecision = async (decision: "autorise" | "refus" | "expire") => {
    if (adapter instanceof LiveAdapter) {
      try {
        await adapter.sendAuthDecision(decision);
        pushToast(`Décision M04 transmise à la passerelle : ${decision} (stitch_id=${ex.stitch_id}).`);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Échec envoi décision M04");
      }
      return;
    }
    setAuthDecision(decision);
    if (decision === "autorise") {
      pushToast(`Point ${activePointIndex} autorisé en démo locale (aucune commande réelle).`);
    } else if (decision === "refus") {
      pushToast(`Point ${activePointIndex} refusé — M05 bloqué (démo).`);
    } else {
      pushToast("Expiration simulée (delai_depasse → M07 incident, démo).");
    }
  };

  return (
    <section aria-label="Autorisation opérateur" className="space-y-3">
      {/* Badges de contexte */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold px-3 py-1 rounded-full bg-mint text-brandtext">
          Point {activePointIndex} / {ex.nb_points} {/* S3-01 */}
        </span>
        <span className="text-xs font-bold px-3 py-1 rounded-full bg-mint text-brandtext">
          {isLive ? `Passerelle Live · ${ex.point_status}` : "Cible validée · scénario démo"} {/* S5-02 */}
        </span>
        <span className={`ml-auto text-xs font-bold px-3 py-1 rounded-full ${authDecision === "autorise" ? "bg-mint text-brandtext" : "bg-warnbg text-warntext"}`}>
          {info.badge}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Gauche : cible examinée */}
        <div className={`${glass} p-4 lg:col-span-5 space-y-3`}>
          <h2 className="text-base font-bold text-ink">Cible examinée {/* S5-01 */}</h2>
          <ZoomPane title={`Cible stitch_id = ${activePointIndex}`} src={adapter.getVisionImages().rgb ?? scene?.zoneImage ?? null} simulation={sim} />
          <dl className="divide-y divide-line text-sm">
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Observation</dt><dd className="font-bold">{snap.observation.obs_key} {/* S5-03 */}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Repère</dt><dd className="font-bold">{isLive ? "Support · Live" : "Support · démo"} {/* S5-04 */}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">auth_key</dt><dd className="font-bold">{snap.auth?.auth_key ?? "auth-demo-01"} {/* S5-05 */}</dd></div>
          </dl>
        </div>

        {/* Droite : décision de l'opérateur */}
        <div className={`${glass} p-4 lg:col-span-7 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Décision de l’opérateur</h2>
            {!isLive && (
              <button type="button" className="text-xs font-bold text-brandtext underline" onClick={resetAuthDemo}>
                Réinitialiser (démo)
              </button>
            )}
          </div>
          <dl className="divide-y divide-line text-sm">
            <div className="py-2 flex justify-between"><dt className="text-muted">Session (run_id)</dt><dd className="font-bold">{ex.run_id} {/* G03 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Point</dt><dd className="font-bold">stitch_id = {ex.stitch_id} {/* G04 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Opérateur</dt><dd className="font-bold">{snap.auth?.operateur ?? "op_demo"} {/* G05 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Décision</dt><dd className="font-bold">{info.label} {/* S5-06 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Échéance</dt><dd className="font-bold">120 s · provisoire ({authRemainingS} s restant) {/* S5-07 / S5-12 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">expire_a</dt><dd className="font-bold">{snap.auth?.expire_a ?? "À recevoir"} {/* S5-08 */}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-muted">Horodatage décision</dt><dd className="font-bold">{snap.auth?.decided_at ?? "À recevoir"} {/* S5-09 */}</dd></div>
          </dl>
          <p className="text-sm font-bold text-brandtext pt-1">
            Cet accord concerne uniquement ce point (un seul run_id et un seul stitch_id · S5-11).
          </p>
          <p className="text-xs text-muted">
            {isLive
              ? "Passerelle connectée : la décision active l'exécution d'un seul point via POST /api/auth/decision."
              : "En production : POST vers /m04-decision (S4-10). En mode démo, aucune commande réelle n’est envoyée."}
          </p>
        </div>
      </div>

      {/* Boutons d'action S5-13 */}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryBtn} onClick={() => void handleDecision("autorise")}>
          Autoriser ce point
        </button>
        <button type="button" className={dangerBtn} onClick={() => void handleDecision("refus")}>
          Refuser
        </button>
        <button type="button" className={secondaryBtn} onClick={() => setView(2)}>
          Revoir les cibles
        </button>
        {isLive && authDecision === "autorise" && (
          <button type="button" className={primaryBtn} onClick={() => setView(3)}>
            Exécuter sur le bras 3D →
          </button>
        )}
        <button type="button" className={navBtn} onClick={() => void handleDecision("expire")}>
          Voir expiration
        </button>
      </div>
    </section>
  );
}
