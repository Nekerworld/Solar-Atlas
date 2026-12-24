import { describe, expect, it } from "vitest";
import { codexFallbackIcon, starColor } from "../../src/data/codexFigure";
import { distanceScale, orbitScale, sizeComparison } from "../../src/data/codexScale";
import { constellationStarsOnArt } from "../../src/data/constellationFigure";

const entry = (category, record, title = "이름") => ({ id: "x", key: "x", category, record, title });

describe("도감 그림은 카탈로그 값을 쓴다", () => {
  it("별 색은 분광형, 색지수, 온도 순으로 정하고 값이 없으면 중립색이다", () => {
    expect(starColor({ spectralType: "M2V", bpRp: 0 })).not.toBe(starColor({ spectralType: "B8Ia" }));
    expect(starColor({ bpRp: 2.5 })).toBe(starColor({ spectralType: "M4" }));
    expect(starColor({})).toBe(starColor({ spectralType: "?" }));
  });
  it("값이 같으면 같은 그림, 다르면 다른 그림이다", () => {
    const star = type => codexFallbackIcon(entry("stars", { spectralType: type }));
    expect(star("G2V")).toBe(star("G2V"));
    expect(star("G2V")).not.toBe(star("M4V"));
    expect(codexFallbackIcon(entry("exoplanets", { kind: "exoplanet", radiusEarth: 1 }))).not.toBe(codexFallbackIcon(entry("exoplanets", { kind: "exoplanet", radiusEarth: 11 })));
  });
  it("성단은 구성원을 실제 자리에 찍고, 적경이 큰 별이 왼쪽에 온다", () => {
    const members = Array.from({ length: 12 }, (_, i) => ({ raDeg: 100 + (i - 6) * .1, decDeg: 10, gMag: 5 + i, bpRp: .5 }));
    const xs = [...codexFallbackIcon(entry("clusters", { kind: "cluster", raDeg: 100, decDeg: 10, members })).matchAll(/cx="([\d.]+)"/g)].map(m => Number(m[1]));
    expect(xs.length).toBeGreaterThan(8);
    expect(xs[0]).toBeGreaterThan(xs.at(-1));
  });
});

describe("비교 눈금", () => {
  it("지구와 12배 안쪽이면 지구, 아니면 크기가 가까운 대상과 견준다", () => {
    expect(sizeComparison(entry("solar", { radius: 60268 })).text).toBe("지구 지름의 9.5배");
    expect(sizeComparison(entry("solar", { radius: 11 })).reference.label).toContain("제주도");
    expect(sizeComparison({ ...entry("solar", { radius: 695700 }), id: "sol:Sun" }).reference.label).toBe("목성");
    expect(sizeComparison(entry("stars", {}))).toBeNull();
  });
  it("눈금은 0~100% 안에 놓이고, 값이 없으면 만들지 않는다", () => {
    const orbit = orbitScale(entry("solar", { parentName: "Sun", orbit: { radius: 1.432e9 } }, "토성"));
    const names = orbit.ticks.map(tick => tick.label);
    expect(names).not.toContain("토성");
    const at = label => orbit.ticks.find(tick => tick.label === label).at;
    expect(orbit.value).toBeGreaterThan(at("목성"));
    expect(orbit.value).toBeLessThan(at("천왕성"));
    const far = distanceScale(entry("stars", { distancePc: 136 }));
    for (const { at } of [...orbit.ticks, ...far.ticks]) expect(at >= 0 && at <= 100).toBe(true);
    expect(distanceScale(entry("stars", {}))).toBeNull();
    expect(orbitScale(entry("exoplanets", {}))).toBeNull();
  });
});

it("별자리 삽화의 기준별은 삽화에 표시된 자리에 그대로 놓인다", () => {
  const altair = constellationStarsOnArt("Aquila").find(star => star.hip === 97649);
  expect(altair.x).toBeCloseTo(163 / 512, 5);
  expect(altair.y).toBeCloseTo(232 / 512, 5);
  expect(constellationStarsOnArt("없는 별자리")).toEqual([]);
});
