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

/** Timeout par défaut des requêtes HTTP vers la passerelle (P2-1). */
export const HTTP_TIMEOUT_MS = 8000;
/** Timeout d'ouverture initiale du WebSocket /ws/twin (P2-1). */
export const WS_OPEN_TIMEOUT_MS = 6000;
/** Backoff exponentiel borné de la reconnexion WebSocket : 5 tentatives maximum (P2-1). */
export const WS_RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 10000] as const;

/** fetch avec annulation par AbortController au-delà de `timeoutMs` (P2-1). */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = HTTP_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`Passerelle injoignable : délai de ${timeoutMs} ms dépassé`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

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
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private cancelPendingOpen: (() => void) | null = null;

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

  private markGatewayConnected() {
    const conns = this.snap.connections.map((c) =>
      c.id === "gateway"
        ? { ...c, mode: "live" as const, state: "connecte" as const, detail: "Passerelle reconnectée" }
        : c,
    );
    this.emit({ ...this.snap, connections: conns });
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /** Reconnexion bornée (5 tentatives, backoff 1/2/4/8/10 s) après une coupure inattendue. */
  private scheduleReconnect() {
    if (this.disposed || this.reconnectTimer !== null) return;
    const max = WS_RECONNECT_DELAYS_MS.length;
    if (this.reconnectAttempts >= max) {
      this.markGatewayError("Passerelle hors ligne (reconnexion épuisée)");
      return;
    }
    const delay = WS_RECONNECT_DELAYS_MS[this.reconnectAttempts]!;
    this.reconnectAttempts += 1;
    this.markGatewayError(`Reconnexion passerelle (${this.reconnectAttempts}/${max})…`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.attemptReconnect();
    }, delay);
  }

  private async attemptReconnect(): Promise<void> {
    if (this.disposed) return;
    try {
      await this.openSocket();
    } catch {
      if (!this.disposed) this.scheduleReconnect();
      return;
    }
    if (this.disposed) return;
    this.reconnectAttempts = 0;
    try {
      const res = await fetchWithTimeout(`${this.baseUrl}/api/snapshot`);
      if (res.ok) this.emit(this.mergeSnapshot((await res.json()) as Partial<SurgiSnapshot>));
    } catch {
      // WebSocket rétabli : les trames /ws/twin resynchroniseront l'état.
    }
    // Ne pas écraser une nouvelle coupure survenue pendant le rafraîchissement.
    if (!this.disposed && this.ws !== null) this.markGatewayConnected();
  }

  async connect(): Promise<void> {
    this.disposed = false;
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    const res = await fetchWithTimeout(`${this.baseUrl}/api/snapshot`);
    if (!res.ok) throw new Error(`Passerelle HTTP ${res.status}`);
    const initial = (await res.json()) as Partial<SurgiSnapshot>;
    this.emit(this.mergeSnapshot(initial));
    await this.openSocket();
  }

  /**
   * Ouvre /ws/twin avec un timeout de 6 s. La reconnexion n'est armée que pour une coupure
   * survenue APRÈS l'ouverture ; un échec d'ouverture rejette simplement la promesse.
   */
  private openSocket(): Promise<void> {
    const wsUrl = this.baseUrl.replace(/^http/i, "ws") + "/ws/twin";
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let settled = false;
      let opened = false;
      this.ws = ws;
      const detach = () => {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
      };
      const settle = () => {
        settled = true;
        clearTimeout(timer);
        this.cancelPendingOpen = null;
      };
      const fail = (err: Error) => {
        if (settled) return;
        settle();
        detach();
        try {
          ws.close();
        } catch {
          // déjà fermé
        }
        if (this.ws === ws) this.ws = null;
        reject(err);
      };
      const timer = setTimeout(
        () => fail(new Error(`WebSocket /ws/twin : ouverture non aboutie après ${WS_OPEN_TIMEOUT_MS} ms`)),
        WS_OPEN_TIMEOUT_MS,
      );
      this.cancelPendingOpen = () => fail(new Error("Adaptateur libéré"));
      ws.onopen = () => {
        if (settled) return;
        opened = true;
        settle();
        resolve();
      };
      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        try {
          const parsed = JSON.parse(String(ev.data)) as Partial<SurgiSnapshot>;
          this.emit(this.mergeSnapshot(parsed));
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        if (!settled) {
          fail(new Error("WebSocket /ws/twin indisponible"));
        } else if (opened && !this.disposed && this.ws === ws) {
          this.markGatewayError("WebSocket déconnecté");
        }
      };
      ws.onclose = () => {
        if (!settled) {
          fail(new Error("WebSocket /ws/twin fermé avant ouverture"));
          return;
        }
        if (this.disposed || this.ws !== ws) return;
        this.ws = null;
        this.scheduleReconnect();
      };
    });
  }

  private async postJson<T = SurgiSnapshot>(path: string, body?: unknown): Promise<T> {
    const res = await fetchWithTimeout(`${this.baseUrl}${path}`, {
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
    this.clearReconnectTimer();
    this.cancelPendingOpen?.();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // déjà fermé
      }
    }
    this.listeners.clear();
  }
}
