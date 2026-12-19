"""Application FastAPI SURGISUTURE AI (Passerelle Phase 2 : REST + WebSocket /ws/twin)."""

from __future__ import annotations

import asyncio
import hmac
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from typing import Literal
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware

from .schemas import (
    AdapterId,
    AdapterTogglePayload,
    CameraFramePayload,
    HajarExecuteStitchPayload,
    HajarPresentOperatorPayload,
    HajarStopConfirmPayload,
    HajarWebhookPayload,
    IncidentPayload,
    MustaphaAiPayload,
    OperatorDecisionPayload,
    RobotStitchDonePayload,
    RobotStopConfirmedPayload,
    Ros2JointsPayload,
    SurgiSnapshot,
    TwinPoseCommand,
    WorkflowConfigPayload,
)
from .state import GatewayState, utc_iso


class IsaacScreenPayload(BaseModel):
    wall_data_url: str | None = Field(None, max_length=546160)
    table_data_url: str | None = Field(None, max_length=546160)
    wall_title: str | None = Field(None, max_length=128)
    wall_badge: str | None = Field(None, max_length=128)
    wall_footer: str | None = Field(None, max_length=192)


def create_app(gateway_state: GatewayState | None = None, simulate: bool | None = None) -> FastAPI:
    state = gateway_state or GatewayState()
    if simulate is not None:
        state.simulate = simulate

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        async def _ros2_watchdog() -> None:
            # P0-4 : repasse ros2 « en attente » quand /joint_states n'arrive plus (> 3 s).
            while True:
                await asyncio.sleep(1.0)
                if state.refresh_ros2_freshness():
                    await state.broadcast()

        watchdog = asyncio.create_task(_ros2_watchdog())
        try:
            yield
        finally:
            watchdog.cancel()
            if state._stitch_task and not state._stitch_task.done():
                state._stitch_task.cancel()

    app = FastAPI(
        title="SURGISUTURE AI — Passerelle Live",
        version="0.2.0",
        lifespan=lifespan,
    )
    app.state.gateway = state

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.post("/api/ingest/isaac-screens")
    async def ingest_screens(payload: IsaacScreenPayload):
        try:
            state.isaac_screens.ingest(payload.model_dump(exclude_none=True))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return {"ok": True}

    @app.get("/api/isaac-screens/meta")
    async def screens_meta():
        return state.isaac_screens.meta()

    @app.get("/api/isaac-screens/{name}.jpg")
    async def screen_image(name: Literal["wall", "table"]):
        cache = state.isaac_screens
        age = cache.age(name)
        if age is None or age > 15:
            return Response(status_code=204, headers={"Cache-Control": "no-store"})
        raw, mime, _ = cache.frames[name]
        return Response(raw, media_type=mime, headers={"Cache-Control": "no-store"})

    @app.get("/api/health")
    async def health() -> dict[str, object]:
        return {
            "ok": True,
            "run_id": state.snap.execution.run_id,
            "stitch_id": state.snap.execution.stitch_id,
            "f_automation_configured": bool(state.f_automation_base_url),
            "robot_ws_clients": state.robot_client_count,
        }

    @app.get("/api/snapshot", response_model=SurgiSnapshot)
    async def get_snapshot() -> SurgiSnapshot:
        state.refresh_ros2_freshness()
        return state.snap

    @app.post("/api/session/start", response_model=SurgiSnapshot)
    async def start_session(nb_points: int = 3, operateur: str = "op_demo") -> SurgiSnapshot:
        if nb_points < 1 or nb_points > 9:
            raise HTTPException(status_code=422, detail="nb_points doit être compris entre 1 et 9.")
        return await state.start_session(nb_points=nb_points, operateur=operateur)

    @app.post("/api/adapters/{adapter_id}", response_model=SurgiSnapshot)
    async def toggle_adapter(adapter_id: AdapterId, payload: AdapterTogglePayload) -> SurgiSnapshot:
        return await state.set_adapter_status(adapter_id, payload)

    @app.post("/api/twin/pose", response_model=SurgiSnapshot)
    async def set_twin_pose(payload: TwinPoseCommand) -> SurgiSnapshot:
        return await state.set_twin_pose(payload)

    @app.get("/api/twin/pose")
    async def get_twin_pose() -> dict[str, object]:
        return state.snap.twin.model_dump()

    @app.post("/api/auth/decision", response_model=SurgiSnapshot)
    async def operator_decision(payload: OperatorDecisionPayload) -> SurgiSnapshot:
        try:
            return await state.apply_operator_decision(payload)
        except ValueError as err:
            raise HTTPException(status_code=409, detail=str(err)) from err
        except PermissionError as err:
            # M04 « autorise » refusé tant que l'arrêt d'urgence verrouille le point suivant (réarmement requis).
            raise HTTPException(status_code=403, detail=str(err)) from err

    @app.post("/api/stitch/execute", response_model=SurgiSnapshot)
    async def execute_stitch(duration_s: float = 2.4) -> SurgiSnapshot:
        try:
            return await state.execute_authorized_stitch(duration_s=duration_s)
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err)) from err
        except RuntimeError as err:
            raise HTTPException(status_code=409, detail=str(err)) from err

    @app.post("/api/stop", response_model=SurgiSnapshot)
    async def emergency_stop(reason: str = "Arrêt demandé par l'opérateur") -> SurgiSnapshot:
        # M07 fail-closed : stop.confirmed reste False tant que le robot n'a pas accusé sur /ws/robot.
        return await state.trigger_emergency_stop(reason=reason)

    @app.post("/api/rearm", response_model=SurgiSnapshot)
    async def rearm(operateur: str = "op_demo", force: bool = False) -> SurgiSnapshot:
        """Réarmement explicite après arrêt d'urgence (nécessite l'accusé robot, sauf force=true journalisé)."""
        try:
            return await state.rearm(operateur=operateur, force=force)
        except ValueError as err:
            raise HTTPException(status_code=409, detail=str(err)) from err

    # --- Endpoints d'ingestion équipe (Mustapha IA, ROS 2 / Blender, Incidents) ---

    @app.post("/api/ingest/ai", response_model=SurgiSnapshot)
    async def ingest_ai(payload: MustaphaAiPayload) -> SurgiSnapshot:
        return await state.ingest_mustapha_ai(payload)

    @app.post("/api/ingest/joints", response_model=SurgiSnapshot)
    async def ingest_joints(payload: Ros2JointsPayload) -> SurgiSnapshot:
        return await state.ingest_ros2_joints(payload)

    @app.post("/api/ingest/camera", response_model=SurgiSnapshot)
    async def ingest_camera(payload: CameraFramePayload) -> SurgiSnapshot:
        return await state.ingest_camera_frame(payload)

    @app.post("/api/ingest/incident", response_model=SurgiSnapshot)
    async def ingest_incident(payload: IncidentPayload) -> SurgiSnapshot:
        return await state.add_incident(payload)

    def verify_webhook_auth(request: Request) -> None:
        """Exige Authorization: Bearer <F_AUTOMATION_SECRET> lorsque webhook_auth == 'bearer'."""
        if state.workflow_config.get("webhook_auth") != "bearer" or not state.f_automation_secret:
            return
        auth_header = request.headers.get("authorization", "")
        expected = f"Bearer {state.f_automation_secret}"
        if not hmac.compare_digest(auth_header, expected):
            raise HTTPException(status_code=401, detail="Jeton Bearer F-Automation manquant ou invalide.")

    # --- Webhooks F-Automation / n8n (Hajar · S4-08..S4-14) ---

    @app.get("/api/workflows/config")
    async def get_workflows_config() -> dict[str, object]:
        return {"config": state.workflow_config, "status": state.workflow_status}

    @app.post("/api/workflows/config")
    async def set_workflows_config(payload: WorkflowConfigPayload) -> dict[str, object]:
        cfg = await state.update_workflow_config(payload)
        return {"ok": True, "config": cfg}

    @app.post("/api/workflows/trigger-wf01")
    async def trigger_wf01(operateur: str = "hajar") -> dict[str, object]:
        return await state.trigger_wf01_fusion(operateur=operateur)

    @app.api_route("/api/webhooks/{webhook_name}", methods=["GET", "POST"])
    async def receive_webhook(
        webhook_name: str,
        payload: HajarWebhookPayload | None = None,
        _: None = Depends(verify_webhook_auth),
    ) -> dict[str, object]:
        return await state.handle_webhook(webhook_name, payload or HajarWebhookPayload())

    @app.post("/suture/announce")
    async def suture_announce(
        payload: HajarWebhookPayload,
        _: None = Depends(verify_webhook_auth),
    ) -> dict[str, object]:
        return await state.announce_session(payload)

    @app.get("/suture/observation")
    async def suture_observation(stitch_id: int = 1) -> dict[str, object]:
        return state.get_f_automation_observation(stitch_id=stitch_id)

    @app.get("/suture/targets")
    async def suture_targets(stitch_id: int = 1) -> dict[str, object]:
        return state.get_f_automation_targets(stitch_id=stitch_id)

    @app.post("/suture/present_operator")
    async def suture_present_operator(
        payload: HajarPresentOperatorPayload,
        _: None = Depends(verify_webhook_auth),
    ) -> dict[str, object]:
        return await state.present_operator(payload)

    @app.post("/suture/execute_stitch")
    async def suture_execute_stitch(
        payload: HajarExecuteStitchPayload | None = None,
        _: None = Depends(verify_webhook_auth),
    ) -> dict[str, object]:
        try:
            return await state.execute_f_automation_stitch(payload or HajarExecuteStitchPayload())
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err)) from err
        except (ValueError, RuntimeError) as err:
            raise HTTPException(status_code=409, detail=str(err)) from err

    @app.get("/suture/reobserve")
    async def suture_reobserve(stitch_id: int = 1) -> dict[str, object]:
        return state.get_f_automation_reobserve(stitch_id=stitch_id)

    @app.api_route("/suture/stop_confirm", methods=["GET", "POST"])
    async def suture_stop_confirm(
        payload: HajarStopConfirmPayload | None = None,
        _: None = Depends(verify_webhook_auth),
    ) -> dict[str, object]:
        return await state.confirm_stop_for_m07(payload or HajarStopConfirmPayload())

    # --- WebSocket temps réel vers le Dashboard 3D et Blender ---

    @app.websocket("/ws/twin")
    async def websocket_twin(ws: WebSocket, lite: bool = False) -> None:
        await ws.accept()
        queue: asyncio.Queue[SurgiSnapshot] = asyncio.Queue(maxsize=1)

        def _serialize(snap: SurgiSnapshot) -> dict[str, object]:
            return {"twin": snap.twin.model_dump()} if lite else snap.model_dump()

        async def _push(snap: SurgiSnapshot) -> None:
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            await queue.put(snap)

        unsub = state.subscribe(_push)
        try:
            await ws.send_json(_serialize(state.snap))

            async def _sender() -> None:
                while True:
                    snap = await queue.get()
                    await ws.send_json(_serialize(snap))

            send_task = asyncio.create_task(_sender())
            try:
                while True:
                    msg = await ws.receive_json()
                    if isinstance(msg, dict) and msg.get("type") in ("twin_pose", "twin_pose_v2"):
                        cmd = TwinPoseCommand.model_validate(msg.get("payload", {}))
                        await state.set_twin_pose(cmd)
            except WebSocketDisconnect:
                pass
            finally:
                send_task.cancel()
        finally:
            unsub()

    @app.websocket("/ws/robot")
    async def websocket_robot(ws: WebSocket) -> None:
        """Canal WebSocket bidirectionnel (Tailscale) entre la passerelle et ROS 2 / Mustapha."""
        await ws.accept()
        queue: asyncio.Queue[dict[str, object]] = asyncio.Queue(maxsize=32)

        async def _push_cmd(cmd: dict[str, object]) -> None:
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            await queue.put(cmd)

        unsub_robot = state.subscribe_robot(_push_cmd)
        await state.on_robot_connected()
        await ws.send_json(state.build_robot_welcome())

        async def _sender() -> None:
            while True:
                cmd = await queue.get()
                await ws.send_json(cmd)

        send_task = asyncio.create_task(_sender())
        try:
            while True:
                try:
                    msg = await ws.receive_json()
                    if not isinstance(msg, dict):
                        await ws.send_json({"type": "error", "detail": "Message JSON objet requis."})
                        continue
                    ev_type = msg.get("type")
                    payload = msg.get("payload") or {}
                    if ev_type == "ping":
                        await ws.send_json({"type": "pong", "ts": utc_iso()})
                    elif ev_type == "joints":
                        await state.ingest_ros2_joints(Ros2JointsPayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "joints", "ok": True})
                    elif ev_type == "ai":
                        await state.ingest_mustapha_ai(MustaphaAiPayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "ai", "ok": True})
                    elif ev_type == "camera":
                        await state.ingest_camera_frame(CameraFramePayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "camera", "ok": True})
                    elif ev_type == "incident":
                        await state.add_incident(IncidentPayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "incident", "ok": True})
                    elif ev_type == "stitch_done":
                        await state.apply_robot_stitch_done(RobotStitchDonePayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "stitch_done", "ok": True})
                    elif ev_type == "stop_confirmed":
                        await state.apply_robot_stop_confirmed(RobotStopConfirmedPayload.model_validate(payload))
                        await ws.send_json({"type": "ack", "event": "stop_confirmed", "ok": True})
                    else:
                        await ws.send_json({"type": "error", "detail": f"Type inconnu: {ev_type}"})
                except WebSocketDisconnect:
                    break
                except Exception as exc:
                    await ws.send_json({"type": "error", "detail": str(exc)})
        finally:
            send_task.cancel()
            unsub_robot()
            await state.on_robot_disconnected()

    return app


app = create_app()
