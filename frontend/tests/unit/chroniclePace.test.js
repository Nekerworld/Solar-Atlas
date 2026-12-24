import { describe, expect, it } from "vitest";
import { chapterPace, PACE } from "../../src/data/chronicle/pace";
import { missions } from "../../src/data/chronicle/history";
import { prepareMission } from "../../src/data/chronicle/missionRuntime";
import { SHOTS } from "../../src/data/chronicle/shots";
import { launchLead, RECORDINGS } from "../../src/data/chronicle/stageAudio";
import { dockingPose } from "../../src/scene/chronicle/apolloStack";
import { climbPose, FIRST_STEP } from "../../src/scene/chronicle/moonwalk";
import { createChapterClock, jdOf } from "../../src/utils/missionClock";
import { constantPace, createPace, followVoice, sampledPace, skipTo } from "../../src/utils/playPace";

const DAY = 86400;
const mission = prepareMission(structuredClone(missions.find(m => m.id === "apollo-11")));
const { stage } = mission;
const chapters = createChapterClock(stage.chapters, jdOf("1969-07-24 16:51:20"), { firstSpan: (launchLead("apollo-11") + 10) / 86400 }).chapters;
const chapter = (id, engine) => chapters.find(c => c.id === id && (!engine || c.engine === engine));

describe("배속 곡선", () => {
  const pace = createPace(0, 1000 / DAY, [[100, 1], [200, 50], [800, 50], [900, 2]]);

  it("임무 시각과 화면 시간을 오가도 제자리로 돌아온다", () => {
    for (const t of [0, 50, 100, 130, 200, 500, 850, 899, 1000]) {
      expect(pace.jdAt(pace.screenAt(t / DAY)) * DAY).toBeCloseTo(t, 3);
    }
  });

  it("화면 시간은 배속을 적분한 값과 같다", () => {
    let sum = 0;
    for (let t = 0.05; t < 1000; t += 0.1) sum += 0.1 / pace.rateAt(t / DAY);
    expect(pace.duration).toBeCloseTo(sum, 1);
  });

  it("표로 만든 곡선도 같은 규칙을 따른다", () => {
    const slow = sampledPace(0, 100 / DAY, jd => (jd * DAY > 40 && jd * DAY < 60 ? 2 : 10));
    expect(slow.duration).toBeCloseTo(18, 0);
    expect(slow.jdAt(slow.screenAt(50 / DAY)) * DAY).toBeCloseTo(50, 3);
  });
});

describe("화면 시간으로 10초 이동", () => {
  // 1배속 챕터 다음에 1000배속 챕터가 오고, 사이에 하루를 건너뛴다
  const list = [{ startJd: 0, endJd: 60 / DAY, rate: 1 }, { startJd: 1, endJd: 1 + 100000 / DAY, rate: 1000 }];
  const paceOf = c => constantPace(c.startJd, c.endJd, c.rate);

  it("경계를 넘으면 남은 초를 그 챕터의 배속으로 센다", () => {
    // 1000배속 챕터에서 화면으로 4초 지난 자리 → 앞 챕터의 끝에서 6초 앞
    const back = skipTo(list, 1, 1 + 4000 / DAY, -10, paceOf);
    expect(back.index).toBe(0);
    expect(back.jd * DAY).toBeCloseTo(54, 3);
    const forth = skipTo(list, back.index, back.jd, 10, paceOf);
    expect(forth.index).toBe(1);
    expect((forth.jd - 1) * DAY).toBeCloseTo(4000, 1);
  });

  it("처음과 끝을 벗어나지 않는다", () => {
    expect(skipTo(list, 0, 3 / DAY, -10, paceOf)).toEqual({ index: 0, jd: 0 });
    expect(skipTo(list, 1, 1 + 99000 / DAY, 10, paceOf)).toEqual({ index: 1, jd: list[1].endJd });
  });

  it("아폴로 11호의 모든 챕터 경계를 되돌아와도 화면 시간이 맞는다", () => {
    const paceIn = c => chapterPace("apollo-11", c) ?? constantPace(c.startJd, c.endJd, 1);
    for (let i = 1; i < chapters.length; i++) {
      const at = paceIn(chapters[i]).jdAt(3);
      const back = skipTo(chapters, i, at, -10, paceIn), again = skipTo(chapters, back.index, back.jd, 10, paceIn);
      expect(back.index).toBeLessThan(i);
      expect(again.index).toBe(i);
      expect(Math.abs(again.jd - at) * DAY).toBeLessThan(0.05 * paceIn(chapters[i]).rateAt(at));
    }
  });
});

describe("아폴로 11호의 자동 배속", () => {
  it("배속을 정한 챕터가 모두 있고 20초에서 3분 사이에 끝난다", () => {
    const paced = chapters.map(c => [c.id, chapterPace("apollo-11", c)]).filter(([, p]) => p);
    expect(paced.length).toBe(Object.keys(PACE["apollo-11"]).length);
    for (const [id, pace] of paced) {
      expect(pace.duration, id).toBeGreaterThan(18);
      expect(pace.duration, id).toBeLessThan(180);
    }
  });

  it("궤도 진입 뒤 2분, 주차 궤도 2시간 반을 짧게 지난다", () => {
    const ascent = chapterPace("apollo-11", chapter("ascent", "ascent") ?? chapter("ascent"));
    expect(ascent.duration - ascent.screenAt(jdOf("1969-07-16 13:43:49"))).toBeLessThan(15);
    expect(chapterPace("apollo-11", chapter("parking")).duration).toBeLessThan(30);
  });

  it("교신이 흐르는 동안은 실제 속도다", () => {
    const at = (id, time) => chapterPace("apollo-11", chapter(id)).rateAt(jdOf(time));
    expect(at("ascent", "1969-07-16 13:32:30")).toBe(1);
    expect(at("eva", FIRST_STEP)).toBe(1);
    expect(at("mcc2", "1969-07-17 16:16:59")).toBe(1);
  });

  it("챕터 교신 녹음(약 15초)이 끝날 때까지 배속이 바뀌지 않는다", () => {
    for (const id of Object.keys(RECORDINGS["apollo-11"])) {
      const c = chapter(id), pace = chapterPace("apollo-11", c), length = id === "eva" ? 13 : 14.8;
      for (let t = 0; t <= length; t += 0.5) expect(pace.rateAt(c.startJd + t / DAY), `${id} ${t}초`).toBe(1);
    }
  });

  it("장면 구분은 챕터 안에 있고 시간 순서대로다", () => {
    for (const [id, { shots }] of Object.entries(SHOTS["apollo-11"])) {
      const times = shots.map(s => s.at).filter(t => t !== undefined);
      expect([...times].sort((a, b) => a - b), id).toEqual(times);
    }
  });
});

describe("도킹 자세", () => {
  it("기록된 시각에 결합면이 닿고, 그 전에는 겹치지 않는다", () => {
    const extract = chapter("extract"), dock = chapter("dock");
    expect(dockingPose("apollo-11", extract, jdOf("1969-07-16 16:56:03")).gap).toBeCloseTo(0, 6);
    expect(dockingPose("apollo-11", dock, jdOf("1969-07-21 21:35:00")).gap).toBeCloseTo(0, 6);
    for (const c of [extract, dock]) for (let k = 0; k <= 200; k++) {
      expect(dockingPose("apollo-11", c, c.startJd + (c.endJd - c.startJd) * k / 200).gap).toBeGreaterThanOrEqual(0);
    }
  });

  it("추출하는 동안 착륙선은 다리를 접고 있고, 분리할 때는 펴고 있다", () => {
    for (const id of ["extract", "undock"]) expect(dockingPose("apollo-11", chapter(id), chapter(id).endJd).stowed).toBe(id === "extract");
  });
});

describe("사다리를 내려오는 자세", () => {
  it("발은 위로 되돌아가지 않고 한 번에 한 발씩 움직인다", () => {
    let before = climbPose(0);
    for (let q = 0.05; q <= 13; q += 0.05) {
      const now = climbPose(q), moved = now.feet.map((f, i) => Math.hypot(f[0] - before.feet[i][0], f[1] - before.feet[i][1]) > 1e-3);
      expect(moved.filter(Boolean).length, `q ${q}`).toBeLessThanOrEqual(1);
      expect(now.at[0]).toBeLessThanOrEqual(before.at[0] + 1e-9);
      before = now;
    }
  });
});

describe("녹음을 따라가는 화면 시계", () => {
  // 한 프레임이 frame초 걸리고 재생 시계는 한 번에 최대 0.1초만 흐를 때의 어긋남
  const run = (frame, start) => {
    let voice = start, screen = 0, worst = 0;
    for (let i = 0; i < 60 / frame; i++) {
      screen += followVoice(Math.min(0.1, frame), voice - screen);
      voice += frame;
      if (i * frame > 3) worst = Math.max(worst, Math.abs(voice - screen));
    }
    return worst;
  };
  it("프레임이 느려도 교신과 한 프레임 안에서 맞는다", () => {
    expect(run(1 / 60, 0)).toBeLessThan(0.1);
    expect(run(1 / 60, -0.8)).toBeLessThan(0.16);
    expect(run(0.5, 0)).toBeLessThan(0.65);
  });
  it("뒤로 가지 않고, 크게 벌어지면 맡기지 않는다", () => {
    expect(followVoice(0.016, -2)).toBeGreaterThan(0);
    expect(followVoice(0.016, 5)).toBeNull();
  });
});
