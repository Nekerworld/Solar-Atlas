import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import {
  createArcadeController, createArcadeFlight, FLIGHT_STEP, PITCH_RATE, ROLL_RATE, YAW_RATE_ARCADE,
} from "../../src/scene/odyssey/arcadeFlight";
import { KEY_RAMP_SECONDS, rampKey } from "../../src/scene/odyssey/odysseyScene";
import { readFlightGamepad } from "../../src/scene/odyssey/flightGamepad";

const neutral = { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, warp: false, land: false, time: 0 };
const run = (step, input, seconds) => {
  for (let t = 0; t < seconds; t += FLIGHT_STEP) step({ ...neutral, ...input }, FLIGHT_STEP);
};

describe("오디세이 자세 회전", () => {
  it("축별 최고 회전 빠르기는 롤 > 피치 > 요", () => {
    expect(ROLL_RATE).toBeGreaterThan(PITCH_RATE);
    expect(PITCH_RATE).toBeGreaterThan(YAW_RATE_ARCADE);
    for (const [axis, key, rate] of [["pitch", "x", PITCH_RATE], ["yaw", "y", YAW_RATE_ARCADE], ["roll", "z", ROLL_RATE]]) {
      const state = createArcadeFlight();
      state.position.set(1e12, 0, 0); // 중력권 밖(아케이드)
      const step = createArcadeController(state);
      run(step, { [axis]: 1 }, 1);
      expect(state.angularVelocity[key]).toBeCloseTo(rate, 2);
      expect(Number.isFinite(state.attitude.x)).toBe(true);
    }
  });

  const rollAngle = (state, up) => {
    const back = new Vector3(0, 0, 1).applyQuaternion(state.attitude);
    const shipUp = new Vector3(0, 1, 0).applyQuaternion(state.attitude);
    const level = up.clone().addScaledVector(back, -up.dot(back)).normalize();
    return Math.atan2(new Vector3().crossVectors(shipUp, level).dot(back), shipUp.dot(level));
  };
  for (const [name, near] of [["행성 가까이", true], ["우주", false]]) {
    it(`${name}: 롤을 놓으면 처음엔 기울기가 남고, 시간이 지나며 롤 0으로 수렴한다`, () => {
      const state = createArcadeFlight();
      state.position.set(0, 1e9, 0);
      const up = new Vector3(0, 1, 0);
      const step = near ? createArcadeController(state, () => null, () => up)
        : createArcadeController(state, () => null, () => null, () => null, () => up);
      run(step, { roll: 1 }, 0.3);
      const banked = Math.abs(rollAngle(state, up));
      expect(banked).toBeGreaterThan(0.3);
      run(step, {}, 0.3);
      expect(Math.abs(rollAngle(state, up))).toBeGreaterThan(banked * 0.6); // 놓은 직후: 기울기가 대부분 남는다
      run(step, {}, 8);
      expect(Math.abs(rollAngle(state, up))).toBeLessThan(0.02); // 결국 수평
    });
  }
});

describe("키 램프", () => {
  it("누르면 정해진 시간에 걸쳐 차오르고 떼면 0으로 돌아간다", () => {
    let value = 0;
    for (let t = 0; t < KEY_RAMP_SECONDS / 2 - 1e-6; t += FLIGHT_STEP) value = rampKey(value, 1, FLIGHT_STEP);
    expect(value).toBeGreaterThan(0.4);
    expect(value).toBeLessThan(0.6);
    for (let t = 0; t < KEY_RAMP_SECONDS; t += FLIGHT_STEP) value = rampKey(value, 1, FLIGHT_STEP);
    expect(value).toBe(1);
    for (let t = 0; t < 0.2; t += FLIGHT_STEP) value = rampKey(value, 0, FLIGHT_STEP);
    expect(value).toBe(0);
    value = rampKey(0.5, -1, FLIGHT_STEP);
    expect(value).toBeLessThan(0.5);
  });
});

describe("게임패드 배치", () => {
  const pad = (axes, pressed = []) => [{ connected: true, mapping: "standard", axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) }];
  it("조향식: 왼쪽 스틱 좌우 = 요, LB = 롤", () => {
    const out = readFlightGamepad(pad([-1, 0, 0, 0], [4]), undefined, 0.16, "steer");
    expect(out.yaw).toBeCloseTo(1);
    expect(out.roll).toBe(1);
  });
  it("기본(비행 게임식): 왼쪽 스틱 좌우 = 롤, LB = 요", () => {
    const out = readFlightGamepad(pad([-1, 0, 0, 0], [4]));
    expect(out.roll).toBeCloseTo(1);
    expect(out.yaw).toBe(1);
  });
  it("오른쪽 스틱은 카메라: 이동·상승 입력을 내지 않는다", () => {
    const out = readFlightGamepad(pad([0, 0, 1, -1]));
    expect(out.lookX).toBeCloseTo(1);
    expect(out.lookY).toBeCloseTo(1);
    expect(out.right).toBe(0);
    expect(out.up).toBe(0);
  });
});

describe("요 입력은 롤을 만들지 않는다", () => {
  it("대기 안에서 LB(요)만 1초 눌러도 기울기는 거의 0", async () => {
    const { Quaternion, Vector3 } = await import("three");
    const { createArcadeController, createArcadeFlight, FLIGHT_STEP } = await import("../../src/scene/odyssey/arcadeFlight");
    const R = 6371e3;
    const earth = { center: new Vector3(), radius: R, surface: R, reach: R * 2, tau: 2.27, atmosphere: { top: 120e3, scale: 8500, density: 1.225, sky: 0 }, solid: true, quaternion: new Quaternion(), name: "Earth", id: "sol:Earth" };
    const s = createArcadeFlight();
    s.position.set(0, R + 2000, 0);
    s.velocity.set(0, 0, -200);
    const step = createArcadeController(s, () => null, (q) => q.clone().normalize(), () => earth);
    const input = { forward: 0.5, right: 0, up: 0, yaw: 1, pitch: 0, roll: 0, brake: false, boost: false, warp: false, land: false, time: 0 };
    for (let t = 0; t < 1; t += FLIGHT_STEP) step(input, FLIGHT_STEP);
    const right = new Vector3(1, 0, 0).applyQuaternion(s.attitude);
    const bank = Math.asin(right.dot(s.position.clone().normalize())) * 180 / Math.PI;
    expect(Math.abs(bank)).toBeLessThan(3);
  });
});
