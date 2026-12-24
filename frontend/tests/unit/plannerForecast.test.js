import { describe, expect, it, vi } from "vitest";
import { betterNights, clearAt, findNights, findSites, fixedEvent, judgeItem } from "../../src/planner/forecast";
import { buildNight } from "../../src/planner/night";

const HOUR = 3600000;
const SITE = { name: "서울", latitude: 37.5665, longitude: 126.978 };
const ms = iso => Date.parse(iso);
/** from부터 count시간 동안 같은 하늘 */
const sky = (from, count, cloud, rain = 0) => Array.from({ length: count }, (_, index) => ({
  time: new Date(ms(from) + index * HOUR).toISOString(), cloud_cover_pct: cloud, precipitation_probability_pct: rain }));
const item = (target_id, start, end, more) => ({ target_id, target_name: target_id, site: SITE, observation_start: start, observation_end: end, ...more });
const plan = (...items) => ({ id: "p", title: "목성 · 서울", items });
const jupiter = item("jupiter", "2026-12-24T23:00:00+09:00", "2026-12-25T03:00:00+09:00");

describe("저장한 계획의 예보 판정", () => {
  it("구름 50%, 강수 확률 30%까지는 볼 수 있다고 본다", () => {
    const time = ms("2026-12-24T23:00:00+09:00");
    expect(clearAt(sky("2026-12-24T23:00:00+09:00", 1, 50, 30), time)).toBe(true);
    expect(clearAt(sky("2026-12-24T23:00:00+09:00", 1, 51, 0), time)).toBe(false);
    expect(clearAt(sky("2026-12-24T23:00:00+09:00", 1, 0, 31), time)).toBe(false);
    expect(clearAt([], time)).toBeNull();
  });
  it("내내 맑으면 good, 내내 흐리면 bad, 예보가 없으면 unknown이다", () => {
    expect(judgeItem(plan(jupiter), jupiter, sky("2026-12-24T22:00:00+09:00", 8, 10))).toMatchObject({ status: "good", cloud: 10, rain: 0 });
    expect(judgeItem(plan(jupiter), jupiter, sky("2026-12-24T22:00:00+09:00", 8, 90, 60))).toMatchObject({ status: "bad", cloud: 90, rain: 60 });
    expect(judgeItem(plan(jupiter), jupiter, [])).toEqual({ status: "unknown", cloud: null, rain: null });
  });
  it("하나만 보는 계획은 일부만 맑아도 괜찮고, 코스의 한 구간은 내내 맑아야 한다", () => {
    const hours = [...sky("2026-12-24T23:00:00+09:00", 2, 10), ...sky("2026-12-25T01:00:00+09:00", 3, 90)];
    expect(judgeItem(plan(jupiter), jupiter, hours).status).toBe("good");
    expect(judgeItem(plan(jupiter, jupiter), jupiter, hours).status).toBe("bad");
  });
});

describe("그날 밤에만 볼 수 있는 현상", () => {
  it("유성우, 만남, 월식은 날짜를 옮기지 않는다", () => {
    expect(fixedEvent(plan(item("met:ursids", "2026-12-22T22:00:00+09:00", "2026-12-23T04:00:00+09:00", { target_name: "작은곰자리 유성우" })))).toBe("작은곰자리 유성우");
    expect(fixedEvent({ ...plan(jupiter), title: "달과 목성의 만남 · 서울" })).toBe("달과 목성의 만남");
    expect(fixedEvent(plan(item("moon", "2029-01-01T00:00:00+09:00", "2029-01-01T04:00:00+09:00")))).toBe("개기월식");
  });
  it("평소의 달과 행성, 코스는 다른 날에도 볼 수 있다", () => {
    expect(fixedEvent(plan(jupiter))).toBe("");
    expect(fixedEvent(plan(item("moon", "2026-12-28T00:00:00+09:00", "2026-12-28T04:00:00+09:00")))).toBe("");
    expect(fixedEvent(plan(jupiter, item("met:ursids", "2026-12-25T03:00:00+09:00", "2026-12-25T04:00:00+09:00")))).toBe("");
  });
});

describe("대체 날짜", () => {
  const now = ms("2026-12-23T12:00:00+09:00");
  const nights = [0, 1, 2, 3, 4].map(offset => buildNight({ ...SITE, at: new Date(now), offset }));
  const clear = sky("2026-12-23T12:00:00+09:00", 24 * 6, 5);

  it("계획한 밤을 빼고 두 밤까지 날짜순으로 권한다", () => {
    const rows = betterNights(plan(jupiter), nights, clear, now);
    expect(rows).toHaveLength(2);
    expect(rows[0].start).toBeLessThan(rows[1].start);
    expect(rows.map(row => row.start)).not.toContain(nights[1].start);
    expect(rows.every(row => row.best >= row.window.start && row.best <= row.window.end)).toBe(true);
  });
  it("하늘이 비슷하면 계획한 밤에 가까운 밤을 고른다", () => {
    expect(betterNights(plan(jupiter), nights, clear, now).map(row => row.end)).toEqual([nights[0].end, nights[2].end]);
  });
  it("흐린 밤과 예보가 없는 밤은 권하지 않는다", () => {
    expect(betterNights(plan(jupiter), nights, sky("2026-12-23T12:00:00+09:00", 24 * 6, 80), now)).toEqual([]);
    expect(betterNights(plan(jupiter), nights, [], now)).toEqual([]);
  });
  it("코스는 볼 수 있는 대상이 둘 이상일 때만 권하고 그 수를 알려 준다", () => {
    const course = plan(jupiter, item("con:Orion", "2026-12-25T03:00:00+09:00", "2026-12-25T03:45:00+09:00"));
    expect(betterNights(course, nights, clear, now).every(row => row.count === 2 && !row.window)).toBe(true);
  });
  it("예보는 한 번에 3일까지 나눠 받고, 받은 것이 없으면 확인하지 못했다고 한다", async () => {
    const weather = vi.fn(async () => ({ hours: [] }));
    expect(await findNights(plan(jupiter), weather, now)).toEqual({ checked: false, nights: [] });
    expect(weather.mock.calls.every(([part]) => part.end - part.start <= 72 * HOUR)).toBe(true);
  });
});

describe("대신 갈 관측지", () => {
  const near = (name, longitude) => ({ name, latitude: 37.6, longitude });
  const from = "2026-12-24T22:00:00+09:00";
  it("같은 곳과 흐린 곳을 빼고 구름이 적은 순서로 두 곳까지 권한다", async () => {
    const places = async () => ({ items: [{ ...SITE }, near("흐린 곳", 127), near("맑은 곳", 128), near("덜 맑은 곳", 129), near("평범한 곳", 130)] });
    const cloud = { 127: 90, 128: 5, 129: 20, 130: 40 };
    const weather = async ({ longitude }) => ({ hours: sky(from, 8, cloud[longitude]) });
    const { checked, sites } = await findSites(plan(jupiter), places, weather);
    expect(checked).toBe(true);
    expect(sites.map(row => row.site.name)).toEqual(["맑은 곳", "덜 맑은 곳"]);
  });
  it("잠깐만 맑고 평균 구름이 많은 곳은 권하지 않는다", async () => {
    const hours = [...sky("2026-12-24T23:00:00+09:00", 2, 10), ...sky("2026-12-25T01:00:00+09:00", 3, 100)];
    const { sites } = await findSites(plan(jupiter), async () => ({ items: [near("잠깐 맑은 곳", 128)] }), async () => ({ hours }));
    expect(sites).toEqual([]);
  });
});
