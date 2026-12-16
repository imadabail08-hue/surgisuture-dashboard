import { useEffect, useRef, useState } from "react";
import { IDENTITY, isZoomed, pan, toggleZoom, toImagePixel, wheelFactor, zoomAt, type ZoomView } from "./zoom";

interface Props { title: string; src: string | null; simulation: boolean; onPixel?: (p: { x: number; y: number } | null) => void }

/** Zone d'image : Ctrl+molette, double clic, glisser, Échap. Sans flux : « Image à recevoir » (aucune image inventée). */
export function ZoomPane({ title, src, simulation, onPixel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [view, setView] = useState<ZoomView>(IDENTITY);
  const size = () => { const r = box.current!.getBoundingClientRect(); return { w: r.width, h: r.height }; };
  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  useEffect(() => { // Ctrl+molette : écouteur non passif pour pouvoir empêcher le zoom du navigateur
    const el = box.current;
    if (!el || !src) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const p = local(e);
      setView((v) => zoomAt(v, wheelFactor(e.deltaY), p.x, p.y, size()));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [src]);

  return (
    <figure className="m-0">
      <figcaption className="flex items-center gap-2 mb-1 text-sm font-bold">
        {title}
        {simulation && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-warnbg text-warntext">Simulation</span>}
        {src && isZoomed(view) && <span className="text-xs text-muted font-normal">×{view.scale.toFixed(1)} · Échap pour réinitialiser</span>}
      </figcaption>
      <div
        ref={box} tabIndex={src ? 0 : -1} role="group" aria-label={`${title} · zoom : Ctrl+molette, double clic, glisser, Échap`}
        className="relative overflow-hidden rounded-xl border border-line bg-mint aspect-video select-none"
        style={{ cursor: src ? (isZoomed(view) ? "grab" : "zoom-in") : "default", touchAction: "none" }}
        onDoubleClick={(e) => { if (src) { const p = local(e); setView((v) => toggleZoom(v, p.x, p.y, size())); } }}
        onPointerDown={(e) => { if (src && isZoomed(view)) { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); } }}
        onPointerMove={(e) => {
          if (drag.current) { const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y; drag.current = { x: e.clientX, y: e.clientY }; setView((v) => pan(v, dx, dy, size())); }
          if (src && img.current?.naturalWidth) { const p = local(e); onPixel?.(toImagePixel(view, p.x, p.y, size(), { w: img.current.naturalWidth, h: img.current.naturalHeight })); }
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => onPixel?.(null)}
        onKeyDown={(e) => { if (e.key === "Escape" && isZoomed(view)) { e.stopPropagation(); setView(IDENTITY); } }}
      >
        {src ? (
          <img ref={img} src={src} alt={title} draggable={false} className="absolute inset-0 w-full h-full object-contain"
            style={{ transformOrigin: "0 0", transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` }} />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-sm font-bold text-muted">Image à recevoir</div>
        )}
      </div>
    </figure>
  );
}
