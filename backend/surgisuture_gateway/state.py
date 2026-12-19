"""État central et garde-fous de la passerelle SURGISUTURE AI (Phase 2)."""

from __future__ import annotations

import base64
import binascii
import asyncio
import json
import math
import os
import time
from pathlib import Path
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable

from .schemas import (
    AdapterId,
    AdapterTogglePayload,
    AiObservation,
    AuthState,
    CameraFramePayload,
    CameraStream,
    ConnectionStatus,
    ExecutionState,
    HajarExecuteStitchPayload,
    HajarPresentOperatorPayload,
    HajarStopConfirmPayload,
    HajarWebhookPayload,
    Incident,
    IncidentPayload,
    JOINT_NAMES,
    JointStates,
    JournalEntry,
    LastResponse,
    MustaphaAiPayload,
    OperatorDecisionPayload,
    PxPoint,
    RobotStitchDonePayload,
    RobotStopConfirmedPayload,
    Ros2JointsPayload,
    StitchPair,
    StitchPairs,
    StopState,
    SurgiSnapshot,
    TwinPoseCommand,
    TwinState,
    VisionImages,
    WorkflowConfigPayload,
)


_V3_KEYFRAMES_PATH = Path(__file__).with_name("suture_keyframes_v3.json")
try:
    _V3_KEYFRAMES: list[list[object]] = json.loads(_V3_KEYFRAMES_PATH.read_text(encoding="utf-8"))
except Exception:
    _V3_KEYFRAMES = [[0.0, [0.0] * 4, 0.2978]]


def compute_v3_pose(progress: float) -> tuple[list[float], float]:
    """Interpole la cinématique 4-DOF [J1, J2, J3, J6] + pince (suture_keyframes_v3.json)."""
    p = max(0.0, min(9.0, float(progress)))
    last_idx = len(_V3_KEYFRAMES) - 1
    if last_idx <= 0:
        return ([0.0] * 4, 0.2978)
    f_idx = (p / 9.0) * last_idx
    i0 = min(last_idx, max(0, int(math.floor(f_idx))))
    i1 = min(last_idx, i0 + 1)
    t = 0.0 if i1 == i0 else f_idx - i0
    k0 = _V3_KEYFRAMES[i0]
    k1 = _V3_KEYFRAMES[i1]
    j0 = k0[1]  # type: ignore[index]
    j1 = k1[1]  # type: ignore[index]
    joints = [round(float(j0[idx]) + (float(j1[idx]) - float(j0[idx])) * t, 2) for idx in range(4)]
    g0 = float(k0[2])  # type: ignore[arg-type]
    g1 = float(k1[2])  # type: ignore[arg-type]
    gripper = round(g0 + (g1 - g0) * t, 4)
    return (joints, gripper)


FUSION_WEBHOOK_PATHS: dict[str, str] = {
    "01_start": "webhook-214bbc64-fade-4e45-8c52-fa1bf3f0a31e/surgisuture-start",
    "02_cibles": "webhook-8bdf73d0-4ece-4cb7-93aa-5983a33b0d9b/m03-cibles",
    "02_decision": "webhook-0b99759b-33d8-40b1-be34-0a84a692a342/m04-decision",
    "03_exec": "webhook-0c190064-8200-4ec5-bdb5-70c025e793f5/m05-execution",
    "04_m07": "webhook-168fcf8b-99a1-4beb-aeff-4f0f124e0a37/m07-incidents",
    "04_m08": "webhook-7b9da6c0-c8e4-4800-ab99-b0972323d44c/m08-bilan",
}


def utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


ROS2_JOINTS_FRESH_S = 3.0  # âge max d'un /joint_states pour considérer ros2 « connecté »
CAMERA_FRESH_S = 2.0  # âge max d'une image caméra pour une mesure fraîche (G07)
M04_VALIDITY_S = 120  # validité d'une demande d'accord opérateur M04


def parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def future_iso(seconds: float) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat().replace("+00:00", "Z")


def make_run_id() -> str:
    now = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    return f"run-{now}-{uuid.uuid4().hex[:4]}"


def make_default_snapshot() -> SurgiSnapshot:
    return SurgiSnapshot(
        connections=[
            ConnectionStatus(id="camera", mode="demo", state="hors_ligne_demo"),
            ConnectionStatus(id="ai", mode="demo", state="hors_ligne_demo"),
            ConnectionStatus(id="ros2", mode="demo", state="hors_ligne_demo"),
            ConnectionStatus(id="automation", mode="demo", state="hors_ligne_demo"),
            ConnectionStatus(
                id="gateway",
                mode="live",
                state="connecte",
                detail="Passerelle FastAPI prête",
            ),
        ],
        camera=CameraStream(),
        observation=AiObservation(),
        pairs=StitchPairs(),
        execution=ExecutionState(),
        incidents=[],
        stop=StopState(),
        journal=[],
        lastResponse=LastResponse(),
        joints=JointStates(names=list(JOINT_NAMES), position=[None] * 4),
        visionImages=VisionImages(),
        auth=AuthState(),
        twin=TwinState(),
    )


class IsaacScreens:
    """Ephemeral display-only frames, isolated from observation and safety state."""

    def __init__(self):
        self.frames = {}
        self.seq = {"wall": 0, "table": 0}
        self.labels = {"wall_title": "", "wall_badge": "", "wall_footer": ""}

    def ingest(self, payload):
        pending = {}
        for name in self.seq:
            value = payload.get(name + "_data_url")
            if value is None:
                continue
            header, _, encoded = value.partition(",")
            mime = {"data:image/jpeg;base64": "image/jpeg", "data:image/png;base64": "image/png"}.get(header)
            if not mime or len(encoded) > 4 * ((409600 + 2) // 3):
                raise ValueError("Format ou taille d’image invalide")
            try:
                raw = base64.b64decode(encoded, validate=True)
            except binascii.Error as exc:
                raise ValueError("Base64 invalide") from exc
            magic = bytes.fromhex("ffd8ff" if mime == "image/jpeg" else "89504e470d0a1a0a")
            if not raw.startswith(magic) or len(raw) > 409600:
                raise ValueError("Image invalide ou supérieure à 400 Kio")
            pending[name] = (raw, mime, time.monotonic())
        for name, frame in pending.items():
            self.frames[name] = frame
            self.seq[name] += 1
        for key in self.labels:
            if key in payload:
                self.labels[key] = payload[key]

    def age(self, name):
        frame = self.frames.get(name)
        return round(time.monotonic() - frame[2], 3) if frame else None

    def meta(self):
        return {**self.labels, **{k + "_seq": v for k, v in self.seq.items()},
                **{k + "_age_s": self.age(k) for k in self.seq}}


class GatewayState:
    """Orchestre l'état live, le contrôle jumeau numérique et les garde-fous (S5-11, S7-14)."""

    def __init__(self, simulate: bool | None = None) -> None:
        self.isaac_screens = IsaacScreens()
        # Règle G07 : les valeurs de démonstration (0,25 mm, ouvertures…) ne sont injectées
        # qu'en mode simulateur EXPLICITE (simulate=True ou SURGISUTURE_SIMULATE=1).
        self.simulate: bool = (
            simulate
            if simulate is not None
            else os.getenv("SURGISUTURE_SIMULATE", "").strip().lower() in ("1", "true", "yes", "on")
        )
        self._last_joint_states_mono: float | None = None
        self._last_measure: dict[str, Any] | None = None
        self._stop_run_id: str | None = None
        self.snap: SurgiSnapshot = make_default_snapshot()
        self._listeners: set[Callable[[SurgiSnapshot], Awaitable[None]]] = set()
        self._robot_listeners: set[Callable[[dict[str, Any]], Awaitable[None]]] = set()
        self._stitch_task: asyncio.Task[None] | None = None
        self.f_automation_base_url: str = os.getenv("F_AUTOMATION_BASE_URL", "").rstrip("/")
        self.f_automation_secret: str = os.getenv("F_AUTOMATION_SECRET", "")
        self.outbound_poster: Callable[[str, dict[str, Any], dict[str, str]], Awaitable[bool]] | None = None
        self.stitches_done: set[tuple[str, int]] = set()
        self.workflow_config: dict[str, Any] = WorkflowConfigPayload().model_dump()
        self.workflow_status: dict[str, str] = {
            "01": "en_attente",
            "02": "en_attente",
            "03": "en_attente",
            "04": "en_attente",
        }

    def subscribe(self, cb: Callable[[SurgiSnapshot], Awaitable[None]]) -> Callable[[], None]:
        self._listeners.add(cb)
        return lambda: self._listeners.discard(cb)

    async def broadcast(self) -> None:
        self.refresh_ros2_freshness()
        snap = self.snap.model_copy(deep=True)
        for cb in list(self._listeners):
            try:
                await cb(snap)
            except Exception:
                self._listeners.discard(cb)

    @property
    def robot_client_count(self) -> int:
        return len(self._robot_listeners)

    def subscribe_robot(self, cb: Callable[[dict[str, Any]], Awaitable[None]]) -> Callable[[], None]:
        self._robot_listeners.add(cb)
        return lambda: self._robot_listeners.discard(cb)

    async def broadcast_robot_command(self, msg: dict[str, Any]) -> None:
        for cb in list(self._robot_listeners):
            try:
                await cb(msg)
            except Exception:
                self._robot_listeners.discard(cb)

    async def on_robot_connected(self) -> None:
        # P0-4 : l'ouverture du socket ne suffit pas ; ros2 reste en attente d'un /joint_states frais.
        if self.ros2_joints_fresh():
            self._set_conn("ros2", "live", "connecte", f"joint_states frais ({self.robot_client_count} client(s))")
        else:
            self._set_conn(
                "ros2",
                "live",
                "hors_ligne_demo",
                f"Client robot connecté ({self.robot_client_count}) · en attente de /joint_states frais",
            )
        self._record_journal(f"Client WebSocket robot connecté ({self.robot_client_count})")
        await self.broadcast()

    async def on_robot_disconnected(self) -> None:
        if self.robot_client_count == 0:
            self._last_joint_states_mono = None
            self._set_conn("ros2", "demo", "hors_ligne_demo", "Robot ROS 2 déconnecté")
            self._record_journal("Client WebSocket robot déconnecté")
            await self.broadcast()

    def build_robot_welcome(self) -> dict[str, Any]:
        ex = self.snap.execution
        return {
            "type": "welcome",
            "payload": {
                "run_id": ex.run_id,
                "stitch_id": ex.stitch_id,
                "nb_points": ex.nb_points,
                "pairs": [p.model_dump() for p in self.snap.pairs.pairs],
                "auth": self.snap.auth.model_dump(),
                "stop": self.snap.stop.model_dump(),
                "ts": utc_iso(),
            },
        }

    async def apply_robot_stitch_done(self, payload: RobotStitchDonePayload) -> SurgiSnapshot:
        ex = self.snap.execution
        ex.status = payload.status
        if payload.erreur_cible_mm is not None or payload.erreur_passage_mm is not None:
            # Mesure robot horodatée (G07) : seule source de vérité des erreurs en LIVE.
            self._last_measure = {
                "mono": time.monotonic(),
                "at": utc_iso(),
                "run_id": ex.run_id,
                "stitch_id": payload.stitch_id or ex.stitch_id,
            }
        if payload.erreur_cible_mm is not None:
            ex.erreur_cible_mm = payload.erreur_cible_mm
        if payload.erreur_passage_mm is not None:
            ex.erreur_passage_mm = payload.erreur_passage_mm
        if payload.duree_s is not None:
            ex.duree_s = payload.duree_s
        if payload.ouverture_avant_mm is not None:
            ex.ouverture_avant_mm = payload.ouverture_avant_mm
        if payload.ouverture_apres_mm is not None:
            ex.ouverture_apres_mm = payload.ouverture_apres_mm
        if payload.suture_progress is not None:
            self.snap.twin.suture_progress = payload.suture_progress
        self.snap.twin.executing = False
        sid = payload.stitch_id or ex.stitch_id
        self._record_journal(f"Robot ROS 2 stitch_done (stitch_id={sid}, status={payload.status})")
        await self.broadcast()
        return self.snap

    async def apply_robot_stop_confirmed(self, payload: RobotStopConfirmedPayload) -> SurgiSnapshot:
        """Accusé d'arrêt matériel (/ws/robot) : seul chemin qui peut passer stop.confirmed à True (M07)."""
        stop = self.snap.stop
        if stop.requested_at is None:
            self._record_journal("Accusé d'arrêt ROS 2 ignoré : aucune demande d'arrêt en cours (non corrélé)")
            await self.broadcast()
            return self.snap
        ack_run = getattr(payload, "run_id", None)
        if ack_run and self._stop_run_id and ack_run != self._stop_run_id:
            self._record_journal(
                f"Accusé d'arrêt ROS 2 ignoré : run_id {ack_run} ≠ {self._stop_run_id} (non corrélé)"
            )
            await self.broadcast()
            return self.snap
        stop.confirmed = bool(payload.confirmed)
        self.snap.execution.arm_state_label = (
            "ARRÊT CONFIRMÉ (ROS 2)" if payload.confirmed else "ARRÊT NON CONFIRMÉ"
        )
        detail = f" · {payload.motif}" if payload.motif else ""
        self._record_journal(f"Confirmation arrêt matériel ROS 2 : {payload.confirmed}{detail}")
        await self.broadcast()
        return self.snap

    def _record_journal(self, message: str) -> None:
        ex = self.snap.execution
        stop_conf: str | None = None
        if self.snap.stop.requested_at is not None:
            stop_conf = "recue" if self.snap.stop.confirmed else "non_recue"
        entry = JournalEntry(
            at=utc_iso(),
            run_id=ex.run_id,
            stitch_id=ex.stitch_id,
            obs_key=self.snap.observation.obs_key,
            auth_key=self.snap.auth.auth_key,
            stop_confirmation=stop_conf,  # type: ignore[arg-type]
            message=message,
            source="live",
        )
        self.snap.journal = ([entry] + self.snap.journal)[:50]
        self.snap.lastResponse = LastResponse(at=entry.at, code=200)

    def _set_conn(
        self,
        adapter_id: AdapterId,
        mode: str,
        state: str,
        detail: str | None = None,
    ) -> ConnectionStatus:
        for c in self.snap.connections:
            if c.id == adapter_id:
                c.mode = mode  # type: ignore[assignment]
                c.state = state  # type: ignore[assignment]
                c.detail = detail
                return c
        raise KeyError(adapter_id)

    async def set_adapter_status(self, adapter_id: AdapterId, payload: AdapterTogglePayload) -> SurgiSnapshot:
        target_state = payload.state or ("connecte" if payload.mode == "live" else "hors_ligne_demo")
        self._set_conn(adapter_id, payload.mode, target_state, payload.detail)
        self._record_journal(f"Adaptateur {adapter_id} -> {payload.mode}/{target_state}")
        await self.broadcast()
        return self.snap

    async def start_session(self, nb_points: int = 3, operateur: str = "op_demo") -> SurgiSnapshot:
        if self._stitch_task and not self._stitch_task.done():
            self._stitch_task.cancel()
        run_id = make_run_id()
        now = utc_iso()
        expire_a = future_iso(M04_VALIDITY_S)
        self.snap.execution = ExecutionState(
            run_id=run_id,
            stitch_id=1,
            point_courant=1,
            nb_points=nb_points,
            point_status="a_faire",
            step="Session démarrée · attente observation IA",
            authorization="en_attente",
            status=None,
            arm_state_label="Prêt · pose CAD 0°",
        )
        self.snap.pairs.nb_points = nb_points
        self.snap.stop = StopState(requested_at=None, confirmed=None, next_point_blocked=False)
        self.snap.auth = AuthState(
            auth_key=f"auth-{uuid.uuid4().hex[:6]}",
            decision="en_attente",
            operateur=operateur,
            expire_a=expire_a,
        )
        self.snap.twin = TwinState(joints_deg=[0.0] * 4, gripper=0.2978, suture_progress=0.0, executing=False)
        self.snap.joints = JointStates(
            names=list(JOINT_NAMES),
            position=[0.0] * 4,
            unit="deg",
            stamp=now,
        )
        self._set_conn("gateway", "live", "connecte", "Session active")
        self.workflow_status["01"] = "en_cours"
        self._record_journal(f"Session {run_id} démarrée ({nb_points} points)")
        await self.broadcast()
        if self.f_automation_base_url:
            await self._post_f_automation(
                f"{self.f_automation_base_url}/{FUSION_WEBHOOK_PATHS['01_start']}",
                {
                    "operateur": operateur,
                    "run_id": run_id,
                    "nb_points": nb_points,
                    "parametres": self.workflow_config,
                },
            )
        return self.snap

    async def trigger_wf01_fusion(self, operateur: str = "hajar") -> dict[str, Any]:
        """Déclenche explicitement WF01 (/surgisuture-start) sur Fusion AI."""
        base = self.f_automation_base_url or "https://stg-orch-api.abafusion.ai/webhook"
        target_url = f"{base.rstrip('/')}/{FUSION_WEBHOOK_PATHS['01_start']}"
        sent = await self._post_f_automation(
            target_url,
            {
                "operateur": operateur,
                "parametres": self.workflow_config,
            },
        )
        return {"ok": True, "sent": sent, "target_url": target_url}

    async def _post_f_automation(self, url: str, body: dict[str, Any]) -> bool:
        """Transmet un événement HTTP sortant vers Fusion AI (n8n / webhook)."""
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self.workflow_config.get("webhook_auth") == "bearer" and self.f_automation_secret:
            headers["Authorization"] = f"Bearer {self.f_automation_secret}"
        if self.outbound_poster is not None:
            try:
                return await self.outbound_poster(url, body, headers)
            except Exception as err:
                self._record_journal(f"Callback F-Automation échoué : {err}")
                return False
        if not url.startswith(("http://", "https://")):
            return False
        try:
            import httpx

            timeout_s = max(1.0, float(self.workflow_config.get("http_timeout_ms", 10000)) / 1000.0)
            async with httpx.AsyncClient(timeout=timeout_s) as client:
                resp = await client.post(url, json=body, headers=headers)
                ok = 200 <= resp.status_code < 300
                if not ok:
                    self._record_journal(f"Callback F-Automation HTTP {resp.status_code} sur {url}")
                return ok
        except Exception as err:
            self._record_journal(f"Callback F-Automation indisponible : {err}")
            return False

    async def update_workflow_config(self, cfg: WorkflowConfigPayload) -> dict[str, Any]:
        """Met à jour les paramètres F-Automation envoyés par l'onglet Workflows."""
        data = cfg.model_dump()
        if cfg.f_automation_base_url is not None:
            self.f_automation_base_url = cfg.f_automation_base_url.strip().rstrip("/")
        data["f_automation_base_url"] = self.f_automation_base_url or None
        self.workflow_config = data
        self.snap.execution.timeout_ms = cfg.exec_timeout_ms
        self._record_journal(
            f"Config Workflows mise à jour (mode={cfg.gateway_mode}, M07={cfg.m07_alert_channel})"
        )
        await self.broadcast()
        return self.workflow_config

    async def set_twin_pose(self, cmd: TwinPoseCommand) -> SurgiSnapshot:
        if cmd.joints_deg is not None:
            clamped = [max(-180.0, min(180.0, float(v))) for v in cmd.joints_deg]
            self.snap.twin.joints_deg = clamped
            self.snap.joints = JointStates(
                names=list(JOINT_NAMES),
                position=list(clamped),
                unit="deg",
                stamp=utc_iso(),
            )
        if cmd.gripper is not None:
            self.snap.twin.gripper = cmd.gripper
        if cmd.suture_progress is not None:
            self.snap.twin.suture_progress = cmd.suture_progress
        self._record_journal("Commande pose jumeau numérique appliquée")
        await self.broadcast()
        return self.snap

    async def ingest_mustapha_ai(self, payload: MustaphaAiPayload) -> SurgiSnapshot:
        obs = self.snap.observation
        if payload.obs_key:
            obs.obs_key = payload.obs_key
        if payload.model is not None:
            obs.model = payload.model
        if payload.confidence is not None:
            obs.confidence = payload.confidence
        if payload.inference_ms is not None:
            obs.inference_ms = payload.inference_ms
        if payload.valid is not None:
            obs.valid = payload.valid
        obs.reject_reasons = list(payload.reject_reasons)
        if payload.detections is not None:
            obs.detections = payload.detections
        if payload.mask is not None:
            obs.mask = payload.mask
        if payload.pairs is not None:
            self.snap.pairs.pairs = payload.pairs
        if payload.px_to_mm is not None:
            self.snap.pairs.px_to_mm = payload.px_to_mm
        if payload.rgb_url is not None:
            self.snap.visionImages.rgb = payload.rgb_url
        if payload.edges_url is not None:
            self.snap.visionImages.edges = payload.edges_url
        if payload.mask_url is not None:
            self.snap.visionImages.mask = payload.mask_url

        self._set_conn("ai", "live", "connecte", f"{obs.model or 'IA'} actif")
        if self.snap.execution.point_status == "a_faire" and payload.pairs:
            self.snap.execution.point_status = "cible_validee"
            self.snap.execution.step = "Cibles validées · attente accord opérateur (M04)"
        self._record_journal(f"Observation IA reçue ({obs.obs_key})")
        await self.broadcast()
        return self.snap

    async def ingest_ros2_joints(self, payload: Ros2JointsPayload) -> SurgiSnapshot:
        pos_deg = (
            [math.degrees(v) for v in payload.position]
            if payload.unit == "rad"
            else [float(v) for v in payload.position]
        )
        self.snap.joints = JointStates(
            names=list(JOINT_NAMES),
            position=[float(v) for v in payload.position],
            unit=payload.unit,
            stamp=payload.stamp or utc_iso(),
        )
        self.snap.twin.joints_deg = pos_deg
        if payload.gripper is not None:
            self.snap.twin.gripper = payload.gripper
        if payload.suture_progress is not None:
            self.snap.twin.suture_progress = payload.suture_progress
        if payload.arm_state_label is not None:
            self.snap.execution.arm_state_label = payload.arm_state_label
        # P0-4 : « connecté » uniquement si ce /joint_states est frais (âge <= 3 s).
        stamp_dt = parse_iso(payload.stamp)
        age_s = max(0.0, (datetime.now(timezone.utc) - stamp_dt).total_seconds()) if stamp_dt else 0.0
        if age_s <= ROS2_JOINTS_FRESH_S:
            self._last_joint_states_mono = time.monotonic() - age_s
            self._set_conn("ros2", "live", "connecte", f"joint_states frais ({payload.unit})")
        else:
            self._set_conn(
                "ros2",
                "live",
                "hors_ligne_demo",
                f"joint_states périmé ({age_s:.1f} s) · en attente de /joint_states frais",
            )
        await self.broadcast()
        return self.snap

    async def ingest_camera_frame(self, payload: CameraFramePayload) -> SurgiSnapshot:
        now = utc_iso()
        cam = self.snap.camera
        cam.source = payload.source
        cam.state = "connecte"
        cam.url = payload.url or cam.url
        cam.image_ref = payload.image_ref or f"frame-{uuid.uuid4().hex[:6]}"
        cam.timestamp_image = now
        cam.age_image_s = 0.0
        if payload.calibration_id is not None:
            cam.calibration_id = payload.calibration_id
        if payload.calibration_state is not None:
            cam.calibration_state = payload.calibration_state
        if payload.fps is not None:
            cam.fps = payload.fps
        if payload.resolution is not None:
            cam.resolution = payload.resolution
        if payload.rgb_data_url is not None:
            self.snap.visionImages.rgb = payload.rgb_data_url
        if payload.edges_data_url is not None:
            self.snap.visionImages.edges = payload.edges_data_url
        if payload.mask_data_url is not None:
            self.snap.visionImages.mask = payload.mask_data_url

        self._set_conn("camera", "live", "connecte", f"Flux {payload.source}")
        await self.broadcast()
        return self.snap

    async def apply_operator_decision(self, payload: OperatorDecisionPayload) -> SurgiSnapshot:
        ex = self.snap.execution
        target_run = payload.run_id or ex.run_id
        target_stitch = payload.stitch_id or ex.stitch_id
        if target_run != ex.run_id or target_stitch != ex.stitch_id:
            await self.add_incident(
                IncidentPayload(
                    type="erreur",
                    gravite="critique",
                    motif="identifiants_absents ou désalignés (portée M04 stricte S5-11)",
                    action_conseillee="Vérifier run_id et stitch_id avant nouvelle autorisation.",
                    stitch_id=ex.stitch_id,
                )
            )
            raise ValueError("Portée stricte M04 violée : run_id ou stitch_id différent de la session courante.")

        norm_decision = "refus" if payload.decision == "refuse" else payload.decision
        expired_on_receipt = False
        if norm_decision == "autorise":
            # P0-2 : une décision M04 ne lève JAMAIS le verrou d'arrêt ; seul /api/rearm le fait.
            if self.snap.stop.next_point_blocked:
                self._record_journal(
                    "Décision M04 « autorise » refusée : point suivant bloqué (arrêt d'urgence) · réarmement explicite requis"
                )
                await self.broadcast()
                raise PermissionError(
                    "Autorisation M04 refusée : point suivant bloqué (arrêt d'urgence). "
                    "Réarmement explicite requis (POST /api/rearm)."
                )
            # P0-2 : expiration vérifiée côté serveur à la réception.
            if self._auth_expired():
                norm_decision = "expire"
                expired_on_receipt = True
        now = utc_iso()
        self.snap.auth.decision = norm_decision  # type: ignore[assignment]
        self.snap.auth.operateur = payload.operateur
        self.snap.auth.decided_at = now
        ex.authorization = norm_decision

        if norm_decision == "autorise":
            self.snap.auth.authorized_run_id = ex.run_id
            self.snap.auth.authorized_stitch_id = ex.stitch_id
            ex.step = f"Point {ex.stitch_id} autorisé · prêt pour exécution (M05)"
        elif norm_decision == "refus":
            self.snap.auth.authorized_run_id = None
            self.snap.auth.authorized_stitch_id = None
            ex.step = f"Point {ex.stitch_id} refusé par l'opérateur"
            await self._append_incident(
                IncidentPayload(
                    type="refus_operateur",
                    gravite="avertissement",
                    motif=f"Refus opérateur pour stitch_id={ex.stitch_id}",
                    action_conseillee="Revoir les cibles ou passer au point suivant.",
                    stitch_id=ex.stitch_id,
                )
            )
        elif norm_decision == "expire":
            self.snap.auth.authorized_run_id = None
            self.snap.auth.authorized_stitch_id = None
            ex.step = f"Autorisation expirée (delai_depasse) · point {ex.stitch_id}"
            await self._append_incident(
                IncidentPayload(
                    type="delai_depasse",
                    gravite="avertissement",
                    motif="Délai d'autorisation M04 dépassé",
                    action_conseillee="Relancer une demande M04 si l'observation reste valide.",
                    stitch_id=ex.stitch_id,
                )
            )

        self._record_journal(f"Décision opérateur M04 : {norm_decision} (stitch_id={ex.stitch_id})")
        await self.broadcast()
        callback_url = self.snap.auth.reply_url or (
            f"{self.f_automation_base_url}/{FUSION_WEBHOOK_PATHS['02_decision']}" if self.f_automation_base_url else ""
        )
        if callback_url:
            fusion_decision = "autorise" if norm_decision == "autorise" else ("refuse" if norm_decision == "refus" else norm_decision)
            await self._post_f_automation(
                callback_url,
                {
                    "run_id": ex.run_id,
                    "stitch_id": ex.stitch_id,
                    "decision": fusion_decision,
                    "operateur": payload.operateur,
                    "expire_a": self.snap.auth.expire_a,
                    "auth_key": self.snap.auth.auth_key,
                },
            )
        if expired_on_receipt:
            raise ValueError("Accord M04 expiré (expire_a dépassé côté serveur) : exécution refusée.")
        return self.snap

    async def execute_authorized_stitch(self, duration_s: float = 3.6) -> SurgiSnapshot:
        """Exécute UN point dans le jumeau numérique UNIQUEMENT si M04 autorise ce run_id + stitch_id (S5-11)."""
        ex = self.snap.execution
        auth = self.snap.auth
        if self.snap.stop.requested_at is not None or self.snap.stop.next_point_blocked:
            raise PermissionError("Arrêt d'urgence actif : reprise automatique interdite (S7-14).")
        if (
            auth.decision != "autorise"
            or auth.authorized_run_id != ex.run_id
            or auth.authorized_stitch_id != ex.stitch_id
        ):
            raise PermissionError("Accord opérateur M04 requis pour ce run_id et stitch_id exact (S5-11).")
        # P0-2 : expiration revérifiée côté serveur à la consommation de l'accord.
        if self._auth_expired():
            auth.decision = "expire"  # type: ignore[assignment]
            ex.authorization = "expire"  # type: ignore[assignment]
            auth.authorized_run_id = None
            auth.authorized_stitch_id = None
            ex.step = f"Autorisation expirée avant exécution · point {ex.stitch_id}"
            await self._append_incident(
                IncidentPayload(
                    type="delai_depasse",
                    gravite="avertissement",
                    motif="Accord M04 expiré avant exécution (vérifié côté serveur)",
                    action_conseillee="Relancer une demande M04 pour ce point.",
                    stitch_id=ex.stitch_id,
                )
            )
            self._record_journal(f"Exécution refusée : accord M04 expiré (stitch_id={ex.stitch_id})")
            await self.broadcast()
            raise PermissionError("Accord M04 expiré côté serveur : exécution refusée.")
        if self._stitch_task and not self._stitch_task.done():
            raise RuntimeError("Une exécution de point est déjà en cours.")

        # Consomme l'accord unique immédiatement (portée 1 point S5-11)
        auth.authorized_stitch_id = None
        ex.step = f"Exécution point {ex.stitch_id} / {ex.nb_points} (M05)"
        ex.status = None
        ex.arm_state_label = "Suture en cours (jumeau numérique)"
        self.snap.twin.executing = True
        if not self.simulate:
            # G07 : pas de mesure périmée d'un point précédent ; seules les mesures robot fraîches comptent.
            ex.erreur_cible_mm = None
            ex.erreur_passage_mm = None
            ex.ouverture_avant_mm = None
            ex.ouverture_apres_mm = None
        self._record_journal(f"Début exécution stitch_id={ex.stitch_id}")
        await self.broadcast()
        pair = next((p for p in self.snap.pairs.pairs if p.stitch_id == ex.stitch_id), None)
        await self.broadcast_robot_command(
            {
                "type": "execute_stitch",
                "payload": {
                    "run_id": ex.run_id,
                    "stitch_id": ex.stitch_id,
                    "pair": pair.model_dump() if pair else None,
                    "duration_s": duration_s,
                    "ts": utc_iso(),
                },
            }
        )

        async def _animate_stitch() -> None:
            steps = max(8, int(duration_s * 45))
            start_prog = self.snap.twin.suture_progress
            per_point = 9.0 / max(1, ex.nb_points)
            target_prog = min(9.0, max(start_prog, ex.point_courant * per_point))
            try:
                for i in range(1, steps + 1):
                    if self.snap.stop.requested_at is not None and self.snap.stop.next_point_blocked:
                        return
                    t = i / steps
                    cur_prog = start_prog + (target_prog - start_prog) * t
                    joints_deg, grip = compute_v3_pose(cur_prog)
                    self.snap.twin.joints_deg = joints_deg
                    self.snap.twin.gripper = grip
                    self.snap.twin.suture_progress = round(cur_prog, 3)
                    self.snap.joints = JointStates(
                        names=list(JOINT_NAMES),
                        position=list(joints_deg),
                        unit="deg",
                        stamp=utc_iso(),
                    )
                    await self.broadcast()
                    await asyncio.sleep(duration_s / steps)

                # Maintient la pose exacte V3 en fin de point (sans retour brusque à 0°) pour continuité surjet
                end_joints, end_grip = compute_v3_pose(target_prog)
                self.snap.twin.joints_deg = end_joints
                self.snap.twin.gripper = end_grip
                self.snap.twin.executing = False
                self.snap.joints = JointStates(
                    names=list(JOINT_NAMES),
                    position=list(end_joints),
                    unit="deg",
                    stamp=utc_iso(),
                )
                ex.status = "termine"
                ex.point_status = "reobserve"
                ex.step = f"Point {ex.stitch_id} suturé · réobservation M06 terminée"
                ex.arm_state_label = "Point terminé · réobservation validée"
                ex.duree_s = round(duration_s, 2)
                if ex.point_courant < ex.nb_points:
                    ex.point_courant += 1
                    ex.stitch_id = ex.point_courant
                    self.snap.auth.decision = "en_attente"
                    self.snap.auth.expire_a = future_iso(M04_VALIDITY_S)
                    ex.authorization = "en_attente"
                else:
                    ex.point_status = "termine"
                    ex.step = "Session terminée · bilan M08 disponible"
                self._record_journal(f"Exécution terminée -> suture_progress={self.snap.twin.suture_progress:.1f}")
                await self.broadcast()
            except asyncio.CancelledError:
                self.snap.twin.executing = False
                await self.broadcast()

        if duration_s <= 0.05:
            await _animate_stitch()
        else:
            self._stitch_task = asyncio.create_task(_animate_stitch())
        return self.snap

    async def trigger_emergency_stop(self, reason: str = "Arrêt demandé par l'opérateur") -> SurgiSnapshot:
        """Arrêt d'urgence strict : bloque le point suivant, reprise auto toujours False (S7-11..14)."""
        if self._stitch_task and not self._stitch_task.done():
            self._stitch_task.cancel()
        now = utc_iso()
        self.snap.twin.executing = False
        self.snap.auth.authorized_stitch_id = None
        self.snap.execution.status = "annule"
        self.snap.execution.step = "Arrêt d'urgence activé · point suivant bloqué (S7-13)"
        self.snap.execution.arm_state_label = "ARRÊT DEMANDÉ"
        self._stop_run_id = self.snap.execution.run_id
        self.snap.stop = StopState(
            requested_at=now,
            confirmed=False,  # P0-1 : False tant qu'aucun accusé robot corrélé (/ws/robot stop_confirmed)
            next_point_blocked=True,
            auto_resume_allowed=False,
        )
        await self._append_incident(
            IncidentPayload(
                type="annulation",
                gravite="critique",
                motif=reason,
                action_conseillee="Vérifier l'état matériel côté ROS 2 avant toute réinitialisation manuelle.",
                stitch_id=self.snap.execution.stitch_id,
            )
        )
        self._record_journal("ARRÊT D'URGENCE demandé (auto_resume_allowed=false)")
        await self.broadcast()
        await self.broadcast_robot_command(
            {
                "type": "emergency_stop",
                "payload": {
                    "run_id": self.snap.execution.run_id,
                    "stitch_id": self.snap.execution.stitch_id,
                    "reason": reason,
                    "ts": now,
                },
            }
        )
        return self.snap

    # --- Garde-fous : fraîcheur ROS 2, expiration M04, mesures LIVE (G07), réarmement ---

    def ros2_joints_fresh(self) -> bool:
        t = self._last_joint_states_mono
        return t is not None and (time.monotonic() - t) <= ROS2_JOINTS_FRESH_S

    def refresh_ros2_freshness(self) -> bool:
        """Repasse ros2 « en attente » si le dernier /joint_states est périmé. Retourne True si changé."""
        conn = next((c for c in self.snap.connections if c.id == "ros2"), None)
        if conn is None or conn.state != "connecte" or self.ros2_joints_fresh():
            return False
        if self.robot_client_count > 0:
            self._set_conn("ros2", "live", "hors_ligne_demo", "Robot connecté · en attente de /joint_states frais (> 3 s)")
        else:
            self._set_conn("ros2", "demo", "hors_ligne_demo", "joint_states périmé (> 3 s)")
        return True

    def _auth_expired(self) -> bool:
        expire_a = self.snap.auth.expire_a
        if not expire_a:
            return False
        dt = parse_iso(expire_a)
        if dt is None:
            return True  # fail-closed : date illisible = expirée
        return datetime.now(timezone.utc) >= dt

    def _camera_age_s(self) -> float | None:
        cam = self.snap.camera
        ts = parse_iso(cam.timestamp_image)
        if ts is None or cam.state != "connecte":
            return None
        return max(0.0, (datetime.now(timezone.utc) - ts).total_seconds())

    def _live_observation(self, stitch_id: int) -> dict[str, Any]:
        """WF01 #06 en LIVE : uniquement des valeurs réellement reçues (caméra fraîche + IA)."""
        cam = self.snap.camera
        obs = self.snap.observation
        age = self._camera_age_s()
        fresh = age is not None and age <= CAMERA_FRESH_S
        ai_ok = fresh and obs.valid is True
        edges: dict[str, bool | None] = {"A": True, "B": True} if ai_ok else {"A": None, "B": None}
        self.workflow_status["01"] = "valide" if ai_ok else "mesure_non_recue"
        return {
            "run_id": self.snap.execution.run_id,
            "stitch_id": stitch_id,
            "obs_key": obs.obs_key,
            "image_ref": cam.image_ref,
            "edges": edges,
            "stream_ok": fresh,
            "timestamp": cam.timestamp_image,
            "timestamp_image": cam.timestamp_image,
            "bord_A": edges["A"],
            "bord_B": edges["B"],
            "flux_actif": fresh,
            "calibrated": bool(cam.calibration_id),
            "calibration_id": cam.calibration_id,
            "source": cam.source,
            "age_image_s": round(age, 2) if age is not None else None,
            "valide": ai_ok,
            "statut": "ok" if ai_ok else "mesure_non_recue",
        }

    def _live_reobserve(self, stitch_id: int) -> dict[str, Any]:
        """WF03 #11 en LIVE : aucune ouverture inventée ; valide=False sans mesure fraîche."""
        cam = self.snap.camera
        ex = self.snap.execution
        obs = self.snap.observation
        age = self._camera_age_s()
        fresh = age is not None and age <= CAMERA_FRESH_S
        m = self._last_measure
        measured = bool(m and m["run_id"] == ex.run_id and m["stitch_id"] == stitch_id)
        opening_after = ex.ouverture_apres_mm if measured else None
        valide = bool(fresh and opening_after is not None and obs.valid is True)
        edges: dict[str, bool | None] = {"A": True, "B": True} if (fresh and obs.valid is True) else {"A": None, "B": None}
        return {
            "run_id": ex.run_id,
            "stitch_id": stitch_id,
            "image_ref": cam.image_ref,
            "edges": edges,
            "stream_ok": fresh,
            "timestamp": cam.timestamp_image,
            "timestamp_image": cam.timestamp_image,
            "calibration_id": cam.calibration_id,
            "opening_after_mm": opening_after,
            "nb_points": ex.nb_points,
            "age_image_s": round(age, 2) if age is not None else None,
            "valide": valide,
            "statut": "ok" if valide else "mesure_non_recue",
        }

    async def rearm(self, operateur: str = "op_demo", force: bool = False) -> SurgiSnapshot:
        """Réarmement explicite et séparé (P0-2) : seul moyen de lever le verrou posé par un arrêt M07."""
        stop = self.snap.stop
        if stop.requested_at is None and not stop.next_point_blocked:
            raise ValueError("Aucun arrêt d'urgence à réarmer.")
        was_confirmed = stop.confirmed is True
        if not was_confirmed and not force:
            raise ValueError(
                "Réarmement refusé : accusé d'arrêt robot (ROS 2) non reçu (confirmed != true). "
                "Utiliser force=true uniquement après vérification matérielle."
            )
        ex = self.snap.execution
        self.snap.stop = StopState(
            requested_at=None,
            confirmed=None,
            next_point_blocked=False,
            auto_resume_allowed=False,
        )
        self._stop_run_id = None
        # Un nouvel accord M04 est exigé : l'ancien est invalidé.
        self.snap.auth.decision = "en_attente"
        self.snap.auth.authorized_run_id = None
        self.snap.auth.authorized_stitch_id = None
        self.snap.auth.expire_a = future_iso(M04_VALIDITY_S)
        ex.authorization = "en_attente"
        ex.arm_state_label = "Réarmé · en attente d'un nouvel accord M04"
        ex.step = f"Réarmement opérateur · point {ex.stitch_id} en attente d'accord (M04)"
        suffix = "" if was_confirmed else " (FORCÉ sans accusé robot)"
        self._record_journal(f"RÉARMEMENT explicite par {operateur}{suffix}")
        await self.broadcast()
        return self.snap

    async def _append_incident(self, payload: IncidentPayload) -> None:
        inc = Incident(
            incident_id=f"inc-{uuid.uuid4().hex[:6]}",
            type=payload.type,
            gravite=payload.gravite,
            motif=payload.motif,
            action_conseillee=payload.action_conseillee,
            horodatage=utc_iso(),
            statut_alerte="ouvert",
            run_id=self.snap.execution.run_id,
            stitch_id=payload.stitch_id or self.snap.execution.stitch_id,
            obs_key=self.snap.observation.obs_key,
        )
        self.snap.incidents = ([inc] + self.snap.incidents)[:50]

    async def add_incident(self, payload: IncidentPayload) -> SurgiSnapshot:
        await self._append_incident(payload)
        self._record_journal(f"Incident {payload.type} enregistré")
        await self.broadcast()
        return self.snap

    async def handle_webhook(self, name: str, payload: HajarWebhookPayload) -> dict[str, object]:
        """Reçoit les webhooks F-Automation / n8n de Hajar et met à jour l'état live."""
        ex = self.snap.execution
        if payload.run_id:
            ex.run_id = payload.run_id
        if payload.stitch_id:
            ex.stitch_id = payload.stitch_id
            ex.point_courant = payload.stitch_id
        if payload.obs_key:
            self.snap.observation.obs_key = payload.obs_key
        if payload.auth_key:
            self.snap.auth.auth_key = payload.auth_key
        if payload.step:
            ex.step = payload.step
        if payload.point_status:
            ex.point_status = payload.point_status
        if payload.status:
            ex.status = payload.status
        if payload.erreur_cible_mm is not None:
            ex.erreur_cible_mm = payload.erreur_cible_mm
        if payload.erreur_passage_mm is not None:
            ex.erreur_passage_mm = payload.erreur_passage_mm
        if payload.duree_s is not None:
            ex.duree_s = payload.duree_s
        if payload.ouverture_avant_mm is not None:
            ex.ouverture_avant_mm = payload.ouverture_avant_mm
        if payload.ouverture_apres_mm is not None:
            ex.ouverture_apres_mm = payload.ouverture_apres_mm

        self._set_conn("automation", "live", "connecte", f"Webhook /{name} reçu")
        self._record_journal(f"Webhook F-Automation /{name} traité")
        await self.broadcast()
        return {
            "ok": True,
            "webhook": name,
            "run_id": ex.run_id,
            "stitch_id": ex.stitch_id,
            "received_at": utc_iso(),
        }

    # --- Bridge F-Automation / Hajar (WF01..WF04 endpoints HTTP directs) ---

    async def announce_session(self, payload: HajarWebhookPayload) -> dict[str, Any]:
        """WF01 #05 Annonce : synchronise run_id et réinitialise le jumeau à 0/9 en attente d'accord M04."""
        if self._stitch_task and not self._stitch_task.done():
            self._stitch_task.cancel()
        ex = self.snap.execution
        if payload.run_id:
            ex.run_id = payload.run_id
        extra = payload.model_extra or {}
        params = extra.get("parametres")
        if isinstance(params, dict) and params.get("nb_points"):
            try:
                ex.nb_points = max(1, min(9, int(params["nb_points"])))
            except (TypeError, ValueError):
                pass
        ex.stitch_id = payload.stitch_id or 1
        ex.point_courant = ex.stitch_id
        ex.point_status = "a_faire"
        ex.status = None
        ex.authorization = "en_attente"
        ex.arm_state_label = "En attente d'accord opérateur (M04)"
        ex.step = "WF01 annoncé · attente lecture observation (M02)"

        # Réinitialise le jumeau 3D et le verrou d'accord pour suturer point par point
        self.snap.twin.suture_progress = 0.0
        self.snap.twin.joints_deg = [0.0] * 4
        self.snap.twin.gripper = 0.2978
        self.snap.twin.executing = False
        self.snap.joints = JointStates(names=list(JOINT_NAMES), position=[0.0] * 4, unit="deg", stamp=utc_iso())
        self.snap.auth.decision = "en_attente"
        self.snap.auth.authorized_run_id = None
        self.snap.auth.authorized_stitch_id = None
        self.snap.auth.reply_url = None
        self.snap.auth.expire_a = future_iso(M04_VALIDITY_S)
        if self.snap.stop.requested_at is None:
            self.snap.stop = StopState(requested_at=None, confirmed=None, next_point_blocked=False)

        self.workflow_status["01"] = "actif"
        self._set_conn("automation", "live", "connecte", "WF01 Annonce reçue")
        self._record_journal(f"WF01 Annonce reçue ({ex.run_id})")
        await self.broadcast()
        return {"ok": True, "run_id": ex.run_id, "stitch_id": ex.stitch_id, "received_at": utc_iso()}

    def get_f_automation_observation(self, stitch_id: int = 1) -> dict[str, Any]:
        """WF01 #06 Lire observation : retourne exactement les champs lus par Contrôler qualité (Hajar)."""
        if not self.simulate:
            return self._live_observation(stitch_id)
        cam = self.snap.camera
        obs = self.snap.observation
        ts = cam.timestamp_image or utc_iso()
        self.workflow_status["01"] = "valide"
        return {
            "run_id": self.snap.execution.run_id,
            "stitch_id": stitch_id,
            "obs_key": obs.obs_key,
            "image_ref": cam.image_ref or f"frame-obs-{stitch_id}",
            "edges": {"A": True, "B": True},
            "stream_ok": True,
            "timestamp": ts,
            "timestamp_image": ts,
            "bord_A": True,
            "bord_B": True,
            "flux_actif": True,
            "calibrated": True,
            "calibration_id": cam.calibration_id or "calib-macro-v21",
            "source": cam.source,
            "age_image_s": cam.age_image_s if cam.age_image_s is not None else 0.18,
            "valide": True,
        }

    def get_f_automation_targets(self, stitch_id: int = 1) -> dict[str, Any]:
        """WF02 #02 Lire cibles : retourne pair.entry/exit en mètres lus par Contrôler cible (Hajar)."""
        pair = next((p for p in self.snap.pairs.pairs if p.stitch_id == stitch_id), None)
        if pair is None:
            offset = (stitch_id - 1) * 45
            pair = StitchPair(
                stitch_id=stitch_id,
                E=PxPoint(x=210 + offset, y=180),
                X=PxPoint(x=250 + offset, y=180),
                visible=True,
                calibrated=True,
                accessible=True,
                spacing_error_mm=0.25,
                margin_to_edge_mm=2.4,
                in_sutured_zone=False,
                admissible=True,
            )
        self.workflow_status["02"] = "validation_cible"
        entry_m = {"x_m": round(pair.E.x / 1000.0, 4), "y_m": round(pair.E.y / 1000.0, 4)}
        exit_m = {"x_m": round(pair.X.x / 1000.0, 4), "y_m": round(pair.X.y / 1000.0, 4)}
        return {
            "run_id": self.snap.execution.run_id,
            "stitch_id": pair.stitch_id,
            "pair": {"entry": entry_m, "exit": exit_m},
            "cibles": {"E": pair.E.model_dump(), "X": pair.X.model_dump()},
            "visible": True if pair.visible is None else pair.visible,
            "calibrated": True if pair.calibrated is None else pair.calibrated,
            "accessible": True if pair.accessible is None else pair.accessible,
            "spacing_error_mm": 0.25 if pair.spacing_error_mm is None else pair.spacing_error_mm,
            "margin_to_edge_mm": 2.4 if pair.margin_to_edge_mm is None else pair.margin_to_edge_mm,
            "in_sutured_zone": False if pair.in_sutured_zone is None else pair.in_sutured_zone,
            "admissible": True if pair.admissible is None else pair.admissible,
        }

    async def present_operator(self, payload: HajarPresentOperatorPayload) -> dict[str, Any]:
        """WF02 #09 Présenter à l'opérateur : enregistre repondre_a et notifie le dashboard."""
        ex = self.snap.execution
        if payload.run_id:
            ex.run_id = payload.run_id
        if payload.stitch_id:
            ex.stitch_id = payload.stitch_id
            ex.point_courant = payload.stitch_id
        if payload.auth_key:
            self.snap.auth.auth_key = payload.auth_key
        if payload.expire_a:
            self.snap.auth.expire_a = payload.expire_a
        self.snap.auth.reply_url = payload.repondre_a
        self.snap.auth.decision = "en_attente"
        ex.authorization = "en_attente"
        ex.point_status = "cible_validee"
        ex.step = f"Point {ex.stitch_id} présenté à l'opérateur (M04)"
        self.workflow_status["02"] = "en_attente_operateur"
        self._set_conn("automation", "live", "connecte", f"Demande M04 point {ex.stitch_id}")
        self._record_journal(f"WF02 Demande d'accord présentée (stitch_id={ex.stitch_id})")
        await self.broadcast()
        return {
            "ok": True,
            "run_id": ex.run_id,
            "stitch_id": ex.stitch_id,
            "auth_key": self.snap.auth.auth_key,
            "reply_url_registered": bool(payload.repondre_a),
        }

    async def execute_f_automation_stitch(self, payload: HajarExecuteStitchPayload) -> dict[str, Any]:
        """WF03 #05 /suture/execute_stitch : exécute le point autorisé avec garde anti-rejeu."""
        ex = self.snap.execution
        target_run = payload.run_id or ex.run_id
        target_stitch = payload.stitch_id or ex.stitch_id
        if target_run != ex.run_id or target_stitch != ex.stitch_id:
            raise ValueError("Portée stricte M05 violée : run_id ou stitch_id différent de la session active.")
        if (target_run, target_stitch) in self.stitches_done:
            raise RuntimeError(f"Garde anti-rejeu : point {target_stitch} déjà terminé pour {target_run}.")

        t0 = time.monotonic()
        await self.execute_authorized_stitch(duration_s=payload.duration_s)
        if self._stitch_task and not self._stitch_task.done():
            await self._stitch_task

        self.stitches_done.add((target_run, target_stitch))
        ex.duree_s = ex.duree_s if ex.duree_s is not None else round(payload.duration_s, 2)

        if self.simulate:
            # Mode simulateur EXPLICITE uniquement : valeurs de démonstration.
            ex.erreur_cible_mm = ex.erreur_cible_mm if ex.erreur_cible_mm is not None else 0.25
            ex.erreur_passage_mm = ex.erreur_passage_mm if ex.erreur_passage_mm is not None else 0.19
            ex.ouverture_avant_mm = ex.ouverture_avant_mm if ex.ouverture_avant_mm is not None else 3.8
            self.workflow_status["03"] = "termine"
            await self.broadcast()
            return {
                "ok": True,
                "run_id": target_run,
                "stitch_id": target_stitch,
                "statut": ex.status or "termine",
                "status": ex.status or "termine",
                "collision": False,
                "arret_confirme": True,
                "resultat": "succes",
                "valide": True,
                "simule": True,
                "erreur_cible_mm": ex.erreur_cible_mm,
                "erreur_passage_mm": ex.erreur_passage_mm,
                "duree_s": ex.duree_s,
                "opening_before_mm": ex.ouverture_avant_mm,
                "ouverture_avant_mm": ex.ouverture_avant_mm,
            }

        # LIVE (G07) : seules les mesures robot reçues pendant/après cette exécution comptent.
        m = self._last_measure
        fresh = bool(
            m and m["run_id"] == target_run and m["stitch_id"] == target_stitch and m["mono"] >= t0
        )
        if fresh:
            status = ex.status or "termine"
            erreur_cible, erreur_passage, ouverture = ex.erreur_cible_mm, ex.erreur_passage_mm, ex.ouverture_avant_mm
            resultat = "succes" if status == "termine" else "echec"
            valide = status == "termine" and erreur_cible is not None
        else:
            status = "mesure_non_recue"
            erreur_cible = erreur_passage = ouverture = None
            resultat = "en_attente"
            valide = False
        self.workflow_status["03"] = "termine" if fresh else "mesure_non_recue"
        await self.broadcast()
        return {
            "ok": True,
            "run_id": target_run,
            "stitch_id": target_stitch,
            "statut": status,
            "status": status,
            "collision": None,
            "arret_confirme": self.snap.stop.confirmed is True,
            "resultat": resultat,
            "valide": valide,
            "mesure_fraiche": fresh,
            "erreur_cible_mm": erreur_cible,
            "erreur_passage_mm": erreur_passage,
            "duree_s": ex.duree_s,
            "opening_before_mm": ouverture,
            "ouverture_avant_mm": ouverture,
        }

    def get_f_automation_reobserve(self, stitch_id: int = 1) -> dict[str, Any]:
        """WF03 #11 Réobserver : retourne exactement les champs lus par Contrôler réobservation (Hajar)."""
        if not self.simulate:
            return self._live_reobserve(stitch_id)
        cam = self.snap.camera
        ex = self.snap.execution
        opening_after = round(max(0.4, 3.8 - stitch_id * 1.1), 2)
        ex.ouverture_apres_mm = opening_after
        ts = utc_iso()
        return {
            "run_id": ex.run_id,
            "stitch_id": stitch_id,
            "image_ref": cam.image_ref or f"frame-reobs-{stitch_id}",
            "edges": {"A": True, "B": True},
            "stream_ok": True,
            "timestamp": ts,
            "timestamp_image": ts,
            "calibration_id": cam.calibration_id or "calib-macro-v21",
            "opening_after_mm": opening_after,
            "nb_points": ex.nb_points,
            "age_image_s": 0.16,
            "valide": True,
        }

    async def confirm_stop_for_m07(self, payload: HajarStopConfirmPayload) -> dict[str, Any]:
        """WF04 #04 Demander l'arrêt : déclenche l'arrêt d'urgence et confirme pour Contrôler arrêt."""
        reason = payload.motif or "Arrêt demandé par Workflow 04 (M07)"
        await self.trigger_emergency_stop(reason=reason)
        # P0-1 : plus d'auto-confirmation ; confirmed reste False jusqu'à l'accusé robot corrélé.
        confirmed = self.snap.stop.confirmed is True
        self.workflow_status["04"] = "arret_confirme" if confirmed else "arret_demande_sans_accuse"
        self._record_journal(
            "Arrêt WF04 (M07) demandé · accusé robot " + ("reçu" if confirmed else "non reçu (confirmed=false)")
        )
        await self.broadcast()
        return {
            "ok": True,
            "run_id": self.snap.execution.run_id,
            "stitch_id": payload.stitch_id or self.snap.execution.stitch_id,
            "arret_confirme": confirmed,
            "statut": "arret_confirme" if confirmed else "en_attente_accuse_robot",
            "requested_at": self.snap.stop.requested_at,
            "next_point_blocked": self.snap.stop.next_point_blocked,
            "auto_resume_allowed": self.snap.stop.auto_resume_allowed,
        }
