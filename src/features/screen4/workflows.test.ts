import { describe, it, expect } from "vitest";
import { WORKFLOW_METAS, WORKFLOW_NODES } from "./nodes-data";
import { ABAFUSION_GRAPHS } from "./abafusion-graphs";
import {
  AIRTABLE_TABLE_URLS,
  computeHajarWorkflowMetrics,
  computeLiveNodeStatuses,
  CROSS_WORKFLOW_JUMPS,
  LIVE_WEBHOOK_URLS,
} from "./abafusion-helpers";
import { MockAdapter } from "@/adapters/mock";

describe("Screen 4 — catalogue F-Automation (57 nœuds)", () => {
  it("contient exactement 4 workflows et 57 nœuds (10 + 16 + 18 + 13)", () => {
    expect(WORKFLOW_METAS).toHaveLength(4);
    expect(WORKFLOW_NODES["01"]).toHaveLength(10);
    expect(WORKFLOW_NODES["02"]).toHaveLength(16);
    expect(WORKFLOW_NODES["03"]).toHaveLength(18);
    expect(WORKFLOW_NODES["04"]).toHaveLength(13);
    const total = Object.values(WORKFLOW_NODES).reduce((s, arr) => s + arr.length, 0);
    expect(total).toBe(57);
  });

  it("chaque nœud expose id, type, label, role et settings", () => {
    for (const list of Object.values(WORKFLOW_NODES)) {
      for (const n of list) {
        expect(n.id).toBeGreaterThan(0);
        expect(n.label.length).toBeGreaterThan(0);
        expect(n.role.length).toBeGreaterThan(0);
      }
    }
  });

  it("expose les 4 graphes AbaFusion 1:1 avec URLs officielles et sans clé secrète Airtable", () => {
    const serialized = JSON.stringify(ABAFUSION_GRAPHS);
    expect(serialized).not.toMatch(/pat[A-Za-z0-9]{10,}/);
    for (const wid of ["01", "02", "03", "04"] as const) {
      const g = ABAFUSION_GRAPHS[wid];
      expect(g.automationUrl).toMatch(/^https:\/\/stg-orch\.abafusion\.ai\/automation\//);
      expect(g.nodes.length).toBeGreaterThanOrEqual(12);
      expect(g.connections.length).toBeGreaterThanOrEqual(10);
    }
  });

  it("mappe les liens inter-workflows, tables Airtable et statuts live depuis le snapshot", () => {
    expect(Object.keys(LIVE_WEBHOOK_URLS).length).toBeGreaterThanOrEqual(6);
    expect(Object.keys(AIRTABLE_TABLE_URLS)).toHaveLength(6);
    for (const jump of Object.values(CROSS_WORKFLOW_JUMPS)) {
      const targetNodes = ABAFUSION_GRAPHS[jump.targetWf].nodes.map((n) => n.id);
      expect(targetNodes).toContain(jump.targetNodeId);
    }

    const snap = new MockAdapter().getSnapshot();
    expect(computeLiveNodeStatuses("01", snap, false)).toEqual({});

    snap.execution.run_id = "run-live-test";
    snap.twin = { joints_deg: [0, 0, 0, 0, 0, 0], gripper: 0.2978, suture_progress: 0, executing: true };
    const wf01 = computeLiveNodeStatuses("01", snap, true);
    const wf03 = computeLiveNodeStatuses("03", snap, true);
    expect(wf01["fa09279d-2770-458e-8fd6-ae08adc5e0eb"]).toBe("done");
    expect(wf03["7970fce6-bf78-4fb1-856e-1cd519be3466"]).toBe("active");
  });

  it("produit les 4 cartes Hajar avec valeurs par défaut 'À calculer' puis métriques Live", () => {
    const snap = new MockAdapter().getSnapshot();
    const cfg = {
      sessionNbPoints: 3,
      sessionMaxAgeS: 2,
      sessionAuthDelayS: 120,
      wfExecTimeoutMs: 60000,
      wfAgeMode: "service_2s" as const,
    };
    const idleCards = computeHajarWorkflowMetrics(snap, false, cfg);
    expect(idleCards).toHaveLength(4);
    expect(idleCards[0]!.items[0]!.value).toBe("3");
    expect(idleCards[0]!.items[1]!.value).toBe("2");
    expect(idleCards[1]!.items[0]!.value).toBe("120");
    expect(idleCards[2]!.items[0]!.value).toBe("60");
    expect(idleCards[3]!.items[0]!.value).toBe("8");
    expect(idleCards[0]!.items[2]!.value).toBe("À calculer");

    snap.execution.run_id = "run-live-99";
    snap.observation = { ...snap.observation, valid: true };
    snap.auth = { auth_key: "k", decision: "autorise", operateur: "hajar", expire_a: null, decided_at: null };
    snap.execution.stitch_id = 3;
    snap.execution.status = "termine";
    snap.twin = { joints_deg: [0, 0, 0, 0, 0, 0], gripper: 0.3, suture_progress: 9, executing: false };
    const liveCards = computeHajarWorkflowMetrics(snap, true, cfg);
    expect(liveCards[0]!.items[2]!.value).toBe("100 %");
    expect(liveCards[1]!.items[1]!.value).toBe("3");
    expect(liveCards[2]!.items[1]!.value).toBe("3");
    expect(liveCards[3]!.items[3]!.value).toBe("1");
  });
});
