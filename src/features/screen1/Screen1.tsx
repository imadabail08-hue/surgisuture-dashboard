import { useState, type ReactNode } from "react";
import { useStore, type VisionTab } from "@/store";
import { glass, navBtn, navBtnActive } from "@/design";
import { ZoomPane } from "./ZoomPane";

const TABS: { id: VisionTab; label: string }[] = [{ id: "rgb", label: "Image RGB" }, { id: "edges", label: "Deux bords" }, { id: "mask", label: "Masque" }]; // S1-04
const SOURCE_LABEL = { simulation: "Démo", usb_pc: "Caméra USB-PC", rgb: "Caméra RGB (C920)", rgbd: "RGB-D", blender: "Blender" } as const; // S1-08
const ABSENT = "À recevoir";
const PENDING = "en attente (Mustapha)";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-muted">{label}</dt><dd className="font-bold">{children}</dd></div>;
}
const Pending = () => <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-warnbg text-warntext">{PENDING}</span>;

/** Écran 1 · Vision IA — données via SurgiAdapter uniquement. */
export function Screen1() {
  const { adapter, snapshot: snap, visionTab: tab, setVisionTab } = useStore();
  const [px, setPx] = useState<{ x: number; y: number } | null>(null);
  const imgs = adapter.getVisionImages();
  const sim = adapter.kind === "mock";
  const { observation: o, camera: c } = snap;
  const second = tab === "edges" ? { title: "Contours prédits · deux bords", src: imgs.edges } : tab === "mask" ? { title: "Masque de segmentation", src: imgs.mask } : null; // S1-02 / S1-03
  return (
    <section aria-label="Vision IA" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Affichage" className="flex gap-1">
          {TABS.map((t) => <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} className={tab === t.id ? navBtnActive : navBtn} onClick={() => setVisionTab(t.id)}>{t.label}</button>)}
        </div>
        {sim && <span className="ml-auto text-xs font-bold px-2 py-1 rounded-full bg-warnbg text-warntext">Simulation</span>}
      </div>
      <div className="flex flex-col xl:flex-row gap-3 items-start">
        <div className={`${glass} p-3 flex-1 min-w-0 grid gap-3 ${second ? "md:grid-cols-2" : ""}`}>
          <ZoomPane title="Observation RGB" src={imgs.rgb} simulation={sim} onPixel={setPx} />{/* S1-01 */}
          {second && <ZoomPane title={second.title} src={second.src} simulation={sim} onPixel={setPx} />}
        </div>
        <aside aria-label="Analyse de l'observation" className={`${glass} p-3 w-full xl:w-72 text-sm`}>
          <h2 className="text-sm font-bold text-brandtext mb-2">Analyse de l'observation</h2>
          <dl className="space-y-2">
            <Row label="Modèle">{o.model ?? ABSENT}<Pending /></Row>{/* S1-05 */}
            <Row label="Classes">{o.classes ? <ul>{o.classes.map((k) => <li key={k.id}>{k.id} · {k.name}</li>)}</ul> : ABSENT}<Pending /></Row>{/* S1-06 */}
            <Row label="Coordonnées de l'image">Pixels{px ? ` · x ${px.x}, y ${px.y}` : ""}</Row>{/* S1-07 */}
            <Row label="Source">{SOURCE_LABEL[c.source]}</Row>{/* S1-08 */}
            <Row label="Dernière observation">{o.obs_key}{/* S1-15 */}</Row>
            <Row label="Observation valide">{o.valid === null ? ABSENT : o.valid ? "Oui" : "Non"}</Row>{/* S1-13 */}
            {o.reject_reasons.length > 0 && <Row label="Motifs de rejet">{o.reject_reasons.join(", ")}</Row>}{/* S1-14 */}
            <Row label="Horodatage">{c.timestamp_image ?? ABSENT}</Row>{/* S1-09 */}
            <Row label="Confiance">{o.confidence ?? ABSENT}<Pending /></Row>{/* S1-16 */}
            <Row label="Temps d'inférence">{o.inference_ms ?? "Mesure non reçue"}</Row>{/* S1-18 */}
          </dl>
        </aside>
      </div>
    </section>
  );
}
