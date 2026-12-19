"""Tests unitaires et sécurité de la passerelle FastAPI SURGISUTURE AI."""

from fastapi.testclient import TestClient

from surgisuture_gateway.app import create_app


def test_health_and_initial_snapshot() -> None:
    client = TestClient(create_app())
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True

    snap = client.get("/api/snapshot").json()
    assert snap["stop"]["auto_resume_allowed"] is False
    assert snap["joints"]["names"] == [
        "J1_Pivot",
        "J2_Pivot",
        "J3_Pivot",
        "J6_Pivot",
    ]
    assert snap["connections"][4]["id"] == "gateway"
    assert snap["connections"][4]["state"] == "connecte"


def test_execution_requires_m04_authorization() -> None:
    client = TestClient(create_app())
    client.post("/api/session/start?nb_points=3")

    # Refusé tant que l'opérateur n'a pas autorisé le point courant (S5-11)
    r_denied = client.post("/api/stitch/execute?duration_s=0.01")
    assert r_denied.status_code == 403

    # Désalignement run_id / stitch_id refusé (portée stricte 1 point)
    r_bad = client.post("/api/auth/decision", json={"run_id": "autre-run", "decision": "autorise"})
    assert r_bad.status_code == 409

    # Autorisation valide pour le point courant -> exécution acceptée -> passe au point 2
    r_auth = client.post("/api/auth/decision", json={"decision": "autorise", "operateur": "hajar"})
    assert r_auth.status_code == 200
    assert r_auth.json()["auth"]["decision"] == "autorise"

    r_exec = client.post("/api/stitch/execute?duration_s=0.01")
    assert r_exec.status_code == 200
    body = r_exec.json()
    assert body["twin"]["suture_progress"] == 3.0
    assert body["execution"]["point_courant"] == 2
    assert body["auth"]["decision"] == "en_attente"

    # Impossible de relancer le point 2 sans nouvel accord opérateur (S5-11)
    assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 403


def test_emergency_stop_blocks_next_point_and_forbids_auto_resume() -> None:
    client = TestClient(create_app())
    client.post("/api/session/start?nb_points=3")
    client.post("/api/auth/decision", json={"decision": "autorise"})

    r_stop = client.post("/api/stop")
    assert r_stop.status_code == 200
    stop = r_stop.json()["stop"]
    assert stop["requested_at"] is not None
    assert stop["next_point_blocked"] is True
    assert stop["auto_resume_allowed"] is False

    # Exécution bloquée après arrêt d'urgence (S7-14)
    assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 403


def test_mustapha_ai_ros2_joints_and_hajar_webhooks() -> None:
    client = TestClient(create_app())

    r_ai = client.post(
        "/api/ingest/ai",
        json={
            "obs_key": "obs-mustapha-42",
            "model": "U-Net++",
            "confidence": 0.94,
            "inference_ms": 34.2,
            "valid": True,
            "detections": [{"id": "P01", "point": {"x": 0.5, "y": 0.25}, "confidence": 0.94}],
            "pairs": [
                {"stitch_id": 1, "E": {"x": 210, "y": 180}, "X": {"x": 270, "y": 180}, "admissible": True}
            ],
        },
    )
    assert r_ai.status_code == 200
    ai_snap = r_ai.json()
    assert ai_snap["observation"]["obs_key"] == "obs-mustapha-42"
    assert len(ai_snap["pairs"]["pairs"]) == 1
    assert ai_snap["connections"][1]["state"] == "connecte"

    # ROS 2 joint_states 4-DOF en radians -> conversion degrés pour le jumeau numérique
    r_j = client.post(
        "/api/ingest/joints",
        json={"position": [0.5, -0.4, 0.85, 0.1], "unit": "rad", "gripper": 0.45},
    )
    assert r_j.status_code == 200
    assert len(r_j.json()["twin"]["joints_deg"]) == 4
    assert abs(r_j.json()["twin"]["joints_deg"][0] - 28.647889) < 0.01
    assert abs(r_j.json()["twin"]["joints_deg"][3] - 5.729578) < 0.01
    assert r_j.json()["twin"]["gripper"] == 0.45

    # Rétrocompatibilité 6-DOF hérité [J1, J2, J3, J4, J5, J6] -> extrait [J1, J2, J3, J6]
    r_j6 = client.post(
        "/api/ingest/joints",
        json={"position": [0.25, -0.4, 0.85, 99.0, 99.0, 0.2], "unit": "rad", "gripper": 0.35},
    )
    assert r_j6.status_code == 200
    assert len(r_j6.json()["twin"]["joints_deg"]) == 4
    assert abs(r_j6.json()["twin"]["joints_deg"][0] - 14.323945) < 0.01
    assert abs(r_j6.json()["twin"]["joints_deg"][3] - 11.459156) < 0.01

    # Webhook Hajar F-Automation
    r_wh = client.post(
        "/api/webhooks/surgisuture-start",
        json={"run_id": "run-hajar-01", "stitch_id": 1, "step": "M01 initialisé"},
    )
    assert r_wh.status_code == 200
    assert r_wh.json()["run_id"] == "run-hajar-01"


def test_websocket_twin_stream() -> None:
    client = TestClient(create_app())
    with client.websocket_connect("/ws/twin") as ws:
        initial = ws.receive_json()
        assert initial["execution"]["run_id"] == "run-demo-01"
        ws.send_json({"type": "twin_pose", "payload": {"suture_progress": 4.5, "gripper": 0.2}})
        updated = ws.receive_json()
        assert updated["twin"]["suture_progress"] == 4.5
        assert updated["twin"]["gripper"] == 0.2


def test_f_automation_bridge_wf01_to_wf04_and_callback() -> None:
    app = create_app()
    callbacks: list[tuple[str, dict[str, object], dict[str, str]]] = []

    async def fake_poster(url: str, body: dict[str, object], headers: dict[str, str]) -> bool:
        callbacks.append((url, body, headers))
        return True

    app.state.gateway.outbound_poster = fake_poster
    app.state.gateway.f_automation_secret = "secret-test"
    client = TestClient(app)

    # 1. Config Workflows + Trigger WF01 Fusion AI
    r_cfg = client.post(
        "/api/workflows/config",
        json={
            "gateway_mode": "fastapi_live",
            "webhook_auth": "bearer",
            "age_mode": "service_2s",
            "m07_stop_policy": "arret_liste",
            "exec_timeout_ms": 45000,
            "m07_alert_channel": "slack",
            "f_automation_base_url": "https://stg-orch-api.abafusion.ai/webhook",
        },
    )
    assert r_cfg.status_code == 200
    assert r_cfg.json()["config"]["exec_timeout_ms"] == 45000

    r_wf01 = client.post("/api/workflows/trigger-wf01?operateur=hajar")
    assert r_wf01.status_code == 200
    assert r_wf01.json()["sent"] is True
    assert callbacks[-1][0] == "https://stg-orch-api.abafusion.ai/webhook/webhook-214bbc64-fade-4e45-8c52-fa1bf3f0a31e/surgisuture-start"
    assert callbacks[-1][1]["operateur"] == "hajar"

    # Auth Bearer exigée quand webhook_auth == "bearer"
    assert client.post("/suture/announce", json={"run_id": "run-x"}).status_code == 401
    auth_hdr = {"Authorization": "Bearer secret-test"}

    # 2. WF01 : Annonce + Lire observation (contrats exacts Hajar) -> remet suture_progress à 0.0
    r_ann = client.post(
        "/suture/announce",
        json={"run_id": "run-wf-test-01", "stitch_id": 1, "parametres": {"nb_points": 3}},
        headers=auth_hdr,
    )
    assert r_ann.status_code == 200
    assert client.get("/api/snapshot").json()["twin"]["suture_progress"] == 0.0
    obs = client.get("/suture/observation?stitch_id=1").json()
    assert obs["run_id"] == "run-wf-test-01"
    assert obs["edges"] == {"A": True, "B": True}
    assert obs["stream_ok"] is True and obs["timestamp"]

    # 3. WF02 : Lire cibles (pair.entry/exit en m) + Présenter + Callback "autorise"/"refuse"
    tgt = client.get("/suture/targets?stitch_id=1").json()
    assert tgt["visible"] is True and tgt["in_sutured_zone"] is False
    assert tgt["pair"]["entry"]["x_m"] > 0 and tgt["pair"]["exit"]["y_m"] > 0
    r_pres = client.post(
        "/suture/present_operator",
        json={
            "run_id": "run-wf-test-01",
            "stitch_id": 1,
            "repondre_a": "https://stg-orch-api.abafusion.ai/webhook/webhook-0b99759b-33d8-40b1-be34-0a84a692a342/m04-decision",
            "expire_a": "2099-01-01T00:00:00Z",
        },
        headers=auth_hdr,
    )
    assert r_pres.status_code == 200
    assert r_pres.json()["reply_url_registered"] is True

    # Décision opérateur depuis le dashboard -> déclenche callback sortant vers Fusion AI
    r_dec = client.post("/api/auth/decision", json={"run_id": "run-wf-test-01", "stitch_id": 1, "decision": "autorise", "operateur": "hajar"})
    assert r_dec.status_code == 200
    assert callbacks[-1][0] == "https://stg-orch-api.abafusion.ai/webhook/webhook-0b99759b-33d8-40b1-be34-0a84a692a342/m04-decision"
    assert callbacks[-1][1]["decision"] == "autorise"
    assert callbacks[-1][2]["Authorization"] == "Bearer secret-test"

    # 4. WF03 : /suture/execute_stitch (statut, opening_before_mm) + anti-rejeu + Réobserver
    r_exec = client.post("/suture/execute_stitch", json={"run_id": "run-wf-test-01", "stitch_id": 1, "duration_s": 0.01}, headers=auth_hdr)
    assert r_exec.status_code == 200
    exec_json = r_exec.json()
    assert exec_json["statut"] == "termine" and exec_json["status"] == "termine"
    assert exec_json["opening_before_mm"] is not None
    assert client.get("/api/snapshot").json()["twin"]["suture_progress"] == 3.0

    # Anti-rejeu strict sur le même point
    assert client.post("/suture/execute_stitch", json={"run_id": "run-wf-test-01", "stitch_id": 1, "duration_s": 0.01}, headers=auth_hdr).status_code == 409

    # Test refus opérateur sur point 2 -> envoie "refuse" (sans s final) vers Fusion AI
    client.post(
        "/suture/present_operator",
        json={"run_id": "run-wf-test-01", "stitch_id": 2, "expire_a": "2099-01-01T00:00:00Z"},
        headers=auth_hdr,
    )
    r_ref = client.post("/api/auth/decision", json={"run_id": "run-wf-test-01", "stitch_id": 2, "decision": "refus", "operateur": "hajar"})
    assert r_ref.status_code == 200
    assert callbacks[-1][1]["decision"] == "refuse"

    reobs = client.get("/suture/reobserve?stitch_id=1").json()
    assert reobs["opening_after_mm"] > 0 and reobs["edges"] == {"A": True, "B": True}

    # 5. WF04 : GET /suture/stop_confirm (méthode GET utilisée par Hajar)
    r_stop = client.get("/suture/stop_confirm", headers=auth_hdr)
    assert r_stop.status_code == 200
    assert r_stop.json()["arret_confirme"] is True
    assert r_stop.json()["auto_resume_allowed"] is False


def test_compute_v3_pose_matches_blender_keyframes() -> None:
    from surgisuture_gateway.state import compute_v3_pose

    j0, g0 = compute_v3_pose(0.0)
    assert j0 == [0.0, 0.0, 0.0, 0.0]
    assert g0 == 0.3

    j9, g9 = compute_v3_pose(9.0)
    assert len(j9) == 4
    assert -90.0 <= j9[0] <= 90.0
    assert -90.0 <= j9[1] <= 90.0
    assert -90.0 <= j9[2] <= 120.0
    assert -90.0 <= j9[3] <= 90.0
    assert g9 == 0.0


def test_websocket_robot_tailscale_bidirectional() -> None:
    client = TestClient(create_app())
    client.post("/api/session/start?nb_points=3&operateur=mustapha")

    with client.websocket_connect("/ws/robot") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "welcome"
        assert welcome["payload"]["nb_points"] == 3

        health = client.get("/api/health").json()
        assert health["robot_ws_clients"] == 1

        snap = client.get("/api/snapshot").json()
        assert snap["connections"][2]["state"] == "connecte"

        # Heartbeat ping -> pong
        ws.send_json({"type": "ping", "payload": {}})
        assert ws.receive_json()["type"] == "pong"

        # Envoi joints ROS 2 (4-DOF natif et rétrocompatibilité 6-DOF hérité)
        ws.send_json({"type": "joints", "payload": {"position": [0.5, 0.0, 0.0, 0.15], "unit": "rad"}})
        ack_j = ws.receive_json()
        assert ack_j == {"type": "ack", "event": "joints", "ok": True}
        assert len(client.get("/api/snapshot").json()["twin"]["joints_deg"]) == 4
        assert abs(client.get("/api/snapshot").json()["twin"]["joints_deg"][0] - 28.647889) < 0.01

        ws.send_json({"type": "joints", "payload": {"position": [0.5, 0.0, 0.0, 0.0, 0.0, 0.25], "unit": "rad"}})
        assert ws.receive_json() == {"type": "ack", "event": "joints", "ok": True}
        assert abs(client.get("/api/snapshot").json()["twin"]["joints_deg"][3] - 14.323945) < 0.01

        # Envoi observation IA Mustapha (sans champ confidence -> optionnel)
        ws.send_json({
            "type": "ai",
            "payload": {
                "obs_key": "obs-ws-01",
                "valid": True,
                "pairs": [{"stitch_id": 1, "E": {"x": 200, "y": 175}, "X": {"x": 260, "y": 175}, "admissible": True}],
            },
        })
        assert ws.receive_json() == {"type": "ack", "event": "ai", "ok": True}
        assert client.get("/api/snapshot").json()["observation"]["obs_key"] == "obs-ws-01"

        # Envoi caméra Logitech C920 RGB ("source": "rgb")
        ws.send_json({
            "type": "camera",
            "payload": {"source": "rgb", "fps": 15.0, "resolution": {"w": 640, "h": 480}},
        })
        assert ws.receive_json() == {"type": "ack", "event": "camera", "ok": True}
        assert client.get("/api/snapshot").json()["camera"]["source"] == "rgb"

        # Type inconnu -> erreur structurée sans couper le WebSocket
        ws.send_json({"type": "unknown_cmd", "payload": {}})
        err = ws.receive_json()
        assert err["type"] == "error"

        # Autorisation + exécution point -> le robot reçoit execute_stitch
        client.post("/api/auth/decision", json={"decision": "autorise", "operateur": "hajar"})
        client.post("/api/stitch/execute?duration_s=0.01")
        cmd_exec = ws.receive_json()
        assert cmd_exec["type"] == "execute_stitch"
        assert cmd_exec["payload"]["stitch_id"] == 1
        assert cmd_exec["payload"]["pair"]["E"]["x"] == 200

        # Robot renvoie stitch_done
        ws.send_json({"type": "stitch_done", "payload": {"stitch_id": 1, "status": "termine", "erreur_cible_mm": 0.42}})
        assert ws.receive_json() == {"type": "ack", "event": "stitch_done", "ok": True}
        assert client.get("/api/snapshot").json()["execution"]["erreur_cible_mm"] == 0.42

        # Arrêt d'urgence -> le robot reçoit emergency_stop puis confirme stop_confirmed
        client.post("/api/stop", json={})
        cmd_stop = ws.receive_json()
        assert cmd_stop["type"] == "emergency_stop"

        ws.send_json({"type": "stop_confirmed", "payload": {"confirmed": True, "motif": "freins ROS 2 activés"}})
        assert ws.receive_json() == {"type": "ack", "event": "stop_confirmed", "ok": True}
        assert client.get("/api/snapshot").json()["stop"]["confirmed"] is True

    assert client.get("/api/health").json()["robot_ws_clients"] == 0


def test_websocket_twin_lite_mode() -> None:
    client = TestClient(create_app())
    with client.websocket_connect("/ws/twin?lite=1") as ws:
        initial = ws.receive_json()
        assert set(initial.keys()) == {"twin"}
        assert initial["twin"]["suture_progress"] == 0.0
        ws.send_json({"type": "twin_pose_v2", "payload": {"joints_deg": [10.0, -20.0, 35.0, 5.0], "suture_progress": 5.2, "gripper": 0.4}})
        updated = ws.receive_json()
        assert set(updated.keys()) == {"twin"}
        assert updated["twin"]["joints_deg"] == [10.0, -20.0, 35.0, 5.0]
        assert updated["twin"]["suture_progress"] == 5.2
        assert updated["twin"]["gripper"] == 0.4
