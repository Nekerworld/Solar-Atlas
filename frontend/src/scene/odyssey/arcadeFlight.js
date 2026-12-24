import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { planTargetWarp, STRAIGHT_WARP_SPEED, warpLegSpeed } from "./warpNavigation";

export const FLIGHT_STEP = 1 / 120;
export const BOOST_KMH = 50000;
export const CRUISE_KMH = 15000;
export const WARP_HOLD_SECONDS = 1.5;
export const BOOST_SECONDS = 3;
const WELL_MIN_SPEED = 100 / 3.6;
// 대기 저항: 가속도 = ½ρv²·(항력면적/질량). 값은 게임 감각에 맞춘 것이다.
const DRAG_AREA_PER_MASS = 0.002;
const MAX_DRAG = 400; // m/s²
// 착륙: 지면에서 이 높이(m) 안이면 착륙 키를 길게 눌러 자동 착륙한다
export const LANDING_RANGE = 3000;
const LAND_HOLD_SECONDS = 0.45;
const SHIP_HEIGHT = 6; // 착륙했을 때 기체 눈높이(m)
const TAKEOFF_HEIGHT = 600;
const TAKEOFF_SECONDS = 2.8;
const LANDING_MAX_SPEED = 300; // m/s 넘으면 "감속 필요"
const LANDING_MAX_SLOPE = 25; // ° 넘으면 "지면 경사 큼"
const SLOPE_PROBE = 40; // m
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x) => 1 - (1 - x) ** 3;
export const ORBIT_PERIOD_SECONDS = 45;
// 활공 착륙 HUD: 지면 이 높이 아래에서 내려가고 있으면 속력·침하율·활공각을 보여 준다
export const APPROACH_ALTITUDE = 2500; // m
export const TOUCHDOWN_MAX_SINK = 7; // m/s: 이보다 세게 닿으면 튕긴다(거친 접지)
const FLOOR_HEIGHT = 20; // 비행 모델 밖(워프·아주 약한 중력)에서 쓰는 충돌 방지 높이(m)
// 바퀴가 닿는 높이 = 모델 눈높이(바퀴 바닥 ~ 눈). 예전에는 활주로 밖에서 6 m를 써서 맨땅에서 3 m 떠 보였다
const wheelHeight = (well, state) => state.shipHeight || SHIP_HEIGHT;
// 워프 경로를 막은 천체를 돌아 넘어가는 우회 궤도: 반 바퀴에 이 정도 시간이 걸리는 빠르기
export const DETOUR_HALF_TURN_SECONDS = 7;

// ---------------------------------------------------------------- 항공역학 비행 모델
// 이륙·비행·착지를 상태로 나누지 않는다. 매 걸음 추력·중력·양력·항력·바퀴 반력을 더할 뿐이다.
//  - 양력은 속도를 기수 쪽으로 돌린다(동압에 비례). 기수를 들면 속도가 위로 꺾여 뜨고, 느리거나 공기가 옅으면
//    덜 꺾여 가라앉는다(실속은 두지 않는다). 진공(ρ = 0)에서는 양력이 없어 추력으로만 뜬다.
//  - 바퀴는 지면을 밀어낼 뿐 붙잡지 않는다: 언덕 꼭대기에서 지면이 중력보다 빨리 꺼지면 뜬다.
//  - 조종(자세 회전)은 아케이드 그대로 두어 어렵지 않게 했다.
// 지구 해수면 약 230 km/h, 화성(ρ 0.02) 약 650 km/h, 타이탄(ρ 5.4, 중력 1.35) 약 70 km/h에 뜬다.
// 양력: 속도 방향을 기수 쪽으로 돌리는 빠르기(rad/s) = 동압 × TURN_K, TURN_MAX에서 멈춘다.
// 지구 해수면에서 약 230 km/h·기수 10°면 무게를 이기고, 순항 속력에서는 아케이드처럼 기수를 따라 돈다.
const TURN_K = 3.6e-4; // rad/s/Pa
const TURN_MAX = 2.5; // rad/s
const LIFTOFF_ANGLE = 10 * Math.PI / 180;
const MAX_AERO_ACCEL = 100; // m/s²: 양력 상한(약 10 G, 전투기 수준 — 기수를 따라 빠르게 돈다)
const INDUCED_DRAG = 0.15; // 유도 항력: 속도를 꺾는 구심 가속도의 이 비율만큼 속력을 잃는다
const PARASITE_DRAG = 0.0006; // m²/kg: 형상 항력(½ρV²·이 값)
const GROUND_EFFECT = 0.35; // 지면에 닿을 듯할 때 양력 +35%
const GROUND_EFFECT_HEIGHT = 15; // m
// 착지 보조: 지면 이 높이 안에서 침하율을 줄여 준다(초심자도 부드럽게 닿도록)
const FLARE_ASSIST_HEIGHT = 12; // m
const FLARE_ASSIST_ACCEL = 8; // m/s²
// 추력(가속도, m/s²). 부스터는 엔진이 차오르듯 SPOOL_SECONDS 동안 최소 → 최대로 커진다.
const THRUST_CRUISE = 5;
const THRUST_BOOST_MIN = 6;
const THRUST_BOOST_MAX = 18;
const SPOOL_SECONDS = 10;
const RCS_ACCEL = 3; // 상승·좌우 평행이동 추진기
const REVERSE_THRUST = 6; // 브레이크: 역추력
// 바퀴: 마찰은 바퀴를 누르는 힘(중력 - 양력)에 비례한다 → 중력이 약하면 미끄럽고 잘 안 선다(역추력이 돕는다)
const TIRE_GRIP = 0.8; // 옆미끄럼 마찰 계수
const BRAKE_GRIP = 0.6; // 바퀴 브레이크 마찰 계수
const ROLLING_RESIST = 0.02; // 굴림 저항 계수
// 자동 브레이크: 지면에서 추력 없이 구르면 바퀴 브레이크(0.3)와 약한 역추력(2 m/s²)이 걸린다
const AUTOBRAKE_GRIP = 0.3;
const AUTOBRAKE_THRUST = 2;
const TAIL_STRIKE = 15 * Math.PI / 180; // 지면에서 기수를 들 수 있는 한계
const GROUND_PITCH_RATE = 0.16; // rad/s: 지면에서 기수를 드는 빠르기(승강타가 충분히 들을 때)
// 진공의 단단한 천체: 지면 이 높이 아래에서 비행 모델(중력·바퀴)이 켜지고, 위로는 아케이드로 넘어간다
const VACUUM_PHYSICS_ALTITUDE = 3000; // m
const LOW_SPEED_CAP = 400; // m/s: 지면 바로 위 속력 한계(이보다 빠르게 지면으로 들어오지 못한다)
const MAX_BOUNCE = 8; // m/s: 충돌로 튀어 오르는 속력 상한(세게 부딪혀도 하늘로 날아가지 않는다)
// 표면 중력(m/s²). 표에 없으면 암석 밀도(2500 kg/m³)로 반지름에서 어림한다.
const SURFACE_GRAVITY = {
  Mercury: 3.7, Venus: 8.87, Earth: 9.81, Moon: 1.62, Mars: 3.71, Phobos: 0.0057, Deimos: 0.003,
  Io: 1.8, Europa: 1.31, Ganymede: 1.43, Callisto: 1.24, Titan: 1.35, Enceladus: 0.113, Pluto: 0.62,
};
export function surfaceGravity(well) {
  const name = well?.id?.replace(/^sol:/, "") ?? "";
  return SURFACE_GRAVITY[name] ?? 7e-7 * (well?.radius ?? 0);
}
// 이 아래 중력이면 활주로 뜰 수 없다(이륙 속력이 탈출 속도를 넘는다): VTOL만 쓴다
export const VTOL_ONLY_GRAVITY = 0.05;
// 지구 해수면 기준 이륙 속력(m/s, 약 250 km/h). 대기 없는 천체의 배기음 기준으로도 쓴다
export const ROTATE_SPEED = 68;
// 비행기식 이착륙 속력 배율: 지구 1, 중력이 약할수록 √g로 낮춘다(최저 0.35)
export function liftScale(well) {
  return Math.min(1, Math.max(0.35, Math.sqrt(surfaceGravity(well) / 9.81)));
}
// 지형 기울기 측정 간격(m): 앞뒤(바퀴 거리), 좌우(바퀴 폭)
const TILT_PROBE_LENGTH = 6;
const TILT_PROBE_WIDTH = 4;
// 이 기울기(25°)까지는 바퀴가 타고 넘는다. 더 가파른 턱·벽에 닿으면 충돌한다.
const MAX_CLIMB_ANGLE = 25 * Math.PI / 180;
const BUMP_ALLOWANCE = 0.12; // m: 한 걸음에 이 높이까지의 작은 턱은 서스펜션이 흡수한다
// 충돌 반발 계수(0 = 완전 비탄성, 1 = 완전 탄성). 착륙 기어·동체가 충격을 상당히 흡수한다고 본다.
const CRASH_RESTITUTION = 0.35;
const TOUCHDOWN_CRASH_SINK = 4; // m/s: 이보다 세게 닿으면 충돌음
// 지면 조향(앞바퀴): 요 입력으로 방향을 돌린다. 빠를수록 덜 꺾인다
const STEER_RATE = 0.9; // rad/s(정지 가까이)
const STEER_SPEED = 30; // m/s: 이 속력에서 조향이 절반
const SUSPENSION_TRAVEL = 0.35; // m
const GROUND_HOLD = 0.4; // s: 화면 표시(HUD·카메라)는 바퀴가 잠깐 떠도 이만큼 '지면'으로 본다
const PARK_SECONDS = 0.6; // 멈춘 채 입력이 없으면 이 시간 뒤 주기(착륙 상태)로 바꾼다
// 자세 회전 최고 빠르기(rad/s). 실제 기체·비행 게임처럼 롤 > 피치 > 요.
// 요는 우주(아케이드)에서 ARCADE, 대기 비행 모델 안에서 AERO로 섞는다(대기에서는 기울여 도는 것이 주된 선회)
export const ROLL_RATE = 2.6;
export const PITCH_RATE = 1.6;
export const YAW_RATE_ARCADE = 1.4;
export const YAW_RATE_AERO = 0.9;
// 롤 자연 복귀: 롤 입력을 놓으면 수평 맞춤 세기가 0에서 시작해 1 - e^(-t/LEVEL_EASE)로 차오른다.
// 그래서 놓은 직전의 기울기는 잠깐 남고(선회가 바로 풀리지 않는다), 시간이 지나며 부드럽게 수평(롤 0)으로 돌아온다.
export const LEVEL_EASE = 0.9; // s
// 행성 가까이에서는 지평선, 우주에서는 황도면 북쪽(spaceUp)을 위로 본다. 우주에서는 더 천천히 맞춘다
const LEVEL_GAIN = 2.2;
const SPACE_LEVEL_GAIN = 0.8;
const BOOST_SPEED = BOOST_KMH / 3.6;
const CRUISE_SPEED = CRUISE_KMH / 3.6;
const WORLD_UP = new Vector3(0, 1, 0);

export function createArcadeFlight() {
  return {
    position: new Vector3(0, 30, 0),
    velocity: new Vector3(),
    attitude: new Quaternion(),
    angularVelocity: new Vector3(),
    boosting: false,
    boostProgress: 0,
    boostReady: false,
    boostTime: 0,
    warpCharge: 0,
    warping: false,
    warpTargetName: "",
    warpExit: null,
    orbiting: false,
    heat: 0, // 대기 마찰 열(0~1): 캐노피 불꽃·흔들림 세기
    landing: null, // { phase: "descend" | "landed" | "ascend", ... }
    canLand: false,
    approach: null, // 착륙 HUD 읽기 값: { phase: "approach" | "rollout", airspeed, sink, glide, hardUntil, time }
    grounded: false, // 바퀴가 지면에 닿아 있다(비행 모델)
    spool: 0, // 부스터 엔진 차오름(0~1)
    landingSite: null, // { point (m), reason: "" | "감속 필요" | "지면 경사 큼", slope (°) }
    landHold: 0,
    rumble: 0, // 착륙·이륙 중 흔들림(0~1)
  };
}

// localUp(position): 행성 중력권 안이면 행성 중심에서 기체로 향하는 단위 벡터, 밖이면 null
// gravityWell(position): 중력권 안이면 { center(m), radius(m), name }, 밖이면 null
// spaceUp(): 중력권 밖에서 롤을 맞출 기준 위쪽(예: 황도면 북쪽). 없으면 우주에서는 롤을 맞추지 않는다
export function createArcadeController(state, warpClearance = () => null, localUp = () => null, gravityWell = () => null, spaceUp = () => null) {
  const desiredVelocity = new Vector3();
  const desiredRotation = new Vector3();
  const deltaRotation = new Quaternion();
  const rotation = new Euler(0, 0, 0, "YXZ");
  const back = new Vector3();
  const currentUp = new Vector3();
  const levelUp = new Vector3();
  const cross = new Vector3();
  const forward = new Vector3();
  const warpAttitude = new Quaternion();
  const straightDirection = new Vector3();
  let target = null;
  let warpLeg = null;
  let orbit = null;
  let detour = null;
  const toTarget = new Vector3();
  const aimDirection = new Vector3();
  const aimTurn = new Quaternion();
  const partialTurn = new Quaternion();
  const radial = new Vector3();
  const tangent = new Vector3();
  const basis = new Matrix4();
  const basisX = new Vector3();
  const basisZ = new Vector3();
  const orbitAttitude = new Quaternion();
  const orbitForward = new Vector3();
  const orbitUp = new Vector3();
  let warpWasHeld = false;
  let sinceRoll = Infinity; // 마지막 롤 입력 뒤 지난 시간(s)
  let chargeStartedAt = null;

  // 행성 가까이에서만 기체 위쪽이 행성 반대편을 향하도록(행성이 항상 아래) 롤을 맞춘다.
  // 중력권 밖에서는 0을 돌려 롤이 조작으로만 바뀐다.
  function levelRoll() {
    const near = localUp(state.position);
    const up = near ?? spaceUp();
    if (!up) return 0;
    back.set(0, 0, 1).applyQuaternion(state.attitude);
    levelUp.copy(up).addScaledVector(back, -up.dot(back));
    const horizontal = levelUp.length();
    if (horizontal < 0.01) return 0;

    currentUp.copy(WORLD_UP).applyQuaternion(state.attitude);
    levelUp.multiplyScalar(1 / horizontal);
    const error = Math.atan2(cross.crossVectors(currentUp, levelUp).dot(back), currentUp.dot(levelUp));
    // The horizon becomes ambiguous when pointing straight up or down.
    const authority = Math.min(1, horizontal / 0.25);
    return Math.max(-1.2, Math.min(1.2, error * (near ? LEVEL_GAIN : SPACE_LEVEL_GAIN))) * authority;
  }

  // 지금 위치에서 목표 중심까지의 직선이 우회 중인 천체의 정지 반경을 비켜 가는지
  function pathClear(position, goal, obstacle) {
    toTarget.copy(goal.position).multiplyScalar(1000).sub(position);
    const length = toTarget.length();
    toTarget.multiplyScalar(1 / length);
    radial.copy(obstacle.center).sub(position);
    const along = radial.dot(toTarget);
    if (along <= 0) return true;
    return radial.lengthSq() - along * along >= (obstacle.radius * 0.98) ** 2;
  }

  // ---------------------------------------------------------------- 착륙·이륙
  let landHoldTime = 0;
  let parkTime = 0;
  let readyHold = 0;
  let groundHold = 0;
  let hardUntil = 0;
  let clock = 0;
  const smoothGround = { well: null, value: NaN }; // 속도 한계용으로 천천히 따라가는 지면 높이(m)
  let landArmed = true;
  const landUp = new Vector3();
  const landForward = new Vector3();
  const landRight = new Vector3();
  const landBack = new Vector3();
  const landBasis = new Matrix4();
  const landAttitude = new Quaternion();
  const bodyInverse = new Quaternion();
  const previous = new Vector3();

  function holdToggle(input, dt) {
    if (!input.land) {
      landHoldTime = 0;
      landArmed = true;
    } else if (landArmed) landHoldTime += dt;
    state.landHold = Math.min(1, landHoldTime / LAND_HOLD_SECONDS);
    if (landHoldTime >= LAND_HOLD_SECONDS) {
      landHoldTime = 0;
      landArmed = false;
      state.landHold = 0;
      return true;
    }
    return false;
  }

  // 수평 자세: 위 = 지면 바깥, 기수 = 지금 기수를 지면에 평행하게 눕힌 방향
  function levelAttitude(up, out) {
    landForward.set(0, 0, -1).applyQuaternion(state.attitude).addScaledVector(up, -landForward.dot(up));
    if (landForward.lengthSq() < 1e-6) landForward.set(1, 0, 0).addScaledVector(up, -up.x);
    landForward.normalize();
    landBack.copy(landForward).negate();
    landRight.crossVectors(up, landBack).normalize();
    return out.setFromRotationMatrix(landBasis.makeBasis(landRight, up, landBack));
  }

  // 착륙 지점: 기체 바로 아래(VTOL 수직 착륙).
  // 그 지점 둘레 지형 높이로 경사를 재고, 속도가 빠르거나 경사가 크면 이유를 붙인다.
  const siteOrigin = new Vector3();
  const siteUp = new Vector3();
  const siteTangent = new Vector3();
  const siteProbe = new Vector3();
  const siteCenter = new Vector3();
  function findLandingSite(well) {
    siteCenter.copy(well.center);
    const surface = well.surface;
    siteOrigin.copy(state.position).sub(siteCenter);
    // VTOL은 기체 바로 아래로 수직으로 내린다(기수 방향으로 비스듬히 가지 않는다)
    siteUp.copy(siteOrigin).normalize();
    // 지점의 실제 지면 높이와 둘레 두 곳의 높이 차로 경사
    const groundAt = (direction) => gravityWell(siteProbe.copy(siteCenter).addScaledVector(direction, surface))?.surface ?? surface;
    const here = groundAt(siteUp);
    siteTangent.set(0, 1, 0).cross(siteUp);
    if (siteTangent.lengthSq() < 1e-8) siteTangent.set(1, 0, 0);
    siteTangent.normalize();
    let rise = 0;
    for (let i = 0; i < 2; i++) {
      const direction = landBack.copy(siteUp).multiplyScalar(surface).addScaledVector(siteTangent, SLOPE_PROBE).normalize();
      rise = Math.max(rise, Math.abs(groundAt(direction) - here));
      siteTangent.cross(siteUp).normalize();
    }
    const slope = Math.atan(rise / SLOPE_PROBE) * 180 / Math.PI;
    const point = (state.landingSite?.point ?? new Vector3()).copy(siteCenter).addScaledVector(siteUp, here);
    const reason = state.velocity.length() > LANDING_MAX_SPEED ? "감속 필요" : slope > LANDING_MAX_SLOPE ? "지면 경사 큼" : "";
    return { point, reason, slope };
  }

  function beginLanding(well, site) {
    const radial = previous.copy(state.position).sub(well.center);
    bodyInverse.copy(well.quaternion).invert();
    const fromUp = radial.clone().normalize().applyQuaternion(bodyInverse);
    const toUp = site ? site.point.clone().sub(well.center).normalize().applyQuaternion(bodyInverse) : fromUp.clone();
    const travel = fromUp.angleTo(toUp) * well.surface;
    state.landing = {
      phase: "descend", t: 0,
      center: well.center.clone(),
      quaternion: well.quaternion, // 천체 자세 — 살아 있는 참조
      fromUp, // 내려가면서 착륙 지점 위로 옮겨 간다
      localUp: toUp,
      startDistance: radial.length(),
      duration: Math.min(8, Math.max(2.6, 2.2 + (radial.length() - well.surface + travel) / 700)),
      localAttitude: null,
      name: well.runway?.name ?? well.name,
      runway: Boolean(well.runway),
    };
    state.boosting = state.boostReady = false;
    state.boostTime = state.boostProgress = state.warpCharge = 0;
    chargeStartedAt = null;
  }

  function reportCrash(hit, cause = "") {
    state.lastCrash = { hit, cause, grounded: state.grounded };
    state.impact = Math.min(1, 0.25 + hit / 12);
    state.rumble = Math.min(1, 0.3 + hit / 15);
    state.crash = { count: (state.crash?.count ?? 0) + 1, strength: Math.min(1, hit / 20) };
  }
  const probePoint = new Vector3();
  function groundRadiusAt(point, fallback) {
    return gravityWell(point)?.surface ?? fallback;
  }

  // 멈춰 선 기체를 주기 상태(landed)로: 천체 자세 기준으로 위치·자세를 붙잡아 둔다
  function park(well) {
    const radial = previous.copy(state.position).sub(well.center);
    bodyInverse.copy(well.quaternion).invert();
    const up = radial.clone().normalize().applyQuaternion(bodyInverse);
    state.landing = {
      phase: "landed", t: 0,
      center: well.center.clone(),
      quaternion: well.quaternion,
      fromUp: up.clone(), localUp: up,
      startDistance: radial.length(),
      duration: 1,
      localAttitude: bodyInverse.clone().multiply(state.attitude),
      name: well.runway?.name ?? well.name,
      runway: Boolean(well.runway),
    };
    state.velocity.set(0, 0, 0);
    state.grounded = false;
    state.spool = 0;
    state.boosting = false;
  }

  function landingStep(input, dt) {
    const landing = state.landing;
    previous.copy(state.position);
    landing.t += dt;
    if (landing.phase === "descend") {
      const k = easeInOut(Math.min(1, landing.t / landing.duration));
      landUp.copy(landing.fromUp).lerp(landing.localUp, Math.min(1, k * 1.25)).normalize().applyQuaternion(landing.quaternion);
    } else landUp.copy(landing.localUp).applyQuaternion(landing.quaternion).normalize();
    // 지면 높이는 지금 착륙 지점 바로 아래 기준
    const well = gravityWell(state.position);
    // 정지 높이도 활주할 때와 같은 바퀴 높이
    const ground = (well ? well.surface : landing.startDistance) + (well ? wheelHeight(well, state) : state.shipHeight || SHIP_HEIGHT);
    state.angularVelocity.set(0, 0, 0);
    let distance;
    if (landing.phase === "descend") {
      // 취소: 접지 전에 VTOL 키를 다시 길게, 또는 부스터·상승 → 그 자리에서 비행으로 돌아간다
      if (holdToggle(input, dt) || input.boost || input.up > 0.5) {
        state.landing = null;
        state.rumble = 0;
        state.velocity.copy(landUp).multiplyScalar(20);
        return;
      }
      const k = easeInOut(Math.min(1, landing.t / landing.duration));
      distance = landing.startDistance + (ground - landing.startDistance) * k;
      state.attitude.slerp(levelAttitude(landUp, landAttitude), 1 - Math.exp(-3 * dt));
      state.rumble = 0.25 * (1 - k) + 0.1;
      if (k >= 1) {
        landing.phase = "landed";
        bodyInverse.copy(landing.quaternion).invert();
        landing.localAttitude = bodyInverse.clone().multiply(state.attitude);
        state.impact = 1;
      }
    } else if (landing.phase === "landed") {
      distance = ground;
      state.attitude.copy(landing.quaternion).multiply(landing.localAttitude);
      state.rumble = 0;
      // 이륙: 아틀라스 5호는 SSTO라 어느 천체든 비행기처럼 달려 뜬다(전진·부스터 모두 앞으로 가속).
      // 수직 이륙은 VTOL 키를 길게 누를 때만. 중력이 너무 약한 천체는 달려서 뜰 수 없어 VTOL만 된다.
      const verticalTakeoff = holdToggle(input, dt);
      const canRoll = surfaceGravity(well) >= VTOL_ONLY_GRAVITY;
      state.vtolOnly = !canRoll;
      if (canRoll && !verticalTakeoff && (input.forward > 0 || input.boost)) {
        // 출발: 주기 상태를 풀고 비행 모델(바퀴가 닿은 채)로 넘긴다
        state.landing = null;
        state.grounded = true;
        state.velocity.set(0, 0, 0);
        parkTime = 0;
        return;
      }
      if (verticalTakeoff) {
        landing.phase = "ascend";
        landing.t = 0;
        state.impact = 0.6;
      }
    } else {
      const k = easeOut(Math.min(1, landing.t / TAKEOFF_SECONDS));
      distance = ground + TAKEOFF_HEIGHT * k;
      state.attitude.copy(landing.quaternion).multiply(landing.localAttitude);
      state.rumble = 0.55 * (1 - k) + 0.05;
      if (k >= 1) {
        state.landing = null;
        state.rumble = 0;
        state.velocity.copy(landUp).multiplyScalar(30);
        state.position.copy(landing.center).addScaledVector(landUp, distance);
        return;
      }
    }
    state.position.copy(landing.center).addScaledVector(landUp, distance);
    state.velocity.copy(state.position).sub(previous).divideScalar(Math.max(dt, 1e-6));
    if (landing.phase === "landed") state.velocity.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- 항공역학 비행 모델
  const physUp = new Vector3();
  const nose = new Vector3();
  const bodyUp = new Vector3();
  const bodyRight = new Vector3();
  const flow = new Vector3();
  const liftDir = new Vector3();
  const physVelocity = new Vector3();
  const before = new Vector3();
  let liftUp = 0; // 이번 걸음 양력의 위쪽 성분(m/s²): 바퀴를 누르는 힘에서 뺀다
  let thrustNow = 0;

  function densityAt(well, height) {
    const a = well.atmosphere;
    if (!a || height >= a.top) return 0;
    return a.density * Math.exp(-Math.max(0, height) / a.scale);
  }
  function gravityAt(well, distance) {
    return surfaceGravity(well) * (well.radius / distance) ** 2;
  }

  // 비행 모델의 세기(0~1): 단단한 천체에서만. 대기 안은 대기 꼭대기 절반 아래에서 1,
  // 진공 천체는 지면 1.5 km 아래에서 1 → 3 km에서 0. 그 위는 기존 아케이드 비행과 섞인다.
  function physicsWeight(well, altitude) {
    if (!well || state.warping || surfaceGravity(well) < VTOL_ONLY_GRAVITY) return 0;
    // 가스 행성: 단단한 지면은 없지만 대기 안에서는 비행기식으로 난다(대기 밀도 계수만큼)
    if (!well.solid) return well.atmosphere ? aeroFactor() : 0;
    const t = Math.min(1, Math.max(0, (VACUUM_PHYSICS_ALTITUDE - altitude) / (VACUUM_PHYSICS_ALTITUDE * 0.5)));
    return Math.max(aeroFactor(), t * t * (3 - 2 * t));
  }

  // 부스터 가속도(m/s²): 지표에서 우주까지 고도에 선형으로 커진다.
  //  - 지표: 엔진 차오름(6 → 18 m/s², SPOOL_SECONDS)
  //  - 비행 모델 천장(대기 꼭대기, 진공 천체는 3 km)까지 고도에 비례해 늘어, 천장에서 우주 부스터와 같아진다
  //  - 천장 위: 우주 부스터(속도 한계 고도/τ를 BOOST_SECONDS에 채우는 가속도) — 역시 고도에 비례
  function boostAccel(well, altitude) {
    const ground = THRUST_BOOST_MIN + (THRUST_BOOST_MAX - THRUST_BOOST_MIN) * (state.spool ?? 0);
    if (!well) return BOOST_SPEED / BOOST_SECONDS;
    const ceiling = well.atmosphere ? well.atmosphere.top : VACUUM_PHYSICS_ALTITUDE;
    const space = (h) => Math.max(WELL_MIN_SPEED, h / well.tau) / BOOST_SECONDS;
    const h = Math.max(0, altitude);
    if (h >= ceiling) return Math.max(ground, space(h));
    return ground + Math.max(0, space(ceiling) - THRUST_BOOST_MAX) * (h / ceiling);
  }

  // 지면에서 양력(받음각 10°+붙임각) + 추력의 위쪽 성분이 무게를 이기는가: 이륙 가능 표시
  // 받음각 10°로 속도를 기수 쪽으로 돌리는 힘(구심 가속도 ≈ 돌리는 빠르기 × 속력 × sin 10°)
  function liftAt(rho, speed, angle = LIFTOFF_ANGLE) {
    const rate = Math.min(TURN_MAX, 0.5 * rho * speed * speed * TURN_K);
    return Math.min(MAX_AERO_ACCEL, rate * speed * Math.sin(angle));
  }
  function canLiftOff(well, speed, rho, g) {
    return liftAt(rho, speed) + thrustNow * Math.sin(LIFTOFF_ANGLE) >= g;
  }

  // 이륙 속력 추정(배기음 기준): 받음각 12°의 양력이 무게와 같은 속력. 진공은 지구 기준 × √g
  function rotateSpeed(well, rho, g) {
    if (rho <= 0) return ROTATE_SPEED * liftScale(well);
    return Math.min(1500, Math.cbrt(2 * g / (rho * TURN_K * Math.sin(LIFTOFF_ANGLE))));
  }

  // 힘을 더해 다음 속도를 out에 만든다(state.velocity는 그대로 둔다)
  function aeroForces(input, dt, well, out) {
    physUp.copy(state.position).sub(well.center);
    const distance = physUp.length();
    physUp.divideScalar(distance);
    const g = gravityAt(well, distance);
    const rho = densityAt(well, distance - well.radius);
    nose.set(0, 0, -1).applyQuaternion(state.attitude);
    bodyUp.set(0, 1, 0).applyQuaternion(state.attitude);
    bodyRight.set(1, 0, 0).applyQuaternion(state.attitude);
    out.copy(state.velocity);
    const speed = out.length();
    // 추력: 기수 방향. 부스터는 엔진이 차오르며 커진다. 브레이크 중에는 끄고 역추력을 쓴다
    if (state.boosting) {
      state.spool = Math.min(1, state.spool + dt / SPOOL_SECONDS);
      // 고도는 천체 구 반지름이 아니라 지면에서 잰다. 반지름으로 재면 달 고지대(지면이 반지름보다 몇 km 위)에서
      // 바퀴가 땅에 닿은 채로도 '이미 높이 떠 있다'고 보아 우주 부스터 가속(수백 m/s²)이 걸렸다
      thrustNow = boostAccel(well, distance - well.surface);
    } else {
      state.spool = Math.max(0, state.spool - dt / 2);
      thrustNow = input.brake ? 0 : input.forward * THRUST_CRUISE;
    }
    out.addScaledVector(nose, thrustNow * dt);
    out.addScaledVector(bodyUp, (input.up ?? 0) * RCS_ACCEL * dt).addScaledVector(bodyRight, (input.right ?? 0) * RCS_ACCEL * dt);
    // 브레이크는 역추력. 지면에서 추력 없이 구르면 자동 브레이크가 약한 역추력을 건다
    const idleOnGround = state.grounded && !state.boosting && !(input.forward > 0) && !input.brake;
    const reverse = input.brake ? REVERSE_THRUST : idleOnGround ? AUTOBRAKE_THRUST : 0;
    if (reverse > 0 && speed > 0) out.addScaledVector(state.velocity, -Math.min(speed, reverse * dt) / speed);
    out.addScaledVector(physUp, -g * dt);
    liftUp = 0;
    state.angleOfAttack = 0;
    // 지면 높이(바퀴 기준): HUD 전파 고도·지면 효과·착지 보조에 쓴다
    const above = distance - groundRadiusAt(state.position, well.surface) - wheelHeight(well, state);
    state.radarAltitude = above;
    state.rotateSpeed = rotateSpeed(well, rho, g);
    if (rho > 0 && speed > 1) {
      const q = 0.5 * rho * speed * speed;
      flow.copy(state.velocity).divideScalar(speed);
      state.angleOfAttack = Math.atan2(-flow.dot(bodyUp), flow.dot(nose));
      // 양력 = 날개·동체·조종면이 속도 방향을 기수 쪽으로 돌리는 힘. 돌리는 빠르기는 동압에 비례하고(빠를수록,
      // 공기가 짙을수록 잘 돈다) TURN_MAX에서 멈춘다. 지면 효과는 날개가 지면 가까이에서 더 잘 받치게 한다.
      // 기수를 마음대로 돌리면 속도가 그쪽으로 따라온다(아케이드처럼 자유롭되, 느리거나 공기가 옅으면 덜 따라온다).
      const groundEffect = above < GROUND_EFFECT_HEIGHT ? GROUND_EFFECT * (1 - Math.max(0, above) / GROUND_EFFECT_HEIGHT) : 0;
      state.groundEffect = groundEffect;
      const rate = Math.min(TURN_MAX, q * TURN_K) * (1 + groundEffect);
      const angle = flow.angleTo(nose);
      if (angle > 1e-5) {
        // 뒤로 날 때(90° 넘게)는 날개가 거의 듣지 않는다. 한 걸음에 돌리는 각은 가속도 상한(약 4 G)도 넘지 않는다
        const authority = angle < Math.PI / 2 ? 1 : 0.2;
        const turn = Math.min(angle, rate * authority * dt, MAX_AERO_ACCEL * dt / speed);
        liftDir.crossVectors(flow, nose).normalize();
        before.copy(out);
        out.applyAxisAngle(liftDir, turn);
        liftUp = before.sub(out).multiplyScalar(-1 / dt).dot(physUp);
        // 유도 항력: 속도를 꺾는 만큼(양력을 만드는 만큼) 속력을 잃는다
        const induced = INDUCED_DRAG * speed * turn / dt * Math.min(1, angle) * (1 - groundEffect);
        out.multiplyScalar(Math.max(0, 1 - Math.min(speed, induced * dt) / Math.max(out.length(), 1e-6)));
      }
      // 형상 항력
      const drag = Math.min(MAX_DRAG, q * PARASITE_DRAG);
      out.addScaledVector(flow, -Math.min(out.length(), drag * dt));
    }
    // 착지 보조(플레어 보조): 바퀴가 지면 12 m 안으로 내려오면 침하율을 '2 m/s + 높이×0.4' 아래로 눌러 준다.
    // 날개(대기) 또는 추력기(진공)가 받친다고 본다. 착륙하는 자세(기수가 15° 넘게 숙지 않음)·속력(540 km/h 미만)일 때만.
    const sink = -out.dot(physUp);
    const noseDip = nose.dot(physUp);
    if (!state.grounded && above < FLARE_ASSIST_HEIGHT && above > -1 && sink > 0 && noseDip > -0.26 && speed < 150) {
      const allowed = 2 + Math.max(0, above) * 0.4;
      if (sink > allowed) out.addScaledVector(physUp, Math.min(sink - allowed, FLARE_ASSIST_ACCEL * dt));
    }
    return { g, rho, speed };
  }

  // 바퀴: 지면을 밀어낼 뿐(붙잡지 않는다), 가파른 턱에는 부딪히고, 마찰은 누르는 힘에 비례한다
  const groundUp = new Vector3();
  const groundNormal = new Vector3();
  const smoothNormal = new Vector3();
  const headF = new Vector3();
  const headR = new Vector3();
  const travelDir = new Vector3();
  const wallNormal = new Vector3();
  const groundBasis = new Matrix4();
  const groundAttitude = new Quaternion();
  const groundPitch = new Quaternion();
  const AXIS_X = new Vector3(1, 0, 0);
  function groundContact(input, dt, well, from, physics) {
    groundUp.copy(state.position).sub(well.center);
    const distance = groundUp.length();
    groundUp.divideScalar(distance);
    const wheel = wheelHeight(well, state);
    // 움직인 뒤 자리의 지면(걸음을 시작할 때 고른 중력권 값은 움직이기 전 자리의 지면이다)
    const ground = groundRadiusAt(state.position, well.surface) + wheel;
    const fromHeight = from.distanceTo(well.center);
    const prevGround = groundRadiusAt(from, well.surface) + wheel;
    // 턱·벽: 굴러가던 바퀴 앞 지면이 25°보다 가파르게 솟았으면 올라서지 못하고 부딪힌다
    if (state.grounded && fromHeight - prevGround < 0.5) {
      travelDir.copy(state.position).sub(from);
      travelDir.addScaledVector(groundUp, -travelDir.dot(groundUp));
      const run = travelDir.length();
      const rise = ground - prevGround;
      if (rise > run * Math.tan(MAX_CLIMB_ANGLE) + BUMP_ALLOWANCE && run > 1e-4) {
        travelDir.divideScalar(run);
        const theta = Math.atan2(rise, run);
        wallNormal.copy(groundUp).multiplyScalar(Math.cos(theta)).addScaledVector(travelDir, -Math.sin(theta));
        const into = state.velocity.dot(wallNormal);
        if (into < 0) {
          state.velocity.addScaledVector(wallNormal, -into + Math.min(MAX_BOUNCE, -CRASH_RESTITUTION * into));
          reportCrash(-into, "wall");
        }
        state.position.copy(from);
        return;
      }
    }
    // 뜸: 서스펜션이 늘어날 수 있는 만큼(35 cm) 안이면 바퀴가 아직 닿아 있다. 그보다 높거나, 위로 1 m/s 넘게
    // 움직이면(양력·추력·언덕 꼭대기) 떨어진다. 이 여유 덕분에 작은 굴곡마다 닿았다 떨어졌다를 반복하지 않는다.
    const band = state.grounded ? SUSPENSION_TRAVEL : 0.05;
    const release = state.grounded ? 1 : 0.01;
    if (distance > ground + band || (distance > ground && state.velocity.dot(groundUp) > release)) {
      state.grounded = false;
      return;
    }
    // 지면 법선: 앞뒤·좌우 지면 높이 차로 잰다(활주로는 평평)
    headF.set(0, 0, -1).applyQuaternion(state.attitude);
    headF.addScaledVector(groundUp, -headF.dot(groundUp));
    if (headF.lengthSq() < 1e-6) {
      headF.set(0, 1, 0).applyQuaternion(state.attitude); // 기수가 수직이면 기체 위쪽으로 방향을 잡는다
      headF.addScaledVector(groundUp, -headF.dot(groundUp));
    }
    headF.normalize();
    headR.crossVectors(headF, groundUp).normalize();
    groundNormal.copy(groundUp);
    if (!well.runway) {
      const at = (dir, offset) => groundRadiusAt(probePoint.copy(state.position).addScaledVector(dir, offset), well.surface);
      const pitchSlope = (at(headF, TILT_PROBE_LENGTH) - at(headF, -TILT_PROBE_LENGTH)) / (2 * TILT_PROBE_LENGTH);
      const rollSlope = (at(headR, TILT_PROBE_WIDTH) - at(headR, -TILT_PROBE_WIDTH)) / (2 * TILT_PROBE_WIDTH);
      groundNormal.addScaledVector(headF, -pitchSlope).addScaledVector(headR, -rollSlope).normalize();
    }
    const wasAirborne = !state.grounded;
    // 반력 방향: 굴러가는 중이면 실제로 지나온 지면의 기울기(앞뒤 측정점은 턱을 미리 '보아' 튈 수 있다),
    // 공중에서 닿을 때는 측정한 지면 법선
    wallNormal.copy(groundNormal);
    if (!wasAirborne) {
      travelDir.copy(state.position).sub(from);
      travelDir.addScaledVector(groundUp, -travelDir.dot(groundUp));
      const run = travelDir.length();
      if (run > 1e-4) {
        travelDir.divideScalar(run);
        const theta = Math.atan2(ground - prevGround, run);
        wallNormal.copy(groundUp).multiplyScalar(Math.cos(theta)).addScaledVector(travelDir, -Math.sin(theta));
      } else wallNormal.copy(groundUp);
    }
    const into = state.velocity.dot(wallNormal);
    if (into < 0) {
      const sink = -into;
      // 거친 접지는 수직 침하율로 본다(기수를 조금 숙인 채 닿는 초심자 착지는 충돌로 치지 않는다).
      // 25°보다 가파른 비탈에 닿을 때만 비탈로 들이받는 속력으로 본다(완만한 오르막은 그냥 타고 오른다)
      const verticalSink = -state.velocity.dot(groundUp);
      const steep = groundNormal.dot(groundUp) < Math.cos(MAX_CLIMB_ANGLE);
      if (wasAirborne && (verticalSink > TOUCHDOWN_MAX_SINK || (steep && sink > TOUCHDOWN_MAX_SINK))) {
        // 거친 접지: 튕기며 충돌
        // 튀어 오름은 반발 계수만큼, 그러나 MAX_BOUNCE를 넘지 않는다. 큰 충격은 앞으로 가는 속력도 깎는다
        state.velocity.addScaledVector(wallNormal, -into + Math.min(MAX_BOUNCE, -CRASH_RESTITUTION * into));
        state.velocity.multiplyScalar(Math.max(0.2, 1 - sink / 60));
        reportCrash(sink, "hard");
        hardUntil = clock + 2;
      } else {
        state.velocity.addScaledVector(wallNormal, -into);
        if (wasAirborne && verticalSink > TOUCHDOWN_CRASH_SINK) reportCrash(verticalSink * 0.8, "firm");
        else if (wasAirborne && sink > 0.3) state.impact = Math.max(state.impact ?? 0, Math.min(0.5, sink / 8));
      }
    }
    state.position.copy(well.center).addScaledVector(groundUp, ground);
    state.grounded = true;

    // 바퀴 마찰: 누르는 힘 N = 중력의 법선 성분 - 양력(뜰수록 가벼워져 덜 붙잡는다)
    const normalLoad = Math.max(0, physics.g * groundNormal.dot(groundUp) - liftUp);
    headF.addScaledVector(groundNormal, -headF.dot(groundNormal)).normalize();
    headR.crossVectors(headF, groundNormal).normalize();
    const lateral = state.velocity.dot(headR);
    state.velocity.addScaledVector(headR, -Math.sign(lateral) * Math.min(Math.abs(lateral), (TIRE_GRIP * normalLoad + 0.05) * dt));
    const along = state.velocity.dot(headF);
    const autobrake = !state.boosting && !(input.forward > 0) && !input.brake ? AUTOBRAKE_GRIP : 0;
    const resist = (ROLLING_RESIST + (input.brake ? BRAKE_GRIP : autobrake)) * normalLoad;
    state.velocity.addScaledVector(headF, -Math.sign(along) * Math.min(Math.abs(along), resist * dt));

    // 자세: 바퀴가 지면을 따른다. 서스펜션은 중력이 셀수록 빨리 눌려 따라간다. 기수는 0 ~ 15°(꼬리 닿음)
    if (wasAirborne || smoothNormal.lengthSq() < 0.5) smoothNormal.copy(groundNormal);
    const grip = Math.min(1, surfaceGravity(well) / 9.81);
    smoothNormal.lerp(groundNormal, 1 - Math.exp(-(2 + 10 * grip) * dt)).normalize();
    headF.set(0, 0, -1).applyQuaternion(state.attitude);
    let pitch = Math.asin(Math.max(-1, Math.min(1, headF.dot(smoothNormal))));
    headF.addScaledVector(smoothNormal, -headF.dot(smoothNormal));
    // 기수가 거의 수직이면 투영이 불안정해 방향이 튄다: 그때는 기체 위쪽의 반대(배 방향)를 진행 방향으로 쓴다
    if (headF.lengthSq() < 0.04) headR.set(0, 1, 0).applyQuaternion(state.attitude).multiplyScalar(-Math.sign(pitch) || -1).addScaledVector(smoothNormal, 0), headF.copy(headR).addScaledVector(smoothNormal, -headR.dot(smoothNormal));
    headF.normalize();
    headR.crossVectors(headF, smoothNormal).normalize();
    // 승강타가 들을 만큼 빠르지 않으면(양력이 무게에 못 미치면) 손을 놓은 기수는 내려앉는다
    const authority = physics.rho > 0 ? Math.min(1, liftAt(physics.rho, physics.speed) / Math.max(physics.g, 1e-3)) : 1;
    if (!((input.pitch ?? 0) > 0.05)) pitch -= 0.25 * (1 - 0.8 * authority) * dt;
    pitch = Math.max(0, Math.min(TAIL_STRIKE, pitch));
    groundAttitude.setFromRotationMatrix(groundBasis.makeBasis(headR, smoothNormal, headF.negate()));
    groundAttitude.multiply(groundPitch.setFromAxisAngle(AXIS_X, pitch));
    // 닿는 순간 자세 차이가 크면(기수를 많이 든 채 내려앉음 등) 한 프레임에 맞추지 않고 0.15초쯤에 걸쳐 맞춘다.
    // 예전에는 기수 각도를 0~15°로 잘라 그대로 덮어써 기체가 한순간에 90° 넘게 돌았다
    const settle = 2 * Math.acos(Math.min(1, Math.abs(state.attitude.dot(groundAttitude))));
    if (settle > 0.05) state.attitude.slerp(groundAttitude, 1 - Math.exp(-dt / 0.05)).normalize();
    else state.attitude.copy(groundAttitude);
    state.groundPitchAuthority = authority;

    // 흔들림: 맨땅은 크게, 활주로는 작게
    const speed = state.velocity.length();
    state.rumble = Math.max(state.rumble, Math.min(0.6, speed / 130 * (well.runway ? 1 : 1.6)));
    if (speed > 3 && canLiftOff(well, speed, physics.rho, physics.g)) readyHold = 0.6;
    state.takeoffReady = readyHold > 0;
    // 배기음: 이륙 속력 대비 속력과 추력
    state.rollRatio = speed / rotateSpeed(well, physics.rho, physics.g);
    state.rollPush = thrustNow / THRUST_BOOST_MAX;

    // 멈춰 서서 입력이 없으면 주기 상태로(언덕에서 굴러가지 않게 주차 브레이크)
    const idle = speed < 0.4 && !(input.forward > 0) && !input.boost && !((input.up ?? 0) > 0) && Math.abs(input.pitch ?? 0) < 0.05;
    parkTime = idle ? parkTime + dt : 0;
    if (parkTime > PARK_SECONDS) {
      parkTime = 0;
      park(well);
    }
  }

  // 착륙 HUD 읽기 값: 지면 가까이에서 내려가는 중이면 접근, 바퀴가 닿아 구르면 활주
  const hudUp = new Vector3();
  function updateApproachReadout(well, altitude, weight) {
    const speed = state.velocity.length();
    if (!well || weight <= 0 || (!state.onGround && (altitude > APPROACH_ALTITUDE || speed < 10)) || (state.onGround && speed < 1)) {
      state.approach = null;
      return;
    }
    hudUp.copy(state.position).sub(well.center).normalize();
    const vertical = state.velocity.dot(hudUp);
    if (!state.onGround && vertical > -1 && !state.approach) return;
    const horizontal = Math.sqrt(Math.max(0, speed * speed - vertical * vertical));
    const approach = state.approach ?? (state.approach = { phase: "approach", airspeed: 0, sink: 0, glide: 0, hardUntil: 0, time: 0 });
    approach.phase = state.onGround ? "rollout" : "approach";
    approach.time = clock;
    approach.hardUntil = hardUntil;
    approach.airspeed = Math.max(0, state.velocity.dot(nose.set(0, 0, -1).applyQuaternion(state.attitude)));
    approach.sink = Math.max(0, -vertical);
    approach.glide = horizontal > 1 ? Math.atan2(-vertical, horizontal) * 180 / Math.PI : vertical < 0 ? 90 : 0;
    if (!state.onGround && vertical > 2) state.approach = null; // 다시 오르면 끝
  }

  function stopWarp(direction, body = "") {
    state.warping = false;
    state.orbiting = false;
    orbit = null;
    detour = null;
    state.warpTargetName = "";
    state.velocity.copy(direction).multiplyScalar(CRUISE_SPEED);
    state.warpExit = body ? { body, seconds: 3 } : null;
    warpLeg = null;
  }

  // 대기 안 비행 감각의 세기(0~1): 대기 꼭대기 0 → 꼭대기 절반 아래 1. 워프·접근 착륙 중에는 0
  function aeroFactor() {
    if (state.warping) return 0;
    const well = gravityWell(state.position);
    if (!well?.atmosphere) return 0;
    const height = state.position.distanceTo(well.center) - well.radius;
    const t = Math.min(1, Math.max(0, (well.atmosphere.top - height) / (well.atmosphere.top * 0.5)));
    return t * t * (3 - 2 * t);
  }

  return function step(input, dt) {
    state.impact = (state.impact ?? 0) * Math.exp(-4 * dt);
    // 활주 중이 아니면 배기음 값을 비운다(활주 함수가 매 걸음 다시 채운다)
    state.rollRatio = 0;
    state.rollPush = 0;
    // 이륙 가능 표시는 바퀴가 굴곡에 잠깐 떠도 0.6초 동안 유지한다(깜빡이지 않게)
    readyHold = Math.max(0, readyHold - dt);
    groundHold = state.grounded ? GROUND_HOLD : Math.max(0, groundHold - dt);
    state.onGround = groundHold > 0;
    state.takeoffReady = readyHold > 0 && !state.landing;
    clock += dt;
    if (state.landing) {
      state.grounded = false;
      state.approach = null;
      readyHold = 0;
      state.takeoffReady = false;
      state.canLand = false;
      state.boosting = state.boostReady = state.warping = false;
      state.heat *= Math.exp(-2 * dt);
      landingStep(input, dt);
      return;
    }
    state.rumble = 0;
    if (state.warping) {
      if (warpLeg) {
        forward.set(0, 0, -1).applyQuaternion(state.attitude);
        warpAttitude.setFromUnitVectors(forward, detour ? tangent : warpLeg.direction).multiply(state.attitude);
        state.attitude.slerp(warpAttitude, 1 - Math.exp(-5 * dt));
      }
      state.angularVelocity.set(0, 0, 0);
    } else {
      // 공중: 기울인 만큼 그쪽으로 도는 것은 이제 양력이 기울어 생긴다(따로 돌려 주지 않는다)
      // 수평 맞춤: 비행 모델 안에서는 기울임(뱅크)이 몇 초 유지되도록 아주 천천히 맞춘다(기울여야 선회한다)
      const aero = state.flightModel ?? 0;
      sinceRoll = input.roll ? 0 : sinceRoll + dt;
      const levelAuthority = 1 - Math.exp(-sinceRoll / LEVEL_EASE);
      let rollRate = input.roll
        ? input.roll * ROLL_RATE
        : levelRoll() * (1 - 0.6 * aero) * levelAuthority;
      // 요 입력은 기수만 돌린다(예전의 '조정 선회' 자동 기울임은 롤이 스틱으로 옮겨 오며 뺐다: 요와 롤이 같이 돌았다)
      // 기수는 아케이드처럼 자유롭게 돌린다(비행 모델 안에서도). 속도가 양력으로 기수를 따라온다
      let pitchRate = input.pitch * PITCH_RATE;
      let yawRate = input.yaw * (YAW_RATE_ARCADE + (YAW_RATE_AERO - YAW_RATE_ARCADE) * aero);
      if (state.grounded) {
        // 지면: 기수 들기는 승강타가 들을 만큼(양력) 빨라야 하고, 요는 앞바퀴 조향, 롤은 지면이 정한다
        const speed = state.velocity.length();
        pitchRate = input.pitch > 0 ? input.pitch * GROUND_PITCH_RATE * (state.groundPitchAuthority ?? 0) : input.pitch * GROUND_PITCH_RATE;
        yawRate = input.yaw * STEER_RATE / (1 + speed / STEER_SPEED);
        rollRate = 0;
      }
      desiredRotation.set(pitchRate, yawRate, rollRate);
      state.angularVelocity.lerp(desiredRotation, 1 - Math.exp(-12 * dt));
      rotation.set(state.angularVelocity.x * dt, state.angularVelocity.y * dt, state.angularVelocity.z * dt);
      state.attitude.multiply(deltaRotation.setFromEuler(rotation)).normalize();
      // 락온 중에는 조향을 놓으면 기수가 대상 쪽으로 부드럽게 돌아온다
      if (input.lockTarget && Math.abs(input.pitch) < 0.05 && Math.abs(input.yaw) < 0.05) {
        aimDirection.copy(input.lockTarget.position).multiplyScalar(1000).sub(state.position).normalize();
        forward.set(0, 0, -1).applyQuaternion(state.attitude);
        aimTurn.setFromUnitVectors(forward, aimDirection);
        partialTurn.identity().slerp(aimTurn, 1 - Math.exp(-2.4 * dt));
        state.attitude.premultiply(partialTurn).normalize();
      }
    }

    if (state.warpExit) {
      state.warpExit.seconds -= dt;
      if (state.warpExit.seconds <= 0) state.warpExit = null;
    }

    if (state.warping && input.brake) {
      stopWarp(forward.set(0, 0, -1).applyQuaternion(state.attitude));
    }

    state.boosting = Boolean(!state.warping && input.boost && !input.brake && input.forward >= 0);
    // 중력장 안: 고도가 낮을수록 느려지는 최고 속도 (중력장 끝 → 표면 30초, 최저 100 km/h)
    const well = gravityWell(state.position);
    let boostLimit = BOOST_SPEED;
    let cruiseLimit = CRUISE_SPEED;
    let altitude = Infinity;
    if (well) {
      const distance = state.position.distanceTo(well.center);
      altitude = distance - well.surface;
      // 속도 한계는 기체 바로 아래 지면이 아니라 몇 초에 걸쳐 고른 지면 높이로 잰다.
      // 바로 아래 지면을 쓰면 언덕·골짜기를 지날 때마다 한계가 오르내려 속도가 왔다갔다한다.
      const groundNow = well.surface - well.radius;
      if (smoothGround.well !== well.name || !Number.isFinite(smoothGround.value)) Object.assign(smoothGround, { well: well.name, value: groundNow });
      else smoothGround.value += (groundNow - smoothGround.value) * (1 - Math.exp(-dt / 4));
      const steadyAltitude = Math.max(0, distance - well.radius - smoothGround.value);
      boostLimit = Math.max(WELL_MIN_SPEED, steadyAltitude / well.tau);
      cruiseLimit = Math.max(WELL_MIN_SPEED, boostLimit * 0.5);
    }
    const aero = aeroFactor();
    state.aero = aero;
    // 비행 모델(힘) ↔ 아케이드 비행의 섞는 비율. 지면 가까이·대기 안은 비행 모델만 쓴다
    const weight = physicsWeight(well, altitude);
    state.flightModel = weight;
    let physics = null;
    if (weight > 0) physics = aeroForces(input, dt, well, physVelocity);
    else state.grounded = false;
    if (!state.warping && weight < 1) {
      const thrust = state.boosting ? 1 : input.forward;
      desiredVelocity.set(input.right, input.up, -thrust).clampLength(0, 1);
      const moving = desiredVelocity.lengthSq() > 0 && !input.brake;
      if (moving) desiredVelocity.multiplyScalar(state.boosting ? boostLimit : cruiseLimit).applyQuaternion(state.attitude);
      else desiredVelocity.set(0, 0, 0);

      if (state.boosting) {
        // 부스터: 0%에서 시작해 BOOST_SECONDS 동안 점점 빨라지며(ease-in) 최고 속도에 이른다.
        // 가속도는 boostAccel(고도에 선형). 대기 안 비행 모델과 같은 값이라 섞이는 구간에서도 튀지 않는다
        state.boostTime = Math.min(BOOST_SECONDS, state.boostTime + dt);
        forward.set(0, 0, -1).applyQuaternion(state.attitude);
        const along = Math.max(0, state.velocity.dot(forward));
        const boostSpeed = Math.min(Math.max(boostLimit, along), along + boostAccel(well, altitude) * dt);
        state.velocity.lerp(forward.multiplyScalar(boostSpeed), 1 - Math.exp(-10 * dt));
      } else {
        state.boostTime = 0;
        // 접근 중 추력을 놓으면 비행기처럼 천천히 감속하며 활공한다(제자리에 서지 않는다)
        const response = input.brake ? 8 : moving ? 1.8 : 2.7;
        state.velocity.lerp(desiredVelocity, 1 - Math.exp(-response * dt));
        if (!moving && aero === 0 && state.velocity.lengthSq() < 0.01) state.velocity.set(0, 0, 0);
      }
      // 내려가며 한계 속도가 낮아지면 부드럽게 따라 느려진다
      const current = state.velocity.length();
      if (current > boostLimit) state.velocity.multiplyScalar((boostLimit + (current - boostLimit) * Math.exp(-4 * dt)) / current);
    }
    if (physics) {
      // 비행 모델만 쓰는 구간에서는 아케이드 부스터 시간을 쌓지 않는다. 대기를 벗어나면 0에서 다시 차오른다
      // (쌓아 두면 아케이드로 넘어가는 순간 최고 속도로 튄다)
      if (weight >= 1) state.boostTime = 0;
      state.velocity.lerp(physVelocity, weight);
      // 진입 속력 한계: 아케이드 속력(수만 km/h)을 그대로 들고 대기·지면 가까이로 들어오지 않게,
      // 지면 근처 400 m/s(1440 km/h)에서 높이에 비례해 늘어 대기 꼭대기(진공 천체는 3 km)에서 궤도 속력(√(gR))의 3배가 된다.
      // 넘는 속력은 충격파·공력 가열로 빠르게 깎인다(열은 아래 대기 계산이 그대로 낸다).
      const orbital = Math.sqrt(surfaceGravity(well) * well.radius);
      const ceiling = well.atmosphere ? well.atmosphere.top : VACUUM_PHYSICS_ALTITUDE;
      const cap = LOW_SPEED_CAP + orbital * 3 * Math.min(1, Math.max(0, altitude / ceiling));
      const current = state.velocity.length();
      if (current > cap) state.velocity.multiplyScalar((cap + (current - cap) * Math.exp(-3 * dt)) / current);
    }
    else if (!state.warping) thrustNow = 0;

    // 대기: 감속(에어로브레이크)과 마찰 열
    let heat = 0;
    state.atmosphereDensity = 0;
    if (well?.atmosphere && !state.warping) {
      const height = state.position.distanceTo(well.center) - well.radius;
      if (height < well.atmosphere.top) {
        const density = well.atmosphere.density * Math.exp(-Math.max(0, height) / well.atmosphere.scale);
        state.atmosphereDensity = density / well.atmosphere.density;
        const speedNow = state.velocity.length();
        // 비행 모델이 켜진 만큼은 그쪽 항력(형상·유도)이 이미 들어 있다
        const drag = Math.min(MAX_DRAG, 0.5 * density * speedNow * speedNow * DRAG_AREA_PER_MASS) * (1 - weight);
        if (speedNow > 0) state.velocity.multiplyScalar(Math.max(0, speedNow - drag * dt) / speedNow);
        // 열 유속 ∝ ρv³. 대기 꼭대기 부근에서 서서히 시작해 짙은 대기·고속에서 1에 이른다 (로그 눈금)
        const flux = density * speedNow ** 3;
        heat = flux > 0 ? Math.min(1, Math.max(0, (Math.log10(flux) - 7.5) / 2)) : 0;
      }
    }
    state.heat += (heat - state.heat) * (1 - Math.exp(-(heat > state.heat ? 6 : 2) * dt));


    // 착륙 가능: 단단한 표면의 중력장 안, 지면 3 km 이내, 워프 중이 아닐 때. 착륙 키를 길게 누르면 자동 착륙
    const inRange = Boolean(well?.solid && !state.warping && altitude < LANDING_RANGE);
    state.landingSite = inRange ? findLandingSite(well) : null;
    state.canLand = inRange && !state.landingSite.reason;
    if (state.canLand) {
      if (holdToggle(input, dt)) {
        beginLanding(gravityWell(state.position), state.landingSite);
        return;
      }
    } else {
      landHoldTime = 0;
      state.landHold = 0;
    }

    const speed = state.velocity.length();
    // 부스터 게이지: 비행 모델 구간은 엔진 차오름(spool), 우주는 아케이드 부스터 진행
    state.boostProgress = state.boosting ? Math.max(state.boostTime / BOOST_SECONDS, (state.flightModel ?? 0) > 0 ? (state.spool ?? 0) : 0) : 0;
    state.boostReady = state.boosting && state.boostTime >= BOOST_SECONDS;
    // 대기권 안에서는 워프를 충전하지 않는다(대기 꼭대기 위로 올라가야 한다). HUD는 warpBlocked로 안내한다
    const inAtmosphere = Boolean(well?.atmosphere && !state.warping &&
      state.position.distanceTo(well.center) - well.radius < well.atmosphere.top);
    state.warpBlocked = inAtmosphere && Boolean(input.warp);
    // 워프는 속도와 상관없이(정지 상태에서도) 충전한다. 궤도 비행 중에도 대상을 정하고 누르면 그 천체로 워프한다
    const canCharge = !inAtmosphere && (!state.warping || (state.orbiting && Boolean(input.warpTarget)));
    if (input.warp && !warpWasHeld && canCharge) {
      chargeStartedAt = input.time;
      target = input.warpTarget || null;
      state.warpTargetName = target?.name || "";
    }
    if (!input.warp || !canCharge) {
      chargeStartedAt = null;
      if (!state.warping) state.warpTargetName = "";
    }
    warpWasHeld = Boolean(input.warp);
    state.warpCharge = chargeStartedAt === null ? 0 : input.time - chargeStartedAt;

    if (state.warpCharge + 1e-8 >= WARP_HOLD_SECONDS) {
      state.warping = true;
      state.orbiting = false;
      state.warpExit = null;
      warpLeg = target ? planTargetWarp(state.position, target) : null;
      orbit = null;
      if (!target && well) {
        // 중력장 안에서만: 지금 고도 그대로 45초에 한 바퀴 도는 원궤도. 궤도면은 기수 방향을 따른다.
        radial.copy(state.position).sub(well.center);
        const distance = Math.max(radial.length(), well.surface + 5000);
        radial.normalize();
        tangent.set(0, 0, -1).applyQuaternion(state.attitude).addScaledVector(radial, -tangent.dot(radial));
        if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0).applyQuaternion(state.attitude);
        tangent.normalize();
        orbit = {
          center: well.center.clone(), distance, bodyRadius: well.radius, omega: (2 * Math.PI) / ORBIT_PERIOD_SECONDS,
          axis: new Vector3().crossVectors(radial, tangent).normalize(),
        };
        state.position.copy(orbit.center).addScaledVector(radial, distance);
        state.orbiting = true;
        state.warpTargetName = `${well.name} 궤도`;
      } else if (!warpLeg) straightDirection.set(0, 0, -1).applyQuaternion(state.attitude);
      state.boosting = state.boostReady = false;
      chargeStartedAt = null;
      state.boostProgress = state.warpCharge = state.boostTime = 0;
    }

    if (state.warping && orbit) {
      // 궤도 워프: 중심 둘레로 위치를 돌리고, 기수는 진행 방향, 위쪽은 행성 반대편을 향한다
      radial.copy(state.position).sub(orbit.center).applyAxisAngle(orbit.axis, orbit.omega * dt);
      state.position.copy(orbit.center).add(radial);
      radial.normalize();
      tangent.crossVectors(orbit.axis, radial).normalize();
      state.velocity.copy(tangent).multiplyScalar(orbit.omega * orbit.distance);
      // 기수를 수평선 아래로 숙여 행성이 화면에 보이게 한다 (수평선 내림각 + 18°)
      const dip = Math.acos(Math.min(1, orbit.bodyRadius / orbit.distance));
      const tilt = Math.min(1.2, dip + 0.31);
      orbitForward.copy(tangent).multiplyScalar(Math.cos(tilt)).addScaledVector(radial, -Math.sin(tilt));
      orbitUp.copy(radial).multiplyScalar(Math.cos(tilt)).addScaledVector(tangent, Math.sin(tilt));
      basisZ.copy(orbitForward).negate();
      basisX.crossVectors(orbitUp, basisZ).normalize();
      orbitAttitude.setFromRotationMatrix(basis.makeBasis(basisX, orbitUp, basisZ));
      state.attitude.slerp(orbitAttitude, 1 - Math.exp(-3 * dt));
      if (input.brake) stopWarp(tangent);
    } else if (state.warping && detour) {
      // 우회 궤도: 막은 천체의 정지 반경을 따라 빠르게 돌다가, 목표까지 직선이 트이면 그 자리에서 이어서 워프한다
      radial.copy(state.position).sub(detour.center).applyAxisAngle(detour.axis, detour.omega * dt);
      radial.setLength(detour.radius);
      state.position.copy(detour.center).add(radial);
      tangent.crossVectors(detour.axis, radial).normalize();
      state.velocity.copy(tangent).multiplyScalar(detour.omega * detour.radius);
      detour.elapsed += dt;
      if (pathClear(state.position, target, detour) || detour.elapsed > DETOUR_HALF_TURN_SECONDS * 2.2) {
        detour = null;
        warpLeg = planTargetWarp(state.position, target);
      }
    } else if (state.warping) {
      if (warpLeg) forward.copy(warpLeg.direction);
      else forward.copy(straightDirection);
      const speed = warpLeg ? warpLegSpeed(warpLeg) : STRAIGHT_WARP_SPEED;
      const distance = warpLeg ? Math.min(warpLeg.distance, speed * dt) : speed * dt;
      if (warpLeg) warpLeg.traveled += distance;
      let hit = warpClearance(state.position, forward, distance, warpLeg?.name ?? null);
      // 목적지가 막은 천체의 회피 반경 안에 있으면(고리 안쪽 위성 등) 돌아 봐야 길이 트이지 않는다: 무시하고 곧장 간다
      if (hit && warpLeg && target && hit.body !== warpLeg.name && hit.center &&
        toTarget.copy(target.position).multiplyScalar(1000).distanceTo(hit.center) < hit.radius) hit = null;
      state.position.addScaledVector(forward, hit?.distance ?? distance);
      if (warpLeg) warpLeg.distance -= distance;
      if (hit && warpLeg && target && hit.body !== warpLeg.name && hit.center) {
        // 목적지가 아닌 천체가 경로를 막으면 멈추지 않고 그 천체를 돌아 넘어간다
        radial.copy(state.position).sub(hit.center);
        const axis = new Vector3().crossVectors(radial, forward);
        if (axis.lengthSq() < 1e-6) axis.crossVectors(radial, new Vector3(0, 1, 0));
        axis.normalize();
        detour = { center: hit.center.clone(), radius: Math.max(hit.radius, radial.length()), axis, omega: Math.PI / DETOUR_HALF_TURN_SECONDS, elapsed: 0 };
        tangent.crossVectors(axis, radial).normalize();
      } else if (hit || (warpLeg && warpLeg.distance <= 0.001)) {
        stopWarp(forward, hit?.body || warpLeg.name);
      } else {
        state.velocity.copy(forward).multiplyScalar(speed);
      }
    } else {
      previous.copy(state.position);
      state.position.addScaledVector(state.velocity, dt);
      if (well && physics) {
        groundContact(input, dt, well, previous, physics);
      } else if (well) {
        // 비행 모델 밖: 지형의 충돌 방지 높이만 지킨다
        radial.copy(state.position).sub(well.center);
        const floor = well.surface + FLOOR_HEIGHT;
        const height = radial.length();
        if (height < floor) {
          radial.multiplyScalar(1 / height);
          state.position.copy(well.center).addScaledVector(radial, floor);
          const inward = state.velocity.dot(radial);
          if (inward < 0) state.velocity.addScaledVector(radial, -inward);
        }
      }
      if (!state.landing) updateApproachReadout(well, altitude, weight);
    }
  };
}
