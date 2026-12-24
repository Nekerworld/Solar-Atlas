import { coastAtMoon } from "../../src/scene/chronicle/moonMap";
import { describe, expect, it } from "vitest";
import data from "../../src/data/chronicle/apollo11Track.json";
import { missions } from "../../src/data/chronicle/history";
import { prepareMission } from "../../src/data/chronicle/missionRuntime";
import { SHOTS } from "../../src/data/chronicle/shots";
import { shotAt } from "../../src/scene/chronicle/director";
import { createFlightTrack, withTrack } from "../../src/scene/chronicle/flightTrack";
import { buildCislunarPlan, EARTH_R, MOON_R, moonScene, moonSurface } from "../../src/scene/chronicle/paths";
import { predictFlight, T0 } from "../../src/scene/chronicle/threeBody";
import { jdOf, parseDuration } from "../../src/utils/missionClock";

const track = createFlightTrack(data, moonScene);
const len = a => Math.hypot(...a);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const burn = id => track.burns.find(b => b.id === id);
const lunar = jd => {
  const m = moonScene(jd), a = moonScene(jd - 60 / 86400), b = moonScene(jd + 60 / 86400);
  const { r, v } = track.state(jd);
  return { r: sub(r, m), v: v.map((x, i) => x - (b[i] - a[i]) / 120), m };
};

describe("아폴로 11호 계산 경로", () => {
  it("달로 가는 점화가 끝날 때의 높이와 속도가 NASA 기록과 맞는다", () => {
    const { r, v } = track.state(burn("tli").to);
    expect(Math.abs((len(r) - EARTH_R) * 1000 - 334.4)).toBeLessThan(10);
    expect(Math.abs(len(v) * 1e6 - 10834)).toBeLessThan(15);
  });

  it("달 궤도 진입은 달 뒤편에서 시작해 달 기준 속도를 줄인다", () => {
    const before = lunar(burn("loi").from), after = lunar(burn("loi").to);
    // 지구에서 달 너머 쪽
    expect(before.r.reduce((s, x, i) => s + x * before.m[i], 0)).toBeGreaterThan(0);
    expect(Math.abs((len(before.r) - MOON_R) * 1000 - 160.6)).toBeLessThan(10);
    expect(Math.abs(len(before.v) * 1e6 - 2515)).toBeLessThan(15);
    expect(Math.abs(len(after.v) * 1e6 - 1670)).toBeLessThan(15);
  });

  it("위치와 속도가 이음매 없이 이어진다", () => {
    const from = track.from + 1 / 86400, to = track.to - 3 / 86400;
    const times = [];
    for (let jd = from; jd < to; jd += 400 / 86400) times.push(jd);
    for (const b of track.burns) for (const edge of [b.from, b.to]) for (let s = -5; s <= 5; s++) times.push(edge + s / 86400);
    for (const jd of times.filter(x => x > from && x < to)) {
      const a = track.state(jd), b = track.state(jd + 1 / 86400);
      const real = (jd + 1 / 86400 - jd) * 86400;
      expect(len(sub(b.v, a.v)) * 1e6).toBeLessThan(20); // 1초에 20 m/s 넘게 튀지 않는다
      expect(len(b.r.map((x, i) => x - a.r[i] - (a.v[i] + b.v[i]) / 2 * real)) * 1e6).toBeLessThan(5); // m
    }
  });

  it("엔진을 끄면 갈 길은 점화 중에 점점 멀어져, 점화가 끝나면 달을 지난다", () => {
    const at = burn("tli").from;
    const farthest = s => {
      const jd = at + s / 86400, { r, v } = track.state(jd);
      const flight = predictFlight((jd - T0) * 86400, r, v);
      return { far: Math.max(...flight.earth.map(len)), flight };
    };
    const seen = [60, 150, 240, 300, 335].map(s => farthest(s).far);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    const { flight } = farthest(350);
    expect(flight.end).toBe("passed");
    expect(Math.abs((flight.peri.distance - MOON_R) * 1000 - 1300)).toBeLessThan(30);
  });

  it("구운 경로가 없는 시각은 원래 계획을 그대로 쓴다", () => {
    const stage = missions.find(m => m.id === "apollo-11").stage;
    const plan = buildCislunarPlan(stage), joined = withTrack(plan, track);
    for (const jd of [plan.t0 + 0.001, jdOf("1969-07-24 16:40:00")]) expect(joined.craft(jd)).toEqual(plan.craft(jd));
    expect(joined.phases.find(p => p.kind === "transfer").from).toBe(burn("tli").from);
    for (const p of joined.phases) expect(p.to).toBeGreaterThan(p.from);
  });
});

describe("점화 챕터의 컷", () => {
  const all = Object.entries(SHOTS).flatMap(([mission, chapters]) => Object.entries(chapters).map(([chapter, plan]) => ({ mission, chapter, plan })));
  it("컷은 늘 앞으로만 간다: 같은 순간을 다시 보여 주지 않는다", () => {
    for (const { mission, chapter, plan } of all) {
      const stage = missions.find(m => m.id === mission).stage.chapters.find(c => c.id === chapter);
      expect(stage).toBeTruthy();
      expect(jdOf(plan.start)).toBe(jdOf(stage.start));
      expect(plan.shots[0].at).toBeLessThanOrEqual(-(parseDuration(stage.lead) ?? 0) * 86400 + 1e-6);
      for (let i = 1; i < plan.shots.length; i++) expect(plan.shots[i].at).toBeGreaterThan(plan.shots[i - 1].at);
    }
  });
  it("임무 시각만으로 컷이 정해진다", () => {
    const pick = s => shotAt("apollo-11", "tli", jdOf("1969-07-16 16:16:16") + s / 86400)?.shot;
    expect([-90, -20, 0, 120, 354, 355, 450, 600].map(pick)).toEqual(["goal", "burn", "burn", "change", "change", "result", "arrival", "arrival"]);
    expect(shotAt("apollo-17", "tli", 0)).toBeNull();
  });
});

describe("이글과 귀환 경로", () => {
  const plan = { track: createFlightTrack(data, moonScene, moonSurface) };
  const { eagle } = plan.track;
  const height = (jd, r) => { const m = moonScene(jd); return (Math.hypot(r[0] - m[0], r[1] - m[1], r[2] - m[2]) - MOON_R) * 1000; };

  it("고도 15 km에서 하강을 시작해 기록된 시각에 착륙 지점에 닿는다", () => {
    const start = jdOf("1969-07-20 20:05:05"), land = jdOf("1969-07-20 20:17:40");
    expect(height(start, eagle.state(start).r)).toBeCloseTo(15.2, 0);
    const before = land - 0.05 / 86400;
    const site = moonSurface(...plan.track.eagle.site, before), at = eagle.state(before).r;
    expect(Math.hypot(...at.map((x, i) => x - site[i])) * 1e6).toBeLessThan(5); // m
    expect(eagle.state(land + 0.01).phase).toBe("ground");
  });

  it("하강하는 동안 고도가 계속 낮아지고, 누워 있던 기체가 선다", () => {
    let last = Infinity;
    for (let s = 0; s < 755; s += 5) {
      const jd = eagle.pdi + s / 86400, now = height(jd, eagle.state(jd).r);
      expect(now).toBeLessThan(last + 0.03);
      last = now;
    }
    const lean = jd => { const { r, up } = eagle.state(jd), m = moonScene(jd), d = r.map((x, i) => x - m[i]); return Math.acos(d.reduce((a, x, i) => a + x * up[i], 0) / Math.hypot(...d) / Math.hypot(...up)) * 180 / Math.PI; };
    expect(lean(eagle.pdi + 60 / 86400)).toBeGreaterThan(75);
    expect(lean(eagle.landing - 10 / 86400)).toBeLessThan(20);
  });

  it("이륙한 뒤 컬럼비아를 만나고, 그 사이에 위치가 튀지 않는다", () => {
    const end = eagle.dock - 1 / 86400;
    const gap = eagle.state(end).r.map((x, i) => x - plan.track.state(end).r[i]);
    expect(Math.hypot(...gap) * 1000).toBeLessThan(5); // km
    let before = null;
    for (let jd = eagle.liftoff; jd < eagle.dock; jd += 20 / 86400) {
      const now = eagle.state(jd).r;
      if (before) expect(Math.hypot(...now.map((x, i) => x - before[i])) * 1000).toBeLessThan(20 * 3.2); // 달의 공전 속도까지 초속 3.2 km 아래
      before = now;
    }
  });

  it("귀환 경로는 기록된 속도로 대기권에 들어온다", () => {
    const jd = jdOf("1969-07-24 16:35:05"), { r, v } = plan.track.state(jd);
    expect(Math.hypot(...v) * 1e6 / 1000).toBeCloseTo(11.03, 1);
    expect((Math.hypot(...r) - 6.378) * 1000).toBeGreaterThan(100);
    expect((Math.hypot(...r) - 6.378) * 1000).toBeLessThan(140);
  });
});

describe("달 곁의 지도", () => {
  const track = createFlightTrack(data, moonScene, moonSurface);
  const relative = (jd, own) => { const m = moonScene(jd), u = track.moonVelocity(jd); return [own.r.map((x, i) => x - m[i]), own.v.map((x, i) => x - u[i])]; };

  it("하강 중에 엔진을 끄면 갈 길은 처음에는 달을 돌고, 느려지면 달에 부딪힌다", () => {
    const { eagle } = track;
    expect(coastAtMoon(...relative(eagle.pdi, eagle.state(eagle.pdi))).end).toBe("closed");
    for (const s of [110, 200, 320, 600]) expect(coastAtMoon(...relative(eagle.pdi + s / 86400, eagle.state(eagle.pdi + s / 86400))).end).toBe("ground");
  });

  it("귀환 점화 전에는 달을 돌고, 끝나면 달을 벗어난다", () => {
    const tei = track.burns.find(b => b.id === "tei");
    expect(coastAtMoon(...relative(tei.from, track.state(tei.from))).end).toBe("closed");
    expect(coastAtMoon(...relative(tei.to, track.state(tei.to))).end).toBe("away");
  });
});

describe("낙하산과 착수", () => {
  it("낙하산 챕터와 착수 챕터가 실제 시각에 놓이고 재진입과 겹치지 않는다", () => {
    const chapters = prepareMission(missions.find(m => m.id === "apollo-11")).stage.chapters;
    const span = c => { const at = jdOf(c.start); return [at - (parseDuration(c.lead) ?? 0), at + (parseDuration(c.window) ?? 0)]; };
    const [entry, open, sea] = chapters.slice(-3);
    expect([entry.view, open.id, sea.id]).toEqual(["entry", "parachutes", "touchdown"]);
    expect(span(open)[0]).toBeGreaterThan(span(entry)[1]);
    expect(span(sea)[0]).toBeGreaterThan(span(open)[1]);
    expect(span(open)[0]).toBeLessThan(jdOf("1969-07-24 16:44:06"));
    expect(jdOf(sea.start)).toBeCloseTo(jdOf("1969-07-24 16:50:35"), 8);
  });
});
