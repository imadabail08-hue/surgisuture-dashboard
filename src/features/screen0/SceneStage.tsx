import { useState } from "react";
import { useStore } from "@/store";
import { DEFAULT_REF } from "@/contracts";
import { SurgiScene3D, SceneErrorBoundary } from "@/three";
import { WallScreen } from "./WallScreen";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Scène immersive plein écran :
 * - Affiche la vraie scène 3D Blender (Three.js / @react-three/fiber) dès que scene.models est configuré ;
 * - Repli automatique vers les rendus 2D Blender (room-blender.webp + WallScreen) si WebGL ou les GLB manquent.
 */
export function SceneStage({ variant = "room" }: { variant?: "room" | "zone" }) {
  const scene = useStore((s) => s.scene);
  const stageMode = useStore((s) => s.stageMode);
  const sceneZoom = useStore((s) => s.sceneZoom);
  const force2D = useStore((s) => s.force2D);
  const [failed, setFailed] = useState<string | null>(null);
  const [zoneFailed, setZoneFailed] = useState(false);

  const has3D = variant === "room" && !!scene?.models?.salle && !!scene?.models?.robot && !force2D;

  const ref = scene?.referenceSize ?? DEFAULT_REF;
  const ratio = ref.w / ref.h;
  const invRatio = ref.h / ref.w;
  const src = variant === "room" ? scene?.roomImage : scene?.zoneImage;
  const ok = !!src && failed !== src;
  const dur = prefersReducedMotion() ? "0ms" : "600ms";
  const rect = scene?.wallRect;

  let transform = `translate(0%, 0%) scale(${sceneZoom})`;
  let transformOrigin = "50% 50%";
  if (variant === "room" && stageMode === "wall" && rect) {
    const s = Math.min(ref.w / rect.w, ref.h / rect.h) * 0.86;
    transformOrigin = "0 0";
    transform = `translate(${(0.5 - ((rect.x + rect.w / 2) / ref.w) * s) * 100}%, ${(0.5 - ((rect.y + rect.h / 2) / ref.h) * s) * 100}%) scale(${s})`;
  }

  const render2DFallback = () => (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        containerType: "size",
        background: "linear-gradient(135deg, #16303C, #1F4452)",
      }}
    >
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
        style={{
          width: `max(100cqw, calc(100cqh * ${ratio}))`,
          height: `max(100cqh, calc(100cqw * ${invRatio}))`,
        }}
      >
        <div className="absolute inset-0" style={{ transformOrigin, transform, transition: `transform ${dur} ease` }}>
          {ok ? (
            <img
              src={src}
              alt={variant === "room" ? "Salle SURGISUTURE (scène Blender)" : "Zone de suture (scène Blender)"}
              className="absolute inset-0 w-full h-full object-cover"
              onError={() => setFailed(src!)}
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center text-sm font-bold text-white/80">
              Scène Blender à fournir
            </div>
          )}

          {variant === "room" && ok && <WallScreen />}
        </div>

        {variant === "room" && ok && (
          <div
            className="absolute inset-0 pointer-events-none"
            aria-hidden={stageMode !== "zone"}
            style={{ opacity: stageMode === "zone" ? 1 : 0, transition: `opacity ${dur} ease` }}
          >
            {scene?.zoneImage && !zoneFailed ? (
              <img
                src={scene.zoneImage}
                alt="Zone de suture · rendu Blender"
                className="absolute inset-0 w-full h-full object-cover"
                onError={() => setZoneFailed(true)}
              />
            ) : (
              <div
                className="absolute inset-0 grid place-items-center text-sm font-bold text-muted"
                style={{ background: "linear-gradient(135deg, var(--c-mint), var(--c-surface))" }}
              >
                Image à fournir
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative w-full h-full">
      {has3D ? (
        <SceneErrorBoundary fallback={render2DFallback()}>
          <SurgiScene3D />
        </SceneErrorBoundary>
      ) : (
        render2DFallback()
      )}
    </div>
  );
}
