import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { createArcadeController, createArcadeFlight, FLIGHT_STEP } from "../../src/scene/odyssey/arcadeFlight";

// 항공역학 비행 모델: 이륙·비행·착지를 상태로 나누지 않고 추력·중력·양력·항력·바퀴 반력으로 움직인다.
// 매끈한 구 위에서 지구(대기)·달(진공)·타이탄(짙은 대기)·화성(옅은 대기)·엔켈라두스(약한 중력)를 비교한다.
const R = 6371e3;
const EARTH_AIR = { top: 120e3, scale: 8500, density: 1.225, sky: 0 };
const body = (radius, id, atmosphere, extra = {}) => ({
  center: new Vector3(), radius, surface: radius, reach: radius * 2, tau: 2.27,
  atmosphere, solid: true, quaternion: new Quaternion(), name: id, id: `sol:${id}`, ...extra,
});
const earth = (extra = {}) => body(R, "Earth", EARTH_AIR, extra);
const runway = () => earth({ runway: { name: "아틀라스 비행장" } });
const moon = (extra = {}) => body(1737e3, "Moon", null, extra);
const titan = () => body(2575e3, "Titan", { top: 600e3, scale: 40e3, density: 5.4, sky: 0 });
const mars = () => body(3390e3, "Mars", { top: 125e3, scale: 11.1e3, density: 0.02, sky: 0 });
const localUp = (position) => position.clone().normalize();
const neutral = { forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, warp: false, land: false, time: 0 };
const altitudeOf = (state, radius) => state.position.length() - radius;

// 지면에 세워 둔(주기) 기체. 기수는 -Z(북쪽), 위는 +Y
function parked(well) {
  const state = createArcadeFlight();
  const up = new Vector3(0, 1, 0);
  const wheel = 3; // 바퀴 높이 = 모델 눈높이(shipHeight). 활주로든 맨땅이든 같다
  state.shipHeight = 3;
  state.position.set(0, well.radius + wheel, 0);
  state.landing = { phase: "landed", t: 0, center: new Vector3(), quaternion: new Quaternion(), fromUp: up.clone(),
    localUp: up.clone(), localAttitude: new Quaternion(), startDistance: well.radius, name: well.name, runway: Boolean(well.runway) };
  return state;
}

// 고도 altitude(m)에서 북쪽으로 speed(m/s), 기수를 pitchDeg만큼 든 자세. 비행경로는 pathDeg(음수 = 하강)
function flying(well, altitude, speed, pitchDeg = 0, pathDeg = 0) {
  const state = createArcadeFlight();
  const up = new Vector3(0, 1, 0);
  state.position.set(0, well.radius + altitude, 0);
  const forward = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(1, 0, 0), pitchDeg * Math.PI / 180);
  const back = forward.clone().negate();
  const right = new Vector3().crossVectors(up, back).normalize();
  state.attitude.setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(back, right), back));
  state.velocity.set(0, 0, -1).applyAxisAngle(new Vector3(1, 0, 0), pathDeg * Math.PI / 180).multiplyScalar(speed);
  return state;
}

function controller(state, well) {
  const wellAt = typeof well === "function" ? well : () => well;
  const step = createArcadeController(state, () => null, localUp, wellAt);
  return (seconds, input = {}, until = () => false) => {
    let t = 0;
    for (; t < seconds && !until(); t += FLIGHT_STEP) step({ ...neutral, ...input }, FLIGHT_STEP);
    return t;
  };
}

// 이륙 절차: 부스터(또는 전진)로 달리다가 '이륙 가능'이 뜨면 기수를 든다. 뜬 시각과 그때 속력을 돌려준다
function takeOff(well, input, limit = 60) {
  const state = parked(well);
  const run = controller(state, well);
  const t = run(limit, input, () => !state.grounded && !state.landing && altitudeOf(state, well.radius) > (well.runway ? 5 : 8));
  return { state, run, t, speed: state.velocity.length() };
}

describe("이륙: 양력이 무게를 넘어야 뜬다", () => {
  it("지구 활주로: 부스터로 달려 200 km/h 넘어 '이륙 가능'이 뜨고, 기수를 들면 뜬다", () => {
    const state = parked(runway());
    const run = controller(state, runway());
    const toReady = run(30, { boost: true }, () => state.takeoffReady);
    expect(toReady).toBeGreaterThan(4);
    expect(toReady).toBeLessThan(10);
    expect(state.velocity.length() * 3.6).toBeGreaterThan(180);
    // 기수를 들지 않으면 계속 달린다
    run(2, { boost: true });
    expect(state.grounded).toBe(true);
    // 기수를 들면 몇 초 안에 뜬다
    const toLift = run(6, { boost: true, pitch: 1 }, () => !state.grounded && altitudeOf(state, R) > 6);
    expect(toLift).toBeLessThan(5);
    expect(state.grounded).toBe(false);
  });

  it("느릴 때는 기수를 당겨도 들리지 않는다(승강타가 듣지 않는다)", () => {
    const state = parked(runway());
    const run = controller(state, runway());
    run(2, { forward: 1, pitch: 1 });
    const nose = new Vector3(0, 0, -1).applyQuaternion(state.attitude).dot(localUp(state.position));
    expect(Math.asin(nose) * 180 / Math.PI).toBeLessThan(1.5);
  });

  it("부스터는 엔진이 차오르며 가속이 점점 커진다", () => {
    const state = parked(runway());
    const run = controller(state, runway());
    run(1, { boost: true });
    const early = state.velocity.length();
    run(5, { boost: true });
    const before = state.velocity.length();
    run(1, { boost: true });
    expect(state.velocity.length() - before).toBeGreaterThan(early * 1.3);
  });

  it("짙은 대기·약한 중력의 타이탄은 전진만으로 금방 뜬다", () => {
    const { t, speed } = takeOff(titan(), { forward: 1, pitch: 1 });
    expect(t).toBeLessThan(8);
    expect(speed * 3.6).toBeLessThan(120);
  });

  it("옅은 대기의 화성은 날개로 뜨기 어려워 훨씬 빨라야 뜬다", () => {
    const fromMars = takeOff(mars(), { boost: true, pitch: 1 });
    const fromEarth = takeOff(runway(), { boost: true, pitch: 1 });
    expect(fromMars.speed).toBeGreaterThan(fromEarth.speed * 1.8);
  });

  it("진공의 달은 양력 없이 추력으로 뜬다: 기수를 들고 부스터를 쓰면 이륙한다", () => {
    const { state, t } = takeOff(moon(), { boost: true, pitch: 1 });
    expect(state.grounded).toBe(false);
    expect(t).toBeLessThan(15);
    expect(state.angleOfAttack).toBe(0); // 공기가 없어 받음각·양력이 없다
  });

  it("전진만으로는 달에서 뜨지 못한다(추력의 위쪽 성분이 중력보다 작다)", () => {
    const state = parked(moon());
    const run = controller(state, moon());
    run(15, { forward: 1, pitch: 1 });
    expect(state.grounded).toBe(true);
  });
});

describe("비행: 힘으로 움직인다", () => {
  it("추력 없이 기수를 들고 오르면 속력을 잃는다(위치 에너지 ↔ 속력)", () => {
    const level = flying(earth(), 1000, 120, 2);
    controller(level, earth())(5);
    const climb = flying(earth(), 1000, 120, 2);
    const run = controller(climb, earth());
    run(1, { pitch: 0.2 });
    run(4);
    expect(climb.position.length()).toBeGreaterThan(level.position.length());
    expect(climb.velocity.length()).toBeLessThan(level.velocity.length() - 5);
  });

  it("기울이면 양력이 기울어 그쪽으로 선회한다", () => {
    const state = flying(earth(), 2000, 150, 3);
    const run = controller(state, earth());
    run(0.4, { roll: 1 }); // 왼쪽으로 약 45° 기울인 뒤 손을 놓는다
    run(4, { pitch: 0.1 });
    expect(state.velocity.x).toBeLessThan(-10); // 왼쪽(-X)으로 돈다
  });

  it("같은 속력·자세에서 공기가 옅을수록 더 가라앉는다", () => {
    const sink = (well) => {
      const state = flying(well, 2000, 100, 4);
      controller(state, well)(3);
      return -state.velocity.dot(localUp(state.position));
    };
    expect(sink(mars())).toBeGreaterThan(sink(earth()) + 5);
  });

  it("실속은 없다: 느려도 기수가 저절로 떨어지지 않는다", () => {
    const state = flying(earth(), 1500, 40, 10);
    const run = controller(state, earth());
    run(3);
    const nose = new Vector3(0, 0, -1).applyQuaternion(state.attitude).dot(localUp(state.position));
    expect(Math.asin(nose) * 180 / Math.PI).toBeGreaterThan(5);
  });

  it("요로 기수를 돌리면 속도가 기수 쪽으로 따라온다(옆미끄럼이 사라진다)", () => {
    const state = flying(earth(), 2000, 150, 0);
    const run = controller(state, earth());
    run(1, { yaw: 1 }); // 왼쪽으로 약 50°(대기 안 요는 0.9 rad/s)
    run(2);
    const nose = new Vector3(0, 0, -1).applyQuaternion(state.attitude);
    const flow = state.velocity.clone().normalize();
    expect(nose.x).toBeLessThan(-0.5);
    expect(flow.angleTo(nose) * 180 / Math.PI).toBeLessThan(8);
    expect(state.velocity.length()).toBeGreaterThan(130); // 속력은 크게 잃지 않는다
  });

  it("느리거나 공기가 옅으면 속도가 기수를 덜 따라온다", () => {
    // 기수를 왼쪽으로 돌린 뒤 1초 동안 속도의 수평 방향이 얼마나 따라 돌았는지(°)
    const followed = (well, speed) => {
      const state = flying(well, 2000, speed, 0);
      const run = controller(state, well);
      run(0.4, { yaw: 1 });
      run(1);
      return Math.atan2(-state.velocity.x, -state.velocity.z) * 180 / Math.PI;
    };
    expect(followed(earth(), 100)).toBeGreaterThan(followed(earth(), 30) + 5);
    expect(followed(earth(), 150)).toBeGreaterThan(followed(mars(), 150) + 5);
  });
});

describe("바퀴: 지면을 밀어낼 뿐 붙잡지 않는다", () => {
  // 기체 앞 rampStart m부터 rampLength m 동안 rise m 오르는 둔덕(그 뒤는 평지로 뚝 떨어진다)
  const rampWell = (base, rampStart, rampLength, rise) => (position) => {
    const along = -position.z - rampStart;
    if (along < 0 || along > rampLength) return base;
    return { ...base, surface: base.surface + rise * along / rampLength };
  };

  it("약한 중력(엔켈라두스)에서는 둔덕을 넘으면 높이 떠오른다", () => {
    const radius = 252e3;
    const flat = body(radius, "Enceladus", null);
    const state = parked(flat);
    const run = controller(state, rampWell(flat, 30, 20, 6));
    let top = 0;
    run(15, { forward: 1 }, () => {
      if (!state.grounded && !state.landing) top = Math.max(top, altitudeOf(state, radius) - 6);
      return false;
    });
    expect(top).toBeGreaterThan(15);
  });

  it("지구 중력에서는 같은 둔덕을 넘어도 금방 다시 붙는다", () => {
    const flat = earth();
    const state = parked(flat);
    const run = controller(state, rampWell(flat, 30, 20, 6));
    let top = 0;
    run(15, { forward: 1 }, () => {
      if (!state.grounded && !state.landing) top = Math.max(top, altitudeOf(state, R) - 6);
      return false;
    });
    expect(top).toBeLessThan(8);
  });

  // 기체 앞(-Z) wallAt m 지점부터 지면이 height m 높아지는 달
  const moonWithStep = (wallAt, height) => (position) => (position.z < -wallAt ? moon({ surface: 1737e3 + height }) : moon());

  it("가파른 벽(4 m)에 부딪히면 반발해 뒤로 밀려나고 충돌음 신호를 낸다", () => {
    const state = parked(moon());
    const run = controller(state, moonWithStep(40, 4));
    let before = 0;
    run(20, { forward: 1 }, () => {
      if (state.crash) return true;
      before = -state.velocity.z;
      return false;
    });
    expect(state.crash?.count).toBe(1);
    expect(before).toBeGreaterThan(5);
    expect(state.velocity.z).toBeGreaterThan(0); // 반작용으로 뒤로
    expect(state.velocity.z).toBeLessThan(before * 0.5); // 일부는 흡수
  });

  it("서스펜션이 흡수할 만한 작은 턱(10 cm)은 그냥 넘어간다", () => {
    const state = parked(moon());
    const run = controller(state, moonWithStep(20, 0.1));
    run(8, { forward: 1 });
    expect(state.crash).toBeFalsy();
    expect(-state.position.z).toBeGreaterThan(30);
  });

  it("지면에서 요(마우스) 입력으로 진행 방향을 돌린다(앞바퀴 조향)", () => {
    const state = parked(moon());
    const run = controller(state, moon());
    run(3, { forward: 1 });
    run(2, { forward: 1, yaw: 1 });
    expect(state.velocity.x).toBeLessThan(-1); // 왼쪽으로 돈다
    expect(state.grounded).toBe(true);
  });
});

describe("착지와 제동", () => {
  it("천천히 내려앉으면 접지해 구르고, 브레이크를 밟으면 멈춰 주기 상태가 된다", () => {
    const state = flying(runway(), 6, 75, -1, -2);
    state.shipHeight = 3;
    const run = controller(state, runway());
    run(5, {}, () => state.grounded);
    expect(state.grounded).toBe(true);
    expect(state.crash).toBeFalsy();
    const stop = run(30, { brake: true }, () => Boolean(state.landing));
    expect(state.landing?.phase).toBe("landed");
    expect(stop).toBeLessThan(10);
  });

  it("추력 없이 구르면 자동 브레이크가 걸리고, 브레이크는 그보다 빨리 세운다", () => {
    const stopTime = (input) => {
      const state = flying(runway(), 5, 70, -1, -2);
      state.shipHeight = 3;
      const run = controller(state, runway());
      run(3, {}, () => state.grounded);
      return run(60, input, () => Boolean(state.landing));
    };
    const idle = stopTime({});
    const braking = stopTime({ brake: true });
    expect(idle).toBeLessThan(25);
    expect(braking).toBeLessThan(idle * 0.7);
  });

  it("지면 효과·착지 보조: 지면 가까이에서는 같은 자세로도 덜 가라앉는다", () => {
    const sinkAt = (altitude) => {
      const state = flying(earth(), altitude, 40, 0, -8);
      controller(state, earth())(0.5);
      return -state.velocity.dot(localUp(state.position));
    };
    expect(sinkAt(9)).toBeLessThan(sinkAt(300) - 0.5);
  });

  it("세게(침하율 7 m/s 넘게) 닿으면 튕기며 충돌한다", () => {
    const state = flying(earth(), 30, 80, -40, -40); // 기수를 40° 숙여 지면으로 곤두박질
    const run = controller(state, earth());
    run(5, {}, () => Boolean(state.crash));
    expect(state.crash?.count).toBe(1);
    expect(state.velocity.dot(localUp(state.position))).toBeGreaterThan(0);
  });
});

describe("재진입", () => {
  it("우주 속력으로 급강하해도 지면 가까이에서는 속력이 깎이고, 부딪혀도 하늘로 튕겨 나가지 않는다", () => {
    const state = flying(earth(), 150e3, 27000, -60, -60);
    const run = controller(state, earth());
    let top = 0, hit = false;
    run(120, { forward: 1 }, () => {
      if (state.crash) hit = true;
      if (hit) top = Math.max(top, state.velocity.dot(localUp(state.position)));
      return false;
    });
    expect(hit).toBe(true);
    expect(top).toBeLessThan(10); // 튀어 오르는 속력은 10 m/s 미만
    expect(altitudeOf(state, R)).toBeLessThan(5000);
  });
});

describe("VTOL", () => {
  it("중력이 아주 약한 포보스에서는 달려서 뜰 수 없고 VTOL로만 뜬다", () => {
    const well = body(11.4e3, "Phobos", null);
    const state = parked(well);
    const run = controller(state, well);
    run(2, { boost: true, forward: 1 });
    expect(state.landing?.phase).toBe("landed");
    expect(state.vtolOnly).toBe(true);
    run(0.6, { land: true });
    expect(state.landing?.phase).toBe("ascend");
  });

  it("VTOL 착륙은 기수 방향이 아니라 바로 아래로 내려간다", () => {
    const state = flying(earth(), 200, 0, -30);
    const start = state.position.clone().normalize();
    const run = controller(state, earth());
    run(0.6, { land: true });
    expect(state.landing?.phase).toBe("descend");
    run(10, {}, () => state.landing?.phase !== "descend");
    expect(state.position.clone().normalize().angleTo(start) * R).toBeLessThan(1);
  });
});

describe("고지대 지면 부스터", () => {
  it("지면이 구 반지름보다 4 km 높은 달에서도 부스터 가속은 지면 엔진 가속(18 m/s² 이하)이다", () => {
    const radius = 1737e3;
    const well = { ...moon(), surface: radius + 4000 };
    const state = createArcadeFlight();
    const up = new Vector3(0, 1, 0);
    state.shipHeight = 3;
    state.position.set(0, well.surface + 6, 0);
    state.landing = { phase: "landed", t: 0, center: new Vector3(), quaternion: new Quaternion(), fromUp: up.clone(),
      localUp: up.clone(), localAttitude: new Quaternion(), startDistance: well.surface, name: well.name, runway: false };
    const run = controller(state, well);
    run(2, { boost: true });
    // 2초 동안 18 m/s²로도 36 m/s(130 km/h)를 넘지 못한다
    expect(state.velocity.length()).toBeLessThan(40);
  });
});
