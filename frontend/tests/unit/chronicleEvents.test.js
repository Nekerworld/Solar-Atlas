import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { ev, legacyEventChapters, skip, windowLimit } from "../../src/data/chronicle/events";
import { createChapterClock, jdOf, parseDuration } from "../../src/utils/missionClock";

describe("parseDuration", () => {
  it("reads s/m/h/d and numbers", () => {
    expect(parseDuration("30m")).toBeCloseTo(30 / 1440);
    expect(parseDuration("2h")).toBeCloseTo(1 / 12);
    expect(parseDuration("3d")).toBe(3);
    expect(parseDuration("90s")).toBeCloseTo(90 / 86400);
    expect(parseDuration(0.5)).toBe(0.5);
    expect(parseDuration(undefined)).toBeNull();
  });
});

describe("event clock", () => {
  const chapters = [
    ev("a", "A", "2000-01-01 00:00", "launch", "pad", "", { window: "1h" }),
    skip("s", "S", "2000-01-02 00:00", { note: "coast" }),
    ev("b", "B", "2000-01-03 00:00", "launch", "orbit", "", { lead: "10m", window: "20m" }),
    skip("t", "T", "2000-01-04 00:00", { sweep: true }),
    ev("c", "C", "2000-01-05 00:00", "deep", "system", ""),
  ];
  const clock = createChapterClock(chapters, jdOf("2000-01-06 00:00"));
  const [a, b, t, c] = clock.chapters;

  it("drops plain skips and keeps sweeps as short transits", () => {
    expect(clock.chapters.map(x => x.id)).toEqual(["a", "b", "t", "c"]);
    expect(t.transit).toBe(true);
    expect(t.weight).toBe(0.25);
  });
  it("applies lead/window and records gaps with skipped notes", () => {
    expect(b.startJd).toBeCloseTo(jdOf("2000-01-03 00:00") - 10 / 1440);
    expect(b.endJd - b.eventJd).toBeCloseTo(20 / 1440);
    expect(a.gapTo).toBeNull();
    expect(b.gapFrom).toBeCloseTo(a.endJd);
    expect(b.gapTo).toBeCloseTo(b.startJd);
    expect(b.skipped.map(x => x.id)).toEqual(["s"]);
  });
  it("maps dates inside a gap to the next chapter", () => {
    expect(clock.jdToU(jdOf("2000-01-02 00:00"))).toBe(b.u0);
    expect(clock.uToJd(clock.jdToU(b.eventJd))).toBeCloseTo(b.eventJd, 6);
    expect(clock.chapterAtU(c.u0 + 0.1)).toBe(c);
  });
});

describe("Earth departure chapters", () => {
  it("keeps the Apollo 11 upper stage attached throughout TLI", () => {
    const { stage } = missions.find(m => m.id === "apollo-11");
    const parking = stage.chapters.find(c => c.id === "parking");
    const tli = stage.chapters.find(c => c.id === "tli");
    expect(parking.view).toBe("departure");
    expect(parking.skip).toBe(false);
    expect(parseDuration(tli.lead)).toBeGreaterThan(0);
    const release = jdOf(stage.launch.at) + stage.launch.stages.at(-1).separateSec / 86400;
    expect(release).toBeGreaterThan(jdOf(stage.cislunar.tliCutoff));
  });

  it("splits Juno parking, injection and early cruise in chronological order", () => {
    const { stage } = missions.find(m => m.id === "juno");
    const clock = createChapterClock(stage.chapters, jdOf("2030-01-01"));
    const coast = clock.chapters.find(c => c.id === "departure-coast");
    const burn = clock.chapters.find(c => c.id === "departure-injection");
    const departure = clock.chapters.find(c => c.id === "launch");
    const cruise = clock.chapters.find(c => c.id === "departure-cruise");
    expect(coast.endJd).toBeLessThan(burn.startJd);
    expect(burn.endJd).toBeLessThanOrEqual(departure.startJd);
    expect(departure.endJd).toBeLessThan(cruise.startJd);
  });
});

// 사건 중심으로 옮긴 임무(stage.events)만 검사한다
const converted = missions.filter(m => m.stage?.events).map(m => m.id);
describe("event missions", () => {
  it.each(converted)("%s keeps windows short and explains long gaps", id => {
    const mission = missions.find(m => m.id === id);
    const list = legacyEventChapters(mission.stage, null);
    const times = list.map(c => jdOf(c.start));
    // rewind 챕터는 일부러 시각을 되돌린다(재사용 부스터를 본 뒤 상단으로 돌아가는 장면)
    times.forEach((t, i) => i && !list[i].rewind && expect(t, `${mission.id}:${list[i].id}`).toBeGreaterThanOrEqual(times[i - 1]));
    const events = list.filter(c => !c.skip);
    for (const c of events) {
      const w = parseDuration(c.window);
      // longWindow: 실제 시간에 맞춘 모형 연출(큐브위성 연속 사출 등)이라 일부러 길게 둔 창
      if (w !== null && !c.longWindow) expect(w, `${mission.id}:${c.id}`).toBeLessThanOrEqual(2 * windowLimit(c));
    }
    for (let i = 1; i < list.length; i++) {
      if (list[i].skip || list[i - 1].skip) continue;
      // 방문선 발사(launchOf)·진입(entryOf)·귀환(touchdownOf) 챕터는 지상 발사대로 장면을 끊어 넘어가므로 앞뒤 시간 간격을 따지지 않는다
      if (list[i].launchOf || list[i - 1].launchOf || list[i].touchdownOf || list[i - 1].touchdownOf || list[i].entryOf) continue;
      expect(times[i] - times[i - 1], `${mission.id}:${list[i].id} needs a skip`).toBeLessThanOrEqual(0.25);
    }
  });
});

describe("legacy fallback", () => {
  it("shrinks long launch chapters to 40 minutes", () => {
    const legacy = missions.find(m => m.id === "voskhod-2");
    if (!legacy) return;
    const list = legacyEventChapters(legacy.stage, jdOf("2030-01-01 00:00"));
    expect(list.some(c => c.window === "40m")).toBe(true);
  });
});

describe("chapter references", () => {
  it("radio recordings point at existing chapters", async () => {
    const { RECORDINGS } = await import("../../src/data/chronicle/stageAudio");
    for (const [id, byChapter] of Object.entries(RECORDINGS)) {
      const mission = missions.find(m => m.id === id);
      expect(mission, id).toBeTruthy();
      const ids = new Set(mission.stage.chapters.map(c => c.id));
      for (const chapter of Object.keys(byChapter)) expect(ids.has(chapter), `${id}:${chapter}`).toBe(true);
    }
  });
});
