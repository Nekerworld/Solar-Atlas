import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dashboard, rememberedPlanIds, savePlan } from "../../src/planner/api";
import { moonNote, unverifiedLabels } from "../../src/planner/conditions";
import { daysLeft, missingConditions, splitPlans } from "../../src/planner/direct";

const reply = (body, status = 200) => ({ ok: status < 400, status, text: async () => (body ? JSON.stringify(body) : ""), blob: async () => "file" });

describe("비로그인 계획", () => {
  beforeEach(() => {
    const saved = new Map();
    vi.stubGlobal("localStorage", { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("저장한 id를 기억해 목록을 부르고, 삭제하면 잊는다", async () => {
    const calls = vi.fn(async (url, options = {}) => {
      if (options.method === "DELETE") return reply(null, 204);
      if (options.method === "POST") return reply(url.includes("/plans/") ? { plan: { id: "b" }, warnings: [] } : { id: "a", items: [] });
      return reply({ items: [] });
    });
    vi.stubGlobal("fetch", calls);
    await dashboard.schedules();
    expect(calls.mock.lastCall[0]).toMatch(/\/v2\/schedules\/$/);
    await dashboard.save({ title: "목성", candidate_ids: ["c"] });
    await savePlan({ target_id: "jupiter" });
    expect(rememberedPlanIds()).toEqual(["b", "a"]);
    await dashboard.schedules();
    expect(calls.mock.lastCall[0]).toMatch(/\/v2\/schedules\/\?ids=b,a$/);
    await dashboard.remove("a");
    expect(rememberedPlanIds()).toEqual(["b"]);
  });

  it("삭제에 실패하면 id를 잊지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_, options) => options?.method === "DELETE" ? reply({ detail: "실패" }, 500) : reply({ id: "a", items: [] })));
    await dashboard.save({});
    await expect(dashboard.remove("a")).rejects.toThrow("실패");
    expect(rememberedPlanIds()).toEqual(["a"]);
  });
});

describe("조건과 계획 정리", () => {
  it("빠진 조건만 알려 준다", () => {
    expect(missingConditions({ target: "", site: false, date: false })).toEqual(["천체", "날짜", "관측지"]);
    expect(missingConditions({ target: "mars", site: true, date: true })).toEqual([]);
  });

  it("다가오는 계획은 가까운 순, 지난 계획은 최근 순이다", () => {
    const plan = (id, start, end) => ({ id, items: [{ observation_start: start, observation_end: end }] });
    const { upcoming, past } = splitPlans([
      plan("later", "2027-01-05T10:00:00Z", "2027-01-05T11:00:00Z"), plan("now", "2027-01-01T10:00:00Z", "2027-01-01T13:00:00Z"),
      plan("old", "2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"), plan("recent", "2026-12-30T10:00:00Z", "2026-12-30T11:00:00Z"),
    ], Date.parse("2027-01-01T12:00:00Z"));
    expect(upcoming.map(item => item.id)).toEqual(["now", "later"]);
    expect(past.map(item => item.id)).toEqual(["recent", "old"]);
  });

  it("남은 날은 한국 날짜로 센다", () => {
    const now = Date.parse("2027-01-01T14:00:00Z"); // 한국 23시
    expect(daysLeft("2027-01-01T14:30:00Z", now)).toBe("오늘");
    expect(daysLeft("2027-01-01T15:30:00Z", now)).toBe("D-1");
    expect(daysLeft("2026-12-30T15:30:00Z", now)).toBe("");
  });
});

describe("결과 설명", () => {
  const chart = (point, target = "neptune") => ({ target_id: target, best_observation: { time: "t" }, suitability_timeline: [{ time: "t", ...point }] });
  it("달 상태를 말한다", () => {
    expect(moonNote(chart({ moon_altitude_deg: -3, moon_fraction: 0.9 }))).toContain("지평선 아래");
    expect(moonNote(chart({ moon_altitude_deg: 40, moon_fraction: 0.98, moon_separation_deg: 35 }))).toBe("달이 천체에서 35° 떨어져 떠 있어요(밝은 면 98%). 달빛 때문에 찾기 어려울 수 있어요.");
    expect(moonNote(chart({ moon_altitude_deg: 40, moon_fraction: 0.98 }, "jupiter"))).toBe("달이 떠 있어요(밝은 면 98%).");
    expect(moonNote(chart({}, "moon"))).toBe("");
  });
  it("확인하지 못한 항목만 이름으로 바꾼다", () => {
    expect(unverifiedLabels({ unverified_metrics: ["light_pollution", "unknown"] })).toEqual(["광공해"]);
    expect(unverifiedLabels(null)).toEqual([]);
  });
});
