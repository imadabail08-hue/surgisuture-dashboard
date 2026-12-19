export type CourseMomentKind =
  | "vision_detect" | "midline_plan" | "robot_move" | "suture_point"
  | "error_point" | "error_safety" | "complete";

export type CourseZoomPreset = "wall" | "v12" | "zone" | "v19" | "overview";

export interface CourseComment {
  id: string;
  kind: CourseMomentKind;
  severity: "info" | "warn" | "error";
  title: string;
  body: string;
  fix?: string;
  zoomPreset: CourseZoomPreset;
  focusPointIndex?: number;
  /** Canal d’origine : "demo" ou "live" (absent = accepté par les deux canaux). */
  source?: "demo" | "live";
}

const mm = (value: number) => value.toLocaleString("fr-FR");

interface GeometryInput {
  stepMm: number;
  marginMm: number;
}

export function buildVisionCourseComment(input: GeometryInput & { pairsCount: number; modelName: string }): CourseComment {
  return {
    id: "vision_detect", kind: "vision_detect", severity: "info", zoomPreset: "wall",
    title: "Détection sur l’écran IA",
    body: `Sur l’image, ${input.modelName} repère ${input.pairsCount} paires entrée → sortie (E → X). Le pas prévu est de ${mm(input.stepMm)} mm entre points, avec une marge de ${mm(input.marginMm)} mm au bord de la plaie.`,
  };
}

export function buildMidlineCourseComment({ pairsCount, marginMm }: { pairsCount: number; marginMm: number }): CourseComment {
  return {
    id: "midline_plan", kind: "midline_plan", severity: "info", zoomPreset: "v12",
    title: "Axe médian de la plaie",
    body: `L’axe relie les milieux des ${pairsCount} paires, à égale distance des deux berges. La marge prévue pour les passages d’aiguille est de ${mm(marginMm)} mm.`,
  };
}

export function buildRobotMoveCourseComment({ progress, jointsDeg }: { progress: number; jointsDeg: readonly number[] }): CourseComment {
  const approach = progress < 1.1;
  return {
    id: approach ? "robot_approach" : "robot_move", kind: "robot_move", severity: "info",
    zoomPreset: approach ? "v19" : "zone", title: "Mouvement du bras",
    body: approach
      ? `Le bras à quatre articulations approche l’aiguille sur son berceau pour la saisir (J1 à ${mm(jointsDeg[0] ?? 0)}°).`
      : "Les quatre articulations guident l’aiguille sur une trajectoire courbe le long du milieu de la plaie.",
  };
}

export function buildSuturePointCourseComment({ pointNumber, totalPoints, stepMm, marginMm }: GeometryInput & { pointNumber: number; totalPoints: number }): CourseComment {
  return {
    id: `suture_point_${pointNumber}`, kind: "suture_point", severity: "info", zoomPreset: "zone",
    focusPointIndex: pointNumber - 1, title: `Point P${pointNumber}/${totalPoints}`,
    body: `L’aiguille passe de l’entrée E à la sortie X, à ${mm(marginMm)} mm des berges. Le pas prévu entre deux points est de ${mm(stepMm)} mm.`,
  };
}

interface CourseErrorInput {
  demoStopRequested: boolean;
  demoIncidentType: string | null;
  liveStopActive?: boolean;
  liveIncidentTitle?: string | null;
  authDecision: string;
  sessionMarginMm: number;
  sessionStepMm: number;
  threshold: number | null;
  filteredCount: number;
  focusPointIndex?: number;
}

export function evaluateCourseErrors(input: CourseErrorInput): CourseComment | null {
  const focusPointIndex = input.focusPointIndex;
  if (input.demoStopRequested || input.demoIncidentType || input.liveStopActive || input.liveIncidentTitle) {
    const incidentLabel = input.liveIncidentTitle || input.demoIncidentType;
    return {
      id: "safety_stop", kind: "error_safety", severity: "error", zoomPreset: "zone",
      title: input.liveStopActive || input.liveIncidentTitle ? "Arrêt sécurité ROS 2" : "Arrêt de la simulation",
      body: incidentLabel ? `L’incident « ${incidentLabel} » interrompt le geste.` : "Un arrêt a été demandé.",
      fix: "Vérifiez la cause de l’arrêt et sécurisez la zone avant de réarmer la simulation et de reprendre.",
    };
  }
  if (input.authDecision === "refused" || input.authDecision === "refus") return {
    id: "safety_refused", kind: "error_safety", severity: "warn", zoomPreset: "zone",
    title: "Point refusé", body: "L’opérateur a refusé le point à l’étape M04.",
    fix: "Vérifiez le point, ajustez sa position puis demandez une nouvelle validation.",
  };
  if (input.sessionMarginMm < 1) return {
    id: "point_margin", kind: "error_point", severity: "error", zoomPreset: "v12", focusPointIndex,
    title: "Marge trop faible", body: "Sous 1,0 mm, l’aiguille risque de déchirer la berge simulée.",
    fix: "Réglez la marge à au moins 1,0 mm, par exemple 3,5 mm.",
  };
  if (input.sessionStepMm < 1.2 || input.sessionStepMm > 6) return {
    id: "point_step", kind: "error_point", severity: "warn", zoomPreset: "v12", focusPointIndex,
    title: "Espacement inadapté", body: `Le pas de ${mm(input.sessionStepMm)} mm sort de la plage prévue entre deux points.`,
    fix: "Ramenez le pas entre 1,2 et 6,0 mm.",
  };
  if (input.threshold !== null && input.filteredCount === 0) return {
    id: "point_confidence", kind: "error_point", severity: "warn", zoomPreset: "wall",
    title: "Aucun point retenu", body: "Aucun point détecté ne dépasse le seuil de confiance.",
    fix: "Abaissez le seuil ou stabilisez la caméra USB.",
  };
  return null;
}

export function buildLiveConnectedCourseComment(): CourseComment {
  return {
    id: "live_connected", kind: "vision_detect", severity: "info", zoomPreset: "overview", source: "live",
    title: "Passerelle Live connectée",
    body: "Le jumeau numérique est synchronisé avec ROS 2. Lancez la simulation WF01 ou observez le flux Vision IA pour démarrer.",
  };
}

export function buildAuthApprovedCourseComment({ pointNumber, totalPoints }: { pointNumber: number; totalPoints: number }): CourseComment {
  return {
    id: `auth_approved_${pointNumber}`, kind: "robot_move", severity: "info", zoomPreset: "zone", source: "live",
    title: `Point P${pointNumber}/${totalPoints} autorisé`,
    body: `L’opérateur valide le point P${pointNumber}/${totalPoints} (étape M04). Le bras 4-DOF engage sa trajectoire sous supervision.`,
  };
}

export function buildLiveWf01CourseComment({ totalPoints }: { totalPoints: number }): CourseComment {
  return {
    id: "live_wf01", kind: "vision_detect", severity: "info", zoomPreset: "wall", source: "live",
    title: "Workflow WF01 lancé",
    body: `Analyse Vision IA déclenchée côté passerelle. Le bras attend votre validation opérateur M04 (point 1/${totalPoints}).`,
  };
}

export function buildLiveRobotMoveCourseComment({ jointsDeg }: { jointsDeg: readonly number[] }): CourseComment {
  return {
    id: "live_robot_move", kind: "robot_move", severity: "info", zoomPreset: "zone", source: "live",
    title: "Bras robotisé 4-DOF en mouvement (ROS 2)",
    body: `Télémétrie live reçue : J1 ${Math.round(jointsDeg[0] ?? 0)}°, J2 ${Math.round(jointsDeg[1] ?? 0)}°, J3 ${Math.round(jointsDeg[2] ?? 0)}°, J6 ${Math.round(jointsDeg[3] ?? 0)}°.`,
  };
}

export function buildLivePointCourseComment({ pointNumber, totalPoints, stepMm, marginMm }: GeometryInput & { pointNumber: number; totalPoints: number }): CourseComment {
  return {
    id: `live_point_${pointNumber}`, kind: "suture_point", severity: "info", zoomPreset: "zone",
    focusPointIndex: Math.max(0, pointNumber - 1), source: "live",
    title: `Exécution live · Point P${pointNumber}/${totalPoints}`,
    body: `Le bras 4-DOF exécute le point P${pointNumber}/${totalPoints} sous supervision ROS 2 (pas ${mm(stepMm)} mm, marge ${mm(marginMm)} mm).`,
  };
}

export function buildLiveCompleteCourseComment({ pointsDone, totalPoints }: { pointsDone: number; totalPoints: number }): CourseComment {
  return {
    id: "live_complete", kind: "complete", severity: "info", zoomPreset: "overview", source: "live",
    title: "Séquence live terminée",
    body: `${pointsDone}/${totalPoints} points exécutés via la passerelle ROS 2. Vous pouvez exporter le bilan PDF (M08).`,
  };
}

export function buildCompleteCourseComment({ pointsDone }: { pointsDone: number }): CourseComment {
  return {
    id: "complete", kind: "complete", severity: "info", zoomPreset: "overview",
    title: "Fin de la séquence", body: `La simulation se termine avec ${pointsDone}/9 points fermés.`,
  };
}
