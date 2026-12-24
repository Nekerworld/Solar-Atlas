import { SearchLunarEclipse } from "astronomy-engine";
import { hasCoordinates } from "./maps";
import { STEP_MINUTES, bodyWindows, buildNight, locate, scoreAt, weatherAt } from "./night";
import { isShower, targetRule } from "./targets";

// 저장한 계획의 예보 판정과 대체 날짜. 기준은 서버(backend/planner/config.py, evaluator.py)와 같다.
export const CLOUD_MAX = 50;
export const RAIN_MAX = 30;

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const STEP = STEP_MINUTES * MINUTE;

/** 그 시각의 예보가 기준 안이면 true, 넘으면 false, 예보가 없으면 null */
export function clearAt(hours, time) {
  const hour = weatherAt(hours, time);
  const cloud = hour?.cloud_cover_pct;
  const rain = hour?.precipitation_probability_pct;
  if (cloud > CLOUD_MAX || rain > RAIN_MAX) return false;
  return Number.isFinite(cloud) && Number.isFinite(rain) ? true : null;
}

const startOf = item => Date.parse(item.observation_start);
const endOf = item => Date.parse(item.observation_end);
/** 이어서 맑아야 하는 시간. 코스의 한 구간은 짧아서 그 시간 내내, 하나만 보는 계획은 천체마다 정한 최소 시간만큼 본다. */
const needed = (plan, item) => {
  const span = endOf(item) - startOf(item);
  return plan.items.length > 1 ? span : Math.min(span, targetRule(item.target_id).minMinutes * MINUTE);
};

/** 저장한 시간대의 예보: good(볼 수 있음), bad(보기 어려움), unknown(예보가 모자람)과 평균 구름, 최고 강수 확률 */
export function judgeItem(plan, item, hours) {
  const [start, end] = [startOf(item), endOf(item)];
  const longest = { clear: -1, open: -1 };
  const from = { clear: null, open: null };
  const used = new Set();
  for (let time = start; ; time = Math.min(time + STEP, end)) {
    const clear = clearAt(hours, time);
    const hour = weatherAt(hours, time);
    if (hour) used.add(hour);
    for (const [key, ok] of [["clear", clear === true], ["open", clear !== false]]) {
      from[key] = ok ? from[key] ?? time : null;
      if (ok) longest[key] = Math.max(longest[key], time - from[key]);
    }
    if (time >= end) break;
  }
  const need = needed(plan, item);
  const rows = [...used];
  const clouds = rows.map(row => row.cloud_cover_pct).filter(Number.isFinite);
  const rains = rows.map(row => row.precipitation_probability_pct).filter(Number.isFinite);
  return {
    status: longest.clear >= need ? "good" : longest.open >= need ? "unknown" : "bad",
    cloud: clouds.length ? Math.round(clouds.reduce((sum, value) => sum + value, 0) / clouds.length) : null,
    rain: rains.length ? Math.round(Math.max(...rains)) : null,
  };
}

/** 그날 밤에만 볼 수 있는 현상이면 그 이름, 다른 날에도 볼 수 있으면 빈 문자열 */
export function fixedEvent(plan) {
  const [item] = plan.items;
  if (plan.items.length > 1) return "";
  if (isShower(item.target_id)) return item.target_name;
  const meeting = plan.title.match(/^[^·]*의 만남/);
  if (meeting) return meeting[0].trim();
  if (item.target_id !== "moon") return "";
  const eclipse = SearchLunarEclipse(new Date(startOf(item) - DAY));
  const peak = eclipse.peak.date.getTime();
  if (eclipse.kind === "penumbral" || peak < startOf(item) - 2 * HOUR || peak > endOf(item) + 2 * HOUR) return "";
  return eclipse.kind === "total" ? "개기월식" : "부분월식";
}

/** 하늘 조건과 예보가 모두 맞는 구간. 예보가 없는 시각은 넣지 않는다. */
export function clearWindows(night, id, hours, now = -Infinity) {
  if (id === "moon" && night.moonFraction < .03) return [];
  const windows = [];
  for (const window of bodyWindows(night, id)) {
    let start = null;
    let last = null;
    const close = () => {
      if (start != null && last - start >= targetRule(id).minMinutes * MINUTE) windows.push({ start, end: last });
      start = null;
    };
    for (let time = window.start; time <= window.end; time += STEP) {
      if (time >= now && clearAt(hours, time)) { start ??= time; last = time; } else close();
    }
    close();
  }
  return windows;
}

function bestIn(night, id, hours, now) {
  let best = null;
  for (const window of clearWindows(night, id, hours, now)) {
    for (let time = window.start; time <= window.end; time += STEP) {
      const score = scoreAt(night, id, time, hours);
      if (!best || score > best.score) best = { score, time, window };
    }
  }
  return best;
}

// 계획한 밤에서 하루 멀어질 때마다 빼는 점수. 비슷하게 좋으면 가까운 밤을 권한다.
const FAR_PENALTY = 2;
/** 다른 밤들 가운데 가장 나은 두 밤을 날짜순으로. 코스는 볼 수 있는 대상이 많은 밤이 먼저다. */
export function betterNights(plan, nights, hours, now = Date.now()) {
  const several = plan.items.length > 1;
  const planned = startOf(plan.items[0]);
  const rows = [];
  for (const night of nights) {
    if (!night?.sunset || (planned >= night.start && planned <= night.end) || night.end <= now) continue;
    const found = plan.items.map(item => ({ item, best: bestIn(night, item.target_id, hours, now) })).filter(row => row.best);
    if (found.length < (several ? 2 : 1)) continue;
    const [{ item, best }] = found;
    rows.push({ start: Math.max(night.start, now), end: night.end, count: found.length,
      score: found.reduce((sum, row) => sum + row.best.score, 0) / found.length,
      ...(!several && { best: best.time, window: best.window, ...locate(night, item.target_id, best.time) }) });
  }
  const value = row => row.score - FAR_PENALTY * Math.round(Math.abs(row.start - planned) / DAY);
  return rows.sort((a, b) => b.count - a.count || value(b) - value(a))
    .slice(0, 2).sort((a, b) => a.start - b.start);
}

const NIGHTS = 7;
/** 계획한 밤을 가운데 두고 앞뒤 일주일을 살핀다. weather는 { latitude, longitude, start, end }로 예보를 받아 오는 함수다. */
export async function findNights(plan, weather, now = Date.now()) {
  const { latitude, longitude } = plan.items[0].site;
  const nightAt = offset => buildNight({ latitude, longitude, at: new Date(now), offset });
  const first = Math.max(0, Math.round((startOf(plan.items[0]) - nightAt(0).start) / DAY) - 3);
  const nights = Array.from({ length: NIGHTS }, (_, index) => nightAt(first + index));
  const [from, until] = [nights[0].start, nights.at(-1).end];
  // 서버는 한 번에 3일까지 준다.
  const parts = [];
  for (let start = from; start < until; start += 3 * DAY) parts.push({ latitude, longitude, start, end: Math.min(start + 3 * DAY, until) });
  const answers = await Promise.all(parts.map(part => weather(part)));
  const hours = answers.flatMap(answer => answer.hours);
  return { checked: hours.length > 0, nights: betterNights(plan, nights, hours, now) };
}

const sameSite = (a, b) => Math.abs(a.latitude - b.latitude) < .01 && Math.abs(a.longitude - b.longitude) < .01;
/** 같은 시간대에 예보가 나은 근처 관측지. 그날 밤에만 볼 수 있는 현상에 쓴다. */
export async function findSites(plan, places, weather) {
  const [item] = plan.items;
  const { items } = await places("천문대 별 관측", item.site);
  const others = items.filter(place => hasCoordinates(place) && !sameSite(place, item.site));
  const rows = await Promise.all(others.map(async place => {
    const { hours } = await weather({ latitude: place.latitude, longitude: place.longitude,
      start: Math.floor(startOf(item) / HOUR) * HOUR, end: Math.ceil(endOf(item) / HOUR) * HOUR });
    return { site: { name: place.name, latitude: place.latitude, longitude: place.longitude }, ...judgeItem(plan, item, hours) };
  }));
  // 잠깐만 맑아도 good이 되므로, 평균 구름까지 기준 안인 곳만 권한다.
  return { checked: rows.length > 0, sites: rows.filter(row => row.status === "good" && row.cloud <= CLOUD_MAX).sort((a, b) => a.cloud - b.cloud).slice(0, 2) };
}
