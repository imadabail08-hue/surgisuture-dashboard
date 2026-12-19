import { AlertTriangleIcon, ChevronRightIcon, CloseIcon, GraduationCapIcon, SearchZoomIcon, VolumeOffIcon, VolumeOnIcon } from "@/design/icons";
import { useEffect } from "react";
import { glass } from "@/design";
import { useStore, isLiveCourseChannel } from "@/store";

/** Carte flottante légère affichée à côté du sujet zoomé pendant le cours interactif en direct. */
export function CourseCommentaryCard({ onNextStep }: { onNextStep?: () => void }) {
  const courseEnabled = useStore((s) => s.courseEnabled);
  const courseAutoZoom = useStore((s) => s.courseAutoZoom);
  const courseVoice = useStore((s) => s.courseVoice);
  const activeCourseComment = useStore((s) => s.activeCourseComment);
  const activeDrawer = useStore((s) => s.activeDrawer);
  const workflowStep = useStore((s) => s.workflowStep);
  const toggleCourseAutoZoom = useStore((s) => s.toggleCourseAutoZoom);
  const toggleCourseVoice = useStore((s) => s.toggleCourseVoice);
  const dismissCourseComment = useStore((s) => s.dismissCourseComment);
  const isLive = useStore(isLiveCourseChannel);

  useEffect(() => {
    const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (synth) synth.cancel();

    if (
      !courseEnabled ||
      !courseVoice ||
      !activeCourseComment ||
      !synth ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return () => {
        synth?.cancel();
      };
    }

    const spokenText = activeCourseComment.fix
      ? `${activeCourseComment.body} Comment faire : ${activeCourseComment.fix}`
      : activeCourseComment.body;
    const utt = new SpeechSynthesisUtterance(spokenText);
    utt.lang = "fr-FR";
    utt.rate = 1.02;
    const voices = synth.getVoices?.() ?? [];
    const frVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("fr") && /natural|online|google|hortense|paul|henri/i.test(v.name)) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("fr"));
    if (frVoice) utt.voice = frVoice;
    synth.speak(utt);

    return () => {
      synth.cancel();
    };
  }, [courseEnabled, courseVoice, activeCourseComment?.id, activeCourseComment?.body, activeCourseComment?.fix]);

  if (!courseEnabled || !activeCourseComment || activeDrawer !== null) return null;

  const isAlert = activeCourseComment.severity !== "info";

  return (
    <aside
      role="status"
      aria-label="Commentaire du cours interactif"
      className={`${glass} hud-glass fixed right-[114px] top-[136px] z-20 w-[330px] max-w-[calc(100vw-8rem)] pointer-events-auto rounded-2xl px-3.5 py-3 shadow-xl transition-all ${
        isAlert
          ? "border-2 border-amber-500/75 bg-amber-50/95 dark:bg-amber-950/90"
          : "border border-brand/35"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
            isAlert
              ? "bg-amber-100 text-amber-900 dark:bg-amber-900/80 dark:text-amber-100"
              : "bg-mint text-brandtext"
          }`}
        >
          {isAlert ? <AlertTriangleIcon /> : <GraduationCapIcon />} Cours Interactif
          <span
            data-testid="course-channel-badge"
            className={`px-1.5 py-px rounded-full text-[9px] font-black tracking-wide ${
              isLive
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200"
                : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
            }`}
          >
            {isLive ? "LIVE" : "DÉMO"}
          </span>
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleCourseAutoZoom}
            aria-label="Activer ou couper le zoom automatique"
            aria-pressed={courseAutoZoom}
            title={courseAutoZoom ? "Auto-Zoom actif" : "Auto-Zoom coupé"}
            className="hud-orb"
          >
            <SearchZoomIcon />
          </button>
          <button
            type="button"
            onClick={toggleCourseVoice}
            aria-label="Activer ou couper la voix"
            aria-pressed={courseVoice}
            title={courseVoice ? "Voix FR active" : "Voix FR coupée"}
            className="hud-orb"
          >
            {courseVoice ? <VolumeOnIcon /> : <VolumeOffIcon />}
          </button>
          <button
            type="button"
            onClick={dismissCourseComment}
            aria-label="Fermer le commentaire"
            className="hud-orb"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      <p className="text-xs font-extrabold text-ink mb-1">{activeCourseComment.title}</p>
      <p className="text-[12px] leading-snug font-medium text-ink/90">{activeCourseComment.body}</p>

      {activeCourseComment.fix && (
        <div className="mt-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-400/45 px-2.5 py-1.5 text-[11.5px] leading-snug text-amber-950 dark:text-amber-100">
          <span className="font-extrabold">Comment faire : </span>
          {activeCourseComment.fix}
        </div>
      )}

      {workflowStep !== null && onNextStep && !isAlert && !isLive && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={onNextStep}
            className="hud-action hud-primary px-2.5 py-1 text-[11px] font-extrabold"
          >
            Suivant <ChevronRightIcon />
          </button>
        </div>
      )}
    </aside>
  );
}
