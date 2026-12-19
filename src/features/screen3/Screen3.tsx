import { LiveAdapter } from "@/adapters";
import { useStore, type TwinCameraPreset } from "@/store";
import { glass, primaryBtn, secondaryBtn, dangerBtn } from "@/design";
import { applyStitchPoseToTwin } from "@/three/scene-math";
import { buildJointRows, formatExecutionStatus } from "./arm";

const CAMERAS: TwinCameraPreset[] = [
  "Camera_Reference_16x9",
  "Camera_Suture_Zoom",
  "V12 • Progression",
  "V19_Cam_Robot",
];

/**
 * Écran 3 · Supervision du bras (M05 / M06) + Pilotage Digital Twin local (Simulation).
 * Aucune commande réelle de robot en mode démo (G06, S3-13, S7-16).
 */
export function Screen3() {
  const {
    adapter, snapshot: snap, activePointIndex, setActivePointIndex,
    twinJoints, setTwinJoint, twinGripper, setTwinGripper,
    sutureProgress, setSutureProgress, syncTwinPose, twinCamera, setTwinCamera, resetTwinPose,
    demoReobserved, setDemoReobserved, demoStopRequested, setDemoStopRequested,
    setView, setStageMode, pushToast,
  } = useStore();
  const sim = adapter.kind === "mock";
  const ex = snap.execution;
  const jointRows = buildJointRows(snap.joints, twinJoints);

  const handleStop = async () => {
    const res = await adapter.requestStop();
    setDemoStopRequested(true);
    pushToast(res.reason);
  };

  const handleExecuteLive = async () => {
    if (!(adapter instanceof LiveAdapter)) return;
    try {
      await adapter.executeAuthorizedStitch();
      setView(0);
      setStageMode("zone");
      pushToast(`Exécution M05 lancée pour stitch_id = ${ex.stitch_id} — observation 3D en direct.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Exécution refusée (accord M04 requis).");
    }
  };

  return (
    <section aria-label="Supervision du bras" className="space-y-3">
      {/* Barre points 1..3 + statut séquence */}
      <div className="flex flex-wrap items-center gap-2">
        {([1, 2, 3] as const).map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setActivePointIndex(idx)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
              activePointIndex === idx ? "bg-mint text-brandtext border border-brand" : "bg-surface text-muted border border-line"
            }`}
          >
            Point {idx} / {ex.nb_points} {/* S3-01 */}
          </button>
        ))}
        <span className="ml-auto text-xs font-bold px-3 py-1 rounded-full bg-warnbg text-warntext">
          {demoStopRequested ? "Arrêt illustré (démo)" : ex.step} {/* S3-03 */}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Gauche : Bras, séquencement & pilotage Digital Twin */}
        <div className={`${glass} p-4 lg:col-span-7 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Bras 4-DOF et jumeau numérique (J1, J2, J3, J6)</h2>
              <p className="text-xs text-muted">URDF Mustapha · J4/J5 retirés · Pose Zéro (L) = 0°</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="text-xs font-bold text-brandtext underline"
                onClick={() => {
                  syncTwinPose([0, -22.95, 48.75, 0], twinGripper, sutureProgress);
                  pushToast("Pose CAO URDF appliquée.");
                }}
              >
                Pose CAO
              </button>
              <button type="button" className="text-xs font-bold text-brandtext underline" onClick={resetTwinPose}>
                Pose Zéro (L)
              </button>
            </div>
          </div>

          {/* J1, J2, J3, J6 canoniques 4-DOF */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted font-bold">
              <span>Articulations 4-DOF (J1, J2, J3, J6 ↔ ROS 2)</span>
              <span>ROS 2 : {sim ? "À recevoir" : "Live"} · limites URDF</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {jointRows.map((j, i) => {
                const maxBound = i === 2 ? 120 : 90;
                return (
                  <div key={j.name} className="rounded-xl border border-line bg-surface/70 p-2.5 text-xs space-y-1">
                    <div className="flex justify-between font-bold">
                      <span className="text-ink">{j.name}</span>
                      <span className="text-brandtext">{j.simDeg.toFixed(0)}° (sim)</span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${j.name} angle simulation`}
                      min={-90}
                      max={maxBound}
                      step={1}
                      value={j.simDeg}
                      onChange={(e) => setTwinJoint(i, Number(e.target.value))}
                      className="w-full accent-[var(--c-brand)]"
                    />
                    <div className="flex justify-between text-[11px] text-muted">
                      <span>ROS 2 : {j.rosText}</span>
                      <span title={`URDF ${j.reductionBlender}`}>Réd. {j.reductionBlender}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pince_Controller + Suture_Progress + Caméra 3D */}
          <div className="grid gap-2 sm:grid-cols-2 pt-1">
            <div className="rounded-xl border border-line bg-surface/70 p-2.5 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>Pince_Controller (Ouverture) {/* S3-17 / T-03 */}</span>
                <span className="text-brandtext">{twinGripper.toFixed(3)}</span>
              </div>
              <input
                type="range"
                aria-label="Ouverture de pince"
                min={0}
                max={1}
                step={0.01}
                value={twinGripper}
                onChange={(e) => setTwinGripper(Number(e.target.value))}
                className="w-full accent-[var(--c-brand)]"
              />
            </div>

            <div className="rounded-xl border border-line bg-surface/70 p-2.5 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>Suture_Progress (Closure_01..09) {/* T-05 / T-07 */}</span>
                <span className="text-brandtext">{sutureProgress.toFixed(1)} / 9</span>
              </div>
              <input
                type="range"
                aria-label="Progression suture Closure 01 à 09"
                min={0}
                max={9}
                step={0.1}
                value={sutureProgress}
                onChange={(e) =>
                  applyStitchPoseToTwin(Number(e.target.value), { setTwinJoint, setTwinGripper, setSutureProgress, syncTwinPose })
                }
                className="w-full accent-[var(--c-brand)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-muted">Caméra Blender (T-04) :</span>
            {CAMERAS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => { setTwinCamera(c); pushToast(`Caméra sélectionnée : ${c}`); }}
                className={`px-2.5 py-1 rounded-full font-bold ${twinCamera === c ? "bg-mint text-brandtext border border-brand" : "bg-surface text-muted border border-line"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted">
            Cinématique 4-DOF canonique : J1 Base (1:1), J2 Épaule (4:1), J3 Coude (7:1), J6 Roulis (1:1) · J4 & J5 retirés.
          </p>
        </div>

        {/* Droite : État du point (S3-01..S3-15) */}
        <div className={`${glass} p-4 lg:col-span-5 space-y-2`}>
          <h2 className="text-base font-bold text-ink">État du point</h2>
          <dl className="divide-y divide-line text-sm">
            <div className="py-1.5 flex justify-between"><dt className="text-muted">stitch_id</dt><dd className="font-bold">{activePointIndex} / {ex.nb_points}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Statut du point</dt><dd className="font-bold">{demoReobserved ? "reobserve (démo)" : ex.point_status}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Autorisation</dt><dd className="font-bold">{ex.authorization}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Exécution</dt><dd className="font-bold">{formatExecutionStatus(ex.status)}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Erreur cible / passage</dt><dd className="font-bold">{ex.erreur_cible_mm ?? "Non reçues"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Durée</dt><dd className="font-bold">{ex.duree_s ?? "Non reçue"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Ouverture avant / après</dt><dd className="font-bold">{ex.ouverture_avant_mm ?? "Non reçue"} / {ex.ouverture_apres_mm ?? "À recevoir"}</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Timeout exécution</dt><dd className="font-bold">{ex.timeout_ms} ms</dd></div>
            <div className="py-1.5 flex justify-between"><dt className="text-muted">Relance automatique</dt><dd className="font-bold text-brandtext">Interdite (S3-13)</dd></div>
          </dl>
          <p className="text-xs text-muted pt-1">
            {ex.arm_state_label ?? "Les états d’exécution seront reçus de la passerelle."}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryBtn} onClick={() => setView(5)}>Voir l’autorisation</button>
          {adapter instanceof LiveAdapter ? (
            <button
              type="button"
              className={primaryBtn}
              disabled={!!snap.twin?.executing}
              onClick={() => void handleExecuteLive()}
            >
              {snap.twin?.executing ? "Suture en cours…" : "Exécuter point autorisé (Live M05)"}
            </button>
          ) : (
            <button type="button" className={primaryBtn} onClick={() => { setDemoReobserved(true); pushToast("Réobservation simulée (démonstration, aucune commande réelle)."); }}>
              Réobserver (démo)
            </button>
          )}
          <button
            type="button"
            className={dangerBtn}
            onClick={handleStop}
            title="Mode démo : aucune commande réelle n'est envoyée au robot"
          >
            Demander l’arrêt {sim ? "(illustré · démo)" : ""}
          </button>
        </div>
        <span className="text-xs font-bold px-3 py-1 rounded-full bg-surface border border-line text-muted">
          Aucune relance automatique · Arrêt réel côté ROS 2 (S7-16)
        </span>
      </div>
    </section>
  );
}
