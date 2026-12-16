export const VISION_LIVE_URL =
  "https://spark-20d1.taild68166.ts.net/RHaosN3oPX7z3kreaa970OvhQXJca4hQ/view/ajRGIuwMbQsmZDsAeS8rZeFsPZxZmJMA";

export const VISION_DASHBOARD_URL = VISION_LIVE_URL.split("/view/")[0]!;
export const VISION_ORIGIN = new URL(VISION_LIVE_URL).origin;
