import type { SurgiSnapshot } from "@/adapters/types";
import type { WorkflowId } from "@/store";

export type LiveNodeStatus = "idle" | "done" | "active" | "error";

const WEBHOOK_BASE = "https://stg-orch-api.abafusion.ai/webhook";

export const LIVE_WEBHOOK_URLS: Record<string, string> = {
  // WF01
  "3e5cd06d-6720-41bb-a3e7-536582ae890f": `${WEBHOOK_BASE}/webhook-214bbc64-fade-4e45-8c52-fa1bf3f0a31e/surgisuture-start`,
  "fa09279d-2770-458e-8fd6-ae08adc5e0eb": `${WEBHOOK_BASE}/webhook-214bbc64-fade-4e45-8c52-fa1bf3f0a31e/surgisuture-start`,
  // WF02
  "55ceddb8-14cc-4f16-a45c-956835af6e63": `${WEBHOOK_BASE}/webhook-8bdf73d0-4ece-4cb7-93aa-5983a33b0d9b/m03-cibles`,
  "59fd03b4-f41b-4d5b-8657-681c10269fe1": `${WEBHOOK_BASE}/webhook-0b99759b-33d8-40b1-be34-0a84a692a342/m04-decision`,
  // WF03
  "28a11304-96a1-4b27-a212-6e267851b524": `${WEBHOOK_BASE}/webhook-0c190064-8200-4ec5-bdb5-70c025e793f5/m05-execution`,
  // WF04
  "96e0abaa-6f4a-4aec-9afd-08a49274b9a4": `${WEBHOOK_BASE}/webhook-168fcf8b-99a1-4beb-aeff-4f0f124e0a37/m07-incidents`,
  "af9a56a4-6d45-4cad-9407-e0e8f6d7e1dc": `${WEBHOOK_BASE}/webhook-7b9da6c0-c8e4-4800-ab99-b0972323d44c/m08-bilan`,
};

export const AIRTABLE_BASE_URL = "https://airtable.com/appgJ0a8Ry22fWdhA";

export const AIRTABLE_TABLE_URLS: Record<string, string> = {
  runs: "https://airtable.com/appgJ0a8Ry22fWdhA/tbljdRilZrcsWwHRP",
  observations: "https://airtable.com/appgJ0a8Ry22fWdhA/tblRH0St8C9mULwVC",
  stitches: "https://airtable.com/appgJ0a8Ry22fWdhA/tblJ2UIsS0JMv1Djv",
  authorizations: "https://airtable.com/appgJ0a8Ry22fWdhA/tblpXYEVdHPDFSf5X",
  incidents: "https://airtable.com/appgJ0a8Ry22fWdhA/tblj7RoQJLlYeEWlP",
  reports: "https://airtable.com/appgJ0a8Ry22fWdhA/tblUWlqZFQx8Ccs3G",
};

export interface HajarWorkflowTile {
  kind: "param" | "kpi";
  label: string;
  value: string;
  unit?: string;
  pending: boolean;
}

export interface HajarWorkflowCardData {
  id: WorkflowId;
  title: string;
  modules: string;
  accent: "teal" | "blue";
  sourceText: string;
  tableLinks: { label: string; url: string }[];
  items: HajarWorkflowTile[];
}

export interface HajarMetricsConfig {
  sessionNbPoints: number;
  sessionMaxAgeS: number;
  sessionAuthDelayS: number;
  wfExecTimeoutMs: number;
  wfAgeMode: "service_2s" | "test_illimite";
}

/** Calcule les 4 cartes de paramètres & KPIs validées par Hajar (valeur fixe + métriques Live/Airtable). */
export function computeHajarWorkflowMetrics(
  snap: SurgiSnapshot,
  isLive: boolean,
  cfg: HajarMetricsConfig,
): HajarWorkflowCardData[] {
  const ex = snap.execution;
  const hasRealSession = isLive && Boolean(ex.run_id && ex.run_id !== "run-demo-01");
  const journalText = snap.journal.map((j) => j.message).join(" | ");
  const hasObservation = hasRealSession && (snap.observation?.valid !== undefined || journalText.includes("WF01"));

  const validObsPct = !hasObservation
    ? "À calculer"
    : snap.observation?.valid === true
      ? "100 %"
      : "0 %";
  const rejectedObsCount = !hasObservation
    ? "À calculer"
    : String(
        snap.incidents.filter((i) => i.type === "perception" || i.type === "cible").length +
          (snap.observation?.valid === false ? 1 : 0),
      );

  const decision = snap.auth?.decision ?? "en_attente";
  const authApproved = !hasRealSession
    ? "À calculer"
    : String(
        decision === "autorise" || ex.status === "termine"
          ? Math.max(1, ex.stitch_id || 1)
          : snap.journal.filter((j) => /autoris/i.test(j.message)).length,
      );
  const authRefused = !hasRealSession
    ? "À calculer"
    : String(
        snap.incidents.filter((i) => i.type === "refus_operateur").length +
          (decision === "refus" ? 1 : 0),
      );
  const authExpired = !hasRealSession
    ? "À calculer"
    : String(
        snap.incidents.filter((i) => i.type === "delai_depasse").length +
          (decision === "expire" ? 1 : 0),
      );

  const progress = snap.twin?.suture_progress ?? 0;
  const succeededPts = !hasRealSession
    ? "À calculer"
    : ex.status === "termine"
      ? String(Math.min(cfg.sessionNbPoints, Math.max(1, ex.stitch_id || 1)))
      : "0";
  const pendingPts = !hasRealSession
    ? "À calculer"
    : String(Math.max(0, cfg.sessionNbPoints - Number(succeededPts)));
  const blockedDuplicates = !hasRealSession
    ? "À calculer"
    : String(snap.journal.filter((j) => /doublon/i.test(j.message)).length);

  const critCount = snap.incidents.filter((i) => i.gravite === "critique").length;
  const warnCount = snap.incidents.filter((i) => i.gravite !== "critique").length;
  const incidentsBySeverity = !hasRealSession
    ? "À calculer"
    : snap.incidents.length === 0
      ? "0 crit. · 0 avert."
      : `${critCount} crit. · ${warnCount} avert.`;
  const stopSummary = !hasRealSession
    ? "À calculer"
    : `${snap.stop.requested_at ? 1 : 0} / ${snap.stop.confirmed ? 1 : 0}`;
  const reportsSaved = !hasRealSession
    ? "À calculer"
    : ex.status === "termine" && progress >= 9
      ? "1"
      : "0";

  return [
    {
      id: "01",
      title: "PRÉPARER",
      modules: "M01 + M02",
      accent: "teal",
      sourceText: "Source : observations enregistrées dans Airtable.",
      tableLinks: [{ label: "Table observations", url: AIRTABLE_TABLE_URLS.observations! }],
      items: [
        { kind: "param", label: "Points par session", value: String(cfg.sessionNbPoints), unit: "pts", pending: false },
        {
          kind: "param",
          label: "Âge image maximal",
          value: cfg.wfAgeMode === "test_illimite" ? "Illimité" : String(cfg.sessionMaxAgeS),
          unit: cfg.wfAgeMode === "test_illimite" ? undefined : "s",
          pending: false,
        },
        { kind: "kpi", label: "Observations valides (%)", value: validObsPct, pending: validObsPct === "À calculer" },
        { kind: "kpi", label: "Observations rejetées", value: rejectedObsCount, pending: rejectedObsCount === "À calculer" },
      ],
    },
    {
      id: "02",
      title: "AUTORISER",
      modules: "M03 + M04",
      accent: "blue",
      sourceText: "Source : table authorizations et journaux de refus.",
      tableLinks: [{ label: "Table authorizations", url: AIRTABLE_TABLE_URLS.authorizations! }],
      items: [
        { kind: "param", label: "Délai d'accord opérateur", value: String(cfg.sessionAuthDelayS), unit: "s", pending: false },
        { kind: "kpi", label: "Autorisations accordées", value: authApproved, pending: authApproved === "À calculer" },
        { kind: "kpi", label: "Refus journalisés", value: authRefused, pending: authRefused === "À calculer" },
        { kind: "kpi", label: "Demandes expirées", value: authExpired, pending: authExpired === "À calculer" },
      ],
    },
    {
      id: "03",
      title: "SUPERVISER",
      modules: "M05 + M06",
      accent: "teal",
      sourceText: "Source : table stitches et résultats d'exécution.",
      tableLinks: [{ label: "Table stitches", url: AIRTABLE_TABLE_URLS.stitches! }],
      items: [
        { kind: "param", label: "Timeout d'exécution", value: String(Math.round(cfg.wfExecTimeoutMs / 1000)), unit: "s", pending: false },
        { kind: "kpi", label: "Points exécutés avec succès", value: succeededPts, pending: succeededPts === "À calculer" },
        { kind: "kpi", label: "Points non terminés", value: pendingPts, pending: pendingPts === "À calculer" },
        { kind: "kpi", label: "Doublons bloqués", value: blockedDuplicates, pending: blockedDuplicates === "À calculer" },
      ],
    },
    {
      id: "04",
      title: "ÉVALUER",
      modules: "M07 + M08",
      accent: "blue",
      sourceText: "Source : tables incidents et reports.",
      tableLinks: [
        { label: "Incidents", url: AIRTABLE_TABLE_URLS.incidents! },
        { label: "Reports", url: AIRTABLE_TABLE_URLS.reports! },
      ],
      items: [
        { kind: "param", label: "Types d'incidents", value: "8", unit: "classes", pending: false },
        { kind: "kpi", label: "Incidents par gravité", value: incidentsBySeverity, pending: incidentsBySeverity === "À calculer" },
        { kind: "kpi", label: "Arrêts demandés / confirmés", value: stopSummary, pending: stopSummary === "À calculer" },
        { kind: "kpi", label: "Bilans enregistrés", value: reportsSaved, pending: reportsSaved === "À calculer" },
      ],
    },
  ];
}

export const CROSS_WORKFLOW_JUMPS: Record<
  string,
  { targetWf: WorkflowId; targetNodeId: string; label: string }
> = {
  // WF01 -> WF02
  "fzl14k0a2qdrjjq0j99ei0m6": {
    targetWf: "02",
    targetNodeId: "55ceddb8-14cc-4f16-a45c-956835af6e63",
    label: "Ouvrir WF02 · Recevoir le point →",
  },
  // WF02 M04a -> M04b
  "4fd44c68-2ff0-4f38-8075-7506a0d7fe13": {
    targetWf: "02",
    targetNodeId: "59fd03b4-f41b-4d5b-8657-681c10269fe1",
    label: "Aller à Début décision (M04b) →",
  },
  // WF02 -> WF03
  "71cb9a80-d95b-4e1c-b79f-0deda2dc9ca0": {
    targetWf: "03",
    targetNodeId: "28a11304-96a1-4b27-a212-6e267851b524",
    label: "Ouvrir WF03 · Début exécution →",
  },
  // WF02 -> WF04 M07
  "b0f20a01-c204-41b1-b05c-af4854bb81d5": {
    targetWf: "04",
    targetNodeId: "96e0abaa-6f4a-4aec-9afd-08a49274b9a4",
    label: "Ouvrir WF04 · Début M07 →",
  },
  // WF03 -> WF04 M07
  "0aa96924-116f-486c-8294-80f6c002c317": {
    targetWf: "04",
    targetNodeId: "96e0abaa-6f4a-4aec-9afd-08a49274b9a4",
    label: "Ouvrir WF04 · Début M07 →",
  },
  // WF03 -> WF02 Point suivant
  "5aaf184e-78e9-4611-90f3-00dd1002af1d": {
    targetWf: "02",
    targetNodeId: "55ceddb8-14cc-4f16-a45c-956835af6e63",
    label: "Boucler vers WF02 · Point suivant →",
  },
  // WF03 -> WF04 M08 Bilan
  "4d4d9a74-eded-4fd7-902f-9b28fdea058e": {
    targetWf: "04",
    targetNodeId: "af9a56a4-6d45-4cad-9407-e0e8f6d7e1dc",
    label: "Ouvrir WF04 · Début M08 Bilan →",
  },
};

function markAll(out: Record<string, LiveNodeStatus>, ids: string[], status: LiveNodeStatus): void {
  for (const id of ids) out[id] = status;
}

/** Déduit le statut live (idle / done / active / error) de chaque nœud AbaFusion depuis le snapshot FastAPI. */
export function computeLiveNodeStatuses(
  workflowId: WorkflowId,
  snap: SurgiSnapshot,
  isLive: boolean,
): Record<string, LiveNodeStatus> {
  const out: Record<string, LiveNodeStatus> = {};
  if (!isLive) return out;

  const ex = snap.execution;
  const decision = snap.auth?.decision ?? "en_attente";
  const stop = snap.stop;
  const executing = Boolean(snap.twin?.executing);
  const progress = snap.twin?.suture_progress ?? 0;
  const hasRealRun = Boolean(ex.run_id && ex.run_id !== "run-demo-01");
  const journalText = snap.journal.map((j) => j.message).join(" | ");
  const hasWf01 = hasRealRun || journalText.includes("WF01 Annonce");
  const hasWf02Prompt = journalText.includes("WF02 Demande") || ex.point_status === "cible_validee";
  const hasStopOrIncident = Boolean(stop.requested_at) || snap.incidents.length > 0;

  if (workflowId === "01") {
    if (hasWf01) {
      markAll(
        out,
        [
          "fa09279d-2770-458e-8fd6-ae08adc5e0eb",
          "d2e2b959-59c3-4d74-a087-0012f7011771",
          "4d42c42c-644f-43bd-b058-969828677b4b",
          "95778e54-f18b-41d9-961e-0c2289412c3e",
          "8e32234a-5c91-45c5-ba37-b4c718c01905",
          "78b618f6-5757-470a-a653-6374c5df1c69",
          "eb6bf3bc-634e-43ef-ae20-6bf64d4655e2",
          "7b612dfe-eb87-45ef-960e-43dd2a0f1ed0",
        ],
        "done",
      );
      if (snap.observation?.valid === false) {
        out["687beaf3-fb73-41a6-9a39-4ac6c36eeeb8"] = "error";
      } else {
        out["5ccc0d33-2d89-4c65-8afb-27bd48835bb7"] = "done";
        out["fzl14k0a2qdrjjq0j99ei0m6"] = hasWf02Prompt ? "done" : "active";
      }
    }
    return out;
  }

  if (workflowId === "02") {
    if (hasWf02Prompt || decision !== "en_attente" || ex.status === "termine") {
      markAll(
        out,
        [
          "55ceddb8-14cc-4f16-a45c-956835af6e63",
          "f12d4b0a-7e31-4c9a-9a11-000000000201",
          "7ea4adc9-d405-4bb8-b4f2-577e93ba1301",
          "807b0ab5-1b74-42c3-8e8e-e7f2c790ef29",
          "1eeadcce-e5ec-42be-bb08-de663369546c",
          "76370fb8-994b-4159-bd21-6ddc48c70220",
          "3b506f15-367c-4ecc-835d-6592a6394542",
          "4eaa1584-f82a-4d97-a06a-770e292c29c9",
        ],
        "done",
      );
      if (decision === "en_attente" && !executing && ex.status !== "termine") {
        out["4fd44c68-2ff0-4f38-8075-7506a0d7fe13"] = "active";
      } else {
        out["4fd44c68-2ff0-4f38-8075-7506a0d7fe13"] = "done";
      }
    }
    if (decision === "autorise" || executing || ex.status === "termine") {
      markAll(
        out,
        [
          "59fd03b4-f41b-4d5b-8657-681c10269fe1",
          "735742cb-4372-4b7b-84ab-9cd191c40aa9",
          "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
          "e3d2ea49-71ca-4707-9cfd-5c197a38bc73",
          "71cb9a80-d95b-4e1c-b79f-0deda2dc9ca0",
        ],
        "done",
      );
    } else if (decision === "refus" || decision === "expire") {
      markAll(
        out,
        [
          "59fd03b4-f41b-4d5b-8657-681c10269fe1",
          "735742cb-4372-4b7b-84ab-9cd191c40aa9",
          "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
        ],
        "done",
      );
      markAll(out, ["549fdbec-ccb0-40bd-8281-0944d75689b0", "b0f20a01-c204-41b1-b05c-af4854bb81d5"], "error");
    }
    return out;
  }

  if (workflowId === "03") {
    if (executing) {
      markAll(
        out,
        [
          "28a11304-96a1-4b27-a212-6e267851b524",
          "7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35f",
          "a46d944a-619d-4ce9-b4df-817357b9e11c",
          "9928ad95-3cf6-4f26-bf9d-986d895cbd73",
        ],
        "done",
      );
      out["7970fce6-bf78-4fb1-856e-1cd519be3466"] = "active";
    } else if (ex.status === "termine" || ex.point_status === "reobserve" || progress > 0) {
      markAll(
        out,
        [
          "28a11304-96a1-4b27-a212-6e267851b524",
          "7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35f",
          "a46d944a-619d-4ce9-b4df-817357b9e11c",
          "9928ad95-3cf6-4f26-bf9d-986d895cbd73",
          "7970fce6-bf78-4fb1-856e-1cd519be3466",
          "725c93a3-dcd6-4f38-a36f-edf91eaa2e5e",
          "fc4458f1-4798-4191-9c95-a79edbb604e7",
          "b999a920-8b94-4194-8772-0fbd441ea34b",
          "8179a1fc-5757-4b49-b917-9220c9e7b81c",
          "6f6ec621-ec72-4c95-a0ce-0fbbc881c992",
          "82ca15f3-a033-4402-b983-03232a4d2aa2",
          "67efea9e-5b85-4e0d-a903-fa7f9d19c9d7",
          "3f13cc52-e1e6-491f-8989-41a5dd31f0ee",
        ],
        "done",
      );
      if (progress >= 9) {
        out["4d4d9a74-eded-4fd7-902f-9b28fdea058e"] = "done";
      } else {
        out["5aaf184e-78e9-4611-90f3-00dd1002af1d"] = "done";
      }
    } else if (ex.status === "echec" || ex.status === "annule") {
      markAll(out, ["19d8cb37-9361-40cb-b71b-7537daac7822", "0aa96924-116f-486c-8294-80f6c002c317"], "error");
    }
    return out;
  }

  if (workflowId === "04") {
    if (hasStopOrIncident) {
      markAll(out, ["96e0abaa-6f4a-4aec-9afd-08a49274b9a4", "eaf98ab0-e9c2-4a88-a039-e84824f730b9", "a0ca6a96-690d-44fc-a724-669a694fbfe5"], "done");
      if (stop.requested_at) {
        out["5d44a375-9b72-4cd2-aa1c-0c488b03b662"] = stop.confirmed ? "done" : "active";
        out["28bba95a-2736-4b34-b29b-d0aaab10624b"] = stop.confirmed ? "done" : "error";
      } else {
        out["0667c020-eb54-4d8e-9b12-3af111bcc6f8"] = "done";
      }
      out["0a5c0dd0-8589-4ee4-91c4-d7c00833639e"] = "done";
      out["bd5b3db1-460c-430e-af2a-a9f032de41c1"] = "error";
    }
    if (progress >= 9 && ex.status === "termine") {
      markAll(
        out,
        [
          "af9a56a4-6d45-4cad-9407-e0e8f6d7e1dc",
          "562ce14b-882f-4302-a312-d338d000e82b",
          "efadb155-6e11-483a-bb72-c57ef3902bba",
          "4078b6cd-af86-4a69-a5b8-57c476a7cb91",
          "412e7b52-e099-4e41-ae20-dcc8702f4022",
        ],
        "done",
      );
    }
  }
  return out;
}
