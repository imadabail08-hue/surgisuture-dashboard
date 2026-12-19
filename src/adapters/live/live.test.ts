import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

/** WebSocket factice : on pilote l'ouverture, la coupure et l'échec à la main. */
class FakeWebSocket {
  static readonly OPEN = 1;
  static instances: FakeWebSocket[] = [];
  static last(): FakeWebSocket {
    return FakeWebSocket.instances[FakeWebSocket.instances.length - 1]!;
  }
  readyState = 0;
  closeCalls = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send(): void {}
  close(): void {
    this.closeCalls += 1;
    this.readyState = 3;
    this.onclose?.();
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  /** Coupure inattendue après ouverture. */
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
  /** Échec d'ouverture (erreur puis fermeture, comme un vrai WebSocket). */
  fail(): void {
    this.readyState = 3;
    this.onerror?.();
    this.onclose?.();
  }
}

describe("LiveAdapter — résilience réseau (P2-1)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const stubSnapshotFetch = () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  const connectedAdapter = async () => {
    const live = new LiveAdapter("http://127.0.0.1:8000");
    const connecting = live.connect();
    await vi.advanceTimersByTimeAsync(0);
    FakeWebSocket.last().open();
    await connecting;
    return live;
  };

  it("annule le fetch HTTP via AbortController après 8 s (fetchWithTimeout)", async () => {
    let captured: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        captured = init?.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          captured?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        });
      }),
    );
    const live = new LiveAdapter("http://127.0.0.1:8000");
    const pending = expect(live.connect()).rejects.toThrow(/délai de 8000 ms/);

    await vi.advanceTimersByTimeAsync(7999);
    expect(captured).toBeDefined();
    expect(captured?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(captured?.aborted).toBe(true);
    await pending;
    expect(vi.getTimerCount()).toBe(0);
    live.dispose();
  });

  it("reconnecte le WebSocket de façon bornée (5 tentatives, backoff) et dispose() annule tout timer", async () => {
    const fetchMock = stubSnapshotFetch();
    const live = await connectedAdapter();
    const gateway = () => live.getConnection("gateway");
    const max = 5;

    // Attend le délai exact du backoff, vérifie qu'une seule nouvelle socket est créée, puis la fait échouer.
    const failNextAttempt = async (delayMs: number) => {
      const before = FakeWebSocket.instances.length;
      await vi.advanceTimersByTimeAsync(delayMs - 1);
      expect(FakeWebSocket.instances.length).toBe(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(FakeWebSocket.instances.length).toBe(before + 1);
      FakeWebSocket.last().fail();
      await vi.advanceTimersByTimeAsync(0);
    };

    // Coupure inattendue -> tentative 1/5 ; l'échec de la 1re tentative annonce la 2/5
    FakeWebSocket.last().drop();
    expect(gateway().state).toBe("erreur");
    expect(gateway().detail).toBe(`Reconnexion passerelle (1/${max})…`);
    await failNextAttempt(1000);
    expect(gateway().detail).toBe(`Reconnexion passerelle (2/${max})…`);

    // La 2e tentative (après 2 s) réussit : compteur remis à zéro, snapshot rafraîchi, état connecté restauré
    await vi.advanceTimersByTimeAsync(2000);
    FakeWebSocket.last().open();
    await vi.advanceTimersByTimeAsync(0);
    expect(gateway().state).toBe("connecte");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Nouvelle coupure : le compteur repart bien à 1/5, puis 5 échecs successifs épuisent la reconnexion
    FakeWebSocket.last().drop();
    expect(gateway().detail).toBe(`Reconnexion passerelle (1/${max})…`);
    await failNextAttempt(1000);
    await failNextAttempt(2000);
    await failNextAttempt(4000);
    await failNextAttempt(8000);
    expect(gateway().detail).toBe(`Reconnexion passerelle (5/${max})…`);
    await failNextAttempt(10000);
    expect(gateway().state).toBe("erreur");
    expect(gateway().detail).toBe("Passerelle hors ligne (reconnexion épuisée)");
    const total = FakeWebSocket.instances.length;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60000);
    expect(FakeWebSocket.instances.length).toBe(total);
    live.dispose();

    // dispose() pendant l'attente du backoff : le timer de reconnexion est annulé
    const waiting = await connectedAdapter();
    FakeWebSocket.last().drop();
    expect(vi.getTimerCount()).toBe(1);
    const beforeWaiting = FakeWebSocket.instances.length;
    waiting.dispose();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(20000);
    expect(FakeWebSocket.instances.length).toBe(beforeWaiting);

    // dispose() pendant une tentative en cours : socket fermée, timeout d'ouverture (6 s) annulé
    const inFlight = await connectedAdapter();
    FakeWebSocket.last().drop();
    await vi.advanceTimersByTimeAsync(1000);
    const attempt = FakeWebSocket.last();
    expect(vi.getTimerCount()).toBe(1);
    inFlight.dispose();
    expect(attempt.closeCalls).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    const beforeInFlight = FakeWebSocket.instances.length;
    await vi.advanceTimersByTimeAsync(20000);
    expect(FakeWebSocket.instances.length).toBe(beforeInFlight);
  });
});
