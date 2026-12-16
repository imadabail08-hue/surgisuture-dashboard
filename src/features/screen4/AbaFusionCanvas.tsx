import { useEffect, useMemo, useRef, useState } from "react";
import { LiveAdapter } from "@/adapters";
import { useStore, type WorkflowId } from "@/store";
import { ABAFUSION_GRAPHS, type AbaGraphNode, type AbaNodeKind } from "./abafusion-graphs";
import {
  AIRTABLE_TABLE_URLS,
  computeLiveNodeStatuses,
  CROSS_WORKFLOW_JUMPS,
  LIVE_WEBHOOK_URLS,
  type LiveNodeStatus,
} from "./abafusion-helpers";

const STORAGE_KEY = "surgisuture_abafusion_pos_v1";

type PosMap = Record<string, { x: number; y: number }>;
type AllPosStore = Partial<Record<WorkflowId, PosMap>>;

function loadSavedPositions(): AllPosStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AllPosStore) : {};
  } catch {
    return {};
  }
}

function savePositions(store: AllPosStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore quota errors */
  }
}

const NODE_META: Record<
  Exclude<AbaNodeKind, "log">,
  { border: string; glow: string; hasTopDot?: boolean; tag: string }
> = {
  webhook: { border: "#16A34A", glow: "rgba(22,163,74,0.22)", tag: "Webhook" },
  function: { border: "#2563EB", glow: "rgba(37,99,235,0.20)", tag: "Code JS" },
  "set-field": { border: "#4F46E5", glow: "rgba(79,70,229,0.20)", tag: "Set Field" },
  "action-node": { border: "#0891B2", glow: "rgba(8,145,178,0.22)", hasTopDot: true, tag: "Airtable" },
  "http-request": { border: "#3730A3", glow: "rgba(55,48,163,0.22)", hasTopDot: true, tag: "HTTP" },
  "if-else": { border: "#0284C7", glow: "rgba(2,132,199,0.22)", tag: "IF / Else" },
};

function NodeIcon({ kind }: { kind: Exclude<AbaNodeKind, "log"> }) {
  switch (kind) {
    case "webhook":
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
          <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
          <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8H12" />
        </svg>
      );
    case "function":
      return (
        <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
          <text
            x="6"
            y="25"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontStyle="italic"
            fontWeight="700"
            fontSize="24"
            fill="#1D4ED8"
          >
            fx
          </text>
        </svg>
      );
    case "set-field":
      return (
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#4338CA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7V4h16v3" />
          <path d="M9 20h6" />
          <path d="M12 4v16" />
        </svg>
      );
    case "action-node":
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="13" fill="#0E7490" />
          <path d="M16 9v14M9 16h14M11.2 11.2l9.6 9.6M20.8 11.2l-9.6 9.6" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "http-request":
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#312E81" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
          <path d="M2.8 9.2h18.4M2.8 14.8h18.4" />
        </svg>
      );
    case "if-else":
      return (
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0369A1" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="18" r="2.2" />
          <circle cx="18" cy="6" r="2.2" />
          <circle cx="18" cy="18" r="2.2" />
          <path d="M6 15.8V12a4 4 0 0 1 4-4h5.8" />
          <path d="M10 12c2 0 3 6 5.8 6" />
        </svg>
      );
  }
}

const JS_TOKEN_RE =
  /(\/\/.*$|`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:const|let|var|return|if|else|try|catch|new|typeof|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/gm;

function HighlightedCode({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <code className="block">
      {lines.map((line, li) => {
        const parts: React.ReactNode[] = [];
        let lastIdx = 0;
        for (const m of line.matchAll(JS_TOKEN_RE)) {
          const idx = m.index ?? 0;
          if (idx > lastIdx) parts.push(line.slice(lastIdx, idx));
          const tok = m[0];
          let cls = "text-[#7DD3FC]";
          if (tok.startsWith("//")) cls = "text-slate-400 italic";
          else if (tok.startsWith("'") || tok.startsWith('"') || tok.startsWith("`")) cls = "text-[#FDE68A]";
          else if (/^\d/.test(tok)) cls = "text-[#F9A8D4]";
          else if (/^(true|false|null|undefined)$/.test(tok)) cls = "text-[#FCA5A5] font-semibold";
          else cls = "text-[#6EE7B7] font-semibold";
          parts.push(
            <span key={`${li}-${idx}`} className={cls}>
              {tok}
            </span>,
          );
          lastIdx = idx + tok.length;
        }
        if (lastIdx < line.length) parts.push(line.slice(lastIdx));
        return (
          <div key={li} className="min-h-[1.25em]">
            {parts.length ? parts : "\u00A0"}
          </div>
        );
      })}
    </code>
  );
}

function StatusBadge({ status }: { status?: LiveNodeStatus }) {
  if (!status || status === "idle") return null;
  if (status === "done") {
    return (
      <span
        title="Exécuté (Live)"
        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#10B981] text-white text-[10px] font-black flex items-center justify-center shadow ring-2 ring-white"
      >
        ✓
      </span>
    );
  }
  if (status === "active") {
    return (
      <span
        title="En cours / En attente"
        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#0B8B88] text-white text-[10px] font-black flex items-center justify-center shadow ring-2 ring-white animate-pulse"
      >
        ●
      </span>
    );
  }
  return (
    <span
      title="Incident / Refus / Arrêt"
      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#DC2626] text-white text-[10px] font-black flex items-center justify-center shadow ring-2 ring-white"
    >
      !
    </span>
  );
}

export function AbaFusionCanvas({
  workflowId,
  focusNodeId,
  onSwitchToCards,
  onJumpToWorkflowNode,
  onTriggerWf01,
  onSimulateCollisionM07,
}: {
  workflowId: WorkflowId;
  focusNodeId?: string | null;
  onSwitchToCards: () => void;
  onJumpToWorkflowNode?: (targetWf: WorkflowId, targetNodeId: string) => void;
  onTriggerWf01?: () => void;
  onSimulateCollisionM07?: () => void;
}) {
  const { adapter, snapshot: snap, gatewayStatus, pushToast } = useStore();
  const isLive = adapter instanceof LiveAdapter && gatewayStatus === "connected";

  const graph = ABAFUSION_GRAPHS[workflowId];
  const [savedStore, setSavedStore] = useState<AllPosStore>(() => loadSavedPositions());
  const [selectedId, setSelectedId] = useState<string>(focusNodeId || graph.nodes[0]?.id || "");
  const [showInspector, setShowInspector] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"code" | "url" | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const liveStatuses = useMemo(
    () => computeLiveNodeStatuses(workflowId, snap, isLive),
    [workflowId, snap, isLive],
  );

  const wfOverrides = savedStore[workflowId] ?? {};
  const resolvedNodes = useMemo(
    () =>
      graph.nodes.map((n) => {
        const ov = wfOverrides[n.id];
        return ov ? { ...n, x: ov.x, y: ov.y } : n;
      }),
    [graph.nodes, wfOverrides],
  );

  const bounds = useMemo(() => {
    const xs = resolvedNodes.map((n) => n.x);
    const ys = resolvedNodes.map((n) => n.y);
    const minX = Math.min(...xs) - 55;
    const minY = Math.min(...ys) - 45;
    const maxX = Math.max(...resolvedNodes.map((n) => n.x + (n.kind === "log" ? 210 : 95))) + 75;
    const maxY = Math.max(...resolvedNodes.map((n) => n.y + (n.kind === "log" ? 120 : 115))) + 65;
    const vw = Math.max(760, maxX - minX);
    const vh = Math.max(290, maxY - minY);
    const targetW = fullscreen ? 920 : 610;
    const targetH = fullscreen ? 470 : 235;
    const fit = Math.max(0.46, Math.min(1.05, Math.min(targetW / vw, targetH / vh)));
    return { minX, minY, vw, vh, fit: Number(fit.toFixed(2)) };
  }, [resolvedNodes, fullscreen]);

  const [zoom, setZoom] = useState<number>(bounds.fit);

  useEffect(() => {
    setSelectedId(focusNodeId || graph.nodes[0]?.id || "");
    setZoom(bounds.fit);
    setCopiedKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowId, focusNodeId, fullscreen]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const dragNodeRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const panCanvasRef = useRef<{
    startClientX: number;
    startClientY: number;
    origLeft: number;
    origTop: number;
  } | null>(null);

  const handlePointerDownNode = (e: React.PointerEvent, node: AbaGraphNode) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragNodeRef.current = {
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    };
    setSelectedId(node.id);
    setCopiedKey(null);
  };

  const handlePointerMoveNode = (e: React.PointerEvent) => {
    const d = dragNodeRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startClientX) / zoom;
    const dy = (e.clientY - d.startClientY) / zoom;
    if (Math.hypot(dx, dy) > 2) d.moved = true;
    if (!d.moved) return;
    const nx = Math.round(d.origX + dx);
    const ny = Math.round(d.origY + dy);
    setSavedStore((prev) => {
      const next: AllPosStore = {
        ...prev,
        [workflowId]: {
          ...(prev[workflowId] ?? {}),
          [d.nodeId]: { x: nx, y: ny },
        },
      };
      savePositions(next);
      return next;
    });
  };

  const handlePointerUpNode = (e: React.PointerEvent) => {
    if (dragNodeRef.current) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      dragNodeRef.current = null;
    }
  };

  const handleCanvasPanStart = (e: React.PointerEvent) => {
    if (e.button !== 0 || !scrollRef.current) return;
    panCanvasRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origLeft: scrollRef.current.scrollLeft,
      origTop: scrollRef.current.scrollTop,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleCanvasPanMove = (e: React.PointerEvent) => {
    const p = panCanvasRef.current;
    if (!p || !scrollRef.current) return;
    scrollRef.current.scrollLeft = p.origLeft - (e.clientX - p.startClientX);
    scrollRef.current.scrollTop = p.origTop - (e.clientY - p.startClientY);
  };

  const handleCanvasPanEnd = (e: React.PointerEvent) => {
    if (panCanvasRef.current) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      panCanvasRef.current = null;
    }
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !fullscreen) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.max(0.4, Math.min(1.5, Number((z + delta).toFixed(2)))));
  };

  const resetPositions = () => {
    setSavedStore((prev) => {
      const next = { ...prev };
      delete next[workflowId];
      savePositions(next);
      return next;
    });
  };

  const nodeMap = useMemo(() => new Map(resolvedNodes.map((n) => [n.id, n])), [resolvedNodes]);
  const selectedNode = nodeMap.get(selectedId) ?? resolvedNodes[0];
  const hasCustomPositions = Object.keys(wfOverrides).length > 0;

  const inspectContent = useMemo(() => {
    if (!selectedNode) return "";
    const p = selectedNode.parameters;
    if (selectedNode.kind === "function") return String(p.code ?? "// Aucun code");
    return JSON.stringify(p, null, 2);
  }, [selectedNode]);

  const copyText = async (txt: string, kind: "code" | "url") => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      /* ignore */
    }
  };

  const jumpMeta = selectedNode ? CROSS_WORKFLOW_JUMPS[selectedNode.id] : undefined;
  const webhookUrl = selectedNode ? LIVE_WEBHOOK_URLS[selectedNode.id] : undefined;
  const airtableTable =
    selectedNode?.kind === "action-node" ? String(selectedNode.parameters.tableName ?? "") : "";
  const airtableUrl = airtableTable ? AIRTABLE_TABLE_URLS[airtableTable] : undefined;

  const canvasHeightClass = fullscreen ? "flex-1 min-h-[420px]" : "h-[285px]";
  const inspectorHeightClass = fullscreen ? "h-full min-h-[420px]" : "h-[285px]";

  const content = (
    <div className={fullscreen ? "flex flex-col h-full gap-3" : "space-y-2"}>
      {fullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-xl bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] text-xs font-black">
              Automation
            </span>
            <span className="text-sm font-black text-ink">{graph.name}</span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-mint text-brandtext">
              {isLive ? `Live · ${snap.execution.run_id}` : "Mode Démo"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={graph.automationUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-extrabold shadow-sm hover:opacity-95"
            >
              Ouvrir dans Fusion AI (WF{workflowId}) ↗
            </a>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="px-3 py-1.5 rounded-xl bg-surface border border-line text-xs font-extrabold text-ink hover:bg-mint/60"
            >
              ✕ Réduire (Échap)
            </button>
          </div>
        </div>
      )}

      <div className={`grid gap-2.5 flex-1 ${showInspector ? "lg:grid-cols-[1fr_310px]" : "grid-cols-1"}`}>
        {/* Arrière-plan exact Fusion AI (grille à points propre #F8F9FB / sombre #091218) */}
        <div
          onWheel={handleWheelZoom}
          className={`relative flex flex-col ${canvasHeightClass} rounded-2xl border border-slate-200 dark:border-line overflow-hidden select-none bg-[#F8F9FB] dark:bg-[#091218]`}
          style={{
            backgroundImage: "radial-gradient(rgba(148,163,184,0.52) 1.25px, transparent 1.25px)",
            backgroundSize: "18px 18px",
          }}
        >
          {/* Barre supérieure 1:1 Fusion AI (grille 9 points + logo violet Automation + titre) */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white/95 dark:bg-[#0D2129]/95 border-b border-slate-200 dark:border-line shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0 fill-slate-700 dark:fill-slate-200" aria-hidden="true">
                <circle cx="3" cy="3" r="1.4" />
                <circle cx="8" cy="3" r="1.4" />
                <circle cx="13" cy="3" r="1.4" />
                <circle cx="3" cy="8" r="1.4" />
                <circle cx="8" cy="8" r="1.4" />
                <circle cx="13" cy="8" r="1.4" />
                <circle cx="3" cy="13" r="1.4" />
                <circle cx="8" cy="13" r="1.4" />
                <circle cx="13" cy="13" r="1.4" />
              </svg>
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none" className="shrink-0 rounded-[6px] shadow-sm" aria-label="Logo Fusion Automation">
                <defs>
                  <linearGradient id="fusionLogoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#A82A7E" />
                    <stop offset="100%" stopColor="#4A113C" />
                  </linearGradient>
                </defs>
                <rect width="32" height="32" rx="7" fill="url(#fusionLogoGrad)" />
                <path
                  d="M16 6.2c2.1 0 3.9 1.2 4.7 3 1.9.1 3.6 1.3 4.3 3.1.8 1.9.3 4-.9 5.4.5 1.8-.1 3.8-1.5 5.1-1.5 1.4-3.7 1.7-5.5.9-1.2 1.2-3.1 1.6-4.8.8-1.8-.8-2.9-2.5-2.9-4.4-1.8-.9-2.9-2.8-2.7-4.8.2-2.1 1.7-3.8 3.7-4.3.7-2.8 3-4.8 5.6-4.8Z"
                  fill="#FFFFFF"
                />
                <path
                  d="M16 11.2c.4 2.4 2.4 4.4 4.8 4.8-2.4.4-4.4 2.4-4.8 4.8-.4-2.4-2.4-4.4-4.8-4.8 2.4-.4 4.4-2.4 4.8-4.8Z"
                  fill="url(#fusionLogoGrad)"
                />
              </svg>
              <span className="text-[12px] font-black tracking-tight text-slate-900 dark:text-ink shrink-0">
                Automation
              </span>
              <span className="text-[11.5px] font-medium text-slate-700 dark:text-muted truncate" title={graph.name}>
                {graph.name}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`px-2 py-1 rounded-lg border text-[9.5px] font-extrabold ${
                  isLive
                    ? "bg-[#ECFDF5] dark:bg-[#0D3B32] border-[#14C38E]/50 text-[#047857] dark:text-[#6EE7B7]"
                    : "bg-slate-50 dark:bg-[#0D2129] border-slate-200 dark:border-line text-slate-600 dark:text-muted"
                }`}
              >
                {isLive ? "● Suivi Live" : "● Glisser-déposer"}
              </span>
              {hasCustomPositions && (
                <button
                  type="button"
                  onClick={resetPositions}
                  title="Réinitialiser les positions d'origine"
                  className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#0D2129] border border-slate-200 dark:border-line text-[10px] font-extrabold text-slate-800 dark:text-ink hover:bg-mint/60"
                >
                  ↺ Réinit
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToCards}
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#0D2129] border border-slate-200 dark:border-line text-[10px] font-extrabold text-slate-800 dark:text-ink hover:bg-mint/60"
              >
                Vue Cartes
              </button>
              <div className="inline-flex items-center rounded-lg bg-slate-50 dark:bg-[#0D2129] border border-slate-200 dark:border-line text-[10px] font-extrabold text-slate-800 dark:text-ink overflow-hidden">
                <button
                  type="button"
                  aria-label="Dézoomer graphe"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
                  className="px-2 py-1 hover:bg-mint/60"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(bounds.fit)}
                  title="Ajuster à la fenêtre"
                  className="px-1.5 py-1 border-x border-slate-200 dark:border-line hover:bg-mint/60"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  aria-label="Zoomer graphe"
                  onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                  className="px-2 py-1 hover:bg-mint/60"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFullscreen((v) => !v)}
                title={fullscreen ? "Réduire" : "Plein écran"}
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#0D2129] border border-slate-200 dark:border-line text-[10px] font-extrabold text-slate-800 dark:text-ink hover:bg-mint/60"
              >
                {fullscreen ? "🗗 Réduire" : "⤢ Plein écran"}
              </button>
              <button
                type="button"
                onClick={() => setShowInspector((v) => !v)}
                className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold ${
                  showInspector
                    ? "bg-brand text-white border-brand"
                    : "bg-slate-50 dark:bg-[#0D2129] text-slate-800 dark:text-ink border-slate-200 dark:border-line hover:bg-mint/60"
                }`}
              >
                {showInspector ? "Masquer Code" : "Voir Code"}
              </button>
            </div>
          </div>

          {/* Zone pan + scroll du graphe */}
          <div
            ref={scrollRef}
            onPointerDown={handleCanvasPanStart}
            onPointerMove={handleCanvasPanMove}
            onPointerUp={handleCanvasPanEnd}
            className="relative flex-1 pt-2 px-2 pb-2 overflow-auto cursor-grab active:cursor-grabbing"
          >
            <div
              className="relative"
              style={{
                width: `${Math.round(bounds.vw * zoom)}px`,
                height: `${Math.round(bounds.vh * zoom)}px`,
              }}
            >
              <div
                className="relative origin-top-left"
                style={{
                  width: `${bounds.vw}px`,
                  height: `${bounds.vh}px`,
                  transform: `scale(${zoom})`,
                }}
              >
                {/* Liens SVG Bézier */}
                <svg width={bounds.vw} height={bounds.vh} className="absolute inset-0 overflow-visible pointer-events-none">
                  {graph.connections.map((c) => {
                    const src = nodeMap.get(c.source);
                    const dst = nodeMap.get(c.target);
                    if (!src || !dst) return null;
                    const sh = c.sourceHandle;
                    const syOff = src.kind === "if-else" ? (sh === "true" ? 22 : 50) : sh === "success" || sh === "true" ? 24 : 50;
                    const sx = src.x + 72 - bounds.minX;
                    const sy = src.y + syOff - bounds.minY;
                    const dx = dst.x - bounds.minX;
                    const dy = dst.y + (dst.kind === "log" ? 18 : 36) - bounds.minY;
                    const cx = Math.max(40, Math.abs(dx - sx) * 0.45);
                    const dstStatus = liveStatuses[dst.id];
                    const stroke =
                      dstStatus === "done"
                        ? "#10B981"
                        : dstStatus === "error"
                          ? "#DC2626"
                          : src.kind === "webhook"
                            ? "#059669"
                            : "#2563EB";
                    const d = `M ${sx} ${sy} C ${sx + cx} ${sy}, ${dx - cx} ${dy}, ${dx} ${dy}`;
                    return (
                      <g key={c.id}>
                        <path d={d} fill="none" stroke={stroke} strokeWidth={2.2} strokeOpacity={0.86} />
                        {src.kind === "if-else" && (sh === "true" || sh === "false") && (
                          <g>
                            <rect
                              x={sx + 8}
                              y={sy - 8}
                              width={14}
                              height={14}
                              rx={4}
                              fill="#FFFFFF"
                              stroke={sh === "true" ? "#16A34A" : "#DC2626"}
                              strokeWidth={1.2}
                            />
                            <text
                              x={sx + 15}
                              y={sy + 2.5}
                              textAnchor="middle"
                              fontSize={9}
                              fontWeight={800}
                              fill={sh === "true" ? "#16A34A" : "#DC2626"}
                            >
                              {sh === "true" ? "T" : "F"}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Nœuds AbaFusion 1:1 déplacables + statut live */}
                {resolvedNodes.map((n) => {
                  const left = n.x - bounds.minX;
                  const top = n.y - bounds.minY;
                  const isSel = selectedNode?.id === n.id;
                  const lStatus = liveStatuses[n.id];

                  if (n.kind === "log") {
                    return (
                      <div
                        key={n.id}
                        onPointerDown={(e) => handlePointerDownNode(e, n)}
                        onPointerMove={handlePointerMoveNode}
                        onPointerUp={handlePointerUpNode}
                        style={{ left: `${left}px`, top: `${top}px`, width: "205px" }}
                        className={`absolute rounded-xl bg-white dark:bg-[#0D2129] border-[1.5px] p-2 cursor-grab active:cursor-grabbing shadow-md transition-shadow ${
                          isSel ? "border-brand ring-2 ring-brand/30" : "border-slate-300 dark:border-line"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10.5px] font-extrabold text-slate-900 dark:text-ink">↻ {n.label}</span>
                          <span className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-500 animate-pulse" : "bg-emerald-500"}`} />
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-[#08171D] border border-slate-200 dark:border-line px-2 py-1 font-mono text-[8.5px] text-slate-700 dark:text-muted leading-snug">
                          <div>&apos;run_id&apos;: &apos;{snap.execution.run_id}&apos;</div>
                          <div>
                            &apos;stitch&apos;: {snap.execution.stitch_id} · &apos;auth&apos;: &apos;{snap.auth?.decision ?? "en_attente"}&apos;
                          </div>
                          <div>&apos;suture&apos;: {snap.twin?.suture_progress?.toFixed(1) ?? "0.0"}/9</div>
                        </div>
                      </div>
                    );
                  }

                  const meta = NODE_META[n.kind];
                  const liveRingColor =
                    lStatus === "done"
                      ? "#10B981"
                      : lStatus === "active"
                        ? "#0B8B88"
                        : lStatus === "error"
                          ? "#DC2626"
                          : null;

                  return (
                    <div
                      key={n.id}
                      onPointerDown={(e) => handlePointerDownNode(e, n)}
                      onPointerMove={handlePointerMoveNode}
                      onPointerUp={handlePointerUpNode}
                      style={{ left: `${left}px`, top: `${top}px`, width: "72px" }}
                      className="absolute text-center cursor-grab active:cursor-grabbing group"
                    >
                      <div
                        style={{
                          borderColor: liveRingColor ?? (isSel ? "#0B8B88" : meta.border),
                          boxShadow: isSel
                            ? `0 0 0 3px rgba(11,139,136,0.32), 0 8px 20px ${meta.glow}`
                            : liveRingColor
                              ? `0 0 0 2.5px ${liveRingColor}40, 0 6px 16px ${meta.glow}`
                              : `0 6px 16px ${meta.glow}`,
                        }}
                        className={`relative w-[72px] h-[72px] rounded-2xl border-2 bg-gradient-to-b from-white to-slate-50 dark:from-[#0F2730] dark:to-[#0A1C23] flex items-center justify-center transition-transform group-hover:scale-[1.03] ${
                          lStatus === "active" ? "animate-pulse" : ""
                        }`}
                      >
                        <StatusBadge status={lStatus} />
                        {meta.hasTopDot && (
                          <span className="absolute -top-[5px] left-[31px] w-[9px] h-[9px] rounded-full bg-[#0F766E] border-2 border-white dark:border-[#0A1C23]" />
                        )}
                        {n.kind !== "webhook" && (
                          <span className="absolute -left-[5px] top-[31px] w-[10px] h-[10px] rounded-full bg-white border-2 border-blue-500" />
                        )}
                        <span className="absolute -right-[5px] top-[19px] w-[10px] h-[10px] rounded-full bg-white border-2 border-emerald-600" />
                        {n.kind !== "webhook" && (
                          <span className="absolute -right-[5px] top-[45px] w-[10px] h-[10px] rounded-full bg-white border-2 border-red-500" />
                        )}
                        <NodeIcon kind={n.kind} />
                      </div>
                      <div className="mt-1.5 w-[96px] -ml-3 text-[10.5px] font-bold text-slate-800 dark:text-ink leading-tight break-words">
                        {n.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Barre flottante bas gauche style Fusion AI */}
          <div className="absolute bottom-2 left-2.5 z-10 pointer-events-none flex items-center gap-1.5 text-[9.5px] font-bold text-slate-500 dark:text-muted">
            <span className="px-2 py-0.5 rounded-md bg-white/85 dark:bg-[#0D2129]/85 border border-slate-200/80 dark:border-line">
              Glisser nœud = déplacer · Glisser fond = pan · Ctrl+Molette = zoom
            </span>
          </div>
        </div>

        {/* Inspecteur enrichi : Code coloré + Actions rapides (Jump WF, Webhook, Airtable, Test M07) */}
        {showInspector && selectedNode && (
          <div className={`${inspectorHeightClass} rounded-2xl border border-line bg-surface/92 p-3 flex flex-col`}>
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-line/70">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase text-brandtext">
                    {selectedNode.kind === "log" ? "Log" : NODE_META[selectedNode.kind].tag}
                  </span>
                  {liveStatuses[selectedNode.id] && liveStatuses[selectedNode.id] !== "idle" && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-mint text-brandtext uppercase">
                      {liveStatuses[selectedNode.id]}
                    </span>
                  )}
                </div>
                <div className="text-[13px] font-black text-ink truncate">{selectedNode.label}</div>
                <div className="text-[10px] text-muted truncate">
                  Pos ({Math.round(selectedNode.x)}, {Math.round(selectedNode.y)})
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(inspectContent, "code")}
                className="px-2.5 py-1 rounded-lg bg-mint border border-brand/35 text-[10px] font-extrabold text-brandtext hover:opacity-90 shrink-0"
              >
                {copiedKey === "code" ? "✓ Copié" : "Copier"}
              </button>
            </div>

            {/* Raccourcis contextuels selon le type de nœud */}
            <div className="flex flex-wrap gap-1.5 pt-2">
              {jumpMeta && onJumpToWorkflowNode && (
                <button
                  type="button"
                  onClick={() => onJumpToWorkflowNode(jumpMeta.targetWf, jumpMeta.targetNodeId)}
                  className="px-2.5 py-1 rounded-lg bg-brand text-white text-[10px] font-extrabold shadow-sm hover:opacity-95"
                >
                  {jumpMeta.label}
                </button>
              )}

              {webhookUrl && (
                <button
                  type="button"
                  onClick={() => {
                    void copyText(webhookUrl, "url");
                    pushToast("URL Webhook copiée.");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-mint border border-brand/35 text-[10px] font-extrabold text-brandtext hover:opacity-90"
                >
                  {copiedKey === "url" ? "✓ URL copiée" : "Copier URL Webhook"}
                </button>
              )}

              {selectedNode.kind === "webhook" && workflowId === "01" && onTriggerWf01 && (
                <button
                  type="button"
                  onClick={onTriggerWf01}
                  className="px-2.5 py-1 rounded-lg bg-brand text-white text-[10px] font-extrabold shadow-sm hover:opacity-95"
                >
                  ▶ Tester WF01
                </button>
              )}

              {selectedNode.id === "96e0abaa-6f4a-4aec-9afd-08a49274b9a4" && onSimulateCollisionM07 && (
                <button
                  type="button"
                  onClick={onSimulateCollisionM07}
                  className="px-2.5 py-1 rounded-lg bg-[#C74040] text-white text-[10px] font-extrabold shadow-sm hover:opacity-95"
                >
                  🚨 Simuler Collision M07
                </button>
              )}

              {airtableUrl && (
                <a
                  href={airtableUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-mint border border-brand/35 text-[10px] font-extrabold text-brandtext hover:opacity-90"
                >
                  Ouvrir table &quot;{airtableTable}&quot; Airtable ↗
                </a>
              )}
            </div>

            <pre className="mt-2 flex-1 overflow-auto rounded-xl bg-[#0B171D] text-[#D7F7EE] p-2.5 text-[10.5px] leading-relaxed font-mono whitespace-pre-wrap break-all">
              <HighlightedCode text={inspectContent} />
            </pre>
          </div>
        )}
      </div>
    </div>
  );

  if (!fullscreen) return content;

  return (
    <div
      role="dialog"
      aria-label={`Graphe plein écran ${graph.name}`}
      className="fixed inset-3 z-50 rounded-3xl border border-line bg-surface/95 backdrop-blur-xl p-4 shadow-2xl flex flex-col"
    >
      {content}
    </div>
  );
}
