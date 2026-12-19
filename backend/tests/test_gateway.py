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
    assert stop["confirmed"] is False  # P0-1 : pas d'auto-confirmation sans accusé robot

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
    app.state.gateway.simulate = True  # valeurs de démo (0,25 mm…) autorisées uniquement en simulateur explicite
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
    assert r_stop.json()["arret_confirme"] is False  # P0-1 : pas d'accusé robot → non confirmé
    assert r_stop.json()["auto_resume_allowed"] is False
    assert r_stop.json()["next_point_blocked"] is True
    assert client.get("/api/snapshot").json()["stop"]["confirmed"] is False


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
        assert snap["connections"][2]["state"] != "connecte"  # P0-4 : socket ouvert ≠ joint_states frais

        # Heartbeat ping -> pong
        ws.send_json({"type": "ping", "payload": {}})
        assert ws.receive_json()["type"] == "pong"

        # Envoi joints ROS 2 (4-DOF natif et rétrocompatibilité 6-DOF hérité)
        ws.send_json({"type": "joints", "payload": {"position": [0.5, 0.0, 0.0, 0.15], "unit": "rad"}})
        ack_j = ws.receive_json()
        assert ack_j == {"type": "ack", "event": "joints", "ok": True}
        assert len(client.get("/api/snapshot").json()["twin"]["joints_deg"]) == 4
        assert abs(client.get("/api/snapshot").json()["twin"]["joints_deg"][0] - 28.647889) < 0.01
        assert client.get("/api/snapshot").json()["connections"][2]["state"] == "connecte"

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
        assert client.get("/api/snapshot").json()["stop"]["confirmed"] is False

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


EXPIRED = "2000-01-01T00:00:00Z"


def test_m07_stop_fail_closed_until_robot_ack_then_explicit_rearm() -> None:
    client = TestClient(create_app())
    client.post("/api/session/start?nb_points=3")
    assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 200

    with client.websocket_connect("/ws/robot") as ws:
        assert ws.receive_json()["type"] == "welcome"

        # 1. Arrêt demandé sans accusé : confirmed=False, point suivant bloqué
        stop = client.post("/api/stop").json()["stop"]
        assert ws.receive_json()["type"] == "emergency_stop"
        assert stop["requested_at"] is not None
        assert stop["confirmed"] is False
        assert stop["next_point_blocked"] is True
        assert stop["auto_resume_allowed"] is False

        # Réarmement refusé tant que le robot n'a pas accusé
        assert client.post("/api/rearm").status_code == 409
        assert client.get("/api/snapshot").json()["stop"]["next_point_blocked"] is True

        # 2. Accusé robot corrélé : confirmed=True, toujours bloqué
        ws.send_json({"type": "stop_confirmed", "payload": {"confirmed": True, "motif": "freins ROS 2"}})
        assert ws.receive_json() == {"type": "ack", "event": "stop_confirmed", "ok": True}
        stop = client.get("/api/snapshot").json()["stop"]
        assert stop["confirmed"] is True
        assert stop["next_point_blocked"] is True
        assert stop["auto_resume_allowed"] is False

        # 3. Nouvel accord M04 refusé tant que non réarmé ; l'exécution reste interdite
        assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 403
        assert client.get("/api/snapshot").json()["stop"]["next_point_blocked"] is True
        assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 403

        # 4. Réarmement explicite → verrou levé, nouvel accord accepté
        r_rearm = client.post("/api/rearm?operateur=hajar")
        assert r_rearm.status_code == 200
        stop = r_rearm.json()["stop"]
        assert stop["requested_at"] is None
        assert stop["confirmed"] is None
        assert stop["next_point_blocked"] is False
        assert stop["auto_resume_allowed"] is False
        assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 200
        assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 200


def test_m07_ack_without_pending_stop_is_ignored() -> None:
    client = TestClient(create_app())
    client.post("/api/session/start?nb_points=3")
    with client.websocket_connect("/ws/robot") as ws:
        ws.receive_json()
        ws.send_json({"type": "stop_confirmed", "payload": {"confirmed": True}})
        assert ws.receive_json() == {"type": "ack", "event": "stop_confirmed", "ok": True}
    stop = client.get("/api/snapshot").json()["stop"]
    assert stop["confirmed"] is None
    assert stop["requested_at"] is None


def test_m04_expired_agreement_is_refused_server_side() -> None:
    app = create_app()
    client = TestClient(app)
    gw = app.state.gateway

    # Expiré à la réception : décision convertie en « expire », refusée (409), exécution interdite
    client.post("/api/session/start?nb_points=3")
    gw.snap.auth.expire_a = EXPIRED
    assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 409
    snap = client.get("/api/snapshot").json()
    assert snap["auth"]["decision"] == "expire"
    assert snap["auth"]["authorized_stitch_id"] is None
    assert snap["incidents"][0]["type"] == "delai_depasse"
    assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 403

    # Expiré à la consommation : accord valide puis périmé avant l'exécution
    client.post("/api/session/start?nb_points=3")
    assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 200
    gw.snap.auth.expire_a = EXPIRED
    assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 403
    snap = client.get("/api/snapshot").json()
    assert snap["auth"]["decision"] == "expire"
    assert snap["twin"]["suture_progress"] == 0.0


def test_wf03_live_without_fresh_measure_invents_nothing() -> None:
    client = TestClient(create_app())  # simulate=False par défaut = LIVE (G07)
    client.post("/api/session/start?nb_points=3")

    # WF01 #06 : aucune caméra fraîche → pas de stream_ok / valide inventés
    obs = client.get("/suture/observation?stitch_id=1").json()
    assert obs["stream_ok"] is False and obs["valide"] is False
    assert obs["timestamp"] is None and obs["age_image_s"] is None

    # WF03 #05 : exécution sans mesure robot → None partout, valide faux
    assert client.post("/api/auth/decision", json={"decision": "autorise"}).status_code == 200
    r = client.post("/suture/execute_stitch", json={"stitch_id": 1, "duration_s": 0.01})
    assert r.status_code == 200
    body = r.json()
    assert body["statut"] == "mesure_non_recue" and body["resultat"] == "en_attente"
    assert body["valide"] is False and body["mesure_fraiche"] is False
    assert body["erreur_cible_mm"] is None and body["erreur_passage_mm"] is None
    assert body["opening_before_mm"] is None and body["collision"] is None
    ex = client.get("/api/snapshot").json()["execution"]
    assert ex["erreur_cible_mm"] is None and ex["erreur_passage_mm"] is None

    # WF03 #11 : réobservation sans mesure → pas d'ouverture inventée, valide faux
    reobs = client.get("/suture/reobserve?stitch_id=1").json()
    assert reobs["opening_after_mm"] is None
    assert reobs["stream_ok"] is False and reobs["valide"] is False

    # Une vraie image fraîche + observation IA valide → observation honnêtement valide
    client.post("/api/ingest/camera", json={"source": "rgb"})
    client.post("/api/ingest/ai", json={"obs_key": "obs-live-1", "valid": True})
    obs = client.get("/suture/observation?stitch_id=1").json()
    assert obs["stream_ok"] is True and obs["valide"] is True
    assert obs["age_image_s"] is not None and obs["age_image_s"] <= 2.0


def test_ros2_connection_waits_for_fresh_joint_states() -> None:
    app = create_app()
    client = TestClient(app)
    gw = app.state.gateway

    def ros2() -> dict:
        conn = client.get("/api/snapshot").json()["connections"][2]
        assert conn["id"] == "ros2"
        return conn

    # Exécution du jumeau local ≠ ROS 2 connecté
    client.post("/api/session/start?nb_points=3")
    client.post("/api/auth/decision", json={"decision": "autorise"})
    assert client.post("/api/stitch/execute?duration_s=0.01").status_code == 200
    assert ros2()["state"] != "connecte"

    with client.websocket_connect("/ws/robot") as ws:
        ws.receive_json()  # welcome
        # Socket ouvert + pose jumeau locale : toujours en attente
        assert ros2()["state"] != "connecte"
        assert "attente" in ros2()["detail"]
        client.post("/api/twin/pose", json={"suture_progress": 2.0})
        assert ros2()["state"] != "connecte"

        # /joint_states frais reçu du client robot → connecté
        ws.send_json({"type": "joints", "payload": {"position": [0.1, 0.0, 0.0, 0.0], "unit": "rad"}})
        assert ws.receive_json() == {"type": "ack", "event": "joints", "ok": True}
        assert ros2()["state"] == "connecte"

        # Plus de joint_states depuis > 3 s → retour « en attente »
        gw._last_joint_states_mono -= 10.0
        stale = ros2()
        assert stale["state"] != "connecte"
        assert "attente" in stale["detail"]

def test_isaac_screens_isolated_cache(monkeypatch):
    import base64
    import time

    app = create_app(simulate=False)
    client = TestClient(app)
    path = "/api/isaac-screens/"
    before = client.get("/api/snapshot").json()
    baseline = client.get("/suture/reobserve").json()
    now = time.monotonic()
    assert client.get(path + "table.jpg").status_code == 204
    jpeg = bytes.fromhex("ffd8ffe00010")
    png = bytes.fromhex("89504e470d0a1a0a")
    payload = {"wall_data_url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode(),
               "table_data_url": "data:image/png;base64," + base64.b64encode(png).decode(),
               "wall_title": "Vision"}
    assert client.post("/api/ingest/isaac-screens", json=payload).is_success
    assert client.post("/api/ingest/isaac-screens", json={**payload, "table_data_url":"bad"}).status_code == 422
    meta = client.get(path + "meta").json()
    assert meta["wall_seq"] == meta["table_seq"] == 1 and meta["wall_title"] == "Vision"
    for key, data, mime in (("wall", jpeg, "image/jpeg"), ("table", png, "image/png")):
        r = client.get(path + key + ".jpg")
        assert r.status_code == 200 and r.content == data and r.headers["content-type"] == mime
    after = client.get("/api/snapshot").json()
    assert (after["camera"], after["visionImages"]) == (before["camera"], before["visionImages"])
    assert client.get("/suture/reobserve").json()["valide"] == baseline["valide"]
    monkeypatch.setattr(time, "monotonic", lambda: now + 30)
    assert client.get(path + "wall.jpg").status_code == 204
