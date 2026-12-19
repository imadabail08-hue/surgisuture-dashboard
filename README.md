<div align="center">

<img src="public/logo.png" width="96" alt="Logo SURGISUTURE AI">

# SURGISUTURE AI

**Jumeau Numérique WebGL, Passerelle ROS 2 / FastAPI & Synchronisation NVIDIA Isaac Sim pour la Suture Chirurgicale Robotisée 4-DOF**

  <img alt="React 18" src="https://img.shields.io/badge/React-18-31788B">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-typed-3178C6">
  <img alt="Three.js / R3F" src="https://img.shields.io/badge/Three.js-R3F-404B59">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-07877C">
  <img alt="ROS 2" src="https://img.shields.io/badge/ROS_2-bridge-475569">
  <img alt="NVIDIA Isaac Sim" src="https://img.shields.io/badge/NVIDIA-Isaac_Sim-527520">
  <img alt="104 Vitest · 15 Pytest" src="https://img.shields.io/badge/Tests-104_Vitest_%C2%B7_15_Pytest-087875">
  <img alt="0 TS errors" src="https://img.shields.io/badge/Build-0_TS_errors-087875">

<img src="docs/media/dashboard-hero-light.jpg" width="100%" alt="Salle WebGL en mode clair, avec le robot, le patient simulé, le moniteur macro et l’écran mural de vision IA">

</div>

## Aperçu du projet

SURGISUTURE AI relie l’observation d’une plaie simulée, la décision de l’opérateur et le mouvement d’un bras à quatre articulations. Le dashboard permet de suivre le même geste dans le navigateur et dans le jumeau Isaac Sim, puis d’en exporter le bilan.

| Point fort | Ce que l’on peut vérifier |
|---|---|
| Cinématique et tissu | **602 poses V5**, prise de l’aiguille au berceau à la frame **43**, extraction circulaire et neuf morph targets de fermeture. Sur 602 frames et 601 demi-frames, l’écart maximal mesuré entre les coordonnées du **fil simulé** dans Three.js et dans le bridge Isaac est **< 4,5 × 10⁻¹⁶ m**. |
| Double vision IA | Lien modèle distant ou caméra USB du PC avec session d’inférence dédiée via proxy HTTPS. L’écran mural WebGL est actualisé à 10 Hz. Les images murale et macro sont relayées séparément vers Isaac à **2 Hz maximum** via `/api/isaac-screens`. |
| Décision et sécurité | WF01–WF04 encadrent la perception, l’accord et l’exécution. En LIVE, M04 autorise un seul point avec expiration côté serveur. M07 attend l’accusé robot pour confirmer l’arrêt et exige un réarmement explicite. Les métriques M08 indisponibles portent la mention **« À recevoir »**. |
| Démo locale et LIVE | La démo locale isole ses commandes de pose. Une activité robot, y compris un déplacement lent cumulé, déclenche la passation. Le cours interactif sépare les commentaires de démo et de LIVE et propose voix française et zooms guidés. |
| Revue technique | Le bilan M08 rassemble progression, incidents et courbes. L’opérateur peut produire un rapport PDF A4 de la session. |

## Galerie visuelle

<table>
<tr><td width="50%"><img src="docs/media/dashboard-dark-mode.jpg" alt="Thème sombre, zone de suture"><br><b>Thème sombre</b> · Vue rapprochée de la zone de suture.</td><td width="50%"><img src="docs/media/dashboard-suture-macro.jpg" alt="Bras et avant-bras pendant le surjet"><br><b>Suture 4-DOF</b> · Geste simulé sur l’avant-bras silicone.</td></tr>
<tr><td><img src="docs/media/dashboard-bilans-m08.jpg" alt="Tiroir du bilan M08 et courbes"><br><b>Bilans M08</b> · Courbes de session et export PDF.</td><td><img src="docs/media/isaac-sim-room.jpg" alt="Vue globale de la salle OpenUSD"><br><b>Jumeau NVIDIA Isaac Sim RTX</b> · Vue globale de la salle OpenUSD.</td></tr>
<tr><td><img src="docs/media/isaac-sim-robot-4dof.jpg" alt="Bras à quatre articulations et berceau"><br><b>Bras robotique 4-DOF</b> · Berceau, pince et avant-bras.</td><td><img src="docs/media/isaac-sim-dual-screens.jpg" alt="Deux surfaces d’affichage dans la salle virtuelle"><br><b>Double écran Isaac Sim</b> · Surfaces des flux mural IA et macro.</td></tr>
</table>

Les quatre captures du dashboard proviennent du build de production dans Edge. Les trois vues du jumeau sont des rendus de contrôle Blender 4.2 après réimport du USD destiné à Isaac Sim. Les moniteurs y affichent leurs textures initiales.

## Architecture système

```mermaid
flowchart LR
  UI["React 18 · Three.js / R3F · Zustand"]
  GW["Passerelle FastAPI"]
  ROS["Client robot · ROS 2"]
  WF["F-Automation · WF01–WF04"]
  SIM["Jumeau NVIDIA Isaac Sim RTX"]
  VP["Proxy Vision IA"]
  AI["Modèle distant"]
  UI <-->|"REST et WebSocket /ws/twin"| GW
  GW <-->|"/ws/robot · joint_states et accusés"| ROS
  GW <-->|"Webhooks · M04 et M07"| WF
  GW <-->|"/ws/twin et /api/isaac-screens"| SIM
  UI <-->|"/vision-api"| VP
  VP <-->|"Session et images HTTPS"| AI
```

## Stack technique et structure du dépôt

| Couche | Technologies |
|---|---|
| Interface et état | React 18, TypeScript, Zustand, Tailwind CSS |
| Scène et assets | Three.js, React Three Fiber, GLB, trajectoire V5 |
| Passerelle et intégration | Python, FastAPI, Pydantic, REST, WebSocket, ROS 2 |
| Jumeau externe | NVIDIA Isaac Sim, OpenUSD, bridge Python et textures d’écran |
| Vérification | Vitest, pytest, TypeScript, Vite, Playwright / Edge |

```text
src/             Interface, adaptateurs, état et rendu Three.js
backend/         Passerelle FastAPI, client robot et tests
public/models/   Salle, patient, robot, berceau et textures
docs/media/      Galerie du dashboard et du jumeau OpenUSD
```

Le pack USD et les scripts à déployer sur la machine Isaac Sim sont distribués séparément. La démo WebGL fonctionne avec les assets de ce dépôt.

## Démarrage rapide

Depuis la racine, prévoir **Node.js 18+**, npm et **uv** pour le backend. Le projet Python impose **3.15+** dans `backend/pyproject.toml` et fixe 3.15 dans `.python-version`. Ouvrir deux terminaux.

**1. Préparer la configuration locale** avec `Copy-Item .env.example .env.local` (PowerShell) ou `cp .env.example .env.local` (Bash). Renseigner `VITE_VISION_LIVE_URL` pour utiliser son propre service Vision. Le mode démo fonctionne sans ce service.

**2. Démarrer la passerelle**, en PowerShell ou Bash.

```sh
cd backend
uv sync --locked
uv run uvicorn surgisuture_gateway.app:app --host 127.0.0.1 --port 8000
```

**3. Démarrer le frontend** dans le second terminal, à la racine.

```sh
npm install
npm run dev
```

**4. Tester le build de production** à la racine.

```sh
npm run build
npm run preview
```

Ouvrir l’adresse locale indiquée par Vite. Pour un hébergement statique, configurer côté serveur le proxy `/vision-api` décrit dans `.env.example`.

## Qualité et vérification automatisée

| Contrôle de publication | Résultat |
|---|---|
| `npx tsc --noEmit` | 0 erreur |
| `npx vitest run` | 104 tests réussis dans 18 fichiers |
| `python -m pytest backend/tests` avec le Python de l’environnement backend | 15 tests réussis |
| `npm run build` | Build Vite réussi, 683 modules transformés |
| Edge, tiroir Bilans ouvert | Débordement horizontal du document de 0 px à 1366×768 et 1920×1080 |

## Avertissement, licence et auteur

**Prototype académique et de recherche en robotique médicale / jumeau numérique — données non cliniques, aucune commande chirurgicale sur patient réel.**

**Licence** · Aucune licence de réutilisation n’est déclarée dans ce dépôt.

**Auteur** · Imad Abail — Projet SURGISUTURE AI.
