"""Client WebSocket bidirectionnel (Tailscale) côté Mustapha / ROS 2.

Installation (sur le PC Linux de Mustapha) :
    pip install websockets

Lancement réel (ROS 2 connecté) :
    python3 mustapha_ws_client.py --url ws://100.74.181.15:8000/ws/robot

Lancement test démo automatique :
    python3 mustapha_ws_client.py --url ws://100.74.181.15:8000/ws/robot --demo
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
from typing import Any

try:
    import websockets
except ImportError as exc:  # pragma: no cover
    raise SystemExit("Installez websockets d'abord : pip install websockets") from exc

DEFAULT_WS_URL = "ws://100.74.181.15:8000/ws/robot"


async def send_event(ws: Any, ev_type: str, payload: dict[str, Any]) -> None:
    await ws.send(json.dumps({"type": ev_type, "payload": payload}))


async def send_demo_initial_ai(ws: Any) -> None:
    """Exemple d'envoi d'observation Vision IA + paires E/X au démarrage."""
    await send_event(
        ws,
        "ai",
        {
            "obs_key": "obs-mustapha-live-01",
            "model": "U-Net++",
            "confidence": 0.96,
            "inference_ms": 28.4,
            "valid": True,
            "pairs": [
                {"stitch_id": 1, "E": {"x": 210, "y": 180}, "X": {"x": 265, "y": 180}, "admissible": True},
                {"stitch_id": 2, "E": {"x": 210, "y": 225}, "X": {"x": 265, "y": 225}, "admissible": True},
                {"stitch_id": 3, "E": {"x": 210, "y": 270}, "X": {"x": 265, "y": 270}, "admissible": True},
            ],
        },
    )


async def handle_execute_stitch(ws: Any, payload: dict[str, Any], demo: bool) -> None:
    """Point d'entrée ROS 2 / MoveIt : appelé dès que le Dashboard / WF03 autorise un point."""
    run_id = payload.get("run_id")
    stitch_id = payload.get("stitch_id", 1)
    pair = payload.get("pair")
    duration_s = float(payload.get("duration_s") or 2.5)
    print(f"[CMD] execute_stitch -> run_id={run_id}, stitch_id={stitch_id}, pair={pair}")

    # ------------------------------------------------------------------
    # TODO MUSTAPHA (ROS 2 réel) :
    #   1. Envoyer la trajectoire vers /joint_states / MoveIt pour `pair`
    #   2. Publier régulièrement `send_event(ws, "joints", {...})`
    #   3. Envoyer `send_event(ws, "stitch_done", {...})` à la fin du point
    # ------------------------------------------------------------------
    if demo:
        steps = 12
        for i in range(1, steps + 1):
            t = i / steps
            j1 = round(25.0 * math.sin(t * math.pi), 2)
            j2 = round(-18.0 * t, 2)
            j3 = round(42.0 * t, 2)
            await send_event(
                ws,
                "joints",
                {
                    "position": [j1, j2, j3, 0.0, 20.0 * t, 0.0],
                    "unit": "deg",
                    "gripper": 0.35 if t < 0.8 else 0.75,
                    "arm_state_label": f"ROS 2 exécution point {stitch_id}",
                },
            )
            await asyncio.sleep(max(0.05, duration_s / steps))

        await send_event(
            ws,
            "stitch_done",
            {
                "run_id": run_id,
                "stitch_id": stitch_id,
                "status": "termine",
                "erreur_cible_mm": 0.32,
                "erreur_passage_mm": 0.24,
                "duree_s": round(duration_s, 2),
                "ouverture_avant_mm": 3.8,
                "ouverture_apres_mm": round(max(0.5, 3.8 - stitch_id * 1.05), 2),
            },
        )


async def handle_emergency_stop(ws: Any, payload: dict[str, Any], demo: bool) -> None:
    """Arrêt d'urgence immédiat reçu depuis le Dashboard ou WF04 (M07)."""
    print(f"[URGENCE] emergency_stop reçu : {payload}")
    # TODO MUSTAPHA (ROS 2 réel) : stopper immédiatement le contrôleur / moteurs,
    # puis confirmer l'arrêt réel :
    if demo:
        await send_event(
            ws,
            "stop_confirmed",
            {"confirmed": True, "motif": "Arrêt matériel confirmé via ROS 2"},
        )


async def heartbeat_loop(ws: Any) -> None:
    while True:
        await asyncio.sleep(15)
        await send_event(ws, "ping", {})


async def run_client(url: str, demo: bool) -> None:
    while True:
        try:
            print(f"[WS] Connexion à {url} ...")
            async with websockets.connect(url, ping_interval=20, ping_timeout=20) as ws:
                print("[WS] Connecté au Dashboard SurgiSuture AI (Tailscale).")
                if demo:
                    await send_demo_initial_ai(ws)
                hb_task = asyncio.create_task(heartbeat_loop(ws))
                try:
                    async for raw in ws:
                        msg = json.loads(raw)
                        ev_type = msg.get("type")
                        payload = msg.get("payload") or {}
                        if ev_type == "welcome":
                            print(f"[WS] Welcome : run_id={payload.get('run_id')}, stitch_id={payload.get('stitch_id')}")
                        elif ev_type == "execute_stitch":
                            await handle_execute_stitch(ws, payload, demo=demo)
                        elif ev_type == "emergency_stop":
                            await handle_emergency_stop(ws, payload, demo=demo)
                        elif ev_type == "error":
                            print(f"[WS ERREUR] {msg.get('detail')}")
                        elif ev_type in ("ack", "pong"):
                            continue
                        else:
                            print(f"[WS INFO] {msg}")
                finally:
                    hb_task.cancel()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"[WS] Déconnecté ({exc}) · nouvelle tentative dans 3 s...")
            await asyncio.sleep(3)


def main() -> None:
    parser = argparse.ArgumentParser(description="Client WebSocket Tailscale SurgiSuture AI (ROS 2 / Mustapha)")
    parser.add_argument("--url", default=DEFAULT_WS_URL, help=f"URL WebSocket passerelle (défaut: {DEFAULT_WS_URL})")
    parser.add_argument("--demo", action="store_true", help="Active l'envoi simulé de joints + stitch_done + stop_confirmed")
    args = parser.parse_args()
    try:
        asyncio.run(run_client(args.url, demo=args.demo))
    except KeyboardInterrupt:
        print("\n[WS] Arrêt client.")


if __name__ == "__main__":
    main()
