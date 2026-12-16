import type {
  CameraStream, AiObservation, StitchPairs, ExecutionState, Incident, StopState,
  JournalEntry, LastResponse, ConnectionStatus, JointStates, AdapterId,
} from "@/contracts";

export type Unsubscribe = () => void;
/** Images de l'écran Vision IA (URL). null = pas de flux : « Image à recevoir ». */
export interface VisionImages { rgb: string | null; edges: string | null; mask: string | null }
/** Détection affichée sur l'écran mural. space « wall_norm » = u,v dans [0,1] relatif au rectangle de l'écran. */
export interface WallDetection {
  id: string; label?: string; point: { x: number; y: number };
  space: "wall_norm" | "px"; confidence: number | null; simulation: boolean;
}
export interface LiveAuthState {
  auth_key: string;
  decision: "en_attente" | "autorise" | "refus" | "expire";
  operateur: string;
  expire_a: string | null;
  decided_at: string | null;
}

export interface LiveTwinTelemetry {
  joints_deg: number[];
  gripper: number;
  suture_progress: number;
  executing: boolean;
}

export interface SurgiSnapshot {
  connections: ConnectionStatus[];
  camera: CameraStream;
  observation: AiObservation;
  pairs: StitchPairs;
  execution: ExecutionState;
  incidents: Incident[];
  stop: StopState;
  journal: JournalEntry[];
  lastResponse: LastResponse;
  joints: JointStates;
  visionImages?: VisionImages;
  auth?: LiveAuthState;
  twin?: LiveTwinTelemetry;
}
/** Interface commune : tout passe par elle (mock en Phase 1 ; Live FastAPI/rosbridge/webhooks/Blender plus tard). */
export interface SurgiAdapter {
  readonly kind: "mock" | "live";
  getSnapshot(): SurgiSnapshot;
  subscribe(listener: (s: SurgiSnapshot) => void): Unsubscribe;
  /** Mode par adaptateur (G01). */
  getConnection(id: AdapterId): ConnectionStatus;
  getWallDetections(): WallDetection[];
  getVisionImages(): VisionImages;
  /** Illustré seulement en démo : commande réelle uniquement via passerelle Live. */
  requestStop(): Promise<{ sent: boolean; reason: string }>;
  dispose(): void;
}
