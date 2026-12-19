import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePcPoints, PcInferenceSession } from "./pc-inference";

const metadata = { width: 512, height: 384, pairs: [{ id: 1, entry_px: [4, 5], exit_px: [9, 6] }] };
const jpeg = new Blob(["test"], { type: "image/jpeg" });
const signal = new AbortController().signal;
const tokenResponse = (token: string) => Response.json({ token });
afterEach(() => vi.unstubAllGlobals());

describe("X-Points", () => {
  it("lit les paires reçues et accepte une liste vide", () => {
    expect(parsePcPoints(JSON.stringify(metadata))).toEqual(metadata);
    expect(parsePcPoints(JSON.stringify({ ...metadata, pairs: [] }))?.pairs).toEqual([]);
  });
  it("ignore un en-tête absent, malformé ou hors image", () => {
    for (const header of [null, "", "{", JSON.stringify({ ...metadata, width: 2 })]) {
      expect(parsePcPoints(header)).toBeNull();
    }
  });
});

describe("session PC dédiée", () => {
  it("réutilise sa session après 204 et restitue l’image et les métadonnées", async () => {
    const mock = vi.fn().mockResolvedValueOnce(tokenResponse("local_1"))
      .mockResolvedValueOnce(new Response()).mockResolvedValueOnce(new Response(null, {status: 204}))
      .mockResolvedValueOnce(new Response()).mockResolvedValueOnce(new Response(jpeg, {
        headers: { "X-Points": JSON.stringify(metadata) },
      }));
    vi.stubGlobal("fetch", mock);
    const session = new PcInferenceSession();
    expect(await session.predict(jpeg, signal)).toBeNull();
    const result = await session.predict(jpeg, signal);
    expect(result?.points).toEqual(metadata);
    expect(result?.image.size).toBe(jpeg.size);
    expect(mock.mock.calls.map(c => c[0])).toEqual(["/vision-api/session", "/vision-api/frame/local_1",
      "/vision-api/result/local_1", "/vision-api/frame/local_1", "/vision-api/result/local_1"]);
    expect(mock.mock.calls[1]?.[1]).toMatchObject({ method: "POST", body: jpeg, signal });
  });
  it("renouvelle uniquement sa session après expiration", async () => {
    const mock = vi.fn().mockResolvedValueOnce(tokenResponse("old")).mockResolvedValueOnce(new Response(null, {status: 404}))
      .mockResolvedValueOnce(tokenResponse("new")).mockResolvedValueOnce(new Response())
      .mockResolvedValueOnce(new Response(null, {status: 204}));
    vi.stubGlobal("fetch", mock);
    const session = new PcInferenceSession();
    await expect(session.predict(jpeg, signal)).rejects.toThrow("404");
    await session.predict(jpeg, signal);
    expect(mock.mock.calls[2]?.[0]).toBe("/vision-api/session");
    expect(mock.mock.calls[3]?.[0]).toBe("/vision-api/frame/new");
  });
});
