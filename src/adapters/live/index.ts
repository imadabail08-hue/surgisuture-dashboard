import { createMockSnapshot, DEMO_DETECTIONS } from "../mock";
import type {
  LiveAuthState,
  SurgiAdapter,
  SurgiSnapshot,
  Unsubscribe,
  VisionImages,
  WallDetection,
} from "../types";
import type { AdapterId, ConnectionStatus } from "@/contracts";

export interface TwinPosePayload {
  joints_deg?: number[];
  gripper?: number;
  suture_progress?: number;
}

export interface WorkflowConfigPayload {
  gateway_mode: "test_webhook" | "fastapi_live";
  webhook_auth: "none" | "bearer";
  age_mode?: "service_2s" | "test_illimite";
  auth_delay_s: number;
  http_timeout_ms: number;
  exec_timeout_ms: number;
  m07_stop_policy: "arret_liste" | "critical_only" | "all_incidents";
  m07_alert_channel: "telegram" | "slack" | "email";
  m08_data_source: "test_data" | "airtable_live";
  m08_use_llm: boolean;
  f_automation_base_url?: string;
}

/**
 * Adaptateur Live connecté à la passerelle FastAPI (REST + WebSocket /ws/twin).
 * G01 : toute perte de connexion marque gateway en erreur (bascule auto en Mode démo).
 */
export class LiveAdapter implements SurgiAdapter {
  readonly kind = "live" as const;
  readonly baseUrl: string;
  private snap: SurgiSnapshot = createMockSnapshot();
  private listeners = new Set<(s: SurgiSnapshot) => void>();
  private ws: WebSocket | null = null;
  private disposed = false;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private emit(next: SurgiSnapshot) {
    this.snap = next;
    for (const l of this.listeners) l(next);
  }

  private mergeSnapshot(raw: Partial<SurgiSnapshot>): SurgiSnapshot {
    const base = createMockSnapshot();
    const vi = raw.visionImages ?? this.snap?.visionImages ?? base.visionImages;
    return {
      ...base,
      ...raw,
      camera: { ...base.camera, ...(raw.camera ?? {}) },
      visionImages: { rgb: vi?.rgb ?? null, edges: vi?.edges ?? null, mask: vi?.mask ?? null },
      observation: { ...base.observation, ...(raw.observation ?? {}) },
      pairs: { ...base.pairs, ...(raw.pairs ?? {}) },
      execution: { ...base.execution, ...(raw.execution ?? {}) },
      stop: { ...base.stop, ...(raw.stop ?? {}) },
      lastResponse: { ...base.lastResponse, ...(raw.lastResponse ?? {}) },
      joints: { ...base.joints, ...(raw.joints ?? {}) },
      connections: raw.connections?.length === 5 ? raw.connections : base.connections,
      incidents: raw.incidents ?? [],
      journal: raw.journal ?? [],
    };
  }

  private markGatewayError(detail: string) {
    const conns = this.snap.connections.map((c) =>
      c.id === "gateway" ? { ...c, state: "erreur" as const, detail } : c,
    );
    this.emit({ ...this.snap, connections: conns });
  }

  async connect(): Promise<void> {
    this.disposed = false;
    const res = await fetch(`${this.baseUrl}/api/snapshot`);
    if (!res.ok) throw new Error(`Passerelle HTTP ${res.status}`);
    const initial = (await res.json()) as Partial<SurgiSnapshot>;
    this.emit(this.mergeSnapshot(initial));

    const wsUrl = this.baseUrl.replace(/^http/i, "ws") + "/ws/twin";
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let settled = false;
      this.ws = ws;
      ws.onopen = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as Partial<SurgiSnapshot>;
          this.emit(this.mergeSnapshot(parsed));
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error("WebSocket /ws/twin indisponible"));
        } else if (!this.disposed) {
          this.markGatewayError("WebSocket déconnecté");
        }
      };
      ws.onclose = () => {
        if (!this.disposed) {
          this.markGatewayError("Connexion passerelle fermée");
        }
      };
    });
  }

  private async postJson<T = SurgiSnapshot>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = (await res.json()) as { detail?: string };
        if (err.detail) msg = err.detail;
      } catch {
        // ignore parse failure
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  }

  async startSession(nbPoints = 3, operateur = "op_demo"): Promise<SurgiSnapshot> {
    const next = await this.postJson<Partial<SurgiSnapshot>>(
      `/api/session/start?nb_points=${encodeURIComponent(nbPoints)}&operateur=${encodeURIComponent(operateur)}`,
    );
    const merged = this.mergeSnapshot(next);
    this.emit(merged);
    return merged;
  }

  async sendAuthDecision(
    decision: LiveAuthState["decision"],
    operateur = "op_demo",
  ): Promise<SurgiSnapshot> {
    const next = await this.postJson<Partial<SurgiSnapshot>>("/api/auth/decision", {
      run_id: this.snap.execution.run_id,
      stitch_id: this.snap.execution.stitch_id,
      decision,
      operateur,
    });
    const merged = this.mergeSnapshot(next);
    this.emit(merged);
    return merged;
  }

  async executeAuthorizedStitch(): Promise<SurgiSnapshot> {
    const next = await this.postJson<Partial<SurgiSnapshot>>("/api/stitch/execute");
    const merged = this.mergeSnapshot(next);
    this.emit(merged);
    return merged;
  }

  async syncWorkflowConfig(config: WorkflowConfigPayload): Promise<boolean> {
    const res = await this.postJson<{ ok?: boolean }>("/api/workflows/config", config);
    return Boolean(res.ok);
  }

  async triggerWf01Fusion(operateur = "hajar"): Promise<{ ok: boolean; sent: boolean; target_url?: string }> {
    return await this.postJson<{ ok: boolean; sent: boolean; target_url?: string }>(
      `/api/workflows/trigger-wf01?operateur=${encodeURIComponent(operateur)}`,
    );
  }

  async toggleAdapter(
    id: AdapterId,
    mode: "demo" | "live",
    state?: "hors_ligne_demo" | "connecte" | "erreur",
  ): Promise<SurgiSnapshot> {
    const next = await this.postJson<Partial<SurgiSnapshot>>(`/api/adapters/${id}`, {
      mode,
      state,
    });
    const merged = this.mergeSnapshot(next);
    this.emit(merged);
    return merged;
  }

  sendTwinPose(payload: TwinPosePayload): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "twin_pose", payload }));
      return;
    }
    void this.postJson("/api/twin/pose", payload).catch(() => undefined);
  }

  getSnapshot(): SurgiSnapshot {
    return this.snap;
  }

  subscribe(listener: (s: SurgiSnapshot) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getConnection(id: AdapterId): ConnectionStatus {
    return this.snap.connections.find((c) => c.id === id) ?? {
      id,
      mode: "demo",
      state: "hors_ligne_demo",
    };
  }

  getWallDetections(): WallDetection[] {
    const dets = this.snap.observation.detections;
    if (!dets || dets.length === 0) return DEMO_DETECTIONS;
    return dets.map((d, i) => ({
      id: d.id,
      label: d.label ?? "Détection IA",
      point: d.point ?? { x: 0.5, y: 0.2 + i * 0.08 },
      space: "wall_norm" as const,
      confidence: d.confidence ?? null,
      simulation: false,
    }));
  }

  getVisionImages(): VisionImages {
    return this.snap.visionImages ?? { rgb: null, edges: null, mask: null };
  }

  async requestStop(): Promise<{ sent: boolean; reason: string }> {
    try {
      const next = await this.postJson<Partial<SurgiSnapshot>>("/api/stop");
      this.emit(this.mergeSnapshot(next));
      return { sent: true, reason: "Arrêt d'urgence transmis à la passerelle (S7-14)." };
    } catch (err) {
      return {
        sent: false,
        reason: err instanceof Error ? err.message : "Échec transmission arrêt d'urgence.",
      };
    }
  }

  /** Réarmement explicite après arrêt d'urgence (POST /api/rearm) — requiert l'accusé robot côté passerelle. */
  async requestRearm(): Promise<{ sent: boolean; reason: string }> {
    try {
      const next = await this.postJson<Partial<SurgiSnapshot>>("/api/rearm");
      this.emit(this.mergeSnapshot(next));
      return { sent: true, reason: "Réarmement opérateur enregistré · un nouvel accord M04 est requis." };
    } catch (err) {
      return {
        sent: false,
        reason: err instanceof Error ? err.message : "Échec du réarmement.",
      };
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.listeners.clear();
  }
}
