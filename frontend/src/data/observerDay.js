// 지구가 아닌 관측지(수성·금성·화성·달·위성·명왕성·카론)의 "현지 하루".
//
// 천구 엔진과 같은 IAU WGCCRE 자전 모델(극 α0·δ0, 본초자오선 W = W0 + Ẇ·d)로 천체 고정 좌표를 세우고,
// 태양 방향(천체가 도는 행성의 태양 중심 위치의 반대 방향)을 그 좌표로 옮겨 태양 직하점 경도를 구한다.
// - 진태양시: 실제 태양 직하점 경도에서 바로 구한다(수성처럼 고르지 않다).
// - 평균 태양시: 태양의 겉보기 경도를 공전 한 바퀴에 걸쳐 고르게 만든 값으로 구한다(화성의 LMST와 같은 방식).
//   타임라인 눈금과 하루 경계는 평균 태양시를 쓴다(하루 길이가 늘 같다).
// - 위성은 거의 조석 고정이라 본초자오선(경도 0)이 모행성 쪽을 향한다. 이를 써서 모행성의 위상과 식(태양이
//   모행성 뒤로 숨는 구간)을 위성 궤도 없이 구한다. 주기 항(극의 작은 흔들림)은 뺐다.

import { Body, HelioVector, MakeTime } from "astronomy-engine";

const DEG = Math.PI / 180;
const DAY_MS = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);

// [극 α0, α1(세기당), 극 δ0, δ1, W0, Ẇ(도/일), 반지름 km]
const PLANET = {
  mercury: { label: "수성", helio: Body.Mercury, pole: [281.0103, -0.0328, 61.4155, -0.0049], w: [329.5988, 6.1385108], radiusKm: 2439.7, orbitDays: 87.969 },
  venus: { label: "금성", helio: Body.Venus, pole: [272.76, 0, 67.16, 0], w: [160.2, -1.4813688], radiusKm: 6051.8, orbitDays: 224.701, atmosphere: true },
  mars: { label: "화성", helio: Body.Mars, pole: [317.269202, -0.10927547, 54.432516, -0.05827105], w: [176.049863, 350.891982443297], radiusKm: 3389.5, orbitDays: 686.98, atmosphere: true, dayName: "솔" },
  pluto: { label: "명왕성", helio: Body.Pluto, pole: [132.993, 0, -6.163, 0], w: [302.695, 56.3625225], radiusKm: 1188.3, orbitDays: 90560 },
};
const SYSTEM = {
  earth: { label: "지구", helio: Body.Earth, radiusKm: 6371, orbitDays: 365.256 },
  mars: { label: "화성", helio: Body.Mars, radiusKm: 3389.5, orbitDays: 686.98 },
  jupiter: { label: "목성", helio: Body.Jupiter, radiusKm: 69911, orbitDays: 4332.59 },
  saturn: { label: "토성", helio: Body.Saturn, radiusKm: 58232, orbitDays: 10759.22 },
  uranus: { label: "천왕성", helio: Body.Uranus, radiusKm: 25362, orbitDays: 30688.5 },
  neptune: { label: "해왕성", helio: Body.Neptune, radiusKm: 24622, orbitDays: 60182 },
  pluto: { label: "명왕성", helio: Body.Pluto, radiusKm: 1188.3, orbitDays: 90560 },
};
const SATURN_POLE = [40.66, -0.036, 83.52, -0.004];
const URANUS_POLE = [257.43, 0, -15.1, 0];
const JUPITER_POLE = (ra, dec) => [ra, -0.009, dec, 0.003];
// [이름, 모행성, 극, W, 반지름 km, 궤도 장반경 km]
const MOONS = [
  ["moon", "달", "earth", [269.9949, 0.0031, 66.5392, 0.013], [38.3213, 13.17635815], 1737.4, 384400],
  ["phobos", "포보스", "mars", [317.67071657, -0.10844326, 52.88627266, -0.06134706], [35.1877444, 1128.84475928], 11.1, 9376],
  ["deimos", "데이모스", "mars", [316.65705808, -0.10518014, 53.50992033, -0.05979094], [79.39932954, 285.16188899], 6.2, 23463],
  ["io", "이오", "jupiter", JUPITER_POLE(268.05, 64.5), [200.39, 203.4889538], 1821.6, 421700],
  ["europa", "유로파", "jupiter", JUPITER_POLE(268.08, 64.51), [36.022, 101.3747235], 1560.8, 671034],
  ["ganymede", "가니메데", "jupiter", JUPITER_POLE(268.2, 64.57), [44.064, 50.3176081], 2634.1, 1070412],
  ["callisto", "칼리스토", "jupiter", JUPITER_POLE(268.72, 64.83), [259.51, 21.5710715], 2410.3, 1882709],
  ["mimas", "미마스", "saturn", SATURN_POLE, [333.46, 381.994555], 198.2, 185539],
  ["enceladus", "엔셀라두스", "saturn", SATURN_POLE, [6.32, 262.7318996], 252.1, 237948],
  ["tethys", "테티스", "saturn", SATURN_POLE, [8.95, 190.6979085], 531.1, 294619],
  ["dione", "디온", "saturn", SATURN_POLE, [357.6, 131.5349316], 561.4, 377396],
  ["rhea", "레아", "saturn", [40.38, -0.036, 83.55, -0.004], [235.16, 79.6900478], 763.8, 527108],
  ["titan", "타이탄", "saturn", [39.4827, 0, 83.4279, 0], [186.5855, 22.5769768], 2574.7, 1221870, true],
  ["iapetus", "이아페투스", "saturn", [318.16, -3.949, 75.03, -1.143], [355.2, 4.5379572], 734.5, 3560820],
  ["miranda", "미란다", "uranus", [257.43, 0, -15.08, 0], [30.7, -254.6906892], 235.8, 129390],
  ["ariel", "아리엘", "uranus", URANUS_POLE, [156.22, -142.8356681], 578.9, 191020],
  ["umbriel", "움브리엘", "uranus", URANUS_POLE, [108.05, -86.8688923], 584.7, 266000],
  ["titania", "티타니아", "uranus", URANUS_POLE, [77.74, -41.3514316], 788.9, 436300],
  ["oberon", "오베론", "uranus", URANUS_POLE, [6.77, -26.7394932], 761.4, 583519],
  ["triton", "트리톤", "neptune", [299.36, 0, 41.17, 0], [296.53, -61.2572637], 1353.4, 354759],
  ["charon", "카론", "pluto", [132.993, 0, -6.163, 0], [122.695, 56.3625225], 606, 19591],
];

// 극의 흔들림이 큰 위성의 주기 항(WGCCRE 2015). T는 J2000부터의 율리우스 세기. [Δα, Δδ, ΔW] 도.
// 천구 엔진이 주항만 쓰는 위성(미마스·엔셀라두스·미란다·아리엘·움브리엘, atlasSky.js MISSING_MERIDIANS)은
// 엔진과 같게 주기 항을 넣지 않는다.
const sinSum = (angle, coefficients) => coefficients.reduce((sum, c, i) => sum + c * Math.sin((i + 1) * angle), 0);
const cosSum = (angle, coefficients) => coefficients.reduce((sum, c, i) => sum + c * Math.cos((i + 1) * angle), 0);
const PERIODIC = {
  triton(t) {
    const n7 = (177.85 + 52.316 * t) * DEG;
    return [
      sinSum(n7, [-32.35, -6.28, -2.08, -0.74, -0.28, -0.11, -0.07, -0.02, -0.01]),
      cosSum(n7, [22.55, 2.1, 0.55, 0.16, 0.05, 0.02, 0.01]),
      sinSum(n7, [22.25, 6.73, 2.05, 0.74, 0.28, 0.11, 0.05, 0.02, 0.01]),
    ];
  },
};

const MODELS = {
  ...PLANET,
  ...Object.fromEntries(MOONS.map(([id, label, system, pole, w, radiusKm, orbitKm, atmosphere]) => [id, {
    label, pole, w, radiusKm, atmosphere: Boolean(atmosphere), periodic: PERIODIC[id],
    helio: SYSTEM[system].helio, orbitDays: SYSTEM[system].orbitDays,
    parent: { id: system, label: SYSTEM[system].label, radiusKm: SYSTEM[system].radiusKm, orbitKm },
  }])),
};

const wrap360 = (value) => ((value % 360) + 360) % 360;
const wrap180 = (value) => wrap360(value + 180) - 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };

function frame(model, ms) {
  const d = (ms - J2000_MS) / DAY_MS;
  const t = d / 36525;
  const [ra0, ra1, dec0, dec1] = model.pole;
  const [dRa, dDec, dW] = model.periodic?.(t) ?? [0, 0, 0];
  const ra = (ra0 + ra1 * t + dRa) * DEG;
  const dec = (dec0 + dec1 * t + dDec) * DEG;
  const pole = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  const node = [-Math.sin(ra), Math.cos(ra), 0];
  return { pole, node, side: cross(pole, node), w: model.w[0] + model.w[1] * d + dW };
}

function sunDirection(model, ms) {
  const v = HelioVector(model.helio, MakeTime(new Date(ms)));
  return unit([-v.x, -v.y, -v.z]);
}

/** 태양까지 거리(AU). */
function sunDistanceAu(model, ms) {
  const v = HelioVector(model.helio, MakeTime(new Date(ms)));
  return Math.hypot(v.x, v.y, v.z);
}

/** 태양의 겉보기 경도(극 둘레, 적도 승교점 기준)와 적위(도). */
function sunInFrame(model, ms) {
  const { pole, node, side, w } = frame(model, ms);
  const sun = sunDirection(model, ms);
  return {
    along: Math.atan2(dot(sun, side), dot(sun, node)) / DEG,
    declination: Math.asin(Math.max(-1, Math.min(1, dot(sun, pole)))) / DEG,
    w,
  };
}

const prepared = new Map();
function prepare(id) {
  if (prepared.has(id)) return prepared.get(id);
  const model = MODELS[id];
  if (!model) return null;
  // 공전 한 바퀴를 고르게 훑어 태양 겉보기 경도의 평균 운동(방향과 위상)을 구한다.
  const samples = 240;
  const span = model.orbitDays * DAY_MS;
  const start = J2000_MS - span / 2;
  const along = [];
  for (let i = 0; i < samples; i += 1) along.push(sunInFrame(model, start + (span * i) / samples).along);
  let travelled = 0;
  for (let i = 1; i < samples; i += 1) travelled += wrap180(along[i] - along[i - 1]);
  const rate = Math.sign(travelled) * 360 / model.orbitDays; // 도/일
  let x = 0;
  let y = 0;
  for (let i = 0; i < samples; i += 1) {
    const days = (start + (span * i) / samples - J2000_MS) / DAY_MS;
    const phase = (along[i] - rate * days) * DEG;
    x += Math.cos(phase);
    y += Math.sin(phase);
  }
  const synodicRate = model.w[1] - rate; // 도/일, 직하점 경도가 줄어드는 빠르기
  const result = {
    id, model, rate, along0: Math.atan2(y, x) / DEG,
    sign: Math.sign(synodicRate),
    dayMs: (360 / Math.abs(synodicRate)) * DAY_MS,
  };
  prepared.set(id, result);
  return result;
}

/** 이 관측지의 현지 하루를 다룰 수 있는가(지구는 KST를 그대로 쓴다). */
export const hasObserverDay = (id) => id !== "earth" && Boolean(MODELS[id]);
/** 지구가 아닌 천체 가운데 대기가 있는 곳(금성·화성·타이탄). 천구 조작부의 구름 버튼이 '대기'가 된다. */
export const hasAtmosphere = (id) => id !== "earth" && Boolean(MODELS[id]?.atmosphere);

/** 현지 하루 길이(ms). 평균 태양일. */
export function observerDayMs(id) {
  return prepare(id)?.dayMs ?? DAY_MS;
}

/** 관측지 이름과 하루 이름(화성은 "솔"). */
export function observerDayInfo(id) {
  const model = MODELS[id];
  if (!model || id === "earth") return null;
  return { label: model.label, dayName: model.dayName ?? "하루", parent: model.parent ?? null, atmosphere: Boolean(model.atmosphere) };
}

function meanSubsolarLongitude(day, ms) {
  const d = (ms - J2000_MS) / DAY_MS;
  // 주기 항(트리톤 등)은 수백 년 주기로 천천히 바뀌므로 평균 태양시에도 넣는다
  return wrap360(day.along0 + day.rate * d - frame(day.model, ms).w);
}

function hoursFrom(day, longitude, subsolar) {
  return wrap360(180 + day.sign * (longitude - subsolar)) / 15;
}

/** 현지 평균 태양시(시, 0~24). 경도는 동경 양수. */
export function localMeanHours(id, ms, longitude) {
  const day = prepare(id);
  return day ? hoursFrom(day, longitude, meanSubsolarLongitude(day, ms)) : null;
}

/** 현지 진태양시(시, 0~24). */
export function localTrueHours(id, ms, longitude) {
  const day = prepare(id);
  if (!day) return null;
  const sun = sunInFrame(day.model, ms);
  return hoursFrom(day, longitude, wrap360(sun.along - sun.w));
}

/** ms가 속한 현지 하루의 자정(평균 태양시 0시) 시각(ms). */
export function localMidnight(id, ms, longitude) {
  const day = prepare(id);
  if (!day) return null;
  return ms - (localMeanHours(id, ms, longitude) / 24) * day.dayMs;
}

/** 이 시각 이 지점의 태양 고도(도, 태양 중심). */
export function observerSunAltitude(id, ms, latitude, longitude) {
  const day = prepare(id);
  if (!day) return null;
  const sun = sunInFrame(day.model, ms);
  const hourAngle = (longitude - wrap360(sun.along - sun.w)) * DEG;
  const phi = latitude * DEG;
  const delta = sun.declination * DEG;
  const sine = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(hourAngle);
  return Math.asin(Math.max(-1, Math.min(1, sine))) / DEG;
}

/**
 * 위성에서 본 모행성. 본초자오선이 모행성을 향한다고 보고(조석 고정) 위상·식·지평선 위 여부를 구한다.
 *
 * @returns {{fraction: number, eclipsed: boolean, altitude: number}|null}
 *   fraction 모행성의 밝은 면 비율(0 삭 ~ 1 망), eclipsed 태양이 모행성 뒤에 숨었는가, altitude 이 지점에서 본 모행성 고도(도)
 */
export function parentView(id, ms, latitude, longitude) {
  const day = prepare(id);
  const parent = day?.model.parent;
  if (!parent) return null;
  const { pole, node, side, w } = frame(day.model, ms);
  const toward = [0, 1, 2].map((i) => node[i] * Math.cos(w * DEG) + side[i] * Math.sin(w * DEG));
  const sun = sunDirection(day.model, ms);
  const cosine = dot(sun, toward);
  const parentRadius = Math.asin(Math.min(1, parent.radiusKm / parent.orbitKm));
  const sunRadius = (0.2666 * DEG) / Math.max(0.3, sunDistanceAu(day.model, ms));
  const eclipsed = Math.acos(Math.max(-1, Math.min(1, cosine))) < parentRadius - sunRadius * 0.5;
  // 이 지점의 천정 방향과 모행성 중심 방향
  const phi = latitude * DEG;
  const lambda = longitude * DEG;
  const zenith = [0, 1, 2].map((i) =>
    Math.cos(phi) * (Math.cos(lambda) * toward[i] + Math.sin(lambda) * cross(pole, toward)[i]) + Math.sin(phi) * pole[i]);
  const ratio = day.model.radiusKm / parent.orbitKm;
  const line = [0, 1, 2].map((i) => toward[i] - ratio * zenith[i]);
  const altitude = Math.asin(Math.max(-1, Math.min(1, dot(unit(line), zenith)))) / DEG;
  return { fraction: (1 - cosine) / 2, eclipsed, altitude, angularRadius: parentRadius / DEG };
}

/** 하루를 count개로 나눈 표본(평균 태양시 기준). */
export function sampleObserverDay(id, midnightMs, count, sample) {
  const dayMs = observerDayMs(id);
  return Array.from({ length: count }, (_, index) => sample(midnightMs + (dayMs * index) / count, index));
}

/** 하루 길이를 사람이 읽는 말로(예: "지구 175.9일", "지구 24시간 39분"). */
export function formatDayLength(dayMs) {
  const hours = dayMs / 3600000;
  if (hours >= 72) return `지구 ${(hours / 24).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}일`;
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  return `지구 ${whole}시간${minutes ? ` ${minutes}분` : ""}`;
}
