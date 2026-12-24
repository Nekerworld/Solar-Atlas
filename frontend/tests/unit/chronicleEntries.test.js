import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { ENTRIES, ENTRY_PROFILES, entryCounter, entryHeading, entryOf, entryTrack, visitEntries } from "../../src/data/chronicle/entries";
import { touchdownLead } from "../../src/data/chronicle/touchdowns";
import { createChapterClock, jdOf, sampleTrack } from "../../src/utils/missionClock";
import { TARGETS, buildSyntheticWindow } from "../../src/scene/chronicle/synthetic";

const withEntry = missions.filter(m => m.stage?.chapters.some(c => c.view === "entry"));

describe("대기권 진입 곡선", () => {
  it.each(Object.keys(ENTRY_PROFILES))("%s: 우주에서 시작해 달아올랐다가 불꽃이 꺼진 채 끝난다", name => {
    const track = entryTrack(name);
    expect(track.at(0).height).toBeGreaterThanOrEqual(118);
    expect(track.at(0).heat).toBeLessThan(0.15);
    expect(track.at(track.peakAt).heat).toBeGreaterThan(0.9);
    expect(track.at(track.end).heat).toBe(0);
    let previous = Infinity;
    for (let t = -60; t <= track.end; t += 5) {
      const { height, speed, range, heat } = track.at(t);
      expect(height).toBeGreaterThan(5);
      expect(speed).toBeGreaterThan(0);
      if (t < track.end) expect(range).toBeLessThan(previous);
      expect(heat).toBeGreaterThanOrEqual(0);
      expect(heat).toBeLessThanOrEqual(1);
      previous = range;
    }
  });
});

describe("진입 챕터", () => {
  it("대상 임무와 방문선 귀환마다 들어간다", () => {
    expect(withEntry.map(m => m.id).sort()).toEqual([...new Set([...Object.keys(ENTRIES), "iss"])].sort());
    for (const id of ["iss", "mir", "hubble", "salyut-1", "skylab"]) {
      const mission = missions.find(m => m.id === id);
      for (const [visit, spec] of visitEntries(id)) {
        const chapter = mission.stage.chapters.find(c => c.id === `${visit}-entry`);
        expect(entryOf(id, chapter)).toBe(spec);
      }
    }
  });
  it.each(withEntry.map(m => [m.id, m]))("%s: 앞뒤 챕터에 잘리지 않고 착륙 장면보다 먼저 끝난다", (id, mission) => {
    const { chapters } = createChapterClock(mission.stage.chapters, jdOf("2030-01-01"));
    chapters.forEach((chapter, i) => {
      if (chapter.view !== "entry") return;
      const spec = entryOf(id, chapter);
      expect(chapter.title, chapter.id).toBeTruthy();
      expect(chapter.text, chapter.id).toBeTruthy();
      expect((chapter.endJd - chapter.startJd) * 86400, chapter.id).toBeCloseTo(spec.to - spec.from, 0);
      if (i) expect(chapters[i - 1].endJd).toBeLessThanOrEqual(chapter.startJd + 1e-9);
      if (spec.touch) expect(spec.land - touchdownLead(spec.touch)).toBeGreaterThan(spec.to);
      // 한 장면은 1분 안팎
      expect((spec.to - spec.from) / spec.speed).toBeGreaterThan(40);
      expect((spec.to - spec.from) / spec.speed).toBeLessThan(75);
      expect(Number.isFinite(entryHeading(spec))).toBe(true);
    });
  });
  it("컬럼비아 사고(STS-107)는 조사위원회 보고서의 고도와 시각을 따른다", () => {
    const mission = missions.find(m => m.id === "sts-107-columbia");
    const parts = mission.stage.chapters.filter(c => c.view === "entry").map(c => entryOf(mission.id, c));
    expect(parts).toHaveLength(4);
    parts.slice(1).forEach((part, i) => expect(part.from).toBe(parts[i].to)); // 빈틈없이 이어진다
    const [entry] = parts, loss = parts.at(-1);
    expect(jdOf(loss.event.at) + loss.breakAt / 86400).toBeCloseTo(jdOf("2003-02-01 14:00:21"), 4);
    const track = entryTrack(entry.profile);
    for (const [t, feet, mach] of [[557, 231600, 23], [614, 227400, 22.5], [683, 223400, 21.8], [851, 209800, 19.5], [923, 200700, 18.1]]) {
      expect(Math.abs(track.at(t).height - feet * 0.0003048)).toBeLessThan(0.3);
      expect(Math.abs(track.at(t).speed - mach * 0.309)).toBeLessThan(0.1);
    }
    expect(loss.shed).toBeUndefined();
    expect(loss.accident.shed.every(([at]) => at < loss.breakAt)).toBe(true);
  });
});

describe("진입 경과 카운터", () => {
  const at = (id, view = "entry") => {
    const chapter = missions.find(m => m.id === id).stage.chapters.find(c => c.view === view);
    return sec => entryCounter(id, chapter, jdOf("2003-02-01 13:44:09") + sec / 86400);
  };
  it("컬럼비아의 진입 챕터에서 카드와 같은 기준으로 센다", () => {
    const counter = at("sts-107-columbia");
    expect(counter(-42)).toEqual({ before: true, text: "0분 42초" });
    expect(counter(0)).toEqual({ before: false, text: "0분 00초" });
    expect(counter(487)).toEqual({ before: false, text: "8분 07초" });
    expect(counter(576.9).text).toBe("9분 36초");
    expect(counter(577).text).toBe("9분 37초"); // 첫 조각이 목격된 때
  });
  it("다른 챕터와 다른 임무에는 뜨지 않는다", () => {
    expect(at("sts-107-columbia", "ascent")(10)).toBeNull();
    expect(at("sts-1")(10)).toBeNull();
  });
});

describe("행성 대기 진입 궤적", () => {
  const windows = missions.flatMap(({ id, stage }) => (stage?.windows ?? []).filter(w => w.kind === "landing").map(spec => [`${id}:${spec.id}`, spec]));
  it.each(windows)("%s: 진입 속도로 비스듬히 들어와 계속 내려간다", (name, spec) => {
    const at = jdOf(spec.at);
    const win = buildSyntheticWindow(spec, at - 10);
    const R = TARGETS[spec.target].radius;
    const entry = win.markers.find(m => m.kind === "entry").day;
    const state = day => {
      const a = sampleTrack(win.craft, day, [0, 0, 0]), b = sampleTrack(win.craft, day + 1 / 86400, [0, 0, 0]);
      return { height: Math.hypot(...a) - R, speed: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) };
    };
    expect(state(entry).height).toBeCloseTo(spec.entryKm, 0);
    const [slowest, fastest] = { Mars: [4.5, 7.5], Venus: [9, 12.5], Titan: [5, 7], 599: [44, 50] }[spec.target];
    // 대기에 닿기 전에도 같은 속도로 날아온다
    for (const back of [300, 0]) {
      expect(state(entry - back / 86400).speed).toBeGreaterThan(slowest);
      expect(state(entry - back / 86400).speed).toBeLessThan(fastest);
    }
    let last = Infinity;
    for (let t = 0; t < (10 - entry) * 86400; t += 5) {
      const { height } = state(entry + t / 86400);
      expect(height).toBeLessThanOrEqual(last + 1e-3);
      last = height;
    }
    for (let i = 1; i < win.craft.length; i++) expect(win.craft[i][0]).toBeGreaterThanOrEqual(win.craft[i - 1][0]);
  });
});
