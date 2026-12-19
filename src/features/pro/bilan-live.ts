/** Calculs purs du tiroir « Analyse M08 & Courbes en direct » (Démo & LIVE, règle G07 : jamais de valeur inventée en LIVE). */

export const CURVE_X0 = 20;
export const CURVE_X1 = 680;

const fr = (n: number, d = 2) => n.toFixed(d).replace(".", ",");
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export interface BilanInputs {
  live: boolean;
  sutureProgress: number; // jumeau local 0..9 (Démo)
  liveProgress: number | null; // snap.twin?.suture_progress (LIVE)
  sessionNbPoints: number;
  nbPoints: number; // snap.execution.nb_points
  pointCourant: number;
  execStatus: "termine" | "echec" | "annule" | null;
  executing: boolean;
  erreurCibleMm: number | null;
  erreurPassageMm: number | null;
  incidentsCount: number;
  stopActive: boolean;
  demoIncident: boolean;
  demoStop: boolean;
}

export interface BilanKpis {
  done: number;
  total: number;
  pct: number;
  pointsText: string;
  errorMm: number | null;
  errorText: string;
  tensionN: number | null;
  tensionText: string;
  incidentCount: number;
  alert: boolean;
  statusText: string;
  statusTone: "live" | "warn" | "danger";
}

/** Tension fil simulée (Démo) : 0 N au repos, pic ~2,6 N à mi-parcours de chaque point. */
export function demoTension(p: number): number {
  if (p <= 0.001) return 0;
  return 2.1 + 0.5 * Math.sin(Math.PI * (p - Math.floor(p)));
}

/** Erreur IK simulée (Démo) : 0,00 mm au repos, 0,08..0,24 mm en mouvement. */
export function demoError(p: number): number {
  if (p <= 0.001) return 0;
  return 0.08 + 0.16 * Math.abs(Math.sin(p * 2.1));
}

export function computeBilanKpis(i: BilanInputs): BilanKpis {
  let done: number;
  let total: number;
  let pct: number;
  let pointsText: string;
  let errorMm: number | null;
  let tensionN: number | null;
  let incidentCount: number;
  let alert: boolean;
  let finished: boolean;
  let running: boolean;

  if (i.live) {
    // G07 : sans nombre de points reçu (ni passerelle ni paramètres de session), on n'invente pas « 3 ».
    total = i.nbPoints > 0 ? i.nbPoints : Math.max(0, i.sessionNbPoints);
    const prog = i.liveProgress ?? 0;
    if (total <= 0) {
      total = 0;
      done = 0;
      pct = 0;
      pointsText = "À recevoir";
      finished = false;
    } else {
      const byProg = Math.floor((prog / 9) * total + 1e-9);
      const byPoint = i.execStatus === "termine" ? i.pointCourant : Math.max(0, i.pointCourant - 1);
      done = prog >= 8.95 ? total : clamp(Math.max(byProg, byPoint), 0, total);
      pct = Math.round((done / total) * 100);
      pointsText = `${done} / ${total} (${pct} %)`;
      finished = done >= total && (i.execStatus === "termine" || prog >= 8.95);
    }
    errorMm = i.erreurCibleMm ?? i.erreurPassageMm ?? null;
    tensionN = null;
    incidentCount = i.incidentsCount;
    alert = incidentCount > 0 || i.stopActive;
    running = i.executing || (prog > 0 && !finished);
  } else {
    total = 9;
    const p = clamp(i.sutureProgress, 0, 9);
    done = Math.floor(p + 1e-9);
    pct = Math.round((p / 9) * 100);
    pointsText = `${done} / ${total} (${pct} %)`;
    errorMm = demoError(p);
    tensionN = demoTension(p);
    incidentCount = (i.demoIncident ? 1 : 0) + (i.demoStop ? 1 : 0);
    alert = incidentCount > 0;
    finished = p >= 8.95;
    running = p > 0 && !finished;
  }

  const statusText = alert
    ? "Incident M07"
    : finished
      ? "Run validé · M08"
      : running
        ? `Suture en cours · ${pct} %`
        : "En attente";
  const statusTone: BilanKpis["statusTone"] = alert ? "danger" : finished ? "live" : running ? "live" : "warn";

  return {
    done,
    total,
    pct,
    pointsText,
    errorMm,
    errorText: errorMm === null ? "À recevoir" : `${fr(errorMm)} mm`,
    tensionN,
    tensionText: tensionN === null ? "À recevoir" : `${fr(tensionN)} N`,
    incidentCount,
    alert,
    statusText,
    statusTone,
  };
}

export const tensionY = (t: number) => 100 - (Math.min(3, t) / 3) * 70;
export const errorY = (e: number) => 108 - (Math.min(0.5, e) / 0.5) * 30;

/** Courbe Démo tracée de gauche à droite jusqu'à `progress` (0..9). */
export function demoCurvePath(progress: number, fn: (p: number) => number, yOf: (v: number) => number): string {
  const end = clamp(progress, 0, 9);
  const xOf = (p: number) => CURVE_X0 + (p / 9) * (CURVE_X1 - CURVE_X0);
  const ps: number[] = [];
  for (let p = 0; p < end; p += 0.1) ps.push(p);
  ps.push(end);
  return ps.map((p, k) => `${k ? "L" : "M"}${xOf(p).toFixed(1)} ${yOf(fn(p)).toFixed(1)}`).join(" ");
}

/** Courbe LIVE à partir d'un historique glissant de valeurs normalisées 0..1. */
export function seriesPath(values: readonly number[], yOf: (v: number) => number): string {
  if (values.length < 2) return "";
  const last = values.length - 1;
  return values
    .map((v, k) => `${k ? "L" : "M"}${(CURVE_X0 + (k / last) * (CURVE_X1 - CURVE_X0)).toFixed(1)} ${yOf(clamp(v, 0, 1)).toFixed(1)}`)
    .join(" ");
}

export interface LiveSample {
  a: number; // activité articulaire 0..1
  b: number; // erreur cible (÷ 2 mm) ou Δ articulaire (÷ 5°), 0..1
}
