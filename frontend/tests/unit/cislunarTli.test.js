import { describe, expect, it } from "vitest";
import { buildCislunarPlan } from "../../src/scene/chronicle/paths";
import { jdOf } from "../../src/utils/missionClock";
import { missions } from "../../src/data/chronicle/history";

// 달 전이 기동(TLI) 연소 중·직후의 예측 궤도가 '탈출'(쌍곡선·지구 중력권 밖)로 잡히지 않는지 확인한다.
// 예측 궤도선은 위치의 ±30초 중앙 차분 속도로 원뿔곡선을 구하므로 같은 방식으로 잰다(stageGeo.js).
const MU = 398600.4418e-9; // (1000 km)³/s²
const EARTH_SOI = 924; // 1000 km
const withCutoff = missions.filter(mission => mission.stage?.cislunar?.tliCutoff);

function orbitAt(plan, jd, hs = 30) {
  const a = plan.craft(jd - hs / 86400);
  const b = plan.craft(jd + hs / 86400);
  const p = plan.craft(jd);
  const v = [0, 1, 2].map(i => (b[i] - a[i]) / (2 * hs));
  const r = Math.hypot(...p);
  const energy = (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) / 2 - MU / r;
  return { r, energy, apogee: energy < 0 ? -MU / energy - r : Infinity };
}

describe("TLI 예측 궤도", () => {
  it("TLI 연소 끝 시각이 있는 임무가 있다", () => {
    expect(withCutoff.map(mission => mission.id)).toContain("apollo-11");
  });

  for (const mission of withCutoff) {
    it(`${mission.id}: 연소 시작부터 하루 동안 지구 중력권 안의 타원이다`, () => {
      const plan = buildCislunarPlan(mission.stage);
      const start = jdOf(mission.stage.cislunar.tli);
      for (let minutes = 0; minutes <= 24 * 60; minutes += 2) {
        const { energy, apogee } = orbitAt(plan, start + minutes / 1440);
        expect(energy, `${minutes}분`).toBeLessThan(0);
        expect(apogee, `${minutes}분`).toBeLessThan(EARTH_SOI * 0.8);
      }
    });
  }

  it("apollo-11: 연소 중 속력은 주차 궤도에서 전이 궤도 속력까지 올라가기만 한다", () => {
    const plan = buildCislunarPlan(missions.find(mission => mission.id === "apollo-11").stage);
    const start = jdOf("1969-07-16 16:16:16");
    const end = jdOf("1969-07-16 16:22:03");
    let previous = 0;
    for (let jd = start; jd <= end; jd += 10 / 86400) {
      const a = plan.craft(jd - 1 / 86400), b = plan.craft(jd + 1 / 86400);
      const speed = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 * 1000; // km/s
      expect(speed).toBeGreaterThan(previous - 0.02);
      expect(speed).toBeLessThan(11.2);
      previous = speed;
    }
  });
});
