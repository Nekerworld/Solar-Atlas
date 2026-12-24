import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { createArcadeController, createArcadeFlight, FLIGHT_STEP } from "../../src/scene/odyssey/arcadeFlight";

// 착륙 HUD 읽기 값: 지면 가까이에서 내려가면 '접근'(속력·침하율·활공각), 바퀴가 닿아 구르면 '활주'.
const R = 6371e3;
const well = {
  center: new Vector3(), radius: R, surface: R, reach: R * 2, tau: 2.27,
  atmosphere: { top: 120e3, scale: 8500, density: 1.225, sky: 0 },
  solid: true, quaternion: new Quaternion(), name: "지구", id: "sol:Earth",
};
const gravityWell = () => well;
const localUp = (position) => position.clone().normalize();
const neutral = { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, warp: false, land: false, time: 0 };

function flightAt(altitude, speed, pitchDeg, pathDeg) {
  const state = createArcadeFlight();
  const up = new Vector3(0, 1, 0);
  state.position.set(0, R + altitude, 0);
  const forward = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(1, 0, 0), pitchDeg * Math.PI / 180);
  const back = forward.clone().negate();
  const right = new Vector3().crossVectors(up, back).normalize();
  state.attitude.setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(back, right), back));
  state.velocity.set(0, 0, -1).applyAxisAngle(new Vector3(1, 0, 0), pathDeg * Math.PI / 180).multiplyScalar(speed);
  return state;
}

function run(state, step, seconds, input = {}, until = () => false) {
  for (let t = 0; t < seconds && !until(); t += FLIGHT_STEP) step({ ...neutral, ...input }, FLIGHT_STEP);
}

describe("착륙 HUD", () => {
  it("지면 가까이에서 내려가면 접근 값(속력·침하율·활공각)을 보여 준다", () => {
    const state = flightAt(800, 90, -3, -3);
    const step = createArcadeController(state, () => null, localUp, gravityWell);
    run(state, step, 0.5, { forward: 0.3 });
    expect(state.approach?.phase).toBe("approach");
    expect(state.approach.airspeed).toBeGreaterThan(80);
    expect(state.approach.glide).toBeGreaterThan(0);
  });

  it("높이 있거나 오르는 중이면 접근 값을 보이지 않는다", () => {
    const high = flightAt(8000, 120, 4, -3);
    const step = createArcadeController(high, () => null, localUp, gravityWell);
    run(high, step, 0.5);
    expect(high.approach).toBeNull();
    const climbing = flightAt(800, 120, 10, 8);
    const climbStep = createArcadeController(climbing, () => null, localUp, gravityWell);
    run(climbing, climbStep, 0.5, { forward: 1 });
    expect(climbing.approach).toBeNull();
  });

  it("접지해 구르면 활주 단계가 된다", () => {
    const state = flightAt(8, 75, -1, -2);
    const step = createArcadeController(state, () => null, localUp, gravityWell);
    run(state, step, 5, {}, () => state.grounded);
    run(state, step, 0.2);
    expect(state.approach?.phase).toBe("rollout");
  });
});
