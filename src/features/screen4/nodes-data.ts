import type { WorkflowId } from "@/store";

export interface WorkflowNode {
  id: number;
  type: string;
  label: string;
  role: string;
  settings: string;
}

export interface WorkflowMeta {
  id: WorkflowId;
  title: string;
  modules: string;
  status: string;
  trigger: string;
  tables: string;
}

// S4-01..S4-07 : catalogue F-Automation + vidéos live Fusion AI (Hajar Erraji)
export const WORKFLOW_METAS: WorkflowMeta[] = [
  { id: "01", title: "01 · Préparer", modules: "M01 + M02", status: "En test", trigger: "POST /surgisuture-start", tables: "runs, observations, incidents" },
  { id: "02", title: "02 · Autoriser", modules: "M03 + M04", status: "En test", trigger: "Début M03 & POST /m04-decision", tables: "stitches, authorizations, incidents" },
  { id: "03", title: "03 · Superviser", modules: "M05 + M06", status: "En test", trigger: "POST /m05-execution", tables: "stitches, incidents" },
  { id: "04", title: "04 · Évaluer", modules: "M07 + M08", status: "En test", trigger: "POST /m07-incidents & /m08-bilan", tables: "incidents, reports" },
];

export const AIRTABLE_TABLES = [
  { table: "SURGISUTURE AI (runs)", workflows: "WF01" },
  { table: "observations", workflows: "WF01" },
  { table: "stitches", workflows: "WF02, WF03" },
  { table: "authorizations", workflows: "WF02" },
  { table: "incidents", workflows: "WF01..04" },
  { table: "reports", workflows: "WF04" },
] as const;

export const WORKFLOW_LINKS = [
  "01 → 02 (contrôle valide → cibles)",
  "02 → 03 (Lancer exécution /m05-execution)",
  "03 ⇄ 02 (Point suivant → Début M03)",
  "02/03 → 04 (M07 /m07-incidents)",
  "03 → 04 (fin 3e pt → M08 /m08-bilan)",
] as const;

export const WORKFLOW_NODES: Record<WorkflowId, WorkflowNode[]> = {
  "01": [
    {
      "id": 1,
      "type": "Webhook",
      "label": "Webhook Trigger",
      "role": "Recevoir la demande d’ouverture.",
      "settings": "POST /surgisuture-start ; operateur."
    },
    {
      "id": 2,
      "type": "Code",
      "label": "Créer run_id et 3 points",
      "role": "Créer la session, sa date, ses paramètres et les trois stitch_id à faire.",
      "settings": "Format run-AAAAMMJJHHMMSS-xxxx ; une sortie."
    },
    {
      "id": 3,
      "type": "Set Field",
      "label": "Fixer statut",
      "role": "Fixer le statut de la session.",
      "settings": "Path statut ; Value en_cours ; Mode set."
    },
    {
      "id": 4,
      "type": "Airtable",
      "label": "Écrire dans runs",
      "role": "Enregistrer la session.",
      "settings": "Append runs : run_id, statut, date_debut, operateur, stitches, parametres JSON en texte."
    },
    {
      "id": 5,
      "type": "HTTP",
      "label": "Annonce",
      "role": "Annoncer la session à la passerelle.",
      "settings": "POST : run_id, date_debut, parametres ; adresse de test à remplacer."
    },
    {
      "id": 6,
      "type": "HTTP",
      "label": "Lire observation",
      "role": "Obtenir image/référence, bords et horodatage.",
      "settings": "GET ; stitch_id=1 ; métadonnées."
    },
    {
      "id": 7,
      "type": "Code",
      "label": "Contrôler qualité",
      "role": "Vérifier image, flux, horodatage, deux bords et calibration.",
      "settings": "AGE_MAX_S=2 en service ; valeur commune à valider."
    },
    {
      "id": 8,
      "type": "IF",
      "label": "Observation valide ?",
      "role": "Séparer observation valide et rejet perception.",
      "settings": "input.valide === true."
    },
    {
      "id": 9,
      "type": "Airtable",
      "label": "Enregistrer observation",
      "role": "Branche valide : écrire la preuve d’observation.",
      "settings": "Append observations : obs_key, run_id, stitch_id, valide, age_image_s, image_ref, calibration_id, source, timestamp_image."
    },
    {
      "id": 10,
      "type": "Airtable",
      "label": "Signaler incident",
      "role": "Branche invalide : consigner l’avertissement.",
      "settings": "Append incidents : type perception, gravite avertissement, motif, action_conseillee, horodatage."
    }
  ],
  "02": [
    {
      "id": 1,
      "type": "Webhook",
      "label": "Recevoir le point",
      "role": "Recevoir la cible de session à traiter (Début M03).",
      "settings": "POST : run_id, stitch_id ; chemin à confirmer."
    },
    {
      "id": 2,
      "type": "HTTP",
      "label": "Lire cibles",
      "role": "Obtenir une paire et ses états de contrôle.",
      "settings": "GET ; mètres, repère support ; visible, calibrated, accessible, spacing_error_mm, margin_to_edge_mm, in_sutured_zone."
    },
    {
      "id": 3,
      "type": "Code",
      "label": "Contrôler cible",
      "role": "Vérifier présence, visibilité, calibration, accessibilité, espacement, marge et zone.",
      "settings": "Motifs : paire_absente, cible_non_visible, non_calibree, inaccessible, espacement_invalide, marge_insuffisante, zone_deja_suturee."
    },
    {
      "id": 4,
      "type": "IF",
      "label": "Cible valide ?",
      "role": "Séparer cible exploitable et cible rejetée.",
      "settings": "input.valide === true."
    },
    {
      "id": 5,
      "type": "Airtable",
      "label": "Enregistrer cibles",
      "role": "Branche valide : consigner les cibles.",
      "settings": "Table stitches : stitch_key, run_id, stitch_id, statut cible_validee, cibles."
    },
    {
      "id": 6,
      "type": "Airtable",
      "label": "Signaler incident",
      "role": "Branche invalide : aucune demande à l’opérateur.",
      "settings": "Table incidents : type cible, gravite avertissement, motif."
    },
    {
      "id": 7,
      "type": "Code",
      "label": "Préparer demande",
      "role": "Créer une demande liée à ce point.",
      "settings": "auth_key, decision en_attente, horodatage, expire_a ; délai 120 s provisoire."
    },
    {
      "id": 8,
      "type": "Airtable",
      "label": "Enregistrer demande",
      "role": "Journaliser la demande avant présentation.",
      "settings": "authorizations ; motif=expire_a dans le catalogue ; normalisation à convenir."
    },
    {
      "id": 9,
      "type": "HTTP",
      "label": "Présenter à l’opérateur",
      "role": "Présenter la cible et l’échéance.",
      "settings": "POST : run_id, stitch_id, cibles, expire_a, repondre_a."
    },
    {
      "id": 10,
      "type": "Webhook",
      "label": "Début décision",
      "role": "Recevoir la réponse de l’opérateur.",
      "settings": "POST /m04-decision : run_id, stitch_id, decision, operateur, expire_a."
    },
    {
      "id": 11,
      "type": "Code",
      "label": "Contrôler décision",
      "role": "Refuser au moindre doute.",
      "settings": "Identifiants, opérateur, décision et expiration obligatoires ; pas de délai dépassé."
    },
    {
      "id": 12,
      "type": "IF",
      "label": "Autorisé ?",
      "role": "Séparer accord valable et refus.",
      "settings": "input.autorise === true."
    },
    {
      "id": 13,
      "type": "Airtable",
      "label": "Journaliser autorisation",
      "role": "Enregistrer l’accord avant l’exécution.",
      "settings": "authorizations : auth_key, run_id, stitch_id, decision autorise, operateur, horodatage."
    },
    {
      "id": 14,
      "type": "HTTP",
      "label": "Lancer exécution",
      "role": "Appeler l’exécution M05 après le nœud 13.",
      "settings": "POST /m05-execution : run_id, stitch_id ; liaison à brancher."
    },
    {
      "id": 15,
      "type": "Airtable",
      "label": "Journaliser refus",
      "role": "Conserver la décision finale et son motif.",
      "settings": "authorizations : decision_finale, motif."
    },
    {
      "id": 16,
      "type": "HTTP",
      "label": "Signaler l'incident",
      "role": "Router refus, délai ou décision invalide vers WF04 (M07).",
      "settings": "POST /m07-incidents : run_id, stitch_id, type_incident (refus_operateur, delai_depasse, decision_invalide), motif."
    }
  ],
  "03": [
    {
      "id": 1,
      "type": "Webhook",
      "label": "Début exécution",
      "role": "Recevoir le point autorisé.",
      "settings": "POST /m05-execution : run_id, stitch_id."
    },
    {
      "id": 2,
      "type": "Airtable",
      "label": "Chercher point terminé",
      "role": "Détecter un résultat déjà enregistré.",
      "settings": "List stitches ; filtre run_id + stitch_id + statut termine."
    },
    {
      "id": 3,
      "type": "Code",
      "label": "Contrôler doublon",
      "role": "Produire le garde anti-rejeu.",
      "settings": "deja_termine=true si une ligne termine existe."
    },
    {
      "id": 4,
      "type": "IF",
      "label": "Déjà terminé ?",
      "role": "Ne pas rejouer un point terminé.",
      "settings": "input.deja_termine === true ; branche true sans suite."
    },
    {
      "id": 5,
      "type": "HTTP",
      "label": "Exécuter point",
      "role": "Demander l’exécution à la passerelle.",
      "settings": "POST /suture/execute_stitch ; timeout 60000 ms ; aucune relance automatique."
    },
    {
      "id": 6,
      "type": "Code",
      "label": "Évaluer résultat",
      "role": "Lire terminé, échec ou annulé et classer les incidents.",
      "settings": "collision et arret_non_confirme : gravité critique ; statut inconnu également traité."
    },
    {
      "id": 7,
      "type": "IF",
      "label": "Point terminé ?",
      "role": "Séparer succès technique et incident.",
      "settings": "input.termine === true."
    },
    {
      "id": 8,
      "type": "Airtable",
      "label": "Enregistrer résultat",
      "role": "Conserver le résultat du point.",
      "settings": "stitches : stitch_key -resultat, statut termine, resultat, erreur_cible_mm, erreur_passage_mm, duree_s, ouverture_avant_mm."
    },
    {
      "id": 9,
      "type": "Airtable",
      "label": "Signaler incident",
      "role": "Branche non terminée : consigner le problème.",
      "settings": "incidents : type_incident, gravite, motif, action_conseillee."
    },
    {
      "id": 10,
      "type": "HTTP",
      "label": "Envoyer au workflow Évaluer",
      "role": "Transmettre à M07 et couper la suite vers M06.",
      "settings": "POST webhook incidents /m07-incidents ; aucune continuation vers M06."
    },
    {
      "id": 11,
      "type": "HTTP",
      "label": "Réobserver",
      "role": "Obtenir une nouvelle observation.",
      "settings": "GET : image, bords, opening_after_mm."
    },
    {
      "id": 12,
      "type": "Code",
      "label": "Contrôler réobservation",
      "role": "Vérifier qualité et calculer dernier/prochain point.",
      "settings": "nb_points=3 ; AGE_MAX_S=2 ; dernier_point, prochain_stitch_id."
    },
    {
      "id": 13,
      "type": "IF",
      "label": "Réobservation valide ?",
      "role": "Empêcher une suite sur image invalide.",
      "settings": "input.valide === true."
    },
    {
      "id": 14,
      "type": "Airtable",
      "label": "Enregistrer mesures",
      "role": "Enregistrer la mesure géométrique après.",
      "settings": "stitches : stitch_key -reobs, statut reobserve, ouverture_apres_mm."
    },
    {
      "id": 15,
      "type": "Airtable",
      "label": "Signaler incident réobs",
      "role": "Journaliser le rejet perception.",
      "settings": "incidents : type perception, gravite avertissement, motif."
    },
    {
      "id": 16,
      "type": "IF",
      "label": "Dernier point ?",
      "role": "Séparer prochain point et bilan.",
      "settings": "input.dernier_point === true."
    },
    {
      "id": 17,
      "type": "HTTP",
      "label": "Point suivant",
      "role": "Retourner à une nouvelle cible et un nouvel accord.",
      "settings": "POST Début M03 : run_id, prochain_stitch_id ; liaison à brancher."
    },
    {
      "id": 18,
      "type": "HTTP",
      "label": "Lancer bilan",
      "role": "Après le troisième point, demander M08.",
      "settings": "POST webhook bilan : run_id ; liaison à brancher."
    }
  ],
  "04": [
    {
      "id": 1,
      "type": "Webhook",
      "label": "Webhook Trigger 1",
      "role": "Recevoir l’incident détecté (Début M07).",
      "settings": "POST /m07-incidents : run_id, stitch_id, type, motif."
    },
    {
      "id": 2,
      "type": "Code / Switch",
      "label": "Classer incident",
      "role": "Attribuer le type et la gravité associée.",
      "settings": "perception, cible, refus_operateur, delai_depasse, annulation, collision, arret_non_confirme, erreur."
    },
    {
      "id": 3,
      "type": "IF",
      "label": "Arrêt nécessaire ?",
      "role": "Branche True → Demander l'arrêt ; branche False → Finaliser sans arrêt.",
      "settings": "input.arret_necessaire === true (critique : collision, arret_non_confirme)."
    },
    {
      "id": 4,
      "type": "HTTP",
      "label": "Demander l’arrêt",
      "role": "Transmettre la demande d’arrêt à la passerelle FastAPI.",
      "settings": "POST passerelle ; chemin et contrat de confirmation à valider."
    },
    {
      "id": 5,
      "type": "Code",
      "label": "Contrôler arrêt",
      "role": "Vérifier le résultat et la confirmation effective d’arrêt.",
      "settings": "Valide arret_confirme ; escalade critique si non confirmé."
    },
    {
      "id": 6,
      "type": "Code",
      "label": "Finaliser sans arrêt",
      "role": "Clôturer la prise en charge des incidents mineurs sans couper la session.",
      "settings": "Branche False de Arrêt nécessaire ? ; statut_alerte = avertissement."
    },
    {
      "id": 7,
      "type": "Airtable",
      "label": "Écrire traitement",
      "role": "Tracer l’alerte et son traitement (convergence des 2 branches).",
      "settings": "Table incidents : type, gravite, motif, action_conseillee, horodatage, statut_alerte."
    },
    {
      "id": 8,
      "type": "HTTP",
      "label": "Alerter",
      "role": "Avertir les parties concernées sur le canal prévu.",
      "settings": "À confirmer : Telegram, Slack ou e-mail ; canal critique distinct."
    },
    {
      "id": 9,
      "type": "Webhook",
      "label": "Webhook trigger 2",
      "role": "Recevoir la demande de bilan final (Début M08).",
      "settings": "POST /m08-bilan : run_id."
    },
    {
      "id": 10,
      "type": "Code",
      "label": "Données de test",
      "role": "Récupérer les données de test (ou lecture Airtable en mode live).",
      "settings": "Phase de test : jeu d’évaluation simulé ; prod : List stitches, authorizations, incidents par run_id."
    },
    {
      "id": 11,
      "type": "Code",
      "label": "Calculer indicateurs",
      "role": "Calculer les KPIs déterministes, sans jamais déléguer au LLM.",
      "settings": "Points terminés, rejets par motif, erreurs médianes en mm, durée/point, ouverture avant/après."
    },
    {
      "id": 12,
      "type": "Code / LLM",
      "label": "Rédiger bilan",
      "role": "Organiser le compte rendu synthétique à partir des chiffres déjà calculés.",
      "settings": "Synthèse structurée ; LLM facultatif (ne calcule aucun chiffre)."
    },
    {
      "id": 13,
      "type": "Airtable",
      "label": "Enregistrer bilan",
      "role": "Sauvegarder le rapport final pour traçabilité de l’évaluation.",
      "settings": "Table reports : report_id, run_id, indicateurs, synthese, lien_cours, horodatage."
    }
  ]
};
