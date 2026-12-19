import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockSnapshot, LiveAdapter, type SurgiSnapshot } from "@/adapters";
import { hasLiveRobotActivity, isLiveStopActive, useStore } from "./index";

function makeSnap(overrides?: {
  joints_deg?: number[];
  gripper?: number;
  suture_progress?: number;
  executing?: boolean;
  point_courant?: number;
  step?: string;
  next_point_blocked?: boolean;
  confirmed?: boolean | null;
  requested_at?: string | null;
  incidentsCount?: number;
}): SurgiSnapshot {
  const base = createMockSnapshot();
  return {
    ...base,
    twin: {
      joints_deg: overrides?.joints_deg ?? [0, 0, 0, 0],
      gripper: overrides?.gripper ?? 0.2978,
      suture_progress: overrides?.suture_progress ?? 0,
      executing: overrides?.executing ?? false,
    },
    execution: {
      ...base.execution,
      point_courant: overrides?.point_courant ?? base.execution.point_courant,
      step: overrides?.step ?? base.execution.step,
    },
    stop: {
      ...base.stop,
      next_point_blocked: overrides?.next_point_blocked ?? false,
      confirmed: overrides?.confirmed ?? base.stop.confirmed,
      requested_at: overrides?.requested_at ?? base.stop.requested_at,
    },
    incidents: Array.from({ length: overrides?.incidentsCount ?? 0 }, (_, idx) => ({
      incident_id: `inc-${idx}`,
      type: "collision",
      gravite: "critique",
      motif: "Collision détectée",
      action_conseillee: "Arrêt",
      horodatage: "2026-12-18T12:00:00Z",
      statut_alerte: "actif",
      run_id: base.execution.run_id,
    })),
  };
}

describe("démo 3D locale isolée & passation live Mustapha", () => {
  beforeEach(() => {
    useStore.getState().reset();
  });

  afterEach(() => {
    useStore.getState().reset();
    vi.restoreAllMocks();
  });

  it("hasLiveRobotActivity ignore les heartbeats/bruits <= 1.5° et détecte l'activité réelle", () => {
    const idle = makeSnap();
    expect(hasLiveRobotActivity(null, idle)).toBe(false);
    expect(hasLiveRobotActivity(idle, makeSnap())).toBe(false);
    expect(hasLiveRobotActivity(idle, makeSnap({ joints_deg: [0.8, -0.5, 1.2, 0] }))).toBe(false);

    expect(hasLiveRobotActivity(idle, makeSnap({ joints_deg: [5, 0, 0, 0] }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ executing: true }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ suture_progress: 0.25 }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ gripper: 0.6 }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ point_courant: 2 }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ next_point_blocked: true }))).toBe(true);
    expect(hasLiveRobotActivity(idle, makeSnap({ incidentsCount: 1 }))).toBe(true);
  });

  it("isLiveStopActive détecte les arrêts ROS 2", () => {
    expect(isLiveStopActive(makeSnap())).toBe(false);
    expect(isLiveStopActive(makeSnap({ next_point_blocked: true }))).toBe(true);
    expect(isLiveStopActive(makeSnap({ confirmed: true }))).toBe(true);
    expect(isLiveStopActive(makeSnap({ requested_at: "2026-12-18T12:00:00Z" }))).toBe(true);
  });

  it("bloque sendTwinPose tant que localDemoActive=true et autorise ensuite", () => {
    const live = new LiveAdapter("http://127.0.0.1:8000");
    const sendSpy = vi.spyOn(live, "sendTwinPose").mockImplementation(() => {});
    useStore.setState({ adapter: live, localDemoActive: true });

    useStore.getState().setTwinJoint(0, 25);
    useStore.getState().setTwinGripper(0.75);
    useStore.getState().setSutureProgress(4.5);
    useStore.getState().syncTwinPose([10, 20, -15, 5], 0.5, 3);
    useStore.getState().resetTwinPose();
    expect(sendSpy).not.toHaveBeenCalled();

    useStore.getState().setLocalDemoActive(false);
    useStore.getState().syncTwinPose([12, 18, -10, 2], 0.4, 2);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith({
      joints_deg: [12, 18, -10, 2],
      gripper: 0.4,
      suture_progress: 2,
    });
  });

  it("connectGateway conserve la démo locale sur heartbeat passif et bascule dès que Mustapha bouge", async () => {
    const initialSnap = makeSnap({ joints_deg: [0, 0, 0, 0], suture_progress: 0 });
    let wsListener: ((s: SurgiSnapshot) => void) | null = null;
    let currentSnap = initialSnap;

    vi.spyOn(LiveAdapter.prototype, "connect").mockImplementation(async function (this: LiveAdapter) {
      currentSnap = initialSnap;
    });
    vi.spyOn(LiveAdapter.prototype, "getSnapshot").mockImplementation(() => currentSnap);
    vi.spyOn(LiveAdapter.prototype, "subscribe").mockImplementation((listener) => {
      wsListener = listener;
      return () => {
        wsListener = null;
      };
    });
    vi.spyOn(LiveAdapter.prototype, "dispose").mockImplementation(() => {});

    const connected = await useStore.getState().connectGateway("http://127.0.0.1:8000");
    expect(connected).toBe(true);
    expect(wsListener).not.toBeNull();

    // Démarre une démo locale 3D isolée
    useStore.getState().setLocalDemoActive(true);
    useStore.getState().syncTwinPose([15, -20, 30, 5], 0.65, 3.5);
    expect(useStore.getState().twinJoints).toEqual([15, -20, 30, 5]);
    expect(useStore.getState().sutureProgress).toBe(3.5);

    // Heartbeat passif de Mustapha (aucun mouvement réel) -> démo locale intacte !
    const passiveHeartbeat = makeSnap({ joints_deg: [0.2, 0, 0, 0], suture_progress: 0 });
    currentSnap = passiveHeartbeat;
    wsListener!(passiveHeartbeat);
    expect(useStore.getState().localDemoActive).toBe(true);
    expect(useStore.getState().twinJoints).toEqual([15, -20, 30, 5]);
    expect(useStore.getState().sutureProgress).toBe(3.5);

    // Mustapha lance/bouge son bras -> arrêt auto démo locale & bascule live !
    const activeMove = makeSnap({ joints_deg: [12, 8, -22, 4], gripper: 0.45, suture_progress: 1.2, executing: true });
    currentSnap = activeMove;
    wsListener!(activeMove);
    expect(useStore.getState().localDemoActive).toBe(false);
    expect(useStore.getState().twinJoints).toEqual([12, 8, -22, 4]);
    expect(useStore.getState().sutureProgress).toBe(1.2);
    expect(useStore.getState().toasts.some((t) => t.text.includes("Mustapha"))).toBe(true);
  });

  it("détecte la dérive lente cumulative (demoBaselineLiveSnap) : +0.6° par pas, passation dès que l'écart cumulé dépasse 1.5°", async () => {
    const initialSnap = makeSnap({ joints_deg: [0, 0, 0, 0], suture_progress: 0 });
    let wsListener: ((s: SurgiSnapshot) => void) | null = null;
    let currentSnap = initialSnap;

    vi.spyOn(LiveAdapter.prototype, "connect").mockImplementation(async function (this: LiveAdapter) {
      currentSnap = initialSnap;
    });
    vi.spyOn(LiveAdapter.prototype, "getSnapshot").mockImplementation(() => currentSnap);
    vi.spyOn(LiveAdapter.prototype, "subscribe").mockImplementation((listener) => {
      wsListener = listener;
      return () => {
        wsListener = null;
      };
    });
    vi.spyOn(LiveAdapter.prototype, "dispose").mockImplementation(() => {});

    expect(await useStore.getState().connectGateway("http://127.0.0.1:8000")).toBe(true);
    expect(wsListener).not.toBeNull();

    useStore.getState().setLocalDemoActive(true);
    useStore.getState().syncTwinPose([15, -20, 30, 5], 0.65, 3.5);

    const pushJ1 = (deg: number) => {
      const snap = makeSnap({ joints_deg: [deg, 0, 0, 0] });
      currentSnap = snap;
      wsListener!(snap);
    };

    // Pas lents de +0.6° : chaque pas isolé est du bruit, seul le cumul compte
    pushJ1(0.6);
    expect(useStore.getState().localDemoActive).toBe(true);
    pushJ1(1.2);
    expect(useStore.getState().localDemoActive).toBe(true);
    expect(useStore.getState().twinJoints).toEqual([15, -20, 30, 5]);
    expect(useStore.getState().toasts.some((t) => t.text.includes("Mustapha"))).toBe(false);

    // 1.8° cumulés > 1.5° -> passation automatique + toast
    pushJ1(1.8);
    expect(useStore.getState().localDemoActive).toBe(false);
    expect(useStore.getState().toasts.some((t) => t.text.includes("Mustapha"))).toBe(true);

    // Pas suivant : on reste en live
    pushJ1(2.4);
    expect(useStore.getState().localDemoActive).toBe(false);
  });
});
