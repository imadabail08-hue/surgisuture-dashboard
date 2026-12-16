import { useStore } from "@/store";
import { DEFAULT_REF } from "@/contracts";
import { filterDetections } from "./filter";

/**
 * Écran mural numérique (remplace l'ancien panneau anatomique dans le cadre inox 2,18 × 1,18 m).
 * Style aligné sur SURGISUTURE_Maquette_Immersive_Cliquable1.html et les maquettes du prototype.
 * Données via SurgiAdapter uniquement : aucune mesure inventée.
 */
export function WallScreen() {
  const scene = useStore((s) => s.scene);
  const adapter = useStore((s) => s.adapter);
  const threshold = useStore((s) => s.threshold);
  const sensitivity = useStore((s) => s.sensitivity);
  const annotations = useStore((s) => s.annotations);
  const sutureProgress = useStore((s) => s.sutureProgress);
  const openDrawer = useStore((s) => s.openDrawer);
  const rect = scene?.wallRect;
  if (!rect) return null;
  const ref = scene?.referenceSize ?? DEFAULT_REF;
  const all = adapter.getWallDetections();
  const shown = filterDetections(all, threshold, sensitivity);
  const sim = adapter.kind === "mock";
  const snap = adapter.getSnapshot();
  const obs = snap.observation;

  return (
    <div
      data-testid="wall-screen"
      role="button"
      tabIndex={0}
      aria-label="Ouvrir le flux Caméra RGB Robot Réel en suture"
      onClick={() => openDrawer("wallcam")}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDrawer("wallcam"); } }}
      className="absolute pointer-events-auto cursor-pointer overflow-hidden flex flex-col justify-between"
      style={{
        left: `${(rect.x / ref.w) * 100}%`,
        top: `${(rect.y / ref.h) * 100}%`,
        width: `${(rect.w / ref.w) * 100}%`,
        height: `${(rect.h / ref.h) * 100}%`,
        background: "#061E2E",
        border: "1px solid rgba(95, 214, 207, 0.35)",
        color: "#EDFFFC",
        containerType: "inline-size",
        padding: "2cqw 2.4cqw",
        gap: "1cqw",
      }}
    >
      {/* En-tête moniteur */}
      <div className="flex items-center justify-between shrink-0" style={{ fontSize: "3.9cqw", lineHeight: 1.1 }}>
        <div className="flex items-center" style={{ gap: "1.2cqw" }}>
          <span className="inline-block rounded-full" style={{ width: "2cqw", height: "2cqw", background: "#079E98" }} />
          <span className="font-bold tracking-wide">VISION IA · DEUX BORDS</span>
        </div>
        {sim && (
          <span className="font-bold rounded-full" style={{ background: "#3A2E14", color: "#F3D08A", padding: "0.25cqw 1.4cqw", fontSize: "3cqw" }}>
            Simulation
          </span>
        )}
      </div>

      {/* Corps : flux caméra à gauche + télémétrie U-Net++ / P01..P08 à droite */}
      <div className="flex flex-1 min-h-0" style={{ gap: "2cqw" }}>
        <div
          className="relative flex-1 rounded overflow-hidden flex flex-col items-center justify-center p-1"
          style={{ background: "#0B293C", border: "0.25cqw solid rgba(95, 214, 207, 0.25)" }}
        >
          <span style={{ color: "#9DB4BE", fontSize: "3.4cqw", fontWeight: 700, textAlign: "center" }}>
            Flux caméra à recevoir
          </span>
          <span style={{ color: "#6E8D9B", fontSize: "2.7cqw", marginTop: "0.5cqw" }}>
            Progression : {sutureProgress.toFixed(1)} / 9
          </span>
          {annotations && (
            <div className="flex flex-wrap justify-center" style={{ gap: "0.6cqw", marginTop: "1cqw" }}>
              {shown.map((d) => (
                <span
                  key={d.id}
                  style={{
                    padding: "0.2cqw 0.8cqw",
                    borderRadius: "999px",
                    background: "rgba(7, 158, 152, 0.85)",
                    color: "#FFFFFF",
                    fontSize: "2.4cqw",
                    fontWeight: 700,
                  }}
                >
                  {d.id}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between min-h-0" style={{ width: "50%" }}>
          <div className="flex items-center justify-between" style={{ fontSize: "3.2cqw" }}>
            <span className="font-bold" style={{ color: "#D8F6F1" }}>{obs.model ?? "À recevoir"} / FP32</span>
            <span style={{ color: "#76DAB8", fontSize: "2.8cqw" }}>Support synth.</span>
          </div>

          <ul
            className="grid content-start"
            style={{ gridTemplateColumns: "1fr 1fr", gap: "0.55cqw 0.8cqw", fontSize: "3cqw", lineHeight: 1.1 }}
            aria-label="Détections P01 à P08 (simulation)"
          >
            {shown.map((d) => (
              <li key={d.id} className="rounded font-bold flex justify-between" style={{ background: "#103145", padding: "0.4cqw 0.8cqw" }}>
                <span style={{ color: "#5FD6CF" }}>{d.id}</span>
                {annotations && d.confidence !== null && <span style={{ color: "#B6CCD4" }}>{d.confidence.toFixed(2)}</span>}
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between" style={{ fontSize: "2.6cqw", color: "#B6CCD4" }}>
            <span style={{ color: "#FF9C98" }}>● Bord interne</span>
            <span style={{ color: "#76DAB8" }}>● Bord externe</span>
          </div>
        </div>
      </div>

      {/* Pied du moniteur */}
      <div className="flex items-center justify-between shrink-0" style={{ fontSize: "2.8cqw", color: "#9DB4BE" }}>
        <span>
          {shown.length}/{all.length} détections · {threshold === null ? "seuil à définir" : `seuil ${threshold.toFixed(2)}`}
        </span>
        <span>Image de démonstration</span>
      </div>
    </div>
  );
}
