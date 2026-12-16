import type { AuthDecisionDemo } from "@/store";

/** S5-06..S5-12 : libellé et statut strict d'autorisation limitée à un seul run_id et un seul stitch_id. */
export function describeAuthDecision(decision: AuthDecisionDemo, remainingS: number): {
  label: string;
  badge: string;
  canExecute: boolean;
} {
  if (decision === "autorise") {
    return { label: "autorise (démo)", badge: "Point autorisé (démo locale)", canExecute: true };
  }
  if (decision === "refus") {
    return { label: "refus (démo)", badge: "Refusé — M05 bloqué", canExecute: false };
  }
  if (decision === "expire" || remainingS <= 0) {
    return { label: "delai_depasse (démo)", badge: "Expiré — M07 incident simulé", canExecute: false };
  }
  return { label: "en_attente", badge: `En attente (${remainingS} s)`, canExecute: false };
}
