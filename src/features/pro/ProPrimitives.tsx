import { CameraIcon, CloseIcon, DecisionIcon, EyeIcon, FilePdfIcon, PulseIcon, SettingsIcon, ShieldIcon, WorkflowIcon } from "@/design/icons";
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
    icon: <SettingsIcon size={24} />,
  },
  {
    id: "workflows",
    label: "Workflows",
    tag: "57 nœuds",
    icon: <WorkflowIcon size={24} />,
  },
  {
    id: "vision",
    label: "Vision IA",
    tag: "Points & coordonnées",
    icon: <EyeIcon size={24} />,
  },
  {
    id: "telemetrie",
    label: "Télémétrie",
    tag: "J1..J3, J6",
    icon: <PulseIcon size={24} />,
  },
];

export const RIGHT_RAIL_ITEMS: RailItemDef[] = [
  {
    id: "vues",
    label: "Vues 3D",
    tag: "Caméras",
    icon: <CameraIcon size={24} />,
  },
  {
    id: "decision",
    label: "Décision",
    tag: "Choix des points",
    icon: <DecisionIcon size={24} />,
  },
  {
    id: "securite",
    label: "Sécurité",
    tag: "ROS 2",
    icon: <ShieldIcon size={24} />,
  },
  {
    id: "bilans",
    label: "Bilans PDF",
    tag: "M08",
    icon: <FilePdfIcon size={24} />,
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
      className={`hud-glass pointer-events-auto absolute top-1/2 -translate-y-1/2 z-30 rounded-[24px] p-5 bg-glass border border-[color:var(--c-glass-border)] backdrop-blur-[7px] shadow-2xl max-h-[calc(100vh-170px)] overflow-y-auto ${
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
            className="hud-orb"
          >
            <CloseIcon />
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
