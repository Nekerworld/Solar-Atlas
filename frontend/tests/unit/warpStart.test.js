import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { createArcadeController, createArcadeFlight, FLIGHT_STEP, WARP_HOLD_SECONDS } from "../../src/scene/odyssey/arcadeFlight";

const neutral = { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, warp: false, land: false, time: 0 };
function runner(step) {
  let time = 0;
  return (input, seconds) => {
    for (let t = 0; t < seconds; t += FLIGHT_STEP) { time += FLIGHT_STEP; step({ ...neutral, ...input, time }, FLIGHT_STEP); }
  };
}
const target = { id: "sol:Jupiter", name: "목성", position: new Vector3(8e8, 0, 0), radiusKm: 70000 };

describe("워프 시작 조건", () => {
  it("정지 상태에서도(부스터 없이) 워프 키를 길게 누르면 워프한다", () => {
    const state = createArcadeFlight();
    state.position.set(1e12, 0, 0);
    state.velocity.set(0, 0, 0);
    const run = runner(createArcadeController(state));
    run({ warp: true, warpTarget: target }, WARP_HOLD_SECONDS + 0.1);
    expect(state.warping).toBe(true);
    expect(state.warpTargetName).toBe("목성");
  });

  it("궤도 비행 중에도 대상을 정하고 누르면 그 천체로 워프한다", () => {
    const well = { name: "지구", center: new Vector3(0, 0, 0), radius: 6.371e6, surface: 6.371e6, solid: true, depth: 1e9 };
    const state = createArcadeFlight();
    state.position.set(0, 0, 7e6);
    state.velocity.set(0, 0, 0);
    const run = runner(createArcadeController(state, () => null, () => null, () => well));
    run({ warp: true }, WARP_HOLD_SECONDS + 0.1);
    expect(state.orbiting).toBe(true);
    run({}, 0.5);
    run({ warp: true, warpTarget: target }, WARP_HOLD_SECONDS + 0.1);
    expect(state.warping).toBe(true);
    expect(state.orbiting).toBe(false);
    expect(state.warpTargetName).toBe("목성");
  });
});

describe("위성으로 워프", () => {
  it("목적지가 막은 천체의 회피 반경 안에 있어도 모천체를 빙빙 돌지 않고 도착한다", () => {
    // 모천체: 원점, 반경 1e8 m. 위성(목적지): 모천체 회피 반경 안쪽(중심에서 8e7 m 뒤편)
    const parent = new Vector3(0, 0, 0);
    const moon = { id: "sol:Moonlet", name: "작은위성", position: new Vector3(0, 0, -8e4), radiusKm: 100 };
    const clearance = (position, direction, distance, destination) => {
      if (destination === moon.name) {
        // 모천체 구(반경 1e8 m)와 교차하면 막혔다고 알린다
        const toward = parent.clone().sub(position); const along = toward.dot(direction);
        if (along <= 0) return null;
        const disc = 1e16 - (toward.lengthSq() - along * along);
        if (disc < 0) return null;
        const hit = Math.max(0, along - Math.sqrt(disc));
        return hit <= distance ? { distance: hit, body: "모천체", center: parent.clone(), radius: 1e8 } : null;
      }
      return null;
    };
    const state = createArcadeFlight();
    state.position.set(0, 0, 3e8);
    const run = runner(createArcadeController(state, clearance));
    run({ warp: true, warpTarget: moon }, WARP_HOLD_SECONDS + 0.1);
    expect(state.warping).toBe(true);
    run({}, 40);
    expect(state.warping).toBe(false);
    expect(state.position.distanceTo(new Vector3(0, 0, -8e7))).toBeLessThan(1e6);
  });
});
