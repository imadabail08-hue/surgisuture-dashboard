import type { ReactNode } from "react";
import type { ProDrawerId } from "@/store";

export type RailId = Exclude<ProDrawerId, null | "wallcam">;

export interface RailItemDef {
  id: RailId;
  label: string;
  tag: string;
  icon: ReactNode;
}

export const LEFT_RAIL_ITEMS: RailItemDef[] = [
  {
    id: "params",
    label: "Paramètres",
    tag: "A-03 · 3 pts",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.86 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
  {
    id: "workflows",
    label: "Workflows",
    tag: "57 nœuds",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="6" height="6" rx="1.5" />
        <rect x="15" y="3" width="6" height="6" rx="1.5" />
        <rect x="9" y="15" width="6" height="6" rx="1.5" />
        <path d="M6 9v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9" />
        <path d="M12 13v2" />
      </svg>
    ),
  },
  {
    id: "vision",
    label: "Vision IA",
    tag: "Points & coordonnées",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    id: "telemetrie",
    label: "Télémétrie",
    tag: "J1..J6",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
];

export const RIGHT_RAIL_ITEMS: RailItemDef[] = [
  {
    id: "vues",
    label: "Vues 3D",
    tag: "Caméras",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 7l-7 5 7 5V7z" />
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
    ),
  },
  {
    id: "decision",
    label: "Décision",
    tag: "Choix des points",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    id: "securite",
    label: "Sécurité",
    tag: "ROS 2",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    id: "bilans",
    label: "Bilans PDF",
    tag: "M08",
    icon: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current fill-none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
  },
];

export function RadialRing({
  ratio,
  valueText,
  color = "#0D9B97",
  size = 74,
}: {
  ratio: number;
  valueText: string;
  color?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const r = 30;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamped);
  return (
    <div className="relative grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 74 74">
        <circle cx="37" cy="37" r={r} stroke="rgba(16,42,52,0.12)" strokeWidth="7" fill="none" />
        <circle
          cx="37"
          cy="37"
          r={r}
          stroke={color}
          strokeWidth="7"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
          transform="rotate(-90 37 37)"
          style={{ transition: "stroke-dashoffset 320ms ease" }}
        />
      </svg>
      <span className="absolute text-sm font-extrabold text-brandtext">{valueText}</span>
    </div>
  );
}

export function DrawerShell({
  side,
  wide,
  title,
  subtitle,
  badge,
  statusText,
  statusTone = "live",
  onClose,
  children,
}: {
  side: "left" | "right";
  wide?: boolean;
  title: string;
  subtitle: string;
  badge: ReactNode;
  statusText?: string;
  statusTone?: "live" | "warn" | "danger";
  onClose: () => void;
  children: ReactNode;
}) {
  const statusStyles =
    statusTone === "danger"
      ? "bg-[#FCE8E6] text-[#9E211B]"
      : statusTone === "warn"
        ? "bg-warnbg text-warntext"
        : "bg-[#D7F5EE] text-[#097A5C] dark:bg-[#123A36] dark:text-[#6EE7B7]";
  const dotColor =
    statusTone === "danger" ? "bg-[#C74040]" : statusTone === "warn" ? "bg-[#E79C26]" : "bg-[#14C38E]";

  return (
    <section
      aria-label={title}
      className={`pointer-events-auto absolute top-1/2 -translate-y-1/2 z-30 rounded-[24px] p-5 bg-glass border border-[color:var(--c-glass-border)] backdrop-blur-[7px] shadow-2xl max-h-[calc(100vh-170px)] overflow-y-auto ${
        side === "left" ? "left-[104px]" : "right-[104px]"
      } ${wide ? "w-[min(860px,calc(100vw-220px))]" : "w-[min(740px,calc(100vw-220px))]"}`}
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[13px] bg-gradient-to-br from-[#0D9B97] to-[#0A7370] text-white grid place-items-center shadow-md shrink-0">
            {badge}
          </div>
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold text-ink leading-tight truncate">{title}</h2>
            <p className="text-[11.5px] font-semibold text-muted truncate">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {statusText && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap ${statusStyles}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
              {statusText}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Fermer ${title}`}
            className="w-8 h-8 rounded-[11px] border border-line bg-surface/90 text-ink font-extrabold hover:bg-mint transition-colors"
          >
            ×
          </button>
        </div>
      </div>
      {children}
    </section>
  );
}

export function SectionTitle({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-muted mt-3.5 mb-2">
      <span>{label}</span>
      <span className="flex-1 h-px bg-line/70" />
    </div>
  );
}
