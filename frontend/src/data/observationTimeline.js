import { skyPhase, sunAltitudeDeg } from "../utils/visibility";
import { locateSkyObject } from "./skyCatalog";
import { observerDayInfo, observerDayMs, observerSunAltitude, parentView } from "./observerDay";

const minutes = 1440;
const interval = 5;
export const skyPhaseColors = {
  day: "#557eb5", civil: "#b58580", nautical: "#625a8c", astronomical: "#383f70", night: "#202844",
};

export function daylightGradient(day, latitude, longitude) {
  const midnight = Date.parse(`${day}T00:00:00+09:00`);
  if (!Number.isFinite(midnight)) return "";
  const segments = [];
  for (let minute = 0; minute < minutes; minute += interval) {
    const altitude = sunAltitudeDeg(new Date(midnight + minute * 60000), latitude, longitude);
    const color = skyPhaseColors[skyPhase(altitude).key];
    const previous = segments.at(-1);
    if (previous?.color === color) previous.end = minute + interval;
    else segments.push({ color, start: minute, end: minute + interval });
  }
  return `linear-gradient(to right, ${segments.map(({ color, start, end }) =>
    `${color} ${start / 14.4}% ${end / 14.4}%`).join(", ")})`;
}

export function dailySkyEvents(day, site, object) {
  const midnight = Date.parse(`${day}T00:00:00+09:00`);
  if (!Number.isFinite(midnight) || !site || !object) return [];
  const events = [];
  let previous = null;
  let peak = null;
  for (let minute = 0; minute <= minutes; minute += interval) {
    const at = locateSkyObject(object, { ...site, date: new Date(midnight + minute * 60000) });
    if (!Number.isFinite(at?.altitude)) { previous = null; continue; }
    if (previous && (previous.altitude < 0) !== (at.altitude < 0)) {
      const crossing = minute - interval * at.altitude / (at.altitude - previous.altitude);
      if (crossing < minutes) events.push({ minute: Math.min(minutes - 1, Math.round(crossing)), label: at.altitude >= 0 ? "뜨는 시각" : "지는 시각" });
    }
    if (peak === null || at.altitude > peak.altitude) peak = { minute, altitude: at.altitude };
    previous = at;
  }
  if (peak && peak.minute > 0 && peak.minute < minutes) events.push({ minute: peak.minute, label: "남중" });
  return events.sort((a, b) => a.minute - b.minute);
}

// 지구가 아닌 관측지의 현지 하루(평균 태양일)를 같은 눈금(0~24시)으로 그린다. data/observerDay.js 참고.
const LOCAL_SAMPLES = 288;
const ECLIPSE_COLOR = "#3b1830";

/** 공기가 없는 천체는 박명 없이 낮(태양이 걸쳐 있으면 해돋이 색)과 밤만 있다. */
function localPhaseKey(altitude, atmosphere) {
  if (atmosphere) return skyPhase(altitude).key;
  if (altitude > 0.27) return "day";
  return altitude > -0.27 ? "civil" : "night";
}

/**
 * 현지 하루의 하늘 색 띠(CSS 그라디언트)와 모행성 식 구간.
 *
 * @returns {{gradient: string, eclipses: Array<{start: number, end: number}>}} 구간은 0~1(하루 비율)
 */
export function localDayBands(id, midnight, latitude, longitude) {
  const info = observerDayInfo(id);
  if (!info || !Number.isFinite(midnight)) return { gradient: "", eclipses: [] };
  const dayMs = observerDayMs(id);
  const segments = [];
  const eclipses = [];
  for (let index = 0; index < LOCAL_SAMPLES; index += 1) {
    const at = midnight + (dayMs * index) / LOCAL_SAMPLES;
    const altitude = observerSunAltitude(id, at, latitude, longitude);
    const eclipsed = info.parent && altitude > -0.27 && parentView(id, at, latitude, longitude)?.eclipsed;
    const color = eclipsed ? ECLIPSE_COLOR : skyPhaseColors[localPhaseKey(altitude, info.atmosphere)];
    const start = index / LOCAL_SAMPLES;
    const end = (index + 1) / LOCAL_SAMPLES;
    const previous = segments.at(-1);
    if (previous?.color === color) previous.end = end;
    else segments.push({ color, start, end });
    if (eclipsed) {
      const last = eclipses.at(-1);
      if (last && Math.abs(last.end - start) < 1e-9) last.end = end;
      else eclipses.push({ start, end });
    }
  }
  return {
    gradient: `linear-gradient(to right, ${segments.map(({ color, start, end }) =>
      `${color} ${(start * 100).toFixed(2)}% ${(end * 100).toFixed(2)}%`).join(", ")})`,
    eclipses,
  };
}

/**
 * 위성에서 본 모행성의 위상을 하루 동안 count개 지점에서 구한다.
 *
 * @returns {{visible: boolean, phases: Array<{at: number, fraction: number, waxing: boolean}>}|null}
 *   at 0~1(하루 비율). visible은 이 지점에서 모행성이 지평선 위로 보이는가.
 */
export function parentPhases(id, midnight, latitude, longitude, count = 9) {
  const info = observerDayInfo(id);
  if (!info?.parent || !Number.isFinite(midnight)) return null;
  const dayMs = observerDayMs(id);
  const view = parentView(id, midnight, latitude, longitude);
  const phases = Array.from({ length: count }, (_, index) => {
    const at = index / (count - 1);
    const ms = midnight + dayMs * at;
    const now = parentView(id, ms, latitude, longitude);
    const next = parentView(id, ms + dayMs / 200, latitude, longitude);
    return { at, fraction: now.fraction, waxing: next.fraction >= now.fraction };
  });
  return { visible: view.altitude > -view.angularRadius, phases };
}

/** 위상 아이콘(지름 2r)의 밝은 부분 SVG 경로. fraction 0 삭 ~ 1 망. */
export function phaseLitPath(fraction, waxing, r = 6) {
  const k = Math.min(1, Math.max(0, fraction));
  if (k < 0.01) return "";
  const rx = Math.abs(1 - 2 * k) * r;
  const side = waxing ? 1 : 0; // 차오를 때 오른쪽이 밝다
  const sweep = k > 0.5 ? side : 1 - side;
  return `M ${r} 0 A ${r} ${r} 0 0 ${side} ${r} ${2 * r} A ${rx} ${r} 0 0 ${sweep} ${r} 0 Z`;
}
