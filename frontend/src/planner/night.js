import { Equator, EquatorFromVector, Horizon, Illumination, MoonPhase, Observer, RotateVector, Rotation_EQJ_EQD, SearchRiseSet, SiderealTime, Spherical, VectorFromSphere } from "astronomy-engine";
import stars from "../data/constellationStars.json";
import { TARGET_NAMES_KO, VISIBILITY_RULES, compassName } from "../utils/visibility";
import { CONSTELLATIONS, FIXED, targetName, targetRule } from "./targets";

// 하룻밤(일몰~일출)의 하늘을 미리 계산한다. 오늘 밤 보드, 밤 타임라인, 하늘 돔이 같은 값을 쓴다.
// 화면 미리보기용이고, 저장하는 계획의 판정은 서버(JPL Horizons)가 한다.

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RAD = Math.PI / 180;
export const STEP_MINUTES = 10;
export const BODY_IDS = Object.keys(VISIBILITY_RULES);
const ENGINE = Object.fromEntries(BODY_IDS.map(id => [id, id[0].toUpperCase() + id.slice(1)]));

/** 처음 보는 사람이 가장 쉽게 볼 수 있는 장비와, 무엇이 보이는지 한 줄 */
export const TARGET_TIPS = {
  mercury: { equipment: "naked_eye", appeal: .7, text: "해 뜨기 전이나 진 뒤에 잠깐만 보여요" },
  venus: { equipment: "naked_eye", appeal: .95, text: "달 다음으로 밝아요" },
  moon: { equipment: "naked_eye", appeal: 1, text: "쌍안경이면 크레이터가 보여요" },
  mars: { equipment: "naked_eye", appeal: .8, text: "붉은빛 점으로 보여요" },
  jupiter: { equipment: "naked_eye", appeal: .95, text: "쌍안경이면 큰 위성 네 개가 보여요" },
  saturn: { equipment: "naked_eye", appeal: .9, text: "망원경이면 고리가 보여요" },
  uranus: { equipment: "binocular", appeal: .45, text: "쌍안경으로 흐린 별처럼 보여요" },
  neptune: { equipment: "telescope", appeal: .35, text: "망원경으로 푸른 점처럼 보여요" },
};
export const EQUIPMENT_NAMES = { naked_eye: "맨눈", binocular: "쌍안경", telescope: "망원경", camera: "카메라" };
const EQUIPMENT_RANK = { naked_eye: 0, binocular: 1, camera: 1, telescope: 2 };
/** 지금 고른 장비로 부족하면 그 천체에 맞는 장비를, 충분하면 고른 장비를 그대로 돌려준다. */
export const suitableEquipment = (id, current) => {
  // 별자리와 유성우는 넓게 봐야 해서 망원경보다 맨눈이 낫다.
  if (FIXED.has(id)) return current === "camera" ? current : "naked_eye";
  return EQUIPMENT_RANK[current] >= EQUIPMENT_RANK[TARGET_TIPS[id].equipment] ? current : TARGET_TIPS[id].equipment;
};
const tipOf = id => TARGET_TIPS[id] ?? { equipment: "naked_eye", appeal: FIXED.get(id).appeal ?? .8, text: FIXED.get(id).tip ?? "" };

function altAz(body, date, observer) {
  const { ra, dec } = Equator(body, date, observer, true, true);
  const { altitude, azimuth } = Horizon(date, observer, ra, dec, "normal");
  return { altitude, azimuth };
}
const validSite = (latitude, longitude) => Number.isFinite(latitude) && Number.isFinite(longitude);

/** 고정된 별자리의 방위·고도를 시각마다 돌려주는 함수. 좌표는 그날의 적도 좌표여야 한다. */
function fixedSky({ latitude, longitude, date }) {
  const sidereal = SiderealTime(date) * 15 + longitude;
  const sinLat = Math.sin(latitude * RAD);
  const cosLat = Math.cos(latitude * RAD);
  return ({ ra, dec }) => {
    const hour = (sidereal - ra) * RAD;
    const sinDec = Math.sin(dec * RAD);
    const cosDec = Math.cos(dec * RAD);
    const altitude = Math.asin(sinLat * sinDec + cosLat * cosDec * Math.cos(hour)) / RAD;
    const azimuth = Math.atan2(-cosDec * Math.sin(hour), sinDec * cosLat - cosDec * Math.cos(hour) * sinLat) / RAD;
    return { altitude, azimuth: (azimuth + 360) % 360 };
  };
}
/** J2000 좌표를 그날의 적도 좌표로 옮긴다. 하룻밤 동안은 한 번만 구하면 된다. */
function ofDate({ ra, dec }, date) {
  const place = EquatorFromVector(RotateVector(Rotation_EQJ_EQD(date), VectorFromSphere(new Spherical(dec, ra, 1), date)));
  return { ra: place.ra * 15, dec: place.dec };
}

/**
 * at이 들어 있는 밤(낮이면 다가오는 밤)에서 offset일 뒤의 일몰과 일출. 해가 지거나 뜨지 않는 곳이면 그 값이 null이다.
 * @returns {{sunset: Date|null, sunrise: Date|null}}
 */
export function nightBounds({ latitude, longitude, at = new Date(), offset = 0 }) {
  const observer = new Observer(latitude, longitude, 0);
  const find = (direction, from, days) => SearchRiseSet("Sun", observer, direction, from, days)?.date ?? null;
  const moment = new Date(at);
  let sunset = altAz("Sun", moment, observer).altitude < -.3 ? find(-1, moment, -1) : find(-1, moment, 1);
  if (sunset && offset) sunset = find(-1, new Date(sunset.getTime() + offset * DAY - HOUR), 1);
  return { sunset, sunrise: sunset && find(1, sunset, 1) };
}

/**
 * 밤 하나를 10분 간격으로 계산한다. 앞뒤로 30분의 낮을 더해 해 질 녘과 해 뜰 녘까지 보여 준다.
 * range를 주면 밤 대신 그 구간을 계산한다(낮에도 찍을 수 있는 달 사진처럼 추천 시각이 밤 밖에 있을 때).
 * @returns {null|{latitude: number, longitude: number, sunset: Date|null, sunrise: Date|null, start: number, end: number,
 *   times: number[], sun: number[], moonFraction: number, bodies: Record<string, {altitude: number[], azimuth: number[]}>}}
 */
export function buildNight({ latitude, longitude, at = new Date(), offset = 0, range = null }) {
  if (!validSite(latitude, longitude)) return null;
  const { sunset, sunrise } = range ? { sunset: null, sunrise: null } : nightBounds({ latitude, longitude, at, offset });
  const step = STEP_MINUTES * MINUTE;
  const from = range ? range.start : sunset ? sunset.getTime() - 30 * MINUTE : new Date(at).getTime() + offset * DAY;
  const start = Math.floor(from / step) * step;
  const end = Math.ceil((range ? Math.max(range.end, start + 2 * step) : sunrise ? sunrise.getTime() + 30 * MINUTE : start + DAY) / step) * step;
  const observer = new Observer(latitude, longitude, 0);
  const night = { latitude, longitude, sunset, sunrise, start, end, times: [], sun: [],
    bodies: Object.fromEntries([...BODY_IDS, ...FIXED.keys()].map(id => [id, { altitude: [], azimuth: [] }])) };
  const fixed = [...FIXED.values()].map(item => [item.id, ofDate(item, new Date((start + end) / 2))]);
  const push = (id, { altitude, azimuth }) => {
    night.bodies[id].altitude.push(altitude);
    night.bodies[id].azimuth.push(azimuth);
  };
  for (let time = start; time <= end; time += step) {
    const date = new Date(time);
    night.times.push(time);
    night.sun.push(altAz("Sun", date, observer).altitude);
    for (const id of BODY_IDS) push(id, altAz(ENGINE[id], date, observer));
    const place = fixedSky({ latitude, longitude, date });
    for (const [id, row] of fixed) push(id, place(row));
  }
  night.moonFraction = Illumination("Moon", new Date((start + end) / 2)).phase_fraction;
  return night;
}

/** 밤을 통째로 계산하지 않고 한 시각의 방향과 높이만 구한다. 모르는 대상이면 null */
export function placeAt({ latitude, longitude, time, id }) {
  if (!validSite(latitude, longitude)) return null;
  const date = new Date(time);
  if (FIXED.has(id)) return fixedSky({ latitude, longitude, date })(ofDate(FIXED.get(id), date));
  return ENGINE[id] ? altAz(ENGINE[id], date, new Observer(latitude, longitude, 0)) : null;
}

const mix = (a, b, ratio) => a + (b - a) * ratio;
function position(night, time) {
  const at = Math.min(night.times.length - 1, Math.max(0, (time - night.start) / (STEP_MINUTES * MINUTE)));
  const index = Math.min(night.times.length - 2, Math.floor(at));
  return [index, at - index];
}
/** 밤 안의 한 시각에 천체가 있는 곳 */
export function locate(night, id, time) {
  const [index, ratio] = position(night, time);
  const { altitude, azimuth } = night.bodies[id];
  const turn = ((azimuth[index + 1] - azimuth[index] + 540) % 360) - 180;
  return { altitude: mix(altitude[index], altitude[index + 1], ratio), azimuth: (azimuth[index] + turn * ratio + 360) % 360 };
}
export function sunAt(night, time) {
  const [index, ratio] = position(night, time);
  return mix(night.sun[index], night.sun[index + 1], ratio);
}

/** 그 시각에 가장 가까운 예보. 한 시간 넘게 떨어져 있으면 없는 것으로 본다. */
export function weatherAt(hours, time) {
  let nearest = null;
  let gap = HOUR + 1;
  for (const hour of hours ?? []) {
    const distance = Math.abs(Date.parse(hour.time) - time);
    if (distance < gap) { nearest = hour; gap = distance; }
  }
  return nearest;
}

/** 달빛이 하늘을 밝히는 정도(0~1). 서버 backend/planner/rules.py moonlight()와 같은 식이다. */
export function moonGlow(moon, fraction, target) {
  if (!(moon.altitude > 0)) return 0;
  let glow = fraction ** 2 * Math.sqrt(Math.sin(moon.altitude * RAD));
  const cosine = Math.sin(target.altitude * RAD) * Math.sin(moon.altitude * RAD) +
    Math.cos(target.altitude * RAD) * Math.cos(moon.altitude * RAD) * Math.cos((target.azimuth - moon.azimuth) * RAD);
  const separation = Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD;
  if (separation < 30) glow *= 1 + (30 - separation) / 30;
  return Math.min(1, glow);
}

/** 관측 적합도(0~100). 서버 backend/planner/evaluator.py suitability()와 같은 식이고, 보이지 않는 시각은 0이다. */
export function scoreAt(night, id, time, hours) {
  const rule = targetRule(id);
  const target = locate(night, id, time);
  const sun = sunAt(night, time);
  if (target.altitude < rule.minAltitude || sun > rule.maxSunAltitude) return 0;
  const weather = weatherAt(hours, time);
  const parts = [[Math.sin(target.altitude * RAD), 50], [Math.min(1, -sun / rule.fullDark), 20]];
  if (Number.isFinite(weather?.cloud_cover_pct)) parts.push([1 - weather.cloud_cover_pct / 100, 25]);
  if (Number.isFinite(weather?.precipitation_probability_pct)) parts.push([1 - weather.precipitation_probability_pct / 100, 5]);
  const base = parts.reduce((sum, [value, weight]) => sum + value * weight, 0) / parts.reduce((sum, [, weight]) => sum + weight, 0);
  const glow = id === "moon" ? 0 : moonGlow(locate(night, "moon", time), night.moonFraction, target);
  return Math.round(100 * base * (1 - rule.moonSensitivity * glow));
}

/** 하늘 조건(고도·어둡기)만으로 천체가 보이는 구간. 서버가 받지 않는 짧은 구간은 뺀다. */
export function bodyWindows(night, id) {
  const rule = targetRule(id);
  const windows = [];
  let first = -1;
  night.times.forEach((time, index) => {
    const visible = night.bodies[id].altitude[index] >= rule.minAltitude && night.sun[index] <= rule.maxSunAltitude;
    if (visible && first < 0) first = index;
    const last = visible ? index : index - 1;
    if (first >= 0 && (!visible || index === night.times.length - 1)) {
      if (night.times[last] - night.times[first] >= rule.minMinutes * MINUTE) windows.push({ start: night.times[first], end: night.times[last] });
      first = -1;
    }
  });
  return windows;
}

function hiddenReason(night, id) {
  if (id === "moon" && night.moonFraction < .03) return "그믐 무렵이라 거의 보이지 않아요";
  const rule = targetRule(id);
  const dark = night.bodies[id].altitude.filter((_, index) => night.sun[index] <= rule.maxSunAltitude);
  const peak = Math.max(-90, ...dark);
  if (peak <= 0) return "어두운 동안에는 지평선 아래에 있어요";
  if (peak < rule.minAltitude) return `가장 높아도 ${Math.round(peak)}°라 너무 낮아요`;
  return "볼 수 있는 시간이 너무 짧아요";
}

/**
 * 그 밤에 볼 만한 천체를 좋은 순서로, 볼 수 없는 천체는 이유와 함께 돌려준다.
 * now를 주면 이미 지나간 시각은 빼고 고른다. ids에 별자리를 주면 별자리 중에서 고른다.
 */
export function nightPicks(night, hours, now = -Infinity, ids = BODY_IDS) {
  const picks = [];
  const hidden = [];
  for (const id of ids) {
    const all = id === "moon" && night.moonFraction < .03 ? [] : bodyWindows(night, id);
    const windows = all.map(window => ({ ...window, start: Math.max(window.start, now) })).filter(window => window.end - window.start >= 30 * MINUTE);
    if (!windows.length) {
      hidden.push({ id, name: targetName(id), reason: all.length ? "오늘 밤 볼 수 있는 시간이 지났어요" : hiddenReason(night, id) });
      continue;
    }
    let best = null;
    for (const window of windows) {
      for (let time = window.start; time <= window.end; time += STEP_MINUTES * MINUTE) {
        const score = scoreAt(night, id, time, hours);
        if (!best || score > best.score) best = { time, score, window };
      }
    }
    const tip = tipOf(id);
    // 별자리는 밤새 떠 있는 일이 많다. 가장 높은 새벽보다, 거의 같은 만큼 잘 보이는 이른 시각을 권한다.
    let late = 0;
    if (ids !== BODY_IDS && FIXED.get(id)?.lines) {
      search: for (const window of windows) {
        for (let time = window.start; time <= window.end; time += STEP_MINUTES * MINUTE) {
          const score = scoreAt(night, id, time, hours);
          if (score >= best.score * .85) { best = { time, score, window }; break search; }
        }
      }
      late = Math.max(0, best.time - night.start) / HOUR;
    }
    picks.push({ id, name: targetName(id), windows, window: best.window, best: best.time, score: best.score,
      ...locate(night, id, best.time), ...tip, rank: best.score * tip.appeal ** (FIXED.get(id)?.lines ? 2 : 1) * (1 - .02 * late) });
  }
  picks.sort((a, b) => b.rank - a.rank);
  return { picks, hidden };
}

export const CONSTELLATION_IDS = CONSTELLATIONS.map(item => item.id);

/** 하늘이 완전히 어두운 구간(태양 -18° 이하). 여름 고위도처럼 없으면 null */
export function darkSpan(night) {
  const first = night.sun.findIndex(value => value <= -18);
  if (first < 0) return null;
  return { start: night.times[first], end: night.times[night.sun.findLastIndex(value => value <= -18)] };
}

/** 하늘이 어두운 동안(태양 -6° 이하)의 예보를 한 줄로 */
export function skyVerdict(night, hours) {
  const dark = (hours ?? []).filter(hour => {
    const time = Date.parse(hour.time);
    return time >= night.start && time <= night.end && sunAt(night, time) <= -6;
  });
  if (!dark.length) return { key: "unknown", text: "아직 예보를 확인하지 못했어요", cloud: null, rain: null };
  const cloud = Math.round(dark.reduce((sum, hour) => sum + hour.cloud_cover_pct, 0) / dark.length);
  const rain = Math.max(...dark.map(hour => hour.precipitation_probability_pct));
  const [key, text] = rain > 50 ? ["rain", "비나 눈이 올 수 있어요"]
    : cloud <= 25 ? ["clear", "맑아서 별 보기 좋아요"]
      : cloud <= 60 ? ["partly", "구름 사이로 볼 수 있어요"]
        : cloud <= 80 ? ["mostly", "구름이 많은 편이에요"]
          : ["cloudy", "구름이 많아서 보기 어려워요"];
  return { key, text, cloud, rain };
}

/** "남동쪽, 고도 41°(주먹 4개 높이)". 팔을 뻗은 주먹 하나가 약 10°다. */
export function pointingText({ altitude, azimuth }) {
  if (altitude < 0) return "지평선 아래";
  const fists = Math.round(altitude / 10);
  const height = altitude >= 75 ? "거의 머리 위" : fists < 1 ? "지평선 바로 위" : `주먹 ${fists}개 높이`;
  return `${compassName(azimuth)}쪽, 고도 ${Math.round(altitude)}°(${height})`;
}

// ── 하늘 돔 ─────────────────────────────────────────────────────────────

// 알아보기 쉬운 별자리와 별 무리를 잇는 선(히파르코스 번호). 좌표는 constellationStars.json에서 읽는다.
const FIGURES = [
  { name: "오리온", id: "con:Orion", chain: [27989, 25336, 25930, 24436, 27366, 26727, 27989] },
  { name: "", chain: [25930, 26311, 26727] },
  { name: "북두칠성", id: "con:Ursa Major", chain: [67301, 65378, 62956, 59774, 58001, 53910, 54061, 59774] },
  { name: "카시오페이아", id: "con:Cassiopeia", chain: [8886, 6686, 4427, 3179, 746] },
  { name: "백조", id: "con:Cygnus", chain: [102098, 100453, 97165] },
  { name: "", chain: [100453, 102488] },
  { name: "사자", id: "con:Leo", chain: [49669, 49583, 50583, 50335, 48455, 47908] },
  { name: "", chain: [50583, 54872, 57632, 54879, 49669] },
  { name: "페가수스", id: "con:Pegasus", chain: [677, 1067, 113963, 113881, 677] },
  { name: "전갈", id: "con:Scorpius", chain: [78401, 80763, 81266, 82396] },
];
const BRIGHT = [
  [32349, "시리우스"], [69673, "아르크투루스"], [91262, "직녀성"], [24608, "카펠라"], [24436, "리겔"], [37279, "프로키온"],
  [27989, "베텔게우스"], [97649, "견우성"], [21421, "알데바란"], [65474, "스피카"], [80763, "안타레스"], [37826, "폴룩스"],
  [113368, "포말하우트"], [102098, "데네브"], [49669, "레굴루스"], [11767, "북극성"], [30438, "카노푸스"], [7588, "아케르나르"],
];
const STAR_ROWS = new Map(stars.stars.map(([hip, ra, dec]) => [hip, { ra, dec }]));
const bright = new Set(BRIGHT.map(([hip]) => hip));

/** 돔 위의 자리. 반지름 1인 원의 가운데가 머리 위, 위가 북쪽이고 올려다본 모습이라 왼쪽이 동쪽이다. */
export function domePoint({ altitude, azimuth }) {
  const radius = (90 - altitude) / 90;
  return { x: -radius * Math.sin(azimuth * RAD), y: -radius * Math.cos(azimuth * RAD) };
}

/** 한 시각의 하늘 전체: 태양 고도, 태양계 천체, 별, 별자리 선. 지평선 아래는 뺀다. targetId가 별자리나 유성우면 그 모양을 따로 준다. */
export function skyAt({ latitude, longitude, time, targetId = "" }) {
  const date = new Date(time);
  const observer = new Observer(latitude, longitude, 0);
  const place = fixedSky({ latitude, longitude, date });
  const placed = new Map([...STAR_ROWS].map(([hip, row]) => [hip, place(row)]));
  const up = hip => placed.get(hip)?.altitude > 0;
  const segments = chains => chains.flatMap(chain => chain.slice(1).flatMap((hip, index) =>
    up(hip) && up(chain[index]) ? [[domePoint(placed.get(chain[index])), domePoint(placed.get(hip))]] : []));
  const picked = FIXED.get(targetId);
  const centre = picked && place(ofDate(picked, date));
  return {
    // 고른 별자리의 선, 또는 유성우의 복사점(lines가 비어 있다)
    target: centre?.altitude > 0 ? { name: picked.name, ...domePoint(centre), lines: segments(picked.lines ?? []) } : null,
    sun: altAz("Sun", date, observer).altitude,
    moon: { fraction: Illumination("Moon", date).phase_fraction, waxing: MoonPhase(date) < 180 },
    bodies: BODY_IDS.map(id => ({ id, name: TARGET_NAMES_KO[id], ...altAz(ENGINE[id], date, observer) })).filter(body => body.altitude > 0),
    faint: [...placed].filter(([hip, row]) => row.altitude > 0 && !bright.has(hip)).map(([, row]) => domePoint(row)),
    bright: BRIGHT.filter(([hip]) => up(hip)).map(([hip, name]) => ({ name, ...domePoint(placed.get(hip)) })),
    lines: segments(FIGURES.map(({ chain }) => chain)),
    figures: FIGURES.filter(({ name, id, chain }) => name && id !== targetId && chain.every(up)).map(({ name, chain }) => {
      const points = chain.map(hip => domePoint(placed.get(hip)));
      return { name, x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: Math.max(...points.map(point => point.y)) };
    }),
  };
}

/** 태양 고도에 맞는 하늘색 */
const SKY_STOPS = [[-18, [7, 10, 24]], [-12, [16, 24, 52]], [-6, [38, 52, 98]], [-2, [112, 88, 122]], [0, [196, 124, 102]], [6, [122, 162, 204]]];
export function skyColor(sun) {
  const upper = SKY_STOPS.findIndex(([altitude]) => altitude >= sun);
  if (upper === 0) return `rgb(${SKY_STOPS[0][1].join(" ")})`;
  if (upper < 0) return `rgb(${SKY_STOPS.at(-1)[1].join(" ")})`;
  const [low, a] = SKY_STOPS[upper - 1];
  const [high, b] = SKY_STOPS[upper];
  return `rgb(${a.map((value, index) => Math.round(mix(value, b[index], (sun - low) / (high - low)))).join(" ")})`;
}

const clockFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" });
const keyFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
export const clockOf = time => clockFormat.format(new Date(time));
export const dayOf = time => dayFormat.format(new Date(time));
export const dayKey = time => keyFormat.format(new Date(time));
