import { describe, expect, it } from "vitest";
import { readVisionFrame, useVisionLive } from "./vision-live";

describe("live vision results", () => {
  it("accepts bounded image coordinates and rejects coordinates outside the image", () => {
    const payload = { source: "surgisuture-live", type: "frame", image: new Blob(["jpeg"], { type: "image/jpeg" }), data: { width: 100, height: 80, pairs: [{ id: 1, entry_px: [10, 20], exit_px: [30, 40] }] } };
    expect(readVisionFrame(payload)?.pairs[0]?.entry_px).toEqual([10, 20]);
    payload.data.pairs[0]!.exit_px = [100, 40];
    expect(readVisionFrame(payload)).toBeNull();
  });
  it("freezes the frame and keeps selection independent of later frames", () => {
    const frame = { width: 100, height: 80, pairs: [{ id: 1, entry_px: [10, 20] as [number, number], exit_px: [30, 40] as [number, number] }], image: new Blob(), capturedAt: Date.now() };
    useVisionLive.getState().setFrame(frame); useVisionLive.getState().capture(); useVisionLive.getState().select(1);
    useVisionLive.getState().setStatus("disconnected");
    expect(useVisionLive.getState().frame).toBeNull();
    expect(useVisionLive.getState().captured).toBe(frame);
    expect(useVisionLive.getState().selectedId).toBe(1);
  });
});
