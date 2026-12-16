// Logique pure du zoom/déplacement (écran 1). Transformation : translate(tx,ty) scale(scale), origine en haut à gauche.
export interface ZoomView { scale: number; tx: number; ty: number }
export interface Size { w: number; h: number }
export const MIN_SCALE = 1;
export const MAX_SCALE = 8;
export const DOUBLE_CLICK_SCALE = 2.5;
export const IDENTITY: ZoomView = { scale: 1, tx: 0, ty: 0 };

export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
/** Garde l'image couvrant la zone : tx ∈ [w − w·s, 0]. */
export function clampView(v: ZoomView, size: Size): ZoomView {
  const scale = clampScale(v.scale);
  return { scale, tx: Math.min(0, Math.max(size.w - size.w * scale, v.tx)), ty: Math.min(0, Math.max(size.h - size.h * scale, v.ty)) };
}
/** Facteur de zoom pour un deltaY de molette (Ctrl+molette). */
export const wheelFactor = (deltaY: number) => Math.exp(-deltaY * 0.002);
/** Zoom autour du point (px,py) de la zone : ce point reste fixe. */
export function zoomAt(v: ZoomView, factor: number, px: number, py: number, size: Size): ZoomView {
  const scale = clampScale(v.scale * factor);
  const k = scale / v.scale;
  return clampView({ scale, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k }, size);
}
export const pan = (v: ZoomView, dx: number, dy: number, size: Size): ZoomView => clampView({ ...v, tx: v.tx + dx, ty: v.ty + dy }, size);
/** Double clic : retour à 1× si déjà zoomé, sinon zoom ×2,5 autour du point. */
export const toggleZoom = (v: ZoomView, px: number, py: number, size: Size): ZoomView =>
  v.scale > 1 ? IDENTITY : zoomAt(v, DOUBLE_CLICK_SCALE, px, py, size);
export const isZoomed = (v: ZoomView) => v.scale > 1;
/** Point de la zone → coordonnées en pixels de l'image d'origine (S1-07). */
export function toImagePixel(v: ZoomView, px: number, py: number, size: Size, natural: Size): { x: number; y: number } {
  return { x: Math.round(((px - v.tx) / v.scale / size.w) * natural.w), y: Math.round(((py - v.ty) / v.scale / size.h) * natural.h) };
}
