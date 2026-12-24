import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkedItems, checklist, fieldState, leftText, saveChecked } from "../../src/planner/field";

const MINUTE = 60000;
const item = (name, start, end) => ({ target_name: name, observation_start: `2026-12-24T${start}:00+09:00`, observation_end: `2026-12-24T${end}:00+09:00` });
const items = [item("오리온자리", "22:00", "22:45"), item("토성", "20:30", "21:15")];
const at = time => Date.parse(`2026-12-24T${time}:00+09:00`);
const names = state => [state.phase, state.current?.item.target_name, state.next?.item.target_name, state.shown.item.target_name];

describe("현장 모드의 지금과 다음", () => {
  it("시작 전, 관측 중, 쉬는 시간, 끝난 뒤를 가린다", () => {
    expect(names(fieldState(items, at("19:00")))).toEqual(["before", undefined, "토성", "토성"]);
    expect(names(fieldState(items, at("20:30")))).toEqual(["now", "토성", "오리온자리", "토성"]);
    expect(names(fieldState(items, at("21:15")))).toEqual(["between", undefined, "오리온자리", "오리온자리"]);
    expect(names(fieldState(items, at("22:45")))).toEqual(["after", undefined, undefined, "오리온자리"]);
  });
  it("관측 중에는 지금, 기다리는 중에는 시작할 때의 방향을 계산한다", () => {
    expect(fieldState(items, at("20:40")).at).toBe(at("20:40"));
    expect(fieldState(items, at("21:30")).at).toBe(at("22:00"));
  });
  it("남은 시간은 올림해서 0분이 나오지 않는다", () => {
    expect([1000, MINUTE, 59.5 * MINUTE, 61 * MINUTE, 26 * 60 * MINUTE, 48 * 60 * MINUTE].map(leftText))
      .toEqual(["1분", "1분", "1시간", "1시간 1분", "1일 2시간", "2일"]);
  });
});

describe("준비물", () => {
  beforeEach(() => {
    const rows = new Map();
    vi.stubGlobal("localStorage", { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it("장비마다 다르고, 모르는 장비는 맨눈으로 본다", () => {
    expect(checklist("telescope").map(([id]) => id)).toContain("eyepiece");
    expect(checklist(undefined)).toEqual(checklist("naked_eye"));
    for (const gear of ["naked_eye", "binocular", "telescope", "camera"]) {
      const ids = checklist(gear).map(([id]) => id);
      expect(new Set(ids).size, gear).toBe(ids.length);
    }
  });
  it("계획마다 따로 기억하고 최근 20개만 남긴다", () => {
    for (let index = 0; index < 21; index++) saveChecked(`p${index}`, ["light"]);
    saveChecked("p5", ["light", "battery"]);
    expect(checkedItems("p5")).toEqual(["light", "battery"]);
    expect(checkedItems("p0")).toEqual([]);
  });
});
