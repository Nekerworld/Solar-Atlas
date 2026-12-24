import { stellarState } from "../../scene/sandbox/stellar";
export const G = 4 * Math.PI ** 2;
export const SOFTENING = 0.001;
// 입자(은하·원반 먼지)끼리만 큰 완화 길이를 쓰고, 행성·위성 같은 실제 천체 사이는 15 km 수준으로 거의 케플러 그대로
export const SOLID_SOFTENING = 1e-7;
// 은하 중심(halo)은 질량이 점이 아니라 반지름 halo(AU)쯤 되는 헤일로에 퍼져 있는 것으로 계산한다(플러머 모형)
export const pairSoftening2 = (a, b) => (a.particle || b.particle ? SOFTENING * SOFTENING : SOLID_SOFTENING * SOLID_SOFTENING) +
  (a.halo ? a.halo * a.halo : 0) + (b.halo ? b.halo * b.halo : 0);
export const STEP = 1 / 4096;
export const LIMIT = 256;

export const kinds = {
  star: { label: "항성", mass: 1, radius: 0.00465, color: "#ffcb84" },
  planet: { label: "행성", mass: 3e-6, radius: 4.26e-5, color: "#71c6f1" },
  moon: { label: "위성", mass: 3.7e-8, radius: 1.16e-5, color: "#cdc8bc" },
  blackHole: { label: "블랙홀", mass: 8, radius: 1.58e-7, color: "#322650" },
  pulsar: { label: "펄서", mass: 1.4, radius: 1e-7, color: "#b0baff" },
  comet: { label: "혜성", mass: 1e-10, radius: 1e-7, color: "#a2e7e0" },
};

export function circularSpeed(mass, radius) {
  return Math.sqrt(G * mass / radius);
}

export function makeBody(id, kind, position = [0, 0, 0], velocity = [0, 0, 0], overrides = {}) {
  const { label, mass, radius, color } = kinds[kind];
  return { id, kind, name: `${label} ${id}`, mass, radius, color, position, velocity, ...overrides };
}

export function catalogBodyTemplate(target) {
  if (!target?.id) return null;
  if (target.kind === "exoplanet") {
    const { massEarth, radiusEarth } = target;
    const mass = Number.isFinite(massEarth) && massEarth > 0 ? massEarth * 3.0035e-6 : kinds.planet.mass;
    const radius = Number.isFinite(radiusEarth) && radiusEarth > 0 ? radiusEarth * 4.2588e-5 : kinds.planet.radius;
    return makeBody(null, "planet", undefined, undefined, {
      name: target.name.slice(0, 40), mass, radius,
      catalogRef: { id: target.id, source: "NASA Exoplanet Archive · Solar Atlas", state: "template" },
    });
  }
  const local = {
    "sol:Sun": ["star", 1, 0.00465], "sol:Earth": ["planet", 3.0035e-6, 4.2588e-5],
    "sol:Moon": ["moon", 3.694e-8, 1.1614e-5], "sol:Mars": ["planet", 3.227e-7, 2.266e-5],
    "sol:Jupiter": ["planet", 9.545e-4, 4.673e-4],
  }[target.id];
  if (!local) return null;
  const [kind, mass, radius] = local;
  return makeBody(null, kind, undefined, undefined, {
    name: target.displayName || target.name, mass, radius,
    catalogRef: { id: target.id, source: "Solar Atlas 태양계 카탈로그", state: "template" },
  });
}

function center(bodies) {
  const mass = bodies.reduce((sum, body) => sum + body.mass, 0);
  for (let axis = 0; axis < 3; axis++) {
    const p = bodies.reduce((sum, body) => sum + body.mass * body.position[axis], 0) / mass;
    const v = bodies.reduce((sum, body) => sum + body.mass * body.velocity[axis], 0) / mass;
    for (const body of bodies) {
      body.position[axis] -= p;
      body.velocity[axis] -= v;
    }
  }
  return bodies;
}

// Genesis에서 넘어온 별(질량·금속량·나이)
const labStar = { mass: 1, z: 0.014, ageGyr: null, gyrPerYear: 0.01 };
export function setLabStar({ mass, z, ageGyr }) {
  Object.assign(labStar, { mass: Math.min(40, Math.max(0.1, mass)), z: z ?? 0.014, ageGyr: ageGyr ?? null,
    gyrPerYear: mass > 8 ? 0.0004 : mass > 2 ? 0.005 : 0.05 });
}
export function labStarFrame() {
  const state = stellarState(labStar.mass, { z: labStar.z, ageGyr: labStar.ageGyr });
  return Math.min(60, Math.max(0.2, Math.sqrt(Math.max(state.luminosity, 1e-4)) * 3));
}

// ── 태양계(J2000 평균 궤도 요소 → 상태 벡터). 수성~해왕성 + 명왕성, 실제 질량·반지름
// [이름, a(AU), e, i, Ω, ϖ, L(도), 질량(M☉), 반지름(km), 색] — JPL "Keplerian Elements for Approximate Positions"
const SOLAR_ROWS = [
  ["수성", 0.38709927, 0.20563593, 7.00497902, 48.33076593, 77.45779628, 252.2503235, 1.6601e-7, 2439.7, "#a9a29a"],
  ["금성", 0.72333566, 0.00677672, 3.39467605, 76.67984255, 131.60246718, 181.9790995, 2.4478e-6, 6051.8, "#e3c48f"],
  ["지구", 1.00000261, 0.01671123, -0.00001531, 0, 102.93768193, 100.46457166, 3.0035e-6, 6371, "#71c6f1"],
  ["화성", 1.52371034, 0.0933941, 1.84969142, 49.55953891, -23.94362959, -4.55343205, 3.2271e-7, 3389.5, "#d38867"],
  ["목성", 5.202887, 0.04838624, 1.30439695, 100.47390909, 14.72847983, 34.39644051, 9.5479e-4, 69911, "#d7b99a"],
  ["토성", 9.53667594, 0.05386179, 2.48599187, 113.66242448, 92.59887831, 49.95424423, 2.8589e-4, 58232, "#e6d3a3"],
  ["천왕성", 19.18916464, 0.04725744, 0.77263783, 74.01692503, 170.9542763, 313.23810451, 4.3662e-5, 25362, "#a8e1e8"],
  ["해왕성", 30.06992276, 0.00859048, 1.77004347, 131.78422574, 44.96476227, -55.12002969, 5.1514e-5, 24622, "#5d86e0"],
  ["명왕성", 39.48211675, 0.2488273, 17.14001206, 110.30393684, 224.06891629, 238.92903833, 6.58e-9, 1188.3, "#d9c2a5"],
];
const KM_AU = 1 / 1.495978707e8;
const DEG = Math.PI / 180;
// 황도 좌표(X, Y, Z) → 장면 좌표(x=X, y=Z, z=−Y): y가 위, 반시계 공전
function keplerState(a, e, i, node, peri, meanLongitude, mu) {
  const M = ((meanLongitude - peri) * DEG) % (2 * Math.PI);
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 12; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const n = Math.sqrt(mu / a ** 3);
  const b = a * Math.sqrt(1 - e * e);
  const denom = 1 - e * Math.cos(E);
  const px = a * (Math.cos(E) - e), py = b * Math.sin(E);
  const vx = -a * n * Math.sin(E) / denom, vy = b * n * Math.cos(E) / denom;
  const w = (peri - node) * DEG, O = node * DEG, I = i * DEG;
  const rotate = (x, y) => {
    const x1 = x * Math.cos(w) - y * Math.sin(w), y1 = x * Math.sin(w) + y * Math.cos(w);
    const X = x1 * Math.cos(O) - y1 * Math.cos(I) * Math.sin(O);
    const Y = x1 * Math.sin(O) + y1 * Math.cos(I) * Math.cos(O);
    const Z = y1 * Math.sin(I);
    return [X, Z, -Y];
  };
  return { position: rotate(px, py), velocity: rotate(vx, vy) };
}
// 토성 고리(C 고리 안쪽 ~ A 고리 바깥쪽, 토성 반지름 단위). 축은 황도에서 26.7° 기운 실제 자전축 방향.
// born을 과거로 두면 이미 다 퍼진 고리로 그려진다(scene/sandbox/ringEffects.js)
export const SATURN_RING = { inner: 1.28, outer: 2.35, center: 1.8, normal: [0.0857, 0.8826, -0.4623],
  color: "#d9c8a2", mass: 7.7e-12, born: -1, start: [1, 0, 0], profile: "saturn" };
function solarSystem() {
  const bodies = [makeBody(1, "star", undefined, undefined, { name: "태양", mass: 1, radius: 695700 * KM_AU, color: "#ffcb84" })];
  // 소행성대(화성과 목성 사이). 실제보다 훨씬 빽빽하게 그린다
  bodies[0].cloud = { type: "belt", inner: 2.1, outer: 3.3, thickness: 0.045, normal: [0, 1, 0], seed: 11 };
  SOLAR_ROWS.forEach(([name, a, e, i, node, peri, L, mass, radiusKm, color], index) => {
    const { position, velocity } = keplerState(a, e, i, node, peri, L, G * (1 + mass));
    bodies.push(makeBody(index + 2, "planet", position, velocity, { name, mass, radius: radiusKm * KM_AU, color,
      ...(name === "토성" ? { ring: structuredClone(SATURN_RING) } : {}) }));
  });
  return center(bodies);
}

// 축소 모형 은하: 질량이 반지름 halo(AU)쯤에 퍼진 천체 하나가 별 입자 구름을 거느린다. 크기와 시간은 실제가 아니다
export const GALAXY = { mass: 4, radius: 0.005, halo: 0.45, color: "#cfd9ff",
  cloud: { type: "galaxy", inner: 0.02, outer: 2.2, thickness: 0.012, normal: [0, 1, 0], seed: 1 } };

// 시나리오마다 볼거리가 10~20초 안에 나오는 처음 배속(현실 1초에 흐르는 시뮬레이션 초)과 시작 시점을 둔다.
//   rate: 처음 배속 · view: 처음 화면 범위(AU, 없으면 frame) · focus: 처음 따라갈 천체 이름(null이면 장면 가운데, 없으면 가장 무거운 항성)
const HOUR = 3600;
const DAY = 86400;
const YEAR = 31557600;
export const DEFAULT_RATE = 20 * DAY;
export const presetRate = id => presets[id]?.rate ?? DEFAULT_RATE;
export const presetView = id => presets[id].view ?? presets[id].frame;

export const presets = {
  solar: { label: "태양계", frame: 3.2, rate: 20 * DAY, create: solarSystem },
  system: {
    label: "가상 항성계", frame: 2.4, rate: 25 * DAY,
    create: () => center([
      makeBody(1, "star", undefined, undefined, { name: "기준별" }),
      makeBody(2, "planet", [1, 0, 0], [0, 0, circularSpeed(1, 1)], { name: "안쪽 행성" }),
      makeBody(3, "planet", [-1.8, 0, 0], [0, 0, -circularSpeed(1, 1.8)], {
        name: "바깥 행성", mass: 9.5e-4, radius: 4.78e-4, color: "#efa171",
      }),
    ]),
  },
  binary: {
    label: "쌍성계", frame: 1.5, rate: 20 * DAY, focus: null,
    create: () => center([
      makeBody(1, "star"),
      makeBody(2, "star", [1, 0, 0], [0, 0, circularSpeed(1.6, 1)], { mass: 0.6, color: "#a6c9ff" }),
    ]),
  },
  collision: {
    label: "합체 실험", frame: 0.0045, rate: 6 * HOUR, focus: null,
    create: () => [
      makeBody(1, "planet", [-0.003, 0, 0], [0.5, 0, 0], { radius: 0.0004 }),
      makeBody(2, "planet", [0.003, 0, 0], [-0.5, 0, 0], { radius: 0.0004, color: "#efa171" }),
    ],
  },
  empty: { label: "빈 장면", frame: 2.4, create: () => [] },
  earthMoon: {
    label: "태양–지구–달 (가상)", frame: 1.25, rate: 2 * DAY, view: 0.0045, focus: "지구",
    create: () => center([
      makeBody(1, "star", undefined, undefined, { name: "태양" }),
      makeBody(2, "planet", [1, 0, 0], [0, 0, circularSpeed(1, 1)], { name: "지구" }),
      makeBody(3, "moon", [1.00257, 0, 0], [0, 0, circularSpeed(1, 1) + circularSpeed(3e-6, 0.00257)], { name: "달" }),
    ]),
  },
  solarMass: {
    label: "태양 질량 변화", frame: 1.25, rate: 20 * DAY,
    create: () => presets.earthMoon.create().slice(0, 2),
  },
  threeBody: {
    label: "삼체 실험", frame: 1.4, rate: 12 * DAY, focus: null,
    create: () => center(Array.from({ length: 3 }, (_, i) => {
      const angle = i * Math.PI * 2 / 3;
      return makeBody(i + 1, "star", [Math.cos(angle), 0, Math.sin(angle)],
        [-Math.sin(angle) * 2, 0, Math.cos(angle) * 2], { mass: [0.85, 0.7, 0.65][i] });
    })),
  },
  gravityAssist: {
    label: "중력 도움", frame: 0.16, rate: 1.5 * DAY, focus: null,
    create: () => [
      makeBody(1, "planet", [0.02, 0, 0], [0, 0, 0.85], { name: "이동하는 거대 행성", mass: 0.002 }),
      makeBody(2, "moon", [-0.1, 0, 0.036], [2.5, 0, 0], { name: "탐사체", mass: 1e-10 }),
    ],
  },
  marsClimate: {
    label: "화성 환경 (가상)", frame: 2, rate: 30 * DAY,
    create: () => [
      makeBody(1, "star", undefined, undefined, { name: "태양" }),
      makeBody(2, "planet", [1.52, 0, 0], [0, 0, circularSpeed(1, 1.52)], {
        name: "화성", mass: 3.23e-7, radius: 2.27e-5, color: "#d58b65",
      }),
    ],
  },
  stellarEvolution: {
    label: "Genesis · 태양 진화", frame: 3, rate: 0.5 * YEAR,
    create: () => {
      const bodies = presets.earthMoon.create().slice(0, 2);
      bodies[0].stellar = { track: "genesis-solar", initialMass: 1, ageGyr: 0, gyrPerYear: 1, luminosity: 1, temperature: 5772 };
      return bodies;
    },
  },
  massiveDeath: {
    label: "무거운 별의 죽음 · 20 M☉", frame: 22, rate: 0.5 * YEAR,
    create: () => {
      const star = makeBody(1, "star", undefined, undefined, { name: "청색 거성", mass: 20, radius: 0.03, color: "#a9c4ff" });
      // 주계열 끝 무렵(약 1250만 년)에서 시작: 약 6 시뮬레이션 년 뒤 초신성
      star.stellar = stellarState(20, { ageGyr: 0.0125, gyrPerYear: 0.0004 });
      return center([star,
        makeBody(2, "planet", [9, 0, 0], [0, 0, circularSpeed(20, 9)], { name: "안쪽 거대행성", mass: 9.5e-4, radius: 4.78e-4, color: "#efa171" }),
        makeBody(3, "planet", [-16, 0, 0], [0, 0, -circularSpeed(20, 16)], { name: "바깥 행성", color: "#71c6f1" }),
      ]);
    },
  },
  stellarLab: {
    label: "Genesis 별 실험실",
    get frame() { return labStarFrame(); },
    // 가운데 행성이 약 15초에 한 바퀴 돌게(계산이 따라오는 0.5년/s까지)
    get rate() {
      const habitable = labStarFrame() / 3;
      return Math.min(0.5, Math.sqrt(habitable ** 3 / labStar.mass) / 15) * YEAR;
    },
    create: () => {
      const { mass, z, ageGyr } = labStar;
      const state = stellarState(mass, { z, ageGyr, gyrPerYear: labStar.gyrPerYear });
      const luminosity = Math.max(state.luminosity, 1e-4);
      const habitable = Math.min(40, Math.max(0.05, Math.sqrt(luminosity)));
      const star = makeBody(1, "star", undefined, undefined, { name: `${Number(mass.toPrecision(2))} M☉ 별`, mass, radius: 0.005 });
      star.stellar = state;
      const planets = [0.6, 1, 2].map((f, i) => makeBody(i + 2, "planet", [habitable * f * (i % 2 ? -1 : 1), 0, 0],
        [0, 0, (i % 2 ? -1 : 1) * circularSpeed(mass, habitable * f)], { name: ["안쪽 행성", "온화한 행성", "바깥 행성"][i] }));
      return center([star, ...planets]);
    },
  },
  blackHole: {
    label: "블랙홀 근접 접근", frame: 0.5, rate: 14 * HOUR,
    create: () => [
      makeBody(1, "blackHole", undefined, undefined, { name: "블랙홀" }),
      // 근점 약 0.075 AU를 쌍곡선으로 스치며 약 110° 꺾인다. 근점이 이보다 훨씬 작으면(예전 0.0004 AU) 스텝 사이에
      // 블랙홀을 지나치면서 에너지가 튀어, 실제로는 묶여 있을 천체가 멀리 내던져졌다
      makeBody(2, "comet", [-0.5, 0, 0.16], [45, 0, 0], { name: "접근 천체" }),
    ],
  },
  pulsar: {
    label: "펄서와 혜성", frame: 1, rate: 12 * DAY,
    create: () => [
      makeBody(1, "pulsar"),
      makeBody(2, "comet", [0.85, 0, 0], [0, 1.1, 3.4]),
    ],
  },
  ring: {
    label: "고리와 위성", frame: 1, view: 0.5, rate: 120 * DAY,
    create: () => {
      // 고리 안의 위성은 지나는 길의 입자를 밀어내 틈을 내고, 바깥 위성은 고리 가장자리에 물결을 만든다
      const moon = (id, distance, mass, name) => makeBody(id, "moon", [distance, 0, 0], [0, 0, -circularSpeed(0.003, distance)], { name, mass, radius: 0.0012 });
      return [
        makeBody(1, "planet", undefined, undefined, { name: "고리 행성", mass: 0.003, radius: 0.02, color: "#d9b98c",
          cloud: { type: "ring", inner: 0.07, outer: 0.36, thickness: 0.003, normal: [0, 1, 0], seed: 5 } }),
        moon(2, 0.21, 4e-6, "틈새 위성"), moon(3, 0.43, 5e-6, "바깥 위성"),
      ];
    },
  },
  galaxy: {
    label: "은하 충돌 (축소 모형)", frame: 7, view: 4.4, rate: 22 * DAY, focus: null,
    // 두 은하가 비스듬히 스쳐 지나며 긴 꼬리를 뽑고, 헤일로 마찰로 되돌아와 합쳐진다
    create: () => center([
      makeBody(1, "blackHole", [-2.9, 0, -1.3], [2.3, 0, 0.5], { ...GALAXY, name: "나선은하 A", cloud: { ...GALAXY.cloud, normal: [0.25, 0.95, 0.2], seed: 21 } }),
      makeBody(2, "blackHole", [2.9, 0.3, 1.3], [-3.0, 0, -0.65], { ...GALAXY, name: "나선은하 B", mass: 3, halo: 0.38, cloud: { ...GALAXY.cloud, outer: 1.8, normal: [-0.55, 0.8, 0.3], seed: 22 } }),
    ]),
  },
};


// 시나리오 고르기 창에 보이는 분류와 질문
export const guides = {
  solar: { category: "궤도", question: "태양계는 얼마나 안정적일까?" },
  system: { category: "궤도", question: "행성 궤도는 왜 닫혀 있을까?" },
  binary: { category: "궤도", question: "두 별은 무엇을 중심으로 돌까?" },
  collision: { category: "충돌", question: "부딪힌 두 행성은 어떻게 될까?" },
  empty: { category: "자유", question: "직접 계를 만들어 볼까?" },
  earthMoon: { category: "궤도", question: "달은 지구를 어떻게 따라다닐까?" },
  solarMass: { category: "궤도", question: "태양이 두 배 무거우면 1년은?" },
  threeBody: { category: "혼돈", question: "세 별은 안정하게 돌 수 있을까?" },
  gravityAssist: { category: "탐사", question: "행성 옆을 지나면 왜 빨라질까?" },
  marsClimate: { category: "환경", question: "화성은 왜 추울까?" },
  stellarEvolution: { category: "별 진화", question: "태양이 늙으면 지구는?" },
  massiveDeath: { category: "별 진화", question: "별이 폭발하면 행성은?" },
  stellarLab: { category: "별 진화", question: "이 별의 일생 동안 행성은?" },
  blackHole: { category: "극한", question: "블랙홀 옆을 스치면?" },
  pulsar: { category: "극한", question: "기울어진 혜성 궤도는?" },
  ring: { category: "다체", question: "고리는 어떻게 유지될까?" },
  galaxy: { category: "다체", question: "두 은하가 만나면?" },
};
