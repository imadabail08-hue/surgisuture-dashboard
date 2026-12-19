export interface PcPoints {
  width: number;
  height: number;
  pairs: { id: number; entry_px: [number, number]; exit_px: [number, number] }[];
}

export function parsePcPoints(header: string | null): PcPoints | null {
  if (!header) return null;
  try {
    const data = JSON.parse(header);
    if (!data || !Number.isInteger(data.width) || data.width <= 0 ||
        !Number.isInteger(data.height) || data.height <= 0 || !Array.isArray(data.pairs)) return null;
    const point = (xy: unknown) => Array.isArray(xy) && xy.length === 2 &&
      xy.every(Number.isFinite) && xy[0] >= 0 && xy[0] < data.width && xy[1] >= 0 && xy[1] < data.height;
    if (!data.pairs.every((pair: PcPoints["pairs"][number]) =>
      pair && Number.isInteger(pair.id) && point(pair.entry_px) && point(pair.exit_px))) return null;
    return { width: data.width, height: data.height, pairs: data.pairs };
  } catch { return null; }
}

/** Tokens are scoped to one local capture. No URL from the shared viewer is accepted. */
export class PcInferenceSession {
  private token: string | null = null;

  private async request(path: string, init: RequestInit) {
    const response = await fetch("/vision-api/" + path, { ...init, cache: "no-store", redirect: "error" });
    if (!response.ok) {
      if (response.status === 404 || response.status === 410) this.token = null;
      throw new Error("Service IA indisponible (" + response.status + ")");
    }
    return response;
  }

  async predict(jpeg: Blob, signal: AbortSignal) {
    if (!this.token) {
      const response = await this.request("session", { method: "POST", signal });
      const { token } = await response.json();
      if (typeof token !== "string" || !/^[a-zA-Z0-9_-]+$/.test(token)) throw new Error("Session IA invalide");
      this.token = token;
    }
    const token = this.token;
    await this.request("frame/" + token, { method: "POST", body: jpeg, signal });
    const result = await this.request("result/" + token, { signal });
    if (result.status === 204) return null;
    const image = await result.blob();
    if (!image.type.startsWith("image/") || image.size === 0) throw new Error("Image IA invalide");
    return { image, points: parsePcPoints(result.headers.get("X-Points")) };
  }
}
