const env = (import.meta as { env?: Record<string, string | undefined> }).env;

/**
 * URL du flux vision (Spark), lue depuis `VITE_VISION_LIVE_URL` (`.env.local`, non versionné).
 * Chaîne vide si non configurée : l'application démarre quand même (flux vision indisponible).
 */
export const VISION_LIVE_URL: string = (env?.VITE_VISION_LIVE_URL ?? "").trim();

export const VISION_DASHBOARD_URL: string = VISION_LIVE_URL.split("/view/")[0] ?? "";

function safeOrigin(url: string): string {
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

export const VISION_ORIGIN: string = safeOrigin(VISION_LIVE_URL);
