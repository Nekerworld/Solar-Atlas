import { describe, expect, it } from "vitest";
import {
  formatDayLength, hasAtmosphere, hasObserverDay, localMeanHours, localMidnight, localTrueHours, observerDayMs, observerSunAltitude, parentView,
} from "../../src/data/observerDay";

const DAY = 86400000;
const at = Date.UTC(2026, 11, 14, 0, 0);

describe("관측지의 현지 하루", () => {
  it("평균 태양일 길이가 알려진 값과 맞는다", () => {
    expect(observerDayMs("mercury") / DAY).toBeCloseTo(175.94, 0);
    expect(observerDayMs("venus") / DAY).toBeCloseTo(116.75, 0);
    expect(observerDayMs("mars") / 1000).toBeCloseTo(88775, -2);
    expect(observerDayMs("moon") / DAY).toBeCloseTo(29.53, 1);
    expect(observerDayMs("titan") / DAY).toBeCloseTo(15.97, 1);
    expect(observerDayMs("phobos") / 3600000).toBeCloseTo(7.66, 1);
  });

  it("지구는 현지 하루 대상이 아니다", () => {
    expect(hasObserverDay("earth")).toBe(false);
    expect(hasObserverDay("mars")).toBe(true);
    expect(hasObserverDay("nowhere")).toBe(false);
  });

  it("평균 태양시는 하루 동안 고르게 0→24시로 흐르고, 자정 다음은 하루 뒤 자정이다", () => {
    for (const id of ["mercury", "venus", "mars", "titan", "miranda", "triton"]) {
      const day = observerDayMs(id);
      const midnight = localMidnight(id, at, 30);
      expect(localMeanHours(id, midnight + 1000, 30)).toBeLessThan(0.01);
      expect(localMeanHours(id, midnight + day / 4, 30)).toBeCloseTo(6, 3);
      expect(localMeanHours(id, midnight + day / 2, 30)).toBeCloseTo(12, 3);
      expect(Math.abs(localMidnight(id, midnight + day * 1.5, 30) - (midnight + day))).toBeLessThan(5000);
    }
  });

  it("동쪽 경도일수록 현지시가 앞서고, 역행 자전인 금성은 거꾸로 서쪽이 앞선다", () => {
    const ahead = (id) => (localMeanHours(id, at, 90) - localMeanHours(id, at, 0) + 24) % 24;
    expect(ahead("mars")).toBeCloseTo(6, 3);
    expect(ahead("venus")).toBeCloseTo(18, 3);
  });

  it("진태양시 정오 무렵 태양이 가장 높고 자정 무렵 지평선 아래다", () => {
    for (const id of ["mars", "venus", "titan"]) {
      const midnight = localMidnight(id, at, 0);
      const day = observerDayMs(id);
      const noon = observerSunAltitude(id, midnight + day / 2, 0, 0);
      const night = observerSunAltitude(id, midnight, 0, 0);
      expect(noon).toBeGreaterThan(40);
      expect(night).toBeLessThan(-40);
      expect(Math.abs(localTrueHours(id, midnight + day / 2, 0) - 12)).toBeLessThan(1.5);
    }
  });

  it("위성의 가까운 면에서는 모행성이 높이 떠 있고, 정오에는 모행성이 삭이다", () => {
    const midnight = localMidnight("titan", at, 0);
    const day = observerDayMs("titan");
    const noon = parentView("titan", midnight + day / 2, 0, 0);
    const night = parentView("titan", midnight, 0, 0);
    expect(noon.altitude).toBeGreaterThan(80);
    expect(noon.fraction).toBeLessThan(0.05);
    expect(night.fraction).toBeGreaterThan(0.95);
    expect(parentView("titan", at, 0, 180).altitude).toBeLessThan(0);
    expect(parentView("mars", at, 0, 0)).toBe(null);
  });

  it("목성 위성은 공전마다 모행성에 의한 식이 있다", () => {
    const day = observerDayMs("io");
    const midnight = localMidnight("io", at, 0);
    const eclipsed = Array.from({ length: 400 }, (_, i) => parentView("io", midnight + (day * i) / 400, 0, 0).eclipsed);
    expect(eclipsed.some(Boolean)).toBe(true);
    expect(eclipsed.filter(Boolean).length).toBeLessThan(40);
  });

  it("하루 길이를 읽기 쉽게 적는다", () => {
    expect(formatDayLength(175.94 * DAY)).toBe("지구 175.9일");
    expect(formatDayLength(88775000)).toBe("지구 24시간 40분");
  });
});

describe("hasAtmosphere", () => {
  it("marks only non-Earth bodies with an atmosphere", () => {
    expect(["venus", "mars", "titan"].every(hasAtmosphere)).toBe(true);
    expect(["earth", "moon", "io", "mercury", "triton"].some(hasAtmosphere)).toBe(false);
  });
});
