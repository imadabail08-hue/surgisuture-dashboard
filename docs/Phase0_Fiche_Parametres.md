# SURGISUTURE AI — Phase 0 : fiche des paramètres à afficher

*209 paramètres · validé : 111 · provisoire : 45 · en attente : 53*

**Statuts** — *validé* : défini dans un document source établi (valeur ou contrat) · *provisoire* : valeur ou libellé marqué provisoire / à valider · *en attente* : non défini, à fournir (aucune valeur inventée).  
**Sources** : Hajar = catalogue F-Automation ; Mustapha = paramètres IA (document non reçu) ; Maquette = HTML cliquable ; Prompt = consignes du master prompt ; Abdo = document non reçu.


## Transverse (tous écrans)

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| G01 | Mode de fonctionnement (Démo / Live par adaptateur) | enum | — | Démo | configuration | par session | validé | Maquette+Prompt | Bascule auto en Démo si une connexion manque ; affiché tel quel |
| G02 | État de chaque connexion (caméra, IA, ROS 2, automatisation, passerelle) | enum | — | Hors ligne · démo | passerelle | par événement | provisoire | Prompt | Libellés d'état à valider ; jamais « connecté » en démo |
| G03 | run_id | texte | — | run-demo-01 | automatisation | par session | validé | Hajar | Format run-AAAAMMJJHHMMSS-xxxx |
| G04 | stitch_id | entier | — | 1 | automatisation | par point | validé | Hajar | 1 à nb_points |
| G05 | operateur | texte | — | op_demo | opérateur | par session | validé | Hajar+Maquette | Hajar utilise « hajar » en test |
| G06 | Bandeau « Démonstration · aucune commande réelle » | texte | — | affiché | interface | statique | validé | Maquette |  |
| G07 | Libellés d'absence : « À recevoir » / « Mesure non reçue » / « provisoire / à valider » | règle | — | — | interface | statique | validé | Maquette | Règle : aucune valeur inventée |
| G08 | Thème clair / sombre | enum | — | clair | interface | statique | validé | Prompt |  |

## 0 · Vue générale

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S0-01 | Hotspots numérotés (n, libellé, position, côté) | liste (9) | px (1920×1080) | 9 hotspots | interface | statique | validé | Maquette | Vision IA, Zone de suture, Bras, Workflows, Accord opérateur, Paramètres, Incidents, Bilans & cours, Connexions |
| S0-02 | Visuel de la salle | image | — | image de démo | interface | statique | provisoire | Maquette | Remplacé par la scène 3D en phase 3 |
| S0-03 | Vignette « Vision IA · Deux bords » (U-Net++ / FP32) | image + texte | — | image de démo | modèle IA | par image | provisoire | Maquette |  |
| S0-04 | Mentions « Support synthétique » / « Image de démonstration » | texte | — | affichées | interface | statique | validé | Maquette |  |
| S0-05 | Pastille utilisateur (« IE ») | texte | — | IE | opérateur | par session | provisoire | Maquette | Origine du libellé à confirmer |
| S0-20 | Étape workflow 1/5 : Acquisition caméra | texte | — | inactive | interface | par clic | provisoire | Maquette prof | Étape du panneau Workflow, active via « Lancer la simulation » (démo) |
| S0-21 | Étape workflow 2/5 : Prétraitement | texte | — | inactive | interface | par clic | provisoire | Maquette prof | Étape du panneau Workflow, active via « Lancer la simulation » (démo) |
| S0-22 | Étape workflow 3/5 : Détection IA | texte | — | inactive | interface | par clic | provisoire | Maquette prof | Étape du panneau Workflow, active via « Lancer la simulation » (démo) |
| S0-23 | Étape workflow 4/5 : Analyse des points | texte | — | inactive | interface | par clic | provisoire | Maquette prof | Étape du panneau Workflow, active via « Lancer la simulation » (démo) |
| S0-24 | Étape workflow 5/5 : Retour pédagogique | texte | — | inactive | interface | par clic | provisoire | Maquette prof | Étape du panneau Workflow, active via « Lancer la simulation » (démo) |

## 1 · Vision IA

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S1-01 | Image RGB (observation) | image | px | image du dossier | caméra | par image | provisoire | Maquette+Hajar | Cadence à définir |
| S1-02 | Contours prédits / deux bords | image | px | image de démo | modèle IA | par image | provisoire | Maquette |  |
| S1-03 | Masque de segmentation | image / masque | px | À recevoir | modèle IA | par image | en attente | Mustapha | Format (PNG, RLE, dimensions) à définir |
| S1-04 | Onglet actif (RGB / Deux bords / Masque) | enum | — | Deux bords | interface | statique | validé | Maquette |  |
| S1-05 | Modèle | texte | — | U-Net++ | modèle IA | statique | provisoire | Maquette | À confirmer par Mustapha |
| S1-06 | Classes : 0 Fond, 1 Bord interne, 2 Bord externe | liste (3) | — | 3 classes | modèle IA | statique | provisoire | Maquette | Hajar nomme les bords « bord_A / bord_B » : correspondance à valider |
| S1-07 | Coordonnées de l'image | texte | pixels | Pixels | caméra | par image | provisoire | Maquette |  |
| S1-08 | Source de l'image | enum | — | Démo | caméra | par session | validé | Maquette |  |
| S1-09 | timestamp_image | datetime | ISO | À recevoir | caméra | par image | validé | Hajar | Format exact à valider |
| S1-10 | age_image_s | nombre | s | À recevoir | caméra | par image | validé | Hajar | Seuil : voir S6-13 |
| S1-11 | image_ref | texte | — | À recevoir | caméra | par image | validé | Hajar |  |
| S1-12 | calibration_id | texte | — | À recevoir | caméra | par session | validé | Hajar |  |
| S1-13 | Observation valide (contrôle qualité) | booléen | — | À recevoir | automatisation | par observation | validé | Hajar |  |
| S1-14 | Motifs de rejet perception | enum (7) | — | — | automatisation | par observation | validé | Hajar | horodatage_absent, image_perimee, flux_perdu, image_absente, bord_A_manquant, bord_B_manquant, calibration_absente |
| S1-15 | obs_key | texte | — | obs-demo-01 | automatisation | par observation | validé | Hajar+Maquette |  |
| S1-16 | Confiance (globale et par classe) | nombre | à définir | À recevoir | modèle IA | par image | en attente | Mustapha | Échelle (0–1 ou %) à définir |
| S1-17 | Boîtes / points détectés (P01…P08) et libellés | liste | px | À recevoir | modèle IA | par image | en attente | Prompt (6c) | Contrat à définir avec Mustapha |
| S1-18 | Temps d'inférence par image | nombre | ms | Mesure non reçue | modèle IA | par image | en attente | Mustapha | Agrégats p50/p95 : voir S6-28 |
| S1-19 | Seuil de confiance (réglable) | nombre | à définir | — | opérateur | par session | en attente | Prompt (6d) | Plage et défaut à fournir par Mustapha |
| S1-20 | Sensibilité (réglable) | nombre | à définir | — | opérateur | par session | en attente | Prompt (6d) | Idem |
| S1-21 | Annotations activables (boîtes, masque, libellés) | booléen | — | — | interface | statique | provisoire | Prompt (6d) |  |
| S1-22 | Zoom d'image | nombre | % | 100 % | interface | statique | validé | Maquette | Ctrl+molette, double clic ×2, glisser |

## 2 · Zone de suture et cibles

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S2-01 | Image zone de suture (cadrage agrandi, même scène) | image | px | image de démo | caméra | par image | provisoire | Maquette |  |
| S2-02 | Paires E_i / X_i (coordonnées) | liste de paires | px | À recevoir · px | modèle IA | par point | en attente | Mustapha | Qui calcule les paires (modèle ou post-traitement) : à définir |
| S2-03 | Cibles dans le repère support | coordonnées | m | À recevoir | automatisation | par point | validé | Hajar | Donnée du GET « Lire cibles » ; valeur à recevoir |
| S2-04 | Repère de référence (support / optique) | enum | — | Support | caméra | par session | provisoire | Maquette | « Repère à valider » ; le repère support reste distinct du repère optique |
| S2-05 | Objectif de session (nb_points) | entier | paires | 3 | configuration | statique | validé | Hajar | Cahier des charges A-03 |
| S2-06 | visible | booléen | — | À recevoir | automatisation | par point | validé | Hajar |  |
| S2-07 | calibrated | booléen | — | À recevoir | automatisation | par point | validé | Hajar |  |
| S2-08 | accessible | booléen | — | À recevoir | automatisation | par point | validé | Hajar |  |
| S2-09 | spacing_error_mm | nombre | mm | À recevoir | automatisation | par point | validé | Hajar | Comparé à l'écart de pas max (S6-12) |
| S2-10 | margin_to_edge_mm | nombre | mm | À recevoir | automatisation | par point | validé | Hajar | Comparé à la marge au bord (S6-14) |
| S2-11 | in_sutured_zone | booléen | — | À recevoir | automatisation | par point | validé | Hajar |  |
| S2-12 | Motifs de rejet de cible | enum (7) | — | — | automatisation | par point | validé | Hajar | paire_absente, cible_non_visible, non_calibree, inaccessible, espacement_invalide, marge_insuffisante, zone_deja_suturee |
| S2-13 | Admissibilité par paire (admissible / rejetée + motif) | enum | — | À recevoir | automatisation | par point | validé | Hajar+Maquette |  |
| S2-14 | Espacement E/X par défaut | nombre | px | 60 | configuration | statique | provisoire | Maquette | Unité px ici vs mm pour l'écart de pas : à harmoniser |
| S2-15 | Conversion pixel → mm (échelle / matrice de calibration) | nombre(s) | à définir | À recevoir | caméra | par session | en attente | à identifier | Nécessaire pour relier E/X (px) aux seuils (mm) |
| S2-16 | Onglet actif (Cibles / Zone) | enum | — | Zone | interface | statique | validé | Maquette |  |

## 3 · Supervision du bras

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S3-01 | Point courant / total | entier | n / nb_points | 1 / 3 | automatisation | par point | validé | Hajar+Maquette |  |
| S3-02 | Statut du point | enum | — | a_faire | automatisation | par point | validé | Hajar | a_faire, cible_validee, termine, reobserve |
| S3-03 | Étape de séquence (point autorisé → exécution → réobservation) | enum | — | En attente · démo | passerelle | par événement | validé | Maquette+Hajar |  |
| S3-04 | Autorisation (journalisée ou non) | enum | — | À journaliser | automatisation | par point | validé | Hajar |  |
| S3-05 | Statut d'exécution | enum | — | En attente | ROS 2 | par point | validé | Hajar | termine, echec, annule (+ statut_inconnu côté incident) |
| S3-06 | erreur_cible_mm | nombre | mm | Non reçue | ROS 2 | par point | validé | Hajar | Seuil d'erreur : S6-11 |
| S3-07 | erreur_passage_mm | nombre | mm | Non reçue | ROS 2 | par point | validé | Hajar |  |
| S3-08 | duree_s | nombre | s | Non reçue | ROS 2 | par point | validé | Hajar |  |
| S3-09 | ouverture_avant_mm | nombre | mm | Non reçue | ROS 2 | par point | validé | Hajar | Indicateur géométrique, sans valeur clinique |
| S3-10 | ouverture_apres_mm (opening_after_mm) | nombre | mm | À recevoir | caméra | par point | validé | Hajar | Issue de la réobservation |
| S3-11 | Observation après (réobservation valide + motifs) | image + enum | — | À recevoir | caméra | par point | validé | Hajar+Maquette | Mêmes motifs que S1-14 |
| S3-12 | Délai max d'exécution (timeout) | nombre | ms | 60000 | configuration | statique | validé | Hajar |  |
| S3-13 | Relance automatique | booléen | — | Non (interdite) | configuration | statique | validé | Hajar+Maquette |  |
| S3-14 | Réponse d'exécution : immédiate ou à la fin du point | enum | — | — | passerelle | par point | en attente | Hajar | Point à valider avec la passerelle |
| S3-15 | État du bras / zone de travail (libellé) | texte | — | À recevoir | ROS 2 | par événement | en attente | Maquette | « Les états seront reçus de la passerelle » |
| S3-16 | Angles articulaires J1_Pivot…J6_Pivot (joint_states) | nombre ×6 | à définir | — | ROS 2 | à définir | provisoire | Blender V21 (vérifié)+Prompt (6a) | Noms vérifiés dans Blender V21 (axe +Z local, pose zéro = pose CAD, servo MG996R) ; unité, limites, sens et source ROS 2 à confirmer |
| S3-17 | Ouverture de pince (Pince_Controller, propriété Ouverture) | nombre | à définir | 0,2978 (valeur dans le .blend) | ROS 2 | à définir | provisoire | Blender V21 (vérifié)+Prompt (6a) | Parent PR_Cadre ; équivalent ROS 2 à définir |
| S3-18 | Rapports de réduction J1…J6 | texte | — | J1 direct, J2 4:1, J3 7:1, J4 direct, J5 4:1, J6 direct | configuration | statique | provisoire | Blender V21 (vérifié) / hypothèses V20 | À confirmer : contradiction avec les hypothèses de portée V20 (J2 1,7:1, J3 1:1, J5 2:1) ; J1/J4/J6 « direct à confirmer » dans Blender |

## 4 · Workflows (F-Automation)

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S4-01 | Workflow 01 Préparer (M01+M02) : 10 nœuds | fiche | — | Construit | automatisation | statique | validé | Hajar |  |
| S4-02 | Workflow 02 Autoriser (M03+M04) : 16 nœuds | fiche | — | Construit, en test | automatisation | statique | validé | Hajar |  |
| S4-03 | Workflow 03 Superviser (M05+M06) : 18 nœuds | fiche | — | Construit, en test | automatisation | statique | validé | Hajar |  |
| S4-04 | Workflow 04 Évaluer (M07+M08) : 11 nœuds | fiche | — | Construit | automatisation | statique | validé | Hajar |  |
| S4-05 | Total : 4 workflows · 8 modules · 55 nœuds | texte | — | — | automatisation | statique | validé | Hajar+Maquette |  |
| S4-06 | Enchaînement 01→02→03 ; 03→02 (point suivant) ; 03→04 (bilan) ; incident→04 | règle | — | — | automatisation | statique | validé | Hajar | Lien 01→02 « à ajouter » selon Hajar |
| S4-07 | Nœud : id, type, label, rôle, réglages (inspecteur) | fiche ×55 | — | — | automatisation | statique | validé | Hajar+Maquette | Données de la maquette (#data) concordantes |
| S4-08 | Webhook /surgisuture-start | chemin | — | POST | automatisation | statique | validé | Hajar |  |
| S4-09 | Webhook Début M03 | chemin | — | POST | automatisation | statique | provisoire | Hajar+Maquette | Chemin à confirmer |
| S4-10 | Webhook /m04-decision | chemin | — | POST | automatisation | statique | validé | Hajar | Corps : run_id, stitch_id, decision, operateur, expire_a |
| S4-11 | Webhook /m05-execution | chemin | — | POST | automatisation | statique | validé | Hajar |  |
| S4-12 | Webhook /m07-incidents | chemin | — | POST | automatisation | statique | validé | Hajar |  |
| S4-13 | Webhook /m08-bilan | chemin | — | POST | automatisation | statique | validé | Hajar | Dans le PDF : « webhook du bilan » |
| S4-14 | Réglages communs (Method post, ResponseCode 200, timeout HTTP 10000 ms) | texte | ms | 10000 | automatisation | statique | validé | Hajar |  |
| S4-15 | Adresses de test webhook.site → passerelle FastAPI | URL | — | — | passerelle | statique | en attente | Hajar | À remplacer ; URL et chemins à fournir |
| S4-16 | Authentification des webhooks | enum | — | none (test) | automatisation | statique | en attente | Hajar | À définir avant mise en service |
| S4-17 | Statut d'exécution par nœud (en cours / ok / erreur) | enum | — | — | automatisation | par événement | en attente | proposition | Non prévu dans les sources ; à valider |
| S4-18 | Notification d'alerte (Telegram / Slack / e-mail) | enum | — | — | automatisation | par événement | en attente | Hajar | « à confirmer » ; canal distinct pour le critique |
| S4-19 | Modèle de langage pour la synthèse (facultatif) | texte | — | — | automatisation | statique | en attente | Hajar | « à confirmer » |

## 5 · Autorisation opérateur

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S5-01 | Cible examinée (image + paire) | image + liste | px | scénario démo | modèle IA | par point | provisoire | Maquette |  |
| S5-02 | Statut de la cible | enum | — | Cible validée · scénario démo | automatisation | par point | validé | Hajar | cible_validee |
| S5-03 | Observation liée (obs_key) | texte | — | obs-demo-01 | automatisation | par point | validé | Hajar+Maquette | Voir S1-15 |
| S5-04 | Repère de la cible | texte | — | Support · démo | caméra | par point | provisoire | Maquette | Voir S2-04 |
| S5-05 | auth_key | texte | — | auth-demo-01 | automatisation | par point | validé | Hajar+Maquette |  |
| S5-06 | Décision | enum | — | en_attente | opérateur | par point | validé | Hajar | en_attente, autorise, refus (valeurs exactes via decision_finale à valider) |
| S5-07 | Échéance : délai d'autorisation | nombre | s | 120 | configuration | par session | provisoire | Hajar | Provisoire (voir S6-15) |
| S5-08 | expire_a | datetime | ISO | À recevoir | automatisation | par point | validé | Hajar |  |
| S5-09 | horodatage de la décision | datetime | ISO | À recevoir | automatisation | par point | validé | Hajar |  |
| S5-10 | Motifs de contrôle de décision | enum (5) | — | — | automatisation | par point | validé | Hajar | identifiants_absents, operateur_absent, decision_invalide, expiration_absente, delai_depasse |
| S5-11 | Portée de l'accord (un seul run_id et un seul stitch_id) | règle | — | — | automatisation | statique | validé | Hajar+Maquette | Strict : au moindre doute, refus |
| S5-12 | Temps restant avant échéance | nombre | s | — | interface | par seconde | provisoire | proposition | Calculé depuis expire_a ; à valider |
| S5-13 | Actions : Accorder / Refuser / Simuler l'expiration | commande | — | — | opérateur | par événement | validé | Maquette | Démo locale uniquement ; réel via /m04-decision |
| S5-14 | repondre_a (URL du webhook de décision) | URL | — | — | automatisation | par point | validé | Hajar |  |

## 6 · Paramètres

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S6-01 | Source caméra : Simulation / Caméra USB-PC / RGB-D | enum | — | Simulation | configuration | par session | validé | Maquette |  |
| S6-02 | Source caméra : Blender (scène) | enum | — | — | configuration | par session | en attente | Prompt (6b) | Adresse du flux 127.0.0.1 à définir |
| S6-03 | Flux caméra (état) | enum | — | Non connecté | caméra | par événement | validé | Maquette |  |
| S6-04 | Calibration (état) | enum | — | À valider | caméra | par session | provisoire | Maquette |  |
| S6-05 | Unités : RGB en pixels ; RGB-D valide en mètres optiques | texte | — | — | caméra | statique | validé | Maquette |  |
| S6-06 | Résolution et cadence du flux | nombre | px · img/s | — | caméra | par session | en attente | Prompt | Blender : 640×360, 5 à 10 img/s (prompt 6b) ; autres sources à définir |
| S6-07 | Choix du périphérique USB (getUserMedia) | enum | — | — | configuration | par session | en attente | Prompt |  |
| S6-10 | Nombre de points | entier | points | 3 | configuration | statique | validé | Hajar | A-03 |
| S6-11 | Seuil d'erreur | nombre | mm | 2 | configuration | statique | validé | Hajar | A-03 |
| S6-12 | Écart de pas maximum | nombre | mm | 1,5 | configuration | statique | validé | Hajar | A-03 |
| S6-13 | Âge image maximum | nombre | s | 2 | configuration | statique | provisoire | Hajar | provisoire |
| S6-14 | Marge au bord | nombre | mm | 1 | configuration | statique | provisoire | Hajar | provisoire |
| S6-15 | Délai d'autorisation | nombre | s | 120 | configuration | statique | provisoire | Hajar | provisoire |
| S6-16 | Action « Appliquer » les réglages | commande | — | — | opérateur | par événement | validé | Maquette | Démo : local seulement |
| S6-17 | Contenu de l'onglet « Géométrie » | — | — | — | — | — | en attente | Maquette | L'onglet existe dans la maquette, contenu non détaillé |
| S6-20 | Architecture | texte | — | U-Net++ | modèle IA | statique | provisoire | Maquette | À confirmer par Mustapha |
| S6-21 | Entrée du modèle | nombre | px | 512 × 512 | modèle IA | statique | provisoire | Maquette |  |
| S6-22 | Classes | liste | — | Fond / bord 1 / bord 2 | modèle IA | statique | provisoire | Maquette | Voir S1-06 |
| S6-23 | Précision / matériel d'inférence | texte | — | FP32 · DGX | modèle IA | statique | provisoire | Maquette |  |
| S6-25 | Dice validation mixte | nombre | — | 0,886 | modèle IA | statique | provisoire | Maquette | Résultat du dossier ; annotations réelles à revoir |
| S6-26 | Test réel | entier | images | 39 | modèle IA | statique | provisoire | Maquette |  |
| S6-27 | Dice interne / externe | nombre ×2 | — | 0,522 / 0,516 | modèle IA | statique | provisoire | Maquette |  |
| S6-28 | Temps d'inférence p50 / p95 | nombre ×2 | ms | 35,1 / 39,8 | modèle IA | statique | provisoire | Maquette |  |
| S6-29 | Débit moyen sur DGX | nombre | images/s | 28,7 | modèle IA | statique | provisoire | Maquette | Aucune mesure de cadence de bout en bout |
| S6-30 | Version / date / checkpoint du modèle | texte | — | — | modèle IA | statique | en attente | Mustapha |  |
| S6-31 | Paramètres complémentaires du modèle IA (document de Mustapha) | — | — | — | modèle IA | à définir | en attente | Mustapha | Document en attente : lignes à créer à réception |
| S6-32 | Paramètres complémentaires d'affichage Vision IA (document de Mustapha) | — | — | — | modèle IA | à définir | en attente | Mustapha | Idem |
| S6-33 | Paramètres de calibration / géométrie (document de Mustapha) | — | — | — | caméra | à définir | en attente | Mustapha | Idem |

## 7 · Incidents et arrêt

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S7-01 | Journal des incidents (liste) | liste | — | vide | automatisation | par événement | validé | Hajar+Maquette |  |
| S7-02 | incident_id | texte | — | — | automatisation | par événement | validé | Hajar |  |
| S7-03 | Type d'incident | enum | — | — | automatisation | par événement | validé | Hajar | perception, cible, refus_operateur, delai_depasse, annulation, collision, arret_non_confirme, erreur ; le workflow 03 émet aussi echec et statut_inconnu : écart à régler |
| S7-04 | Gravité | enum | — | — | automatisation | par événement | validé | Hajar | avertissement, critique |
| S7-05 | Correspondance type → gravité | table | — | — | automatisation | statique | en attente | Hajar | « Gravité associée » non détaillée (critique cité pour collision et arret_non_confirme) |
| S7-06 | Motif | texte | — | — | automatisation | par événement | validé | Hajar |  |
| S7-07 | action_conseillee | texte | — | — | automatisation | par événement | validé | Hajar |  |
| S7-08 | horodatage | datetime | ISO | — | automatisation | par événement | validé | Hajar |  |
| S7-09 | statut_alerte | enum | — | — | automatisation | par événement | en attente | Hajar | Valeurs non définies |
| S7-10 | Contexte de l'incident (session, point, observation, motif) | texte | — | run-demo-01 / 1 | automatisation | par événement | validé | Maquette |  |
| S7-11 | Arrêt demandé | enum / horodatage | — | À tracer | passerelle | par événement | validé | Maquette+Hajar |  |
| S7-12 | Arrêt confirmé | enum | — | NON REÇU | ROS 2 | par événement | en attente | Maquette+Hajar | Chemin et contrat de confirmation à valider |
| S7-13 | Point suivant | enum | — | Bloqué | automatisation | par événement | validé | Maquette |  |
| S7-14 | Reprise automatique | booléen | — | Interdite | configuration | statique | validé | Maquette+Hajar | Confirmation requise |
| S7-15 | Action « Demander l'arrêt » | commande | — | — | opérateur | par événement | validé | Maquette | Démo : illustrée seulement |
| S7-16 | Rappel : l'arrêt d'urgence réel reste côté ROS 2 et matériel | texte | — | — | interface | statique | validé | Hajar |  |

## 8 · Bilans et cours

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S8-01 | Points terminés | entier | n / nb_points | 1 / 3 | automatisation | par point | validé | Hajar+Maquette |  |
| S8-02 | Refus (nombre) | entier | — | 1 | automatisation | par point | validé | Maquette |  |
| S8-03 | Rejets par motif | liste | — | — | automatisation | par session | validé | Hajar |  |
| S8-04 | Erreur médiane | nombre | mm | Mesure non reçue | automatisation | par session | validé | Hajar | Calculée par code, pas par le LLM |
| S8-05 | Durée par point | nombre | s | Mesure non reçue | automatisation | par point | validé | Hajar |  |
| S8-06 | Ouverture avant / après | nombre ×2 | mm | — | automatisation | par point | validé | Hajar | Sans valeur clinique |
| S8-07 | Tableau par point (état, autorisation, mesures) | table | — | — | automatisation | par point | validé | Hajar+Maquette | Inclut les échecs |
| S8-08 | indicateurs (JSON du bilan) | objet | — | — | automatisation | par session | validé | Hajar |  |
| S8-09 | Synthèse rédigée (LLM, facultative) | texte | — | — | automatisation | par session | en attente | Hajar | « à confirmer » |
| S8-10 | report_id | texte | — | — | automatisation | par session | validé | Hajar |  |
| S8-11 | lien_cours | URL | — | — | automatisation | par session | validé | Hajar |  |
| S8-12 | Parcours de débrief en 5 étapes | liste | — | — | interface | statique | provisoire | Maquette | Proposition pédagogique de la maquette |
| S8-13 | Contenu pédagogique (« Que représentent les deux bords ? ») | texte | — | — | interface | statique | provisoire | Maquette | À alimenter par les traces du run |
| S8-14 | Onglet actif (Bilan / Cours) | enum | — | Bilan | interface | statique | validé | Maquette |  |

## 9 · Connexions et journal

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| S9-01 | Passerelle FastAPI : URL de base | URL | — | — | passerelle | statique | en attente | Maquette+Hajar | URL et contrat à valider ; fichier .env |
| S9-02 | Passerelle : authentification | enum | — | — | passerelle | statique | en attente | Hajar |  |
| S9-03 | Passerelle : noms exacts des champs JSON (run_id, stitch_id renvoyés) | contrat | — | — | passerelle | statique | en attente | Hajar | Zod côté frontend après validation |
| S9-04 | État de la passerelle | enum | — | Hors ligne · mode démonstration | passerelle | par événement | validé | Maquette |  |
| S9-05 | Service ROS 2 /suture/analyze_frame | service | — | — | ROS 2 | par événement | validé | Maquette+Prompt | Types de messages à définir |
| S9-06 | Service ROS 2 /suture/execute_stitch | service | — | — | ROS 2 | par événement | validé | Maquette+Hajar | Types de messages à définir |
| S9-07 | rosbridge : URL WebSocket | URL | — | — | ROS 2 | statique | en attente | Prompt | .env |
| S9-08 | web_video_server : URL et topic image | URL | — | — | ROS 2 | statique | en attente | Prompt | .env |
| S9-09 | Topics ROS 2 (joint_states, etc.) | liste | — | — | ROS 2 | statique | en attente | Prompt | .env |
| S9-10 | F-Automation : état des liaisons | enum | — | Liaisons à raccorder | automatisation | par événement | provisoire | Maquette |  |
| S9-11 | F-Automation : URL de base des webhooks | URL | — | — | automatisation | statique | en attente | Hajar | .env |
| S9-12 | Airtable : six tables (runs, observations, stitches, authorizations, incidents, reports) | liste | — | Six tables de traçabilité | automatisation | statique | validé | Hajar+Maquette | Colonnes détaillées dans le PDF de Hajar ; jeton Airtable jamais côté frontend : accès via passerelle à valider |
| S9-13 | Journal de corrélation : run_id, stitch_id, obs_key, auth_key | texte | — | run-demo-01, 1, obs-demo-01, auth-demo-01 | automatisation | par événement | validé | Maquette |  |
| S9-14 | Confirmation d'arrêt (dans le journal) | enum | — | Non reçue | ROS 2 | par événement | validé | Maquette |  |
| S9-15 | Dernière réponse (horodatage, code) | texte | — | Aucune connexion | passerelle | par événement | validé | Maquette |  |
| S9-16 | Flux Blender (MJPEG/WebSocket sur 127.0.0.1) : URL et port | URL | — | — | caméra | statique | en attente | Prompt (6b) |  |

## Jumeau numérique et flux temps réel

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| J-01 | Mode de synchronisation (le jumeau suit le robot / simulation seule) | enum | — | À définir | configuration | par session | en attente | Prompt |  |
| J-02 | Latence cible (robot → jumeau) | nombre | ms | À définir | ROS 2 | statique | en attente | Prompt |  |
| J-03 | Horodatage commun image + pose | horodatage | — | À définir | caméra + ROS 2 | par image | en attente | Prompt | Format et horloge de référence à définir |
| J-04 | Correspondance J1..J6 · unité | enum | rad / deg | À définir | ROS 2 | statique | en attente | Prompt | ROS 2 ↔ pivots Blender J1_Pivot..J6_Pivot |
| J-05 | Correspondance J1..J6 · limites | liste (6) | selon unité | À définir | ROS 2 | statique | en attente | Prompt |  |
| J-06 | Correspondance J1..J6 · sens de rotation | liste (6) | ±1 | À définir | ROS 2 | statique | en attente | Prompt |  |
| J-07 | Correspondance J1..J6 · offset | liste (6) | selon unité | À définir | ROS 2 | statique | en attente | Prompt |  |
| J-08 | Axe de rotation des pivots Blender | texte | — | +Z local | Blender | statique | en attente | Prompt | Valeur déclarée, à confirmer |
| J-09 | Pose zéro = pose CAD | booléen | — | À définir | Blender | statique | en attente | Prompt | À confirmer |
| J-10 | Réductions de transmission J1..J6 | liste (6) | rapport | À définir | Blender / V20 | statique | en attente | Prompt | Blender : J2 4:1, J3 7:1, J5 4:1, J1/J4/J6 direct à confirmer ; hypothèses de portée V20 : J2 1,7:1, J3 1:1, J5 2:1 → deux sources en conflit |
| J-11 | Flux caméra Simulation : résolution, images/s, compression, calibration | liste | px · img/s | À définir | caméra | statique | en attente | Prompt |  |
| J-12 | Flux caméra Blender live : résolution, images/s, compression, calibration | liste | px · img/s | À définir | caméra | statique | en attente | Prompt | Blender : 640×360 et 5–10 img/s annoncés (S6-06), à confirmer |
| J-13 | Flux caméra USB : résolution, images/s, compression, calibration | liste | px · img/s | À définir | caméra | statique | en attente | Prompt |  |
| J-14 | Flux caméra RGB-D : résolution, images/s, compression, calibration | liste | px · img/s | À définir | caméra | statique | en attente | Prompt |  |
| J-15 | Âge réel de l'image affichée | nombre | s | Mesure non reçue | caméra | par image | en attente | Prompt | Voir S1-10 |
| J-16 | Écran mural 3D : source de la texture | enum | — | À définir | caméra / adaptateur | statique | en attente | Prompt |  |
| J-17 | Comportement si le flux est perdu | enum | — | À définir | configuration | par événement | en attente | Prompt | Ne jamais afficher une image périmée comme actuelle |

## 3D / Blender (phase 3) — noms vérifiés dans SURGISUTURE_V21_Closure_Demo.blend

| ID | Paramètre | Type | Unité | Valeur par défaut | Source de la donnée | Fréquence de mise à jour | Statut | Origine | Remarque |
|---|---|---|---|---|---|---|---|---|---|
| T-01 | Pivots robot : SURGISUTURE_Robot_Root, J1_Pivot…J6_Pivot | liste (7) | — | — | interface | statique | validé | Blender V21 (vérifié) | Axe +Z local ; pose zéro = pose CAD ; servo MG996R |
| T-02 | Limites, sens et réductions des pivots | texte | ° | limites à confirmer | configuration | statique | provisoire | Blender V21 (vérifié) / hypothèses V20 | Réductions Blender : J2 4:1, J3 7:1, J5 4:1, J1/J4/J6 direct à confirmer ; contredisent V20 (J2 1,7:1, J3 1:1, J5 2:1) : voir S3-18 |
| T-03 | Pince_Controller (propriété Ouverture, parent PR_Cadre) | objet + nombre | à définir | 0,2978 | interface | à définir | validé | Blender V21 (vérifié) | Valeur présente dans le .blend ; liaison ROS 2 : voir S3-17 |
| T-04 | Caméras : Camera_Suture_Zoom (35 mm), V12 • Progression (50 mm, caméra active), V19_Cam_Robot (28 mm) | enum | mm | V12 • Progression | configuration | par session | validé | Blender V21 (vérifié) | Positions monde non retenues |
| T-05 | Formes : Key.004 sur « V10 • Ouverture du silicone » (Closure_01..09) | liste (9) | — | — | interface | statique | validé | Blender V21 (vérifié) |  |
| T-06 | Key.005…Key.013 (blocs Base / Suivi du silicone) | liste (9) | — | — | interface | statique | provisoire | Blender V21 (vérifié) | Usage à confirmer |
| T-07 | Suture_Progress (propriétés Progress, Closure_01..09) | nombre ×10 | à définir | — | ROS 2 | à définir | validé | Blender V21 (vérifié) | Source live à définir |
| T-08 | Fils Thread_01..09 (courbes) | liste (9) | — | — | interface | statique | validé | Blender V21 (vérifié) | Positions monde non retenues (certains fils situés en 0,0,0) |
| T-09 | Vues animées : Vue générale / Zone de suture / Écran IA | enum | — | Vue générale | interface | statique | validé | Prompt |  |
| T-10 | Écran mural : candidats Tableau_Circ_Backplate / Tableau_Circ_Vitre | texte | — | — | configuration | statique | provisoire | Blender V21 (vérifié) | À confirmer : nom à vérifier par l'utilisateur avant toute action |
| T-11 | Mesures de performance 3D : images/s, poids du GLB, temps de chargement | nombre ×3 | img/s ; Mo ; s | — | interface | par session | en attente | Prompt | Mesurées en phase 3 |
