import { describe, expect, it } from "vitest";
import { useStore } from "@/store";
import { LiveAdapter } from "@/adapters";
import {
  buildVisionCourseComment, buildMidlineCourseComment, buildRobotMoveCourseComment,
  buildSuturePointCourseComment, buildCompleteCourseComment, evaluateCourseErrors,
  buildLiveConnectedCourseComment, buildAuthApprovedCourseComment,
  buildLiveWf01CourseComment, buildLiveRobotMoveCourseComment,
  buildLivePointCourseComment, buildLiveCompleteCourseComment,
} from "./interactive-course";

const geometry = { pairsCount: 9, marginMm: 3.5, stepMm: 2 };
const point = buildSuturePointCourseComment({ ...geometry, pointNumber: 3, totalPoints: 9 });
const normal = {
  demoStopRequested: false, demoIncidentType: null, authDecision: "autorise",
  sessionMarginMm: 1, sessionStepMm: 1.2, filteredCount: 0, threshold: null, focusPointIndex: 2,
};

describe("cours interactif", () => {
  it.each([
    [buildVisionCourseComment({ ...geometry, modelName: "IA" }), "vision_detect", "wall"],
    [buildMidlineCourseComment(geometry), "midline_plan", "v12"],
    [buildRobotMoveCourseComment({ progress: 1, jointsDeg: [0, 0, 0, 0] }), "robot_move", "v19"],
    [buildRobotMoveCourseComment({ progress: 1.1, jointsDeg: [0, 0, 0, 0] }), "robot_move", "zone"],
    [point, "suture_point", "zone"],
    [buildCompleteCourseComment({ pointsDone: 9 }), "complete", "overview"],
  ] as const)("produit %s", (comment, kind, zoomPreset) => {
    expect(comment).toMatchObject({ kind, zoomPreset, severity: "info" });
    expect(comment.title.trim()).not.toBe("");
    expect(comment.body.trim()).not.toBe("");
    expect(comment.body.length).toBeLessThan(220);
  });

  it("produit les commentaires de connexion Live et d’autorisation M04", () => {
    const live = buildLiveConnectedCourseComment();
    expect(live).toMatchObject({
      id: "live_connected", kind: "vision_detect", severity: "info",
      title: "Passerelle Live connectée", zoomPreset: "overview",
    });
    expect(live.body).toContain("ROS 2");
    expect(live.body.length).toBeLessThan(220);

    const auth = buildAuthApprovedCourseComment({ pointNumber: 1, totalPoints: 3 });
    expect(auth).toMatchObject({
      id: "auth_approved_1", kind: "robot_move", severity: "info",
      title: "Point P1/3 autorisé", zoomPreset: "zone",
    });
    expect(auth.body).toContain("P1/3");
    expect(auth.body.length).toBeLessThan(220);
  });

  it("produit des textes 100 % LIVE sans vocabulaire de démo", () => {
    const comments = [
      buildLiveWf01CourseComment({ totalPoints: 3 }),
      buildLiveRobotMoveCourseComment({ jointsDeg: [10.4, -5.6, 20, 3] }),
      buildLivePointCourseComment({ pointNumber: 2, totalPoints: 3, stepMm: 1.5, marginMm: 1 }),
      buildLiveCompleteCourseComment({ pointsDone: 3, totalPoints: 3 }),
    ];
    for (const c of comments) {
      expect(c.source).toBe("live");
      expect(`${c.title} ${c.body}`.toLowerCase()).not.toContain("berceau");
      expect(c.body.length).toBeLessThan(220);
    }
    expect(comments[0]!.body).toContain("point 1/3");
    expect(comments[1]!.body).toContain("J1 10°");
    expect(comments[2]).toMatchObject({ id: "live_point_2", focusPointIndex: 1, zoomPreset: "zone" });
    expect(comments[3]!.body).toContain("3/3");
  });

  it("isole strictement les canaux démo et live", () => {
    const state = useStore.getState;
    state().reset();
    const liveC = { ...point, source: "live" as const };
    const demoC = { ...point, source: "demo" as const };
    try {
      // Canal Démo : un commentaire live est ignoré.
      state().setCourseComment(liveC);
      expect(state().activeCourseComment).toBeNull();
      state().setCourseComment(demoC);
      expect(state().activeCourseComment).toEqual(demoC);
      state().dismissCourseComment();

      // Canal LIVE : un commentaire démo est ignoré.
      useStore.setState({ adapter: new LiveAdapter("http://127.0.0.1:8000") });
      state().setCourseComment(demoC);
      expect(state().activeCourseComment).toBeNull();
      state().setCourseComment(liveC);
      expect(state().activeCourseComment).toEqual(liveC);

      // Bascule démo locale : le commentaire live est effacé, puis le commentaire démo aussi.
      state().setLocalDemoActive(true);
      expect(state().activeCourseComment).toBeNull();
      state().setCourseComment(liveC);
      expect(state().activeCourseComment).toBeNull();
      state().setCourseComment(demoC);
      expect(state().activeCourseComment).toEqual(demoC);
      state().setLocalDemoActive(false);
      expect(state().activeCourseComment).toBeNull();
    } finally {
      state().reset();
    }
  });

  it("conserve le numéro et l’index du point", () => {
    expect(point).toMatchObject({ title: "Point P3/9", focusPointIndex: 2 });
  });

  it.each([
    [{ demoStopRequested: true }, "error_safety", "error", "zone", /réarmer/],
    [{ demoIncidentType: "collision" }, "error_safety", "error", "zone", /réarmer/],
    [{ authDecision: "refused" }, "error_safety", "warn", "zone", /validation/],
    [{ authDecision: "refus" }, "error_safety", "warn", "zone", /validation/],
    [{ sessionMarginMm: 0.9 }, "error_point", "error", "v12", /1,0 mm/],
    [{ sessionStepMm: 1.1 }, "error_point", "warn", "v12", /1,2 et 6,0 mm/],
    [{ sessionStepMm: 6.1 }, "error_point", "warn", "v12", /1,2 et 6,0 mm/],
    [{ threshold: 0 }, "error_point", "warn", "wall", /caméra USB/],
  ] as const)("traite %j", (change, kind, severity, zoomPreset, fix) => {
    const error = evaluateCourseErrors({ ...normal, ...change });
    expect(error).toMatchObject({ kind, severity, zoomPreset });
    expect(error?.fix).toMatch(fix);
    if (zoomPreset === "v12") expect(error?.focusPointIndex).toBe(2);
  });

  it("accepte les bornes inclusives et donne priorité à l’arrêt", () => {
    expect(evaluateCourseErrors(normal)).toBeNull();
    expect(evaluateCourseErrors({ ...normal, sessionStepMm: 6, threshold: 0, filteredCount: 1 })).toBeNull();
    expect(evaluateCourseErrors({ ...normal, sessionMarginMm: 0, demoStopRequested: true })?.kind).toBe("error_safety");
  });

  it("gère les arrêts et incidents live ROS 2", () => {
    const liveStop = evaluateCourseErrors({ ...normal, liveStopActive: true });
    expect(liveStop).toMatchObject({
      id: "safety_stop",
      kind: "error_safety",
      severity: "error",
      zoomPreset: "zone",
      title: "Arrêt sécurité ROS 2",
    });
    expect(liveStop?.fix).toMatch(/réarmer/);

    const liveIncident = evaluateCourseErrors({ ...normal, liveIncidentTitle: "collision bras" });
    expect(liveIncident).toMatchObject({
      id: "safety_stop",
      kind: "error_safety",
      severity: "error",
      zoomPreset: "zone",
      title: "Arrêt sécurité ROS 2",
    });
    expect(liveIncident?.body).toContain("collision bras");
  });

  it("gère les options et le commentaire du cours", () => {
    const state = useStore.getState;
    state().reset();
    try {
      expect(state()).toMatchObject({ courseEnabled: true, courseAutoZoom: true, courseVoice: false, activeCourseComment: null });
      state().setCourseComment(point);
      expect(state().activeCourseComment).toEqual(point);
      state().dismissCourseComment();
      expect(state().activeCourseComment).toBeNull();
      state().setCourseComment(point);
      state().toggleCourseEnabled();
      state().toggleCourseAutoZoom();
      state().toggleCourseVoice();
      state().setCourseComment(point);
      expect(state()).toMatchObject({ courseEnabled: false, courseAutoZoom: false, courseVoice: true, activeCourseComment: null });
      state().toggleCourseEnabled();
      state().setCourseComment(point);
    } finally {
      state().reset();
    }
    expect(state().activeCourseComment).toBeNull();
  });
});
