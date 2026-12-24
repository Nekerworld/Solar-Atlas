import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/history";
import { encounterSpeedCap, isSmallFlyby } from "../../src/scene/chronicle/encounterSpeed";
import { extendDartWindow } from "../../src/scene/chronicle/encounters";
import { TARGETS, buildSyntheticWindow } from "../../src/scene/chronicle/synthetic";
import { createChapterClock, jdOf, sampleTrack } from "../../src/utils/missionClock";

const byId = id => missions.find(m => m.id === id);

describe("작은 천체 근접 통과", () => {
  const flybys = missions.flatMap(m => (m.stage?.windows ?? []).filter(w => w.kind === "flyby").map(spec => ({ m, spec, win: buildSyntheticWindow(spec, 0) })))
    .filter(({ win }) => isSmallFlyby(win));

  it("챕터 전체가 궤적 안에 있고 최근접을 담는다", () => {
    expect(flybys.length).toBeGreaterThanOrEqual(7);
    for (const { m, spec, win } of flybys) {
      const end = jdOf(m.stage.end ?? "2100-01-01");
      const chapter = createChapterClock(m.stage.chapters, end).chapters.find(c => c.view === `window:${spec.id}`);
      expect(chapter.startJd, m.id).toBeGreaterThanOrEqual(win.craft[0][0]);
      expect(chapter.endJd, m.id).toBeLessThanOrEqual(win.craft.at(-1)[0]);
      expect(chapter.startJd, m.id).toBeLessThan(win.encounter.jd);
      expect(chapter.endJd, m.id).toBeGreaterThan(win.encounter.jd);
    }
  });

  it("최근접 거리의 두 배 안쪽을 몇 초에 걸쳐 지난다", () => {
    for (const { m, win } of flybys) {
      const { jd, passSec } = win.encounter;
      let seconds = 0;
      const step = passSec / 200;
      for (let t = -passSec * Math.sqrt(3); t < passSec * Math.sqrt(3); t += step) seconds += step / Math.min(1e4, encounterSpeedCap(win, jd + t / 86400));
      expect(seconds, m.id).toBeGreaterThan(5);
      expect(seconds, m.id).toBeLessThan(20);
    }
  });

  it("근접 통과가 아니면 느려지지 않는다", () => {
    expect(encounterSpeedCap(null, 0)).toBe(Infinity);
    expect(encounterSpeedCap({ craft: [] }, 0)).toBe(Infinity);
  });
});

describe("DART", () => {
  const data = JSON.parse(readFileSync("public/data/chronicle/missions/dart.v1.json", "utf8"));
  const win = extendDartWindow(data.windows.find(w => w.id === "didymos"));

  it("기록된 시각에 디모르포스 표면에 닿는다", () => {
    const seconds = (data.t0Jd + win.impact.day - jdOf("2022-09-26 23:14:24")) * 86400;
    expect(Math.abs(seconds)).toBeLessThan(3);
    const moon = win.bodies.Dimorphos.at(-1).slice(1);
    expect(Math.hypot(...win.impact.pos.map((p, k) => p - moon[k]))).toBeCloseTo(0.087, 5);
  });

  it("LICIACube는 충돌 뒤 약 57 km 거리를 지난다", () => {
    let closest = Infinity;
    for (let t = 1; t < 600; t++) closest = Math.min(closest, Math.hypot(...sampleTrack(win.craft, win.impact.day + t / 86400)));
    expect(closest).toBeGreaterThan(54);
    expect(closest).toBeLessThan(60);
    const chapter = byId("dart").stage.chapters.find(c => c.id === "liciacube-flyby");
    expect(jdOf(chapter.start) - data.t0Jd).toBeGreaterThan(win.impact.day);
  });
});

describe("위성·행성 근접 통과", () => {
  const flybys = missions.flatMap(m => (m.stage?.windows ?? []).filter(w => w.kind === "flyby").map(w => [m.id, w]));
  it.each(flybys)("%s: 최근접 고도가 자료와 같고 표면을 뚫지 않는다", (_, spec) => {
    const R = TARGETS[spec.target].radius;
    const { craft } = buildSyntheticWindow(spec, 2440000.5);
    const lowest = Math.min(...craft.map(p => Math.hypot(p[1], p[2], p[3]))) - R;
    expect(Math.abs(lowest - spec.periKm)).toBeLessThan(spec.periKm * 0.05 + 1);
  });
  it("위성 근접 장면은 모행성과 텍스처를 갖는다", () => {
    for (const [, spec] of flybys.filter(([, w]) => w.id.startsWith("near-"))) {
      const target = TARGETS[spec.target];
      expect(target.texture).toBeTruthy();
      expect(TARGETS[target.parent].texture).toBeTruthy();
      expect(target.parentKm).toBeGreaterThan(TARGETS[target.parent].radius);
      expect(isSmallFlyby({ target: spec.target, synthetic: spec })).toBe(true);
    }
  });
});
