import { describe, it, expect, beforeEach } from "vitest";
import { LiveAdapter } from "./index";
import { useStore, selectMode } from "@/store";

describe("LiveAdapter & bascule Mode démo (G01)", () => {
  beforeEach(() => useStore.getState().reset());

  it("initialise hors ligne en Mode démo avec les valeurs Phase 0", () => {
    const live = new LiveAdapter("http://127.0.0.1:8000/");
    expect(live.kind).toBe("live");
    expect(live.baseUrl).toBe("http://127.0.0.1:8000");
    expect(live.getConnection("gateway").state).toBe("hors_ligne_demo");
    expect(live.getVisionImages()).toEqual({ rgb: null, edges: null, mask: null });
    live.dispose();
  });

  it("retombe honnêtement en Mode démo si la passerelle FastAPI est injoignable", async () => {
    const ok = await useStore.getState().connectGateway("http://127.0.0.1:1");
    expect(ok).toBe(false);
    const st = useStore.getState();
    expect(st.gatewayStatus).toBe("error");
    expect(st.adapter.kind).toBe("mock");
    expect(selectMode(st)).toBe("demo");
  });
});
