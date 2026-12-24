import { describe, expect, it } from "vitest";
import { bodyWindows, buildNight, darkSpan, domePoint, locate, nightBounds, nightPicks, pointingText, scoreAt, skyAt, skyVerdict,
  suitableEquipment, weatherAt } from "../../src/planner/night";
import { departureTime, forecastRange, searchRange } from "../../src/planner/direct";
import { visibilityWindows } from "../../src/utils/visibility";

const SEOUL = { latitude: 37.5665, longitude: 126.978 };
const at = iso => new Date(iso);
const winter = buildNight({ ...SEOUL, at: at("2026-12-23T12:00:00+09:00") });

describe("하룻밤 계산", () => {
  it("서울 동지 무렵의 일몰·일출 시각이 맞다", () => {
    expect(Math.abs(winter.sunset - at("2026-12-23T17:18:00+09:00"))).toBeLessThan(3 * 60000);
    expect(Math.abs(winter.sunrise - at("2026-12-24T07:44:00+09:00"))).toBeLessThan(3 * 60000);
  });
  it("새벽에 열면 지금의 밤을, 낮에 열면 다가오는 밤을 고른다", () => {
    const dawn = nightBounds({ ...SEOUL, at: at("2026-12-24T03:00:00+09:00") });
    expect(Math.abs(dawn.sunset - winter.sunset)).toBeLessThan(2000);
    const next = nightBounds({ ...SEOUL, at: at("2026-12-23T12:00:00+09:00"), offset: 1 });
    expect(Math.round((next.sunset - winter.sunset) / 3600000)).toBe(24);
  });
  it("해가 지지 않는 곳에서도 멈추지 않는다", () => {
    const polar = buildNight({ latitude: 78, longitude: 15, at: at("2026-06-21T12:00:00Z") });
    expect(polar.sunset).toBeNull();
    expect(darkSpan(polar)).toBeNull();
    expect(nightPicks(polar, []).picks.every(item => Number.isFinite(item.best))).toBe(true);
  });
  it("보이는 구간이 일정 화면의 계산과 같다", () => {
    for (const id of ["jupiter", "saturn", "moon"]) {
      const mine = bodyWindows(winter, id);
      const theirs = visibilityWindows({ bodyId: id, ...SEOUL, from: new Date(winter.start), days: 1 });
      expect(mine.length, id).toBe(theirs.length);
      mine.forEach((window, index) => expect(Math.abs(window.start - theirs[index].start), id).toBeLessThanOrEqual(10 * 60000));
    }
  });
  it("방위가 북쪽을 지나도 이어서 센다", () => {
    const night = { start: 0, times: [0, 600000], bodies: { moon: { altitude: [10, 20], azimuth: [350, 10] } } };
    expect(locate(night, "moon", 300000)).toEqual({ altitude: 15, azimuth: 0 });
  });
});

describe("볼 만한 천체", () => {
  it("보이지 않는 시각은 0점이고 구름이 많으면 점수가 내려간다", () => {
    const { picks } = nightPicks(winter, []);
    const { id, best, score } = picks[0];
    const cloudy = [{ time: new Date(best).toISOString(), cloud_cover_pct: 100, precipitation_probability_pct: 80 }];
    expect(score).toBeGreaterThan(50);
    expect(scoreAt(winter, id, best, cloudy)).toBeLessThan(score);
    expect(scoreAt(winter, id, winter.start, [])).toBe(0);
  });
  it("모든 천체를 추천이나 이유 중 하나로 보여 준다", () => {
    const { picks, hidden } = nightPicks(winter, []);
    expect(picks.length + hidden.length).toBe(8);
    expect(hidden.every(item => item.reason)).toBe(true);
    const late = nightPicks(winter, [], winter.end);
    expect(late.picks).toEqual([]);
  });
  it("천체에 필요한 장비보다 좋은 장비를 골라 두었으면 그대로 둔다", () => {
    expect(suitableEquipment("neptune", "naked_eye")).toBe("telescope");
    expect(suitableEquipment("jupiter", "telescope")).toBe("telescope");
  });
});

describe("예보와 안내 문장", () => {
  it("한 시간 넘게 떨어진 예보는 쓰지 않는다", () => {
    const hours = [{ time: "2026-12-23T12:00:00Z" }];
    expect(weatherAt(hours, Date.parse("2026-12-23T12:40:00Z"))).toBe(hours[0]);
    expect(weatherAt(hours, Date.parse("2026-12-23T14:00:00Z"))).toBeNull();
  });
  it("어두운 동안의 예보만 요약한다", () => {
    const hour = (iso, cloud, rain) => ({ time: iso, cloud_cover_pct: cloud, precipitation_probability_pct: rain });
    expect(skyVerdict(winter, []).key).toBe("unknown");
    expect(skyVerdict(winter, [hour("2026-12-23T17:00:00+09:00", 100, 90), hour("2026-12-23T22:00:00+09:00", 10, 0)])).toMatchObject({ key: "clear", cloud: 10 });
    expect(skyVerdict(winter, [hour("2026-12-23T22:00:00+09:00", 10, 70)]).key).toBe("rain");
  });
  it("방향과 높이를 말로 풀어 준다", () => {
    expect(pointingText({ altitude: 41, azimuth: 135 })).toBe("남동쪽, 고도 41°(주먹 4개 높이)");
    expect(pointingText({ altitude: -3, azimuth: 0 })).toBe("지평선 아래");
  });
  it("계획 카드의 예보 구간과 출발 시각을 정한다", () => {
    const start = Date.parse("2026-12-24T20:10:00+09:00");
    const range = forecastRange(start, start + 30 * 60000, start - 86400000);
    expect(new Date(range.start).toISOString()).toBe("2026-12-24T11:00:00.000Z");
    expect(new Date(range.end).toISOString()).toBe("2026-12-24T12:00:00.000Z");
    expect(forecastRange(start, start + 3600000, start - 20 * 86400000)).toBeNull();
    expect(start - departureTime(start, 50)).toBe(60 * 60000);
  });
});

it("오늘을 고르면 지나간 새벽은 빼고 내일 아침까지 찾는다", () => {
  const now = Date.parse("2026-12-23T10:55:30+09:00");
  const iso = range => [new Date(range.start).toISOString(), new Date(range.end).toISOString()];
  expect(iso(searchRange("2026-12-23", "2026-12-23", now))).toEqual(["2026-12-23T01:30:00.000Z", "2026-12-24T00:00:00.000Z"]);
  expect(iso(searchRange("2026-12-25", "2026-12-25", now))).toEqual(["2026-12-25T03:00:00.000Z", "2026-12-26T00:00:00.000Z"]);
  // 새벽 2시에 오늘을 고르면 지금 이어지는 밤부터 찾는다.
  expect(iso(searchRange("2026-12-25", "2026-12-25", Date.parse("2026-12-25T02:10:00+09:00")))[0]).toBe("2026-12-24T17:00:00.000Z");
  const long = searchRange("2026-12-25", "2026-12-31", now);
  expect(long.end - long.start).toBe(3 * 86400000);
});

describe("하늘 돔", () => {
  it("북쪽이 위, 동쪽이 왼쪽이고 머리 위가 가운데다", () => {
    expect(domePoint({ altitude: 0, azimuth: 0 }).y).toBeCloseTo(-1);
    expect(domePoint({ altitude: 0, azimuth: 90 }).x).toBeCloseTo(-1);
    expect(Math.hypot(...Object.values(domePoint({ altitude: 90, azimuth: 33 })))).toBeCloseTo(0);
  });
  it("북극성은 위도만큼 높은 북쪽에 있고, 겨울 자정에는 오리온이 떠 있다", () => {
    const sky = skyAt({ ...SEOUL, time: Date.parse("2026-12-24T00:00:00+09:00") });
    const polaris = sky.bright.find(star => star.name === "북극성");
    expect(90 - 90 * Math.hypot(polaris.x, polaris.y)).toBeCloseTo(37.6, 0);
    expect(polaris.y).toBeLessThan(0);
    expect(sky.figures.map(figure => figure.name)).toContain("오리온");
    expect(sky.sun).toBeLessThan(-60);
  });
});
