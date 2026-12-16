import { useStore } from "@/store";
import { glass, navBtn, navBtnActive, secondaryBtn } from "@/design";
import { WORKFLOW_METAS, WORKFLOW_NODES } from "./nodes-data";

/** Écran 4 · Workflows F-Automation (4 workflows · 8 modules · 55 nœuds, S4-01..S4-19). */
export function Screen4() {
  const { activeWorkflow, setActiveWorkflow, selectedNodeId, setSelectedNodeId, setView } = useStore();
  const meta = WORKFLOW_METAS.find((w) => w.id === activeWorkflow) ?? WORKFLOW_METAS[0]!;
  const nodes = WORKFLOW_NODES[activeWorkflow];
  const current = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0]!;

  return (
    <section aria-label="Workflows F-Automation" className="space-y-3">
      {/* Onglets des 4 workflows (S4-01..S4-04) */}
      <div className="grid gap-2 sm:grid-cols-4" role="tablist" aria-label="Sélection du workflow">
        {WORKFLOW_METAS.map((w) => {
          const active = w.id === activeWorkflow;
          return (
            <button
              key={w.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveWorkflow(w.id)}
              className={`${active ? navBtnActive : navBtn} rounded-xl border border-line text-left flex flex-col`}
            >
              <span>{w.title}</span>
              <span className="text-[11px] font-normal opacity-80">{w.modules} · {WORKFLOW_NODES[w.id].length} nœuds</span>
            </button>
          );
        })}
      </div>

      {/* Infos workflow actif */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="px-2.5 py-1 rounded-full bg-mint text-brandtext font-bold">{meta.status}</span>
        <span className="px-2.5 py-1 rounded-full bg-surface border border-line text-ink">Déclencheur : {meta.trigger}</span>
        <span className="px-2.5 py-1 rounded-full bg-surface border border-line text-muted">Tables Airtable : {meta.tables}</span>
        <span className="ml-auto text-muted">Statut d’exécution temps réel : en attente (S4-17)</span>
      </div>

      <div className="grid gap-3 lg:grid-cols-12 items-start">
        {/* Grille des nœuds */}
        <div className={`${glass} p-4 lg:col-span-8`}>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {nodes.map((n) => {
              const selected = n.id === current.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNodeId(n.id)}
                  className={`text-left rounded-xl p-2.5 border transition-colors ${
                    selected
                      ? "bg-mint border-brand text-brandtext shadow-sm"
                      : "bg-surface/80 border-line text-ink hover:bg-mint/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                    <span className="text-brandtext">#{String(n.id).padStart(2, "0")}</span>
                    <span className="px-1.5 py-0.5 rounded bg-glass text-muted">{n.type}</span>
                  </div>
                  <p className="text-xs font-bold leading-snug">{n.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Inspecteur du nœud (S4-07) */}
        <aside aria-label="Inspecteur du nœud" className={`${glass} p-4 lg:col-span-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Inspecteur du nœud</h2>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-mint text-brandtext">{current.type}</span>
          </div>
          <div>
            <p className="text-xs text-muted font-bold">Nœud {current.id} / {nodes.length}</p>
            <h3 className="text-lg font-bold text-ink">{current.label}</h3>
            <p className="text-sm text-muted mt-1">{current.role}</p>
          </div>
          <div className="border-t border-line pt-3">
            <p className="text-xs font-bold text-brandtext mb-1">Entrées / réglages</p>
            <p className="text-xs text-ink whitespace-pre-wrap leading-relaxed bg-surface/80 p-2.5 rounded-xl border border-line">
              {current.settings}
            </p>
          </div>
          <div className="pt-2">
            <button type="button" className={`${secondaryBtn} w-full`} onClick={() => setView(0)}>
              Voir le parcours 3D
            </button>
          </div>
        </aside>
      </div>

      {/* Pied */}
      <p className="text-xs font-bold px-3 py-2 rounded-xl bg-mint text-brandtext">
        {nodes.length} nœuds · cliquer un nœud pour afficher son rôle et ses réglages. Enchaînement : 01→02→03 ; 03→02 (point suivant) ; 03→04 (bilan) ; incident→04 (S4-06).
      </p>
    </section>
  );
}
