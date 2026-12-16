import { describe, it, expect } from "vitest";
import { IDENTITY, MAX_SCALE, clampView, pan, toImagePixel, toggleZoom, wheelFactor, zoomAt } from "./zoom";
const size = { w: 400, h: 300 };
describe("zoom (fonction pure)", () => {
  it("molette : vers le haut agrandit, vers le bas réduit", () => { expect(wheelFactor(-100)).toBeGreaterThan(1); expect(wheelFactor(100)).toBeLessThan(1); });
  it("le point sous le curseur reste fixe", () => {
    const v = { scale: 2, tx: -200, ty: -150 };
    const n = zoomAt(v, 1.5, 200, 150, size);
    expect((200 - n.tx) / n.scale).toBeCloseTo((200 - v.tx) / v.scale);
    expect((150 - n.ty) / n.scale).toBeCloseTo((150 - v.ty) / v.scale);
  });
  it("échelle bornée entre 1 et 8", () => {
    expect(zoomAt(IDENTITY, 0.1, 10, 10, size)).toEqual(IDENTITY);
    expect(zoomAt(IDENTITY, 100, 10, 10, size).scale).toBe(MAX_SCALE);
  });
  it("déplacement borné : l'image couvre toujours la zone", () => {
    const v = pan({ scale: 2, tx: -10, ty: -10 }, 500, 500, size);
    expect(v.tx).toBe(0); expect(v.ty).toBe(0);
    const w = pan({ scale: 2, tx: -10, ty: -10 }, -5000, -5000, size);
    expect(w.tx).toBe(-400); expect(w.ty).toBe(-300);
    expect(clampView({ scale: 1, tx: -50, ty: 20 }, size)).toEqual(IDENTITY);
  });
  it("double clic : zoome puis revient à 1×", () => {
    const z = toggleZoom(IDENTITY, 100, 100, size); expect(z.scale).toBeGreaterThan(1);
    expect(toggleZoom(z, 100, 100, size)).toEqual(IDENTITY);
  });
  it("pas de déplacement à 1× ; conversion en pixels de l'image", () => {
    expect(pan(IDENTITY, 30, 30, size)).toEqual(IDENTITY);
    expect(toImagePixel(IDENTITY, 200, 150, size, { w: 1280, h: 720 })).toEqual({ x: 640, y: 360 });
    expect(toImagePixel({ scale: 2, tx: -200, ty: -150 }, 200, 150, size, { w: 1280, h: 720 })).toEqual({ x: 640, y: 360 });
  });
});
