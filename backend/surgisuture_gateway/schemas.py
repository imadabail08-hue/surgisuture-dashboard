"""Schémas Pydantic v2 alignés 1:1 avec src/contracts/*.ts (Phase 0 · 209 paramètres)."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

AdapterId = Literal["camera", "ai", "ros2", "automation", "gateway"]
AdapterMode = Literal["demo", "live"]
ConnectionState = Literal["hors_ligne_demo", "connecte", "erreur"]

JOINT_NAMES: tuple[str, ...] = (
    "J1_Pivot",
    "J2_Pivot",
    "J3_Pivot",
    "J6_Pivot",
)


def normalize_joints_4dof(values: list[float]) -> list[float]:
    """Accepte soit 4 axes natifs [J1, J2, J3, J6], soit 6 axes hérités [J1..J6] (extrait J1, J2, J3, J6)."""
    if len(values) == 4:
        return [float(v) for v in values]
    if len(values) == 6:
        return [float(values[0]), float(values[1]), float(values[2]), float(values[5])]
    raise ValueError(f"Attendu 4 axes (J1,J2,J3,J6) ou 6 axes hérités, reçu {len(values)}")


class ConnectionStatus(BaseModel):
    id: AdapterId
    mode: AdapterMode = "demo"
    state: ConnectionState = "hors_ligne_demo"
    detail: Optional[str] = None


class Resolution(BaseModel):
    w: int = Field(gt=0)
    h: int = Field(gt=0)


class CameraStream(BaseModel):
    source: Literal["simulation", "usb_pc", "rgb", "rgbd", "blender"] = "simulation"
    state: Literal["non_connecte", "connecte", "erreur"] = "non_connecte"
    url: Optional[str] = None
    resolution: Optional[Resolution] = None
    fps: Optional[float] = Field(default=None, gt=0)
    image_ref: Optional[str] = None
    timestamp_image: Optional[str] = None
    age_image_s: Optional[float] = Field(default=None, ge=0)
    calibration_id: Optional[str] = None
    calibration_state: Optional[str] = "À valider"


class AiClass(BaseModel):
    id: int
    name: str


class PxPoint(BaseModel):
    x: float
    y: float


class DetectionBox(BaseModel):
    x: float
    y: float
    w: Optional[float] = None
    h: Optional[float] = None


class Detection(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str
    label: Optional[str] = None
    box: Optional[DetectionBox] = None
    point: Optional[PxPoint] = None
    confidence: Optional[float] = None


class AiObservation(BaseModel):
    model_config = ConfigDict(extra="allow")

    obs_key: str = "obs-demo-01"
    model: Optional[str] = "U-Net++"
    classes: Optional[list[AiClass]] = Field(
        default_factory=lambda: [
            AiClass(id=0, name="Fond"),
            AiClass(id=1, name="Bord interne"),
            AiClass(id=2, name="Bord externe"),
        ]
    )
    mask: Any = None
    confidence: Optional[float] = None
    detections: Optional[list[Detection]] = None
    inference_ms: Optional[float] = Field(default=None, ge=0)
    valid: Optional[bool] = None
    reject_reasons: list[str] = Field(default_factory=list)


class SupportPointM(BaseModel):
    x: float
    y: float
    z: Optional[float] = None


class StitchPair(BaseModel):
    stitch_id: int = Field(gt=0)
    E: PxPoint
    X: PxPoint
    frame: Optional[Literal["support", "optique"]] = None
    target_support_m: Optional[SupportPointM] = None
    visible: Optional[bool] = None
    calibrated: Optional[bool] = None
    accessible: Optional[bool] = None
    spacing_error_mm: Optional[float] = None
    margin_to_edge_mm: Optional[float] = None
    in_sutured_zone: Optional[bool] = None
    admissible: Optional[bool] = None
    reject_reason: Optional[str] = None


class StitchPairs(BaseModel):
    nb_points: int = Field(default=3, gt=0)
    pairs: list[StitchPair] = Field(default_factory=list)
    px_to_mm: Any = None


class ExecutionState(BaseModel):
    run_id: str = "run-demo-01"
    stitch_id: int = Field(default=1, gt=0)
    point_courant: int = Field(default=1, gt=0)
    nb_points: int = Field(default=3, gt=0)
    point_status: Literal["a_faire", "cible_validee", "termine", "reobserve"] = "a_faire"
    step: str = "En attente · passerelle"
    authorization: Optional[str] = "À journaliser"
    status: Optional[Literal["termine", "echec", "annule"]] = None
    erreur_cible_mm: Optional[float] = None
    erreur_passage_mm: Optional[float] = None
    duree_s: Optional[float] = None
    ouverture_avant_mm: Optional[float] = None
    ouverture_apres_mm: Optional[float] = None
    timeout_ms: int = Field(default=60000, gt=0)
    arm_state_label: Optional[str] = None


class Incident(BaseModel):
    incident_id: str
    type: Literal[
        "perception",
        "cible",
        "refus_operateur",
        "delai_depasse",
        "annulation",
        "collision",
        "arret_non_confirme",
        "erreur",
        "echec",
        "statut_inconnu",
    ]
    gravite: Optional[Literal["avertissement", "critique"]] = None
    motif: str
    action_conseillee: Optional[str] = None
    horodatage: str
    statut_alerte: Optional[str] = None
    run_id: str
    stitch_id: Optional[int] = Field(default=None, gt=0)
    obs_key: Optional[str] = None


class StopState(BaseModel):
    requested_at: Optional[str] = None
    confirmed: Optional[bool] = None
    next_point_blocked: bool = True
    auto_resume_allowed: Literal[False] = False  # S7-14 : toujours false


class JournalEntry(BaseModel):
    at: str
    run_id: str
    stitch_id: Optional[int] = Field(default=None, gt=0)
    obs_key: Optional[str] = None
    auth_key: Optional[str] = None
    stop_confirmation: Optional[Literal["recue", "non_recue"]] = None
    message: str
    source: Literal["demo", "live"] = "live"


class LastResponse(BaseModel):
    at: Optional[str] = None
    code: Optional[int] = None


class JointStates(BaseModel):
    names: list[str] = Field(default_factory=lambda: list(JOINT_NAMES))
    position: list[Optional[float]] = Field(default_factory=lambda: [None] * 4)
    unit: Optional[Literal["rad", "deg"]] = None
    stamp: Optional[str] = None


class VisionImages(BaseModel):
    rgb: Optional[str] = None
    edges: Optional[str] = None
    mask: Optional[str] = None


class AuthState(BaseModel):
    auth_key: str = "auth-demo-01"
    decision: Literal["en_attente", "autorise", "refus", "expire"] = "en_attente"
    operateur: str = "op_demo"
    expire_a: Optional[str] = None
    decided_at: Optional[str] = None
    authorized_stitch_id: Optional[int] = None
    authorized_run_id: Optional[str] = None
    reply_url: Optional[str] = None


class TwinState(BaseModel):
    joints_deg: list[float] = Field(default_factory=lambda: [0.0] * 4)
    gripper: float = 0.2978
    suture_progress: float = 0.0
    executing: bool = False


class SurgiSnapshot(BaseModel):
    connections: list[ConnectionStatus]
    camera: CameraStream
    observation: AiObservation
    pairs: StitchPairs
    execution: ExecutionState
    incidents: list[Incident]
    stop: StopState
    journal: list[JournalEntry]
    lastResponse: LastResponse
    joints: JointStates
    visionImages: VisionImages = Field(default_factory=VisionImages)
    auth: AuthState = Field(default_factory=AuthState)
    twin: TwinState = Field(default_factory=TwinState)


# --- Payloads d'entrée (Dashboard / Mustapha IA / Hajar F-Automation / ROS 2 / Blender) ---

class AdapterTogglePayload(BaseModel):
    mode: AdapterMode
    state: Optional[ConnectionState] = None
    detail: Optional[str] = None


class TwinPoseCommand(BaseModel):
    joints_deg: Optional[list[float]] = Field(default=None)
    gripper: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    suture_progress: Optional[float] = Field(default=None, ge=0.0, le=9.0)

    @field_validator("joints_deg")
    @classmethod
    def _val_joints_deg(cls, v: Optional[list[float]]) -> Optional[list[float]]:
        if v is None:
            return None
        return normalize_joints_4dof(v)


class OperatorDecisionPayload(BaseModel):
    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    decision: Literal["en_attente", "autorise", "refus", "refuse", "expire"]
    operateur: str = "op_demo"


class MustaphaAiPayload(BaseModel):
    obs_key: Optional[str] = None
    model: Optional[str] = None
    confidence: Optional[float] = None
    inference_ms: Optional[float] = Field(default=None, ge=0)
    valid: Optional[bool] = None
    reject_reasons: list[str] = Field(default_factory=list)
    detections: Optional[list[Detection]] = None
    mask: Any = None
    pairs: Optional[list[StitchPair]] = None
    px_to_mm: Any = None
    rgb_url: Optional[str] = None
    edges_url: Optional[str] = None
    mask_url: Optional[str] = None


class Ros2JointsPayload(BaseModel):
    position: list[float]
    unit: Literal["rad", "deg"] = "deg"
    stamp: Optional[str] = None
    gripper: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    suture_progress: Optional[float] = Field(default=None, ge=0.0, le=9.0)
    arm_state_label: Optional[str] = None

    @field_validator("position")
    @classmethod
    def _val_position(cls, v: list[float]) -> list[float]:
        return normalize_joints_4dof(v)


class CameraFramePayload(BaseModel):
    source: Literal["simulation", "usb_pc", "rgb", "rgbd", "blender"] = "blender"
    url: Optional[str] = None
    image_ref: Optional[str] = None
    calibration_id: Optional[str] = None
    calibration_state: Optional[str] = None
    fps: Optional[float] = Field(default=None, gt=0)
    resolution: Optional[Resolution] = None
    rgb_data_url: Optional[str] = None
    edges_data_url: Optional[str] = None
    mask_data_url: Optional[str] = None


class IncidentPayload(BaseModel):
    type: Literal[
        "perception",
        "cible",
        "refus_operateur",
        "delai_depasse",
        "annulation",
        "collision",
        "arret_non_confirme",
        "erreur",
        "echec",
        "statut_inconnu",
    ]
    gravite: Optional[Literal["avertissement", "critique"]] = None
    motif: str
    action_conseillee: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)


class HajarWebhookPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    obs_key: Optional[str] = None
    auth_key: Optional[str] = None
    decision: Optional[str] = None
    operateur: Optional[str] = None
    expire_a: Optional[str] = None
    step: Optional[str] = None
    point_status: Optional[Literal["a_faire", "cible_validee", "termine", "reobserve"]] = None
    status: Optional[Literal["termine", "echec", "annule"]] = None
    erreur_cible_mm: Optional[float] = None
    erreur_passage_mm: Optional[float] = None
    duree_s: Optional[float] = None
    ouverture_avant_mm: Optional[float] = None
    ouverture_apres_mm: Optional[float] = None


class WorkflowConfigPayload(BaseModel):
    gateway_mode: Literal["test_webhook", "fastapi_live"] = "test_webhook"
    webhook_auth: Literal["none", "bearer"] = "none"
    age_mode: Literal["service_2s", "test_illimite"] = "service_2s"
    auth_delay_s: int = Field(default=120, ge=10, le=600)
    http_timeout_ms: int = Field(default=10000, ge=1000, le=60000)
    exec_timeout_ms: int = Field(default=60000, ge=5000, le=180000)
    m07_stop_policy: Literal["arret_liste", "critical_only", "all_incidents"] = "arret_liste"
    m07_alert_channel: Literal["telegram", "slack", "email"] = "telegram"
    m08_data_source: Literal["test_data", "airtable_live"] = "test_data"
    m08_use_llm: bool = False
    f_automation_base_url: Optional[str] = None


class HajarPresentOperatorPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    auth_key: Optional[str] = None
    cibles: Any = None
    expire_a: Optional[str] = None
    repondre_a: Optional[str] = None


class HajarExecuteStitchPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    duration_s: float = Field(default=3.2, ge=0.0, le=30.0)


class HajarStopConfirmPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    type_incident: Optional[str] = None
    motif: Optional[str] = None


class RobotStitchDonePayload(BaseModel):
    run_id: Optional[str] = None
    stitch_id: Optional[int] = Field(default=None, gt=0)
    status: Literal["termine", "echec", "annule"] = "termine"
    erreur_cible_mm: Optional[float] = None
    erreur_passage_mm: Optional[float] = None
    duree_s: Optional[float] = None
    ouverture_avant_mm: Optional[float] = None
    ouverture_apres_mm: Optional[float] = None
    suture_progress: Optional[float] = Field(default=None, ge=0.0, le=9.0)


class RobotStopConfirmedPayload(BaseModel):
    confirmed: bool = True
    motif: Optional[str] = None
