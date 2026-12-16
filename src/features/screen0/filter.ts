export interface Filterable { confidence: number | null }
/**
 * Filtre par seuil de confiance. threshold === null (« À définir ») → aucun filtrage.
 * Une confiance absente ne peut pas être comparée : masquée dès qu'un seuil est défini.
 * La sensibilité n'est pas définie dans la fiche (en attente) : sans effet pour l'instant.
 */
export function filterDetections<T extends Filterable>(dets: T[], threshold: number | null, _sensitivity: number | null = null): T[] {
  if (threshold === null) return dets;
  return dets.filter((d) => d.confidence !== null && d.confidence >= threshold);
}
