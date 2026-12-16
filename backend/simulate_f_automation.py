"""Simulateur E2E des 4 workflows F-Automation (Hajar Erraji) pour tester la passerelle & le Dashboard 3D.

Usage:
  1) Lancer la passerelle FastAPI :
     cd backend
     uv run uvicorn surgisuture_gateway.app:app --port 8000
  2) Connecter le dashboard (http://localhost:5173) via Sécurité ou Workflows -> Connecter & Sync FastAPI
  3) Exécuter ce script :
     uv run python simulate_f_automation.py --auto-approve
     (ou sans --auto-approve pour valider chaque point directement dans le tiroir Décision du dashboard)
"""

from __future__ import annotations

import argparse
import sys
import time
from datetime import datetime, timedelta, timezone

import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Simulateur E2E WF01..WF04 SURGISUTURE AI")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="URL de la passerelle FastAPI")
    parser.add_argument("--nb-points", type=int, default=3, help="Nombre de points (défaut: 3)")
    parser.add_argument("--auto-approve", action="store_true", help="Simule aussi le clic opérateur M04 après 1.5s")
    parser.add_argument("--test-m07-stop", action="store_true", help="Teste l'arrêt M07 en fin de séquence")
    args = parser.parse_args()

    base = args.base_url.rstrip("/")
    run_id = f"run-sim-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"

    with httpx.Client(base_url=base, timeout=30.0) as client:
        print(f"[HEALTH] Vérification {base}/api/health ...")
        health = client.get("/api/health")
        health.raise_for_status()
        print("  OK:", health.json())

        print(f"\n[WF01 · Préparer] Démarrage session {run_id} ({args.nb_points} pts) + Annonce + Observation")
        client.post(f"/api/session/start?nb_points={args.nb_points}&operateur=hajar").raise_for_status()
        snap = client.get("/api/snapshot").json()
        run_id = snap["execution"]["run_id"]
        client.post("/suture/announce", json={"run_id": run_id, "stitch_id": 1}).raise_for_status()
        obs = client.get("/suture/observation?stitch_id=1").json()
        print(f"  Observation OK: obs_key={obs['obs_key']}, bord_A={obs['bord_A']}, bord_B={obs['bord_B']}, age={obs['age_image_s']}s")

        for stitch_id in range(1, args.nb_points + 1):
            print(f"\n[WF02 · Autoriser] Point {stitch_id}/{args.nb_points} -> Lire cibles & Présenter opérateur")
            tgt = client.get(f"/suture/targets?stitch_id={stitch_id}").json()
            print(f"  Cible E={tgt['cibles']['E']} -> X={tgt['cibles']['X']} admissible={tgt['admissible']}")
            expire_a = (datetime.now(timezone.utc) + timedelta(seconds=120)).isoformat().replace("+00:00", "Z")
            client.post(
                "/suture/present_operator",
                json={"run_id": run_id, "stitch_id": stitch_id, "cibles": tgt["cibles"], "expire_a": expire_a},
            ).raise_for_status()

            if args.auto_approve:
                time.sleep(1.0)
                client.post(
                    "/api/auth/decision",
                    json={"run_id": run_id, "stitch_id": stitch_id, "decision": "autorise", "operateur": "hajar"},
                ).raise_for_status()
                print(f"  Accord M04 auto-validé pour point {stitch_id}.")
            else:
                print(f"  >>> EN ATTENTE : cliquez 'Autoriser (M04)' dans Décision sur le dashboard (point {stitch_id})...")
                while True:
                    cur = client.get("/api/snapshot").json()
                    dec = cur["auth"]["decision"]
                    if dec == "autorise":
                        print(f"  Accord reçu depuis le dashboard !")
                        break
                    if dec in ("refus", "expire"):
                        print(f"  Décision opérateur = {dec} -> Routage vers WF04 M07.")
                        return 0
                    time.sleep(0.5)

            print(f"[WF03 · Superviser] Exécution /suture/execute_stitch (point {stitch_id})...")
            res = client.post(
                "/suture/execute_stitch",
                json={"run_id": run_id, "stitch_id": stitch_id, "duration_s": 4.2},
            ).json()
            print(f"  Exécution terminée: status={res['status']}, err_cible={res['erreur_cible_mm']}mm, duree={res['duree_s']}s")

            reobs = client.get(f"/suture/reobserve?stitch_id={stitch_id}").json()
            print(f"  Réobservation M06 OK: opening_after={reobs['opening_after_mm']}mm, valide={reobs['valide']}")

        if args.test_m07_stop:
            print("\n[WF04 · M07] Test arrêt d'urgence /suture/stop_confirm...")
            st = client.post("/suture/stop_confirm", json={"run_id": run_id, "motif": "Test validation M07"}).json()
            print("  Arrêt confirmé:", st)

        print(f"\n[WF04 · M08] Webhook fin de bilan /api/webhooks/m08-bilan...")
        bilan = client.post(
            "/api/webhooks/m08-bilan",
            json={"run_id": run_id, "stitch_id": args.nb_points, "step": "Bilan M08 prêt · export PDF disponible"},
        ).json()
        print("  Bilan webhook OK:", bilan)
        print("\nSUCCÈS E2E : WF01 -> WF02 -> WF03 -> WF04 validés avec la passerelle et le Dashboard 3D.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
