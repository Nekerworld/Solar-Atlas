import { describe, expect, it } from "vitest";
import { sunElevation } from "../../src/scene/chronicle/bodySun";
import { planetPosition } from "../../src/utils/missionClock";
import { jdOf } from "../../src/utils/missionClock";

// 실제 착륙 때의 지방 태양시: 바이킹 1호 16:13, 피닉스 16:33(북극 여름), 큐리오시티 15:03, 퍼서비어런스 15:53, 패스파인더 02:58. 베네라 9호의 태양 천정각은 약 33°
const elevation = (body, site, at) => {
  const jd = jdOf(at);
  return sunElevation(body, site, planetPosition(body, jd).map(value => -value), jd);
};

describe("착륙지의 태양 고도", () => {
  it.each([
    ["바이킹 1호", "Mars", [22.27, 312.05], "1976-07-20 11:53", 15, 45],
    ["피닉스", "Mars", [68.22, 234.25], "2008-05-25 23:38", 15, 45],
    ["큐리오시티", "Mars", [-4.59, 137.44], "2012-08-06 05:17", 30, 55],
    ["퍼서비어런스", "Mars", [18.44, 77.45], "2021-02-18 20:55", 15, 45],
    ["패스파인더", "Mars", [19.1, 326.75], "1997-07-04 16:56", -60, -10],
    ["베네라 9호", "Venus", [32, -69], "1975-10-22 05:13", 40, 70],
  ])("%s", (_, body, site, at, low, high) => {
    const angle = elevation(body, site, at);
    expect(angle).toBeGreaterThan(low);
    expect(angle).toBeLessThan(high);
  });
});
