import { create } from "zustand";

export interface VisionPair { id: number; entry_px: [number, number]; exit_px: [number, number] }
export interface VisionFrame { width: number; height: number; pairs: VisionPair[]; image: Blob; capturedAt: number }
interface VisionState {
  frame: VisionFrame | null;
  captured: VisionFrame | null;
  selectedId: number | null;
  status: "waiting" | "live" | "disconnected";
  setFrame(frame: VisionFrame): void;
  setStatus(status: VisionState["status"]): void;
  capture(): void;
  select(id: number): void;
}
export const useVisionLive = create<VisionState>((set) => ({
  frame: null, captured: null, selectedId: null, status: "waiting",
  setFrame: (frame) => set({ frame, status: "live" }),
  setStatus: (status) => set({ status, ...(status === "live" ? {} : { frame: null }) }),
  capture: () => set((state) => state.frame && Date.now() - state.frame.capturedAt < 5000 ? { captured: state.frame, selectedId: null } : {}),
  select: (id) => set((state) => state.captured?.pairs.some((pair) => pair.id === id) ? { selectedId: id } : {}),
}));

export function readVisionFrame(value: unknown): VisionFrame | null {
  if (!value || typeof value !== "object") return null;
  const message = value as { source?: unknown; type?: unknown; data?: unknown; image?: unknown };
  if (message.source !== "surgisuture-live" || message.type !== "frame" || !(message.image instanceof Blob) || message.image.type !== "image/jpeg" || !message.data || typeof message.data !== "object") return null;
  const data = message.data as { width?: unknown; height?: unknown; pairs?: unknown };
  if (typeof data.width !== "number" || !Number.isInteger(data.width) || data.width < 1 || typeof data.height !== "number" || !Number.isInteger(data.height) || data.height < 1 || !Array.isArray(data.pairs) || data.pairs.length > 200) return null;
  const { width, height } = data;
  const valid = data.pairs.every((p: unknown) => {
    if (!p || typeof p !== "object") return false;
    const pair = p as VisionPair;
    return Number.isInteger(pair.id) && [pair.entry_px, pair.exit_px].every((xy) => Array.isArray(xy) && xy.length === 2 && xy.every(Number.isInteger) && xy[0] >= 0 && xy[0] < width && xy[1] >= 0 && xy[1] < height);
  });
  return valid ? { width, height, pairs: data.pairs as VisionPair[], image: message.image, capturedAt: Date.now() } : null;
}
