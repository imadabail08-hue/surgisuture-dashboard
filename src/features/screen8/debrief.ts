export interface DebriefStepItem {
  step: number;
  title: string;
  headline: string;
  body: string;
  note: string;
}

/** S8-12 / S8-13 : parcours de débrief pédagogique en 5 étapes (Maquette1). */
export const DEBRIEF_STEPS: DebriefStepItem[] = [
  {
    step: 1,
    title: "Lire une observation",
    headline: "Contrôler l'image RGB, son âge et la calibration",
    body: "Une observation n'est recevable que si l'horodatage, la référence image, la calibration et les deux bords sont présents et frais (âge ≤ 2 s en service).",
    note: "Une observation invalide ne mène à aucun passage (règle M01/M02).",
  },
  {
    step: 2,
    title: "Comprendre les deux bords",
    headline: "Que représentent les deux bords ?",
    body: "Le bord interne et le bord externe sont des classes de segmentation (U-Net++). Les paires entrée / sortie E/X sont calculées ensuite à partir de ces bords.",
    note: "Une paire candidate doit encore être validée dans le bon repère avant toute demande d'autorisation.",
  },
  {
    step: 3,
    title: "Vérifier les repères",
    headline: "Repère optique (px) vs repère support (m)",
    body: "Les paires E/X extraites de l'image sont en pixels ; l'exécution robotique exige des cibles converties dans le repère du support en mètres, avec visibilité, accessibilité, espacement et marge au bord.",
    note: "Les deux repères restent affichés séparément (S2-04).",
  },
  {
    step: 4,
    title: "Expliquer la décision",
    headline: "Un accord strictement limité à un seul point",
    body: "L'autorisation opérateur (M04) vaut uniquement pour un run_id et un stitch_id précis, avec échéance (120 s provisoire). Un refus ou un dépassement bloque M05 et trace l'incident.",
    note: "Au moindre doute, la décision retourne refus (règle S5-11).",
  },
  {
    step: 5,
    title: "Lire les incidents et le bilan",
    headline: "Traçabilité complète et indicateurs calculés par code",
    body: "Les indicateurs (points terminés, rejets, erreur médiane, durée) sont calculés de façon déterministe par code à partir des tables Airtable, jamais inventés par un modèle de langage.",
    note: "L'ouverture avant/après reste un indicateur géométrique sans valeur clinique (S8-06).",
  },
];

export interface DemoPointSummaryRow {
  point: number;
  state: string;
  auth: string;
  measures: string;
}

export const DEMO_BILAN_ROWS: DemoPointSummaryRow[] = [
  { point: 1, state: "Terminé · démo", auth: "Accord journalisé · démo", measures: "Non reçues" },
  { point: 2, state: "Refusé · démo", auth: "Délai dépassé", measures: "Non applicable" },
  { point: 3, state: "Non exécuté", auth: "Aucune", measures: "Non applicable" },
];
