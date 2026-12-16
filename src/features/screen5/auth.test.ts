import { describe, it, expect } from "vitest";
import { describeAuthDecision } from "./auth";

describe("Screen 5 — autorisation opérateur (auth.ts)", () => {
  it("autorise uniquement si decision === autorise (portée stricte S5-11)", () => {
    expect(describeAuthDecision("en_attente", 120).canExecute).toBe(false);
    expect(describeAuthDecision("refus", 90).canExecute).toBe(false);
    expect(describeAuthDecision("expire", 0).canExecute).toBe(false);
    expect(describeAuthDecision("autorise", 80).canExecute).toBe(true);
  });

  it("bascule en expiré si remainingS <= 0 même sans changement manuel", () => {
    const res = describeAuthDecision("en_attente", 0);
    expect(res.canExecute).toBe(false);
    expect(res.label).toContain("delai_depasse");
  });
});
