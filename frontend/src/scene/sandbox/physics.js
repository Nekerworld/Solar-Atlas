import { G, LIMIT, SOFTENING, STEP, kinds, pairSoftening2 } from "../../data/sandbox/presets";
import { blastThermal, impactThermal, updateThermal, withClimate } from "./thermal";
import { updateStars } from "./stellar";
import { treeAcceleration } from "./treeGravity";

function contact(a, b, oldA, oldB) {
  let distance = -((a.radius + b.radius) ** 2);
  let motion = 0;
  let projection = 0;
  for (let axis = 0; axis < 3; axis++) {
    const start = oldA[axis] - oldB[axis];
    const delta = a.position[axis] - b.position[axis] - start;
    distance += start * start;
    motion += delta * delta;
    projection += start * delta;
  }
  if (distance <= 0) return 0;
  const discriminant = projection ** 2 - distance * motion;
  if (motion === 0 || projection >= 0 || discriminant < 0) return Infinity;
  const time = distance / (Math.sqrt(discriminant) - projection);
  return time <= 1 ? time : Infinity;
}

export function diagnostics(bodies) {
  let mass = 0;
  let energy = 0;
  const momentum = [0, 0, 0];
  const angularMomentum = [0, 0, 0];
  const centerOfMass = [0, 0, 0];
  let nearest = Infinity;
  for (const [i, a] of bodies.entries()) {
    mass += a.mass;
    energy += 0.5 * a.mass * a.velocity.reduce((sum, v) => sum + v * v, 0);
    for (let axis = 0; axis < 3; axis++) {
      momentum[axis] += a.mass * a.velocity[axis];
      centerOfMass[axis] += a.mass * a.position[axis];
      const j = (axis + 1) % 3;
      const k = (axis + 2) % 3;
      angularMomentum[axis] += a.mass * (a.position[j] * a.velocity[k] - a.position[k] * a.velocity[j]);
    }
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      const soft = pairSoftening2(a, b);
      const squared = a.position.reduce((sum, v, axis) => sum + (v - b.position[axis]) ** 2, soft);
      energy -= G * a.mass * b.mass / Math.sqrt(squared);
      nearest = Math.min(nearest, Math.sqrt(Math.max(0, squared - soft)));
    }
  }
  return { mass, energy, momentum, angularMomentum, centerOfMass: centerOfMass.map(value => mass ? value / mass : 0),
    nearest: Number.isFinite(nearest) ? nearest : null };
}

export function tidalDiagnostics(primary, satellite) {
  const distance = Math.hypot(...primary.position.map((value, axis) => value - satellite.position[axis]));
  const roche = 2.44 * satellite.radius * Math.cbrt(primary.mass / satellite.mass);
  const acceleration = 2 * G * primary.mass * satellite.radius / Math.max(distance, SOFTENING) ** 3;
  return { roche, distance, acceleration };
}

const restitution = 0.65;
const SOFT_PARTICLE = pairSoftening2({ particle: true }, {});
const SOFT_SOLID = pairSoftening2({}, {});
// ── 빠른 배속용 큰 걸음 ──
// 기본 스텝(약 2시간)만으로는 초당 몇 년이 한계다. 모든 천체가 서로 넉넉히 떨어져 있을 때만 4차 심플렉틱 적분(PEFRL)으로
// 최대 32스텝(약 2.9일)을 한 번에 건넌다. 같은 계산량에서 2차 적분보다 오차가 훨씬 작고, 에너지가 한쪽으로 쌓이지 않는다
export const MAX_LEAP = 32;
const LEAP_BODIES = 64;
const PER_ORBIT = 21; // 한 바퀴를 적어도 이만큼 나눈다
const XI = 0.1786178958448091;
const LAMBDA = -0.2123418310626054;
const CHI = -0.06626458266981849;
const DRIFTS = [XI, CHI, 1 - 2 * (CHI + XI), CHI, XI];
const KICKS = [(1 - 2 * LAMBDA) / 2, LAMBDA, LAMBDA, (1 - 2 * LAMBDA) / 2];
// 가까운 위성처럼 공전 주기가 짧은 쌍이 있으면 한 스텝을 잘게 나눈다(한 바퀴에 최소 ~120 스텝).
// 예전엔 64개로 막혀 있어서, 작은 천체를 바짝 도는 위성(주기 수십 분)은 한 바퀴를 20토막 정도로만 계산했다.
// 게다가 매 스텝 잘게 나누는 수가 들쭉날쭉 바뀌어 leapfrog의 대칭성이 깨지고 에너지가 조금씩 쌓여 궤도가 바깥으로 풀렸다.
// → 천체 수에 맞춘 계산 예산 안에서 상한을 올리고(최대 4096), 2의 거듭제곱 단계로만 바꾸며 쉽게 내려가지 않게 한다.
function substepLimit(count) {
  return Math.max(64, Math.min(4096, Math.floor(400000 / Math.max(1, count * count))));
}
function orbitalSubsteps(bodies) {
  const solid = bodies.filter(body => !body.particle);
  if (solid.length > 160) return 1;
  let shortest = Infinity;
  for (let i = 0; i < solid.length; i++) {
    const a = solid[i];
    for (let j = i + 1; j < solid.length; j++) {
      const b = solid[j];
      const r2 = (a.position[0] - b.position[0]) ** 2 + (a.position[1] - b.position[1]) ** 2 + (a.position[2] - b.position[2]) ** 2;
      const r = Math.max(Math.sqrt(r2), a.radius + b.radius);
      shortest = Math.min(shortest, 2 * Math.PI * Math.sqrt(r ** 3 / (G * (a.mass + b.mass))));
    }
  }
  return Math.min(substepLimit(solid.length), Math.max(1, Math.ceil(120 * STEP / shortest)));
}
const retainedImpactHeat = 0.3;
const EARTH_MASS = 3.003e-6;
// 얼음·암석 핵의 밀도(약 3 g/cm³)를 M☉/AU³로
const CORE_DENSITY = 3000 * (1.495978707e11 ** 3) / 1.98892e30;
// 가스 행성: 지구 5배 이상 무겁고 평균 밀도가 2 g/cm³보다 낮은 행성
export function isGasGiant(body) {
  if (body.kind !== "planet" || body.mass < 5 * EARTH_MASS) return false;
  const density = body.mass * 1.98892e30 / (4 / 3 * Math.PI * (body.radius * 1.495978707e11) ** 3);
  return density < 2000;
}
// 로슈 한계 안에 들어온 천체가 늘어나다 부서지기까지 걸리는 시간(약 이틀)
const TIDAL_BREAK = 24 * STEP;

// 카드 선반의 가장 작은 소행성(베누 약 4e−20 M☉)부터 중간질량 블랙홀(1000 M☉), 적색 초거성(약 3.6 AU)까지 놓을 수 있어야 한다
export const BODY_LIMITS = { mass: [1e-20, 1e4], radius: [1e-10, 10], speed: 63241 };
export function validateBody(body, bodies) {
  if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 40 || !Object.hasOwn(kinds, body.kind)) return "이름과 천체 유형을 확인하세요.";
  if (!Number.isFinite(body.mass) || body.mass < BODY_LIMITS.mass[0] || body.mass > BODY_LIMITS.mass[1]) return "질량은 1e−20~10,000 M☉여야 합니다.";
  if (!Number.isFinite(body.radius) || body.radius < BODY_LIMITS.radius[0] || body.radius > BODY_LIMITS.radius[1]) return "반경은 1e−10~10 AU여야 합니다.";
  if (body.position?.length !== 3 || body.position.some(v => !Number.isFinite(v) || Math.abs(v) > 50)) return "위치는 각 축 ±50 AU 이내여야 합니다.";
  if (body.velocity?.length !== 3 || !body.velocity.every(Number.isFinite) || Math.hypot(...body.velocity) > BODY_LIMITS.speed) return "속도는 광속(63,241 AU/yr) 이하여야 합니다.";
  if (bodies.some(other => other.id !== body.id && Math.hypot(
    ...body.position.map((v, axis) => v - other.position[axis]),
  ) <= body.radius + other.radius)) return "다른 천체와 겹치지 않는 위치를 선택하세요.";
  return "";
}

export function createPhysics(initial, state = {}) {
  const given = structuredClone(initial);
  let bodies = given.map(withClimate);
  let nextId = state.nextBodyId ?? Math.max(0, ...bodies.map(body => body.id)) + 1;
  let randomSeed = state.randomSeed ?? 626;
  let stepIndex = state.step ?? Math.round((state.elapsedYears ?? 0) / STEP);
  let substepLevel = 1;
  if (stepIndex === 0 || bodies.some((body, i) => body !== given[i])) updateThermal(bodies, 0);
  function random() {
    randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0;
    return randomSeed / 4294967296;
  }
  const acceleration = new Float64Array(LIMIT * 3);
  const flat = new Float64Array(LIMIT * 4);
  const savedPosition = Array.from({ length: LIMIT }, () => new Float64Array(3));
  const savedVelocity = Array.from({ length: LIMIT }, () => new Float64Array(3));
  let dirty = true;

  // 가스 행성의 로슈 엽 넘침: 바깥 수소·헬륨 외피가 조금씩 주천체로 넘어가고(질량·운동량 이동),
  // 외피가 거의 다 벗겨지면 밀도 높은 얼음·암석 핵만 남는다. 핵은 이후 일반 천체처럼 더 안쪽에서 부서진다
  function transferGas(satellite, primary, distanceRatio, events) {
    if (!(satellite.envelopeMass > 0)) {
      // 얼음 거인(천왕성·해왕성급)은 질량 대부분이 핵, 목성·토성급은 외피가 대부분
      const coreFraction = satellite.mass < 40 * EARTH_MASS ? 0.75 : 0.12;
      satellite.coreMass = satellite.mass * coreFraction;
      satellite.envelopeMass = satellite.mass - satellite.coreMass;
      satellite.envelopeStart = satellite.envelopeMass;
      satellite.radiusStart = satellite.radius;
      events.push({ type: "가스 유출", oldIds: [], body: satellite, position: satellite.position.slice(), gas: true });
    }
    const depth = Math.min(1, Math.max(0, 1 - distanceRatio));
    const lost = Math.min(satellite.envelopeMass, satellite.envelopeMass * 0.01 * (0.3 + 1.5 * depth) + satellite.envelopeStart * 1e-4);
    const total = primary.mass + lost;
    primary.velocity = primary.velocity.map((value, axis) => (value * primary.mass + satellite.velocity[axis] * lost) / total);
    primary.mass = total;
    satellite.envelopeMass -= lost;
    satellite.mass -= lost;
    const coreRadius = Math.cbrt(3 * satellite.coreMass / (4 * Math.PI * CORE_DENSITY));
    const left = satellite.envelopeMass / satellite.envelopeStart;
    satellite.radius = Math.max(coreRadius, coreRadius + (satellite.radiusStart - coreRadius) * left ** 0.35);
    satellite.gasTransfer = Math.min(1, 0.35 + depth * 1.3) * Math.min(1, left * 8 + 0.15);
    satellite.tidalStress = 0.35 + 0.3 * depth;
    dirty = true;
    if (left < 0.02) {
      // 외피 소실: 남은 가스를 마저 넘기고 핵만 남긴다
      primary.mass += satellite.envelopeMass;
      satellite.mass = satellite.coreMass;
      satellite.radius = coreRadius;
      satellite.envelopeMass = 0;
      satellite.gasStripped = true;
      satellite.gasTransfer = 0;
      satellite.tidalStress = 0;
      satellite.tidalExposure = 0;
      satellite.color = "#7f8fa6";
      satellite.scar = Math.max(satellite.scar ?? 0, 0.85); // 드러난 얼음·암석 핵
      satellite.name = `${satellite.name.slice(0, 34)} 핵`;
      events.push({ type: "외피 소실", oldIds: [], body: satellite, position: satellite.position.slice(), gas: true });
    }
  }

  function disruptTides(events) {
    for (const satellite of bodies.slice()) {
      if (!["planet", "moon", "comet"].includes(satellite.kind) || !bodies.includes(satellite)) continue;
      let primary;
      let distanceRatio = Infinity;
      for (const other of bodies) {
        if (other.mass < 5 * satellite.mass) continue;
        const { roche, distance } = tidalDiagnostics(other, satellite);
        if (distance < roche && distance > other.radius + satellite.radius && distance / roche < distanceRatio) {
          primary = other;
          distanceRatio = distance / roche;
        }
      }
      // 로슈 한계 안: 먼저 주천체 쪽으로 늘어나며 금이 가고(tidalStress 0→1), 다 늘어나면 부서져 고리가 된다
      satellite.tidalExposure = primary ? (satellite.tidalExposure ?? 0) + STEP : 0;
      if (!primary) {
        if (satellite.gasTransfer) {
          satellite.gasTransfer = 0;
          dirty = true;
        }
        if (satellite.tidalStress) {
          satellite.tidalStress = Math.max(0, satellite.tidalStress - STEP / TIDAL_BREAK);
          if (!satellite.tidalStress) delete satellite.tidalPrimary;
        }
        continue;
      }
      satellite.tidalPrimary = primary.id;
      // 가스 행성은 한꺼번에 부서지지 않고, 넘친 외피 가스가 L1을 지나 주천체로 흘러간다
      if (!satellite.gasStripped && (satellite.envelopeMass > 0 || isGasGiant(satellite))) {
        transferGas(satellite, primary, distanceRatio, events);
        continue;
      }
      satellite.tidalStress = Math.min(1, satellite.tidalExposure / TIDAL_BREAK);
      if (satellite.tidalStress < 1) continue;
      const delta = satellite.position.map((value, axis) => value - primary.position[axis]);
      const distance = Math.hypot(...delta);
      const relative = satellite.velocity.map((value, axis) => value - primary.velocity[axis]);
      const h = [delta[1] * relative[2] - delta[2] * relative[1], delta[2] * relative[0] - delta[0] * relative[2], delta[0] * relative[1] - delta[1] * relative[0]];
      const hLength = Math.hypot(...h) || 1;
      const normal = h.map(value => value / hLength);
      const { roche } = tidalDiagnostics(primary, satellite);
      // 부서진 물질은 주천체 둘레를 계속 돌지만, 엔진에서는 주천체 질량에 더해 중력을 보존한다(운동량도 보존)
      const total = primary.mass + satellite.mass;
      primary.velocity = primary.velocity.map((value, axis) => (value * primary.mass + satellite.velocity[axis] * satellite.mass) / total);
      primary.position = primary.position.map((value, axis) => (value * primary.mass + satellite.position[axis] * satellite.mass) / total);
      // 고리 크기: 주천체 반지름 단위. 부서진 거리 둘레로 퍼지고 로슈 한계 바깥으로는 거의 안 나간다
      const center = distance / primary.radius;
      const width = Math.max(0.25, Math.min(center * 0.35, roche / primary.radius - center + 0.4));
      const old = primary.ring;
      const ring = {
        inner: Math.max(1.08, Math.min(old?.inner ?? Infinity, center - width * 0.6)),
        outer: Math.max(old?.outer ?? 0, center + width * 0.4),
        center, normal: old?.normal ?? normal, color: satellite.color ?? "#c9b8a0",
        mass: (old?.mass ?? 0) + satellite.mass,
        born: stepIndex * STEP,
        // 부서진 순간 위성이 있던 각도(고리 평면 기준): 파편이 이 호에서 시작해 퍼진다
        start: delta.map(value => value / distance),
      };
      primary.mass = total;
      primary.ring = ring;
      bodies = bodies.filter(body => body !== satellite);
      dirty = true;
      events.push({ type: "고리 형성", oldIds: [satellite.id], body: primary, position: satellite.position.slice(),
        ring: { ...ring, satelliteName: satellite.name, ratio: satellite.mass / primary.mass } });
    }
  }

  function accelerate() {
    if (state.physicsSettings?.gravity === "tree") {
      treeAcceleration(bodies, acceleration);
      return;
    }
    acceleration.fill(0);
    const count = bodies.length;
    for (let i = 0; i < count; i++) {
      const { position, mass } = bodies[i];
      flat[i * 4] = position[0];
      flat[i * 4 + 1] = position[1];
      flat[i * 4 + 2] = position[2];
      flat[i * 4 + 3] = mass;
    }
    for (let i = 0; i < count; i++) {
      const a = bodies[i];
      const x = flat[i * 4], y = flat[i * 4 + 1], z = flat[i * 4 + 2], mass = flat[i * 4 + 3];
      const base = a.halo ? a.halo * a.halo : 0;
      let ax = 0, ay = 0, az = 0;
      for (let j = i + 1; j < count; j++) {
        const b = bodies[j];
        const dx = flat[j * 4] - x;
        const dy = flat[j * 4 + 1] - y;
        const dz = flat[j * 4 + 2] - z;
        const d2 = dx * dx + dy * dy + dz * dz + (a.particle || b.particle ? SOFT_PARTICLE : SOFT_SOLID) + base + (b.halo ? b.halo * b.halo : 0);
        const scale = G / (d2 * Math.sqrt(d2));
        const pull = scale * flat[j * 4 + 3];
        ax += pull * dx;
        ay += pull * dy;
        az += pull * dz;
        const push = scale * mass;
        acceleration[j * 3] -= push * dx;
        acceleration[j * 3 + 1] -= push * dy;
        acceleration[j * 3 + 2] -= push * dz;
      }
      acceleration[i * 3] += ax;
      acceleration[i * 3 + 1] += ay;
      acceleration[i * 3 + 2] += az;
    }
  }

  // 겹쳐 지나가는 두 은하 헤일로는 서로의 별과 암흑물질을 끌어당기며 궤도 에너지를 잃는다(역학적 마찰).
  // 헤일로 속 별을 하나하나 계산하지 않으므로 상대 속도를 줄이는 힘으로 어림한다. 운동량은 보존한다
  function haloFriction(dt) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.halo) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b.halo) continue;
        const reach2 = (a.halo + b.halo) ** 2;
        const mass = a.mass + b.mass;
        const d2 = a.position.reduce((sum, value, axis) => sum + (value - b.position[axis]) ** 2, 0);
        const rate = 0.16 * Math.sqrt(G * mass / reach2 ** 1.5) / (1 + d2 / reach2) ** 1.5;
        const loss = -Math.expm1(-rate * dt);
        for (let axis = 0; axis < 3; axis++) {
          const change = (b.velocity[axis] - a.velocity[axis]) * loss;
          a.velocity[axis] += change * b.mass / mass;
          b.velocity[axis] -= change * a.mass / mass;
        }
      }
    }
  }

  // 지금 상태에서 한 번에 건너도 안전한 스텝 수(1·2·4…32). 가까운 쌍, 로슈 한계 근처, 은하 헤일로가 있으면 1
  function safeLeap(limit) {
    const count = bodies.length;
    if (count < 1 || count > LEAP_BODIES || state.physicsSettings?.gravity === "tree") return 1;
    const tides = state.physicsSettings?.tidalBreakup;
    let shortest = limit * STEP;
    for (let i = 0; i < count; i++) {
      const a = bodies[i];
      if (a.halo || a.particle || a.gasTransfer || a.tidalStress) return 1;
      for (let j = i + 1; j < count; j++) {
        const b = bodies[j];
        const dx = b.position[0] - a.position[0], dy = b.position[1] - a.position[1], dz = b.position[2] - a.position[2];
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const gap = r - a.radius - b.radius;
        if (!(gap > 0)) return 1;
        if (tides) {
          const [heavy, light] = a.mass >= b.mass ? [a, b] : [b, a];
          if (r < 4 * light.radius * Math.cbrt(heavy.mass / light.mass)) return 1;
        }
        const speed = Math.hypot(b.velocity[0] - a.velocity[0], b.velocity[1] - a.velocity[1], b.velocity[2] - a.velocity[2]);
        shortest = Math.min(shortest, 2 * Math.PI * Math.sqrt(r ** 3 / (G * (a.mass + b.mass))) / PER_ORBIT, 0.5 * gap / (speed || 1e-12));
        if (shortest < 2 * STEP) return 1;
      }
    }
    return 2 ** Math.floor(Math.log2(shortest / STEP * (1 + 1e-9)));
  }

  function leapIntegrate(dt) {
    const count = bodies.length;
    for (let i = 0; i < count; i++) {
      savedPosition[i].set(bodies[i].position);
      savedVelocity[i].set(bodies[i].velocity);
    }
    for (let stage = 0; stage < 5; stage++) {
      const drift = DRIFTS[stage] * dt;
      for (let i = 0; i < count; i++) {
        const { position, velocity } = bodies[i];
        position[0] += velocity[0] * drift;
        position[1] += velocity[1] * drift;
        position[2] += velocity[2] * drift;
      }
      if (stage === 4) break;
      accelerate();
      const kick = KICKS[stage] * dt;
      for (let i = 0; i < count; i++) {
        const { velocity } = bodies[i];
        velocity[0] += acceleration[i * 3] * kick;
        velocity[1] += acceleration[i * 3 + 1] * kick;
        velocity[2] += acceleration[i * 3 + 2] * kick;
      }
    }
    dirty = true;
    if (bodies.every(body => body.position.every(Number.isFinite) && body.velocity.every(Number.isFinite))) return true;
    bodies.forEach((body, i) => {
      body.position.splice(0, 3, ...savedPosition[i]);
      body.velocity.splice(0, 3, ...savedVelocity[i]);
    });
    return false;
  }

  function collide(events, mode, dt) {
    let origins = savedPosition;
    const handled = new Set();
    while (bodies.length > 1) {
      let earliest = Infinity;
      let first = -1;
      let second = -1;
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          if (handled.size && handled.has(`${bodies[i].id}:${bodies[j].id}`)) continue;
          const time = contact(bodies[i], bodies[j], origins?.[i] ?? bodies[i].position, origins?.[j] ?? bodies[j].position);
          if (time < earliest) {
            earliest = time;
            first = i;
            second = j;
          }
        }
      }
      if (first < 0) return;
      const a = bodies[first];
      const b = bodies[second];
      const capture = a.kind === "blackHole" || b.kind === "blackHole";
      const primary = a.kind === "blackHole" ? a : b.kind === "blackHole" ? b : a.mass >= b.mass ? a : b;
      const atContact = (body, index) => body.position.map((value, axis) => {
        const start = origins[index][axis];
        return start + earliest * (value - start);
      });
      const contactA = atContact(a, first);
      const contactB = atContact(b, second);
      const position = contactA.map((value, axis) => (value + contactB[axis]) / 2);
      const mass = a.mass + b.mass;
      const weighted = key => a[key].map((value, axis) => (value * a.mass + b[key][axis] * b.mass) / mass);
      const relative = b.velocity.map((value, axis) => value - a.velocity[axis]);
      const reducedMass = a.mass * b.mass / mass;
      const impactEnergy = reducedMass * Math.hypot(...relative) ** 2 / 2;
      const bindingEnergy = 0.6 * G * (a.mass ** 2 / a.radius + b.mass ** 2 / b.radius);
      if (mode === "bounce" && !capture) {
        const delta = contactB.map((value, axis) => value - contactA[axis]);
        const separation = Math.hypot(...delta);
        const speed = Math.hypot(...relative);
        const normal = separation ? delta.map(value => value / separation)
          : speed ? relative.map(value => -value / speed) : [1, 0, 0];
        const approach = relative.reduce((sum, value, axis) => sum + value * normal[axis], 0);
        const impulse = -(1 + restitution) * Math.min(0, approach) * reducedMass;
        const overlap = Math.max(0, a.radius + b.radius - separation) + 1e-10;
        for (let axis = 0; axis < 3; axis++) {
          a.velocity[axis] -= impulse * normal[axis] / a.mass;
          b.velocity[axis] += impulse * normal[axis] / b.mass;
          a.position[axis] = contactA[axis] - overlap * normal[axis] * b.mass / mass + a.velocity[axis] * dt * (1 - earliest);
          b.position[axis] = contactB[axis] + overlap * normal[axis] * a.mass / mass + b.velocity[axis] * dt * (1 - earliest);
        }
        handled.add(`${a.id}:${b.id}`);
        events.push({ type: "반발", oldIds: [a.id, b.id], body: { ...primary, position }, position, impactEnergy });
        continue;
      }
      const heavier = a.mass >= b.mass ? a : b;
      const lighter = heavier === a ? b : a;
      // 충돌 흔적: 질량비가 클수록 표면이 더 넓게 다시 덮인다(작은 충돌은 국소 상처, 비슷한 크기면 전면 재포장)
      const ratio = lighter.mass / heavier.mass;
      const hitOffset = (heavier === a ? contactB : contactA).map((value, axis) => value - (heavier === a ? contactA : contactB)[axis]);
      const hitLength = Math.hypot(...hitOffset);
      const hitDirection = hitLength ? hitOffset.map(value => value / hitLength) : [0, 1, 0];
      const merged = {
        ...primary, id: nextId++, name: heavier.name, mass,
        radius: capture ? primary.radius * mass / primary.mass : Math.cbrt(a.radius ** 3 + b.radius ** 3),
        position: weighted("position"), velocity: weighted("velocity"),
      };
      if (a.halo || b.halo) merged.halo = Math.cbrt((a.halo ?? 0) ** 3 + (b.halo ?? 0) ** 3);
      if (!capture && primary.kind !== "star") {
        merged.scar = Math.min(1, Math.max(primary.scar ?? 0, Math.sqrt(ratio) * 2.2));
        merged.scarDirection = hitDirection;
        // 가스 행성 흔적용: 언제, 무엇이(색) 얼마나 큰 것이 떨어졌는지
        merged.scarAt = stepIndex * STEP;
        merged.scarColor = lighter.color;
        merged.scarSize = ratio;
        merged.thermal = impactThermal(primary.thermal, impactEnergy, mass);
      }
      // 연출용: 합쳐지기 직전 두 천체의 모습(무거운 쪽이 먼저)과 상대 속도
      const parts = [heavier, lighter].map(body => ({ id: body.id, name: body.name, kind: body.kind,
        radius: body.radius, mass: body.mass, color: body.color, gas: isGasGiant(body) }));
      const impact = { ratio, direction: hitDirection, severity: impactEnergy / bindingEnergy, capture,
        parts, relative, speed: Math.hypot(...relative), separation: Math.hypot(...hitOffset) };
      bodies = bodies.filter(body => body !== a && body !== b);
      bodies.push(merged);
      if (origins) {
        const mergedOrigin = Array.from(origins[first], (value, axis) =>
          (value * a.mass + origins[second][axis] * b.mass) / mass);
        origins = origins.filter((_, index) => index < bodies.length + 1 && index !== first && index !== second);
        origins.push(mergedOrigin);
      }
      if (mode === "fragment" && !capture && impactEnergy > bindingEnergy) {
        const fraction = Math.min(0.75, 0.35 * (1 - bindingEnergy / impactEnergy) + 0.1);
        const originalRadius = merged.radius;
        merged.mass *= 1 - fraction;
        merged.radius *= Math.cbrt(1 - fraction);
        const pieces = Math.min(4, LIMIT - bodies.length);
        const released = impactEnergy - bindingEnergy;
        const heat = retainedImpactHeat * released;
        const angle = random() * 2 * Math.PI;
        const height = random() * 2 - 1;
        const horizontal = Math.sqrt(1 - height ** 2);
        const direction = [Math.cos(angle) * horizontal, height, Math.sin(angle) * horizontal];
        const offsets = Array.from({ length: pieces }, (_, i) => 1 + i * 2);
        const meanSquare = offsets.reduce((sum, value) => sum + value ** 2, 0) / pieces;
        const speedUnit = Math.min(100, Math.sqrt(2 * (released - heat) / (mass * meanSquare * fraction / (1 - fraction))));
        const drift = offsets.reduce((sum, value) => sum + value, 0) / pieces * fraction * speedUnit;
        const origin = merged.position.slice();
        const velocity = merged.velocity.slice();
        merged.velocity = velocity.map((value, axis) => value - direction[axis] * drift);
        const fragments = offsets.map(offset => ({
          ...primary, id: nextId++, kind: "moon", name: "충돌 잔해", mass: mass * fraction / pieces,
          radius: originalRadius * Math.cbrt(fraction / pieces),
          position: origin.map((value, axis) => value + direction[axis] * originalRadius * (1 + offset)),
          velocity: velocity.map((value, axis) => value + direction[axis] * (offset * speedUnit - drift)),
        }));
        bodies.push(...fragments);
        origins.push(...fragments.map(body => body.position));
        events.push({ type: "파편화", oldIds: [a.id, b.id], body: merged, position, impactEnergy, heat, impact,
          fragmentIds: fragments.map(body => body.id) });
      } else {
        events.push({ ...(capture ? { type: "포획" } : {}), oldIds: [a.id, b.id], body: merged, position, impactEnergy, impact });
      }
    }
  }

  return {
    get bodies() { return bodies; },
    get nextBodyId() { return nextId; },
    get randomSeed() { return randomSeed; },
    accelerationOf(id) {
      if (dirty) {
        accelerate();
        dirty = false;
      }
      const index = bodies.findIndex(body => body.id === id);
      return index < 0 ? null : Array.from(acceleration.subarray(index * 3, index * 3 + 3));
    },
    edit(candidate) {
      if (candidate.id == null && bodies.length >= LIMIT) return `천체는 ${LIMIT}개까지 추가할 수 있습니다.`;
      if (candidate.id != null && !bodies.some(body => body.id === candidate.id)) return "편집할 천체가 장면에 없습니다.";
      const error = validateBody(candidate, bodies);
      if (error) return error;
      if (candidate.id == null) {
        candidate.id = nextId++;
        Object.assign(candidate, withClimate(candidate));
        bodies.push(candidate);
      } else {
        bodies = bodies.map(body => body.id === candidate.id ? candidate : body);
      }
      dirty = true;
      updateThermal(bodies, 0);
      return "";
    },
    remove(id) {
      bodies = bodies.filter(body => body.id !== id);
      dirty = true;
    },
    step(mode) {
      let substeps = orbitalSubsteps(bodies);
      // 2의 거듭제곱으로 올리고, 필요한 양이 지금의 1/4 아래로 떨어질 때만 낮춘다(나눔 수가 자주 바뀌지 않게)
      substeps = 2 ** Math.ceil(Math.log2(substeps));
      if (substeps < substepLevel && substeps * 4 > substepLevel) substeps = substepLevel;
      substeps = Math.min(substeps, Math.max(substepLimit(bodies.length), 64));
      substepLevel = substeps;
      if (mode === "bounce" || mode === "fragment") {
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j];
            const distance = Math.hypot(...a.position.map((value, axis) => value - b.position[axis]));
            const speed = Math.hypot(...a.velocity.map((value, axis) => value - b.velocity[axis]));
            const span = Math.max(distance - a.radius - b.radius, SOFTENING * 0.2);
            substeps = Math.max(substeps, Math.min(64, Math.ceil(2 * speed * STEP / span)));
          }
        }
      }
      const events = [];
      const checkpoint = substeps > 1 ? { bodies: structuredClone(bodies), nextId, randomSeed } : null;
      for (let step = 0; step < substeps; step++) {
        const result = integrate(mode, STEP / substeps);
        if (!result) {
          if (checkpoint) ({ bodies, nextId, randomSeed } = checkpoint);
          dirty = true;
          return null;
        }
        events.push(...result);
      }
      haloFriction(STEP);
      stepIndex++;
      if (state.physicsSettings?.tidalBreakup) disruptTides(events);
      evolve(events);
      return events;
    },
    // 최대 room 스텝까지 한 번에 건넌다. 건널 수 없는 상황이면 한 스텝만 간다. { events, count } 또는 실패하면 null
    leap(mode, room) {
      // 32스텝 경계를 넘지 않아야 별 진화와 온도가 제때 갱신되고, 같은 장면은 늘 같은 걸음으로 계산된다
      const aligned = stepIndex % MAX_LEAP ? stepIndex & -stepIndex : MAX_LEAP;
      let count = Math.min(aligned, 2 ** Math.floor(Math.log2(Math.max(1, room))));
      if (count > 1) count = Math.min(count, safeLeap(count));
      if (count < 2) {
        const events = this.step(mode);
        return events && { events, count: 1 };
      }
      if (!leapIntegrate(STEP * count)) return null;
      stepIndex += count;
      const events = [];
      evolve(events);
      return { events, count };
    },
  };

  function evolve(events) {
      if (stepIndex % 32 === 0) {
        const stellarEvents = updateStars(bodies, STEP * 32);
        if (bodies.some(body => body.stellar?.track)) dirty = true;
        events.push(...stellarEvents);
        updateThermal(bodies, STEP * 32);
        for (const { oldIds, position } of stellarEvents.filter(event => event.explosion)) {
          for (const body of bodies) {
            if (oldIds.includes(body.id) || body.particle || !["planet", "moon", "comet"].includes(body.kind)) continue;
            body.thermal = blastThermal(body, position);
          }
        }
      }
  }

  function integrate(mode, dt) {
      const previous = bodies;
      const previousId = nextId;
      const previousSeed = randomSeed;
      if (dirty) accelerate();
      for (const [i, body] of bodies.entries()) {
        savedPosition[i].set(body.position);
        savedVelocity[i].set(body.velocity);
        for (let axis = 0; axis < 3; axis++) {
          body.velocity[axis] += acceleration[i * 3 + axis] * dt / 2;
          body.position[axis] += body.velocity[axis] * dt;
        }
      }
      const events = [];
      if (mode !== "pass") collide(events, mode, dt);
      accelerate();
      for (const [i, body] of bodies.entries()) {
        for (let axis = 0; axis < 3; axis++) body.velocity[axis] += acceleration[i * 3 + axis] * dt / 2;
        if (!body.position.every(Number.isFinite) || !body.velocity.every(Number.isFinite)) {
          bodies = previous;
          nextId = previousId;
          randomSeed = previousSeed;
          for (const [index, original] of previous.entries()) {
            for (let axis = 0; axis < 3; axis++) {
              original.position[axis] = savedPosition[index][axis];
              original.velocity[axis] = savedVelocity[index][axis];
            }
          }
          dirty = true;
          return null;
        }
      }
      dirty = false;
      return events;
  }
}

