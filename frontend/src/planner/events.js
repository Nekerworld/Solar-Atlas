import { AngleBetween, GeoVector, NextLunarEclipse, SearchLunarEclipse, SearchSunLongitude, SunPosition } from "astronomy-engine";
import { bodyWindows, buildNight, locate, nightPicks, scoreAt, sunAt } from "./night";
import { SHOWERS, targetName } from "./targets";

// 관측지에서 볼 수 있는 천문 현상: 유성우 극대, 행성·달의 근접, 월식.
// 유성우의 태양 황경·복사점·ZHR은 IMO 2027 유성우 달력(표 5) 값이고, 나머지는 astronomy-engine으로 계산한다.

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RAD = Math.PI / 180;
const ENGINE = { moon: "Moon", mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn" };
// 어두운 쪽을 계획의 대상으로 삼으려고 밝은 천체부터 적는다.
const BRIGHTNESS = ["moon", "venus", "jupiter", "mars", "saturn", "mercury"];
const PAIRS = BRIGHTNESS.flatMap((a, index) => BRIGHTNESS.slice(index + 1).filter(b => a !== "moon" || b !== "mercury").map(b => [a, b]));
/** 지구 중심에서 본 간격이 이보다 좁아질 때만 "근접"으로 본다(도). */
const CLOSE = { moon: 4.5, planet: 2.5 };
/** 관측지에서 실제로 볼 수 있는 시각의 간격이 이보다 벌어지면 뺀다(도). */
const SEEN = { moon: 6, planet: 3 };

const middle = night => (night.start + night.end) / 2;
/** 그 시각에 가장 가까운 밤 */
function nearestNight(site, time) {
  const nights = [-12, 12].map(hours => buildNight({ ...site, at: new Date(time + hours * HOUR) })).filter(night => night?.sunset);
  return nights.sort((a, b) => Math.abs(middle(a) - time) - Math.abs(middle(b) - time))[0] ?? null;
}

function shower(item, site, from) {
  // 황경은 J2000 기준이라 그해의 분점으로 옮긴다(세차 1년에 약 0.01397°). 지난 하루 안에 있던 극대부터 찾는다.
  const first = from.getTime() - DAY;
  const longitude = (item.solar_longitude + .013972 * (from.getUTCFullYear() + .5 - 2000)) % 360;
  const ahead = (longitude - SunPosition(new Date(first)).elon + 360) % 360;
  const peak = SearchSunLongitude(longitude, new Date(first + (ahead / 360 * 365.24 - 5) * DAY), 10)?.date.getTime();
  const night = peak && nearestNight(site, peak);
  const pick = night && nightPicks(night, [], -Infinity, [item.id]).picks[0];
  if (!pick) return null;
  const moon = locate(night, "moon", pick.best);
  return { id: `${item.id}:${new Date(peak).getUTCFullYear()}`, kind: "shower", title: item.name, targetId: item.id, peak,
    plannable: true, start: pick.window.start, end: pick.window.end, best: pick.best, altitude: pick.altitude, azimuth: pick.azimuth,
    zhr: item.zhr, moonFraction: night.moonFraction, moonUp: moon.altitude > 0 };
}

const vectorAt = (body, time) => GeoVector(ENGINE[body], new Date(time), true);
function separationAt(a, b, time) { return AngleBetween(vectorAt(a, time), vectorAt(b, time)); }
/** 하루 간격으로 훑어 간격이 가장 좁아지는 때를 찾고 10분까지 좁힌다. */
function closestMoments(from, until) {
  const vectors = [];
  for (let time = from - DAY; time <= until + DAY; time += DAY) vectors.push([time, Object.fromEntries(BRIGHTNESS.map(id => [id, vectorAt(id, time)]))]);
  const found = [];
  for (const [a, b] of PAIRS) {
    const limit = CLOSE[a === "moon" ? "moon" : "planet"];
    const row = vectors.map(([, set]) => AngleBetween(set[a], set[b]));
    for (let index = 1; index < row.length - 1; index += 1) {
      if (row[index] > row[index - 1] || row[index] >= row[index + 1] || row[index] > limit + 8) continue;
      let [low, high] = [vectors[index - 1][0], vectors[index + 1][0]];
      while (high - low > 10 * MINUTE) {
        const [left, right] = [low + (high - low) / 3, high - (high - low) / 3];
        if (separationAt(a, b, left) < separationAt(a, b, right)) high = right; else low = left;
      }
      const time = (low + high) / 2;
      if (time >= from && time <= until && separationAt(a, b, time) <= limit) found.push({ a, b, time });
    }
  }
  return found;
}
function apart(night, a, b, time) {
  const [one, two] = [locate(night, a, time), locate(night, b, time)];
  const cosine = Math.sin(one.altitude * RAD) * Math.sin(two.altitude * RAD) +
    Math.cos(one.altitude * RAD) * Math.cos(two.altitude * RAD) * Math.cos((one.azimuth - two.azimuth) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD;
}
function conjunction({ a, b, time }, site) {
  const night = nearestNight(site, time);
  if (!night) return null;
  // 둘 다 지평선 위로 올라와 있고 하늘이 어두워지기 시작한 시각들
  const together = night.times.filter((at, index) => night.sun[index] <= -6 && Math.min(night.bodies[a].altitude[index], night.bodies[b].altitude[index]) >= 5);
  if (together.length < 3) return null;
  const inside = ({ start, end }) => together.filter(at => at >= start && at <= end);
  // 계획의 대상은 어두운 쪽을 먼저 고른다. 둘 다 낮게만 떠서 계획 기준에 못 미치면 달력에만 싣는다.
  const [target, window] = [b, a].flatMap(id => bodyWindows(night, id).filter(row => inside(row).length).map(row => [id, row]))[0] ?? [];
  const best = (target ? inside(window) : together).map(at => ({ at, score: target ? scoreAt(night, target, at, []) : Math.min(locate(night, a, at).altitude, locate(night, b, at).altitude) }))
    .reduce((top, row) => row.score > top.score ? row : top);
  const gap = apart(night, a, b, best.at);
  if (gap > SEEN[a === "moon" ? "moon" : "planet"]) return null;
  return { id: `${a}-${b}:${new Date(time).toISOString().slice(0, 10)}`, kind: "conjunction", title: `${targetName(a)}과 ${targetName(b)}의 만남`,
    pair: [a, b], targetId: target ?? b, plannable: Boolean(target), peak: time, start: window?.start ?? together[0], end: window?.end ?? together.at(-1),
    best: best.at, separation: gap, ...locate(night, target ?? b, best.at) };
}

function eclipse(info, site) {
  if (info.kind === "penumbral") return null;
  const peak = info.peak.date.getTime();
  const night = nearestNight(site, peak);
  if (!night) return null;
  const half = info.sd_partial * MINUTE;
  const seen = [];
  for (let at = Math.max(night.start, peak - half); at <= Math.min(night.end, peak + half); at += 5 * MINUTE) {
    if (locate(night, "moon", at).altitude > 0 && sunAt(night, at) < 0) seen.push(at);
  }
  // 달이 뜨거나 지기 직전의 잠깐은 볼 수 있다고 하지 않는다.
  if (seen.length < 7) return null;
  const best = seen.reduce((near, at) => Math.abs(at - peak) < Math.abs(near - peak) ? at : near);
  return { id: `eclipse:${new Date(peak).toISOString().slice(0, 10)}`, kind: "eclipse", title: info.kind === "total" ? "개기월식" : "부분월식",
    targetId: "moon", plannable: true, peak, start: seen[0], end: seen.at(-1), best, obscuration: info.obscuration,
    whole: peak - half >= seen[0] - 5 * MINUTE && peak + half <= seen.at(-1) + 5 * MINUTE,
    totalMinutes: Math.round(info.sd_total * 2), ...locate(night, "moon", best) };
}

/**
 * 앞으로 days일의 현상을 하나씩 계산해 내보낸다. 한 번에 다 계산하면 화면이 멈춰서, 부르는 쪽이 사이사이 쉬게 한다.
 * 아직 결과가 없는 단계에는 null을 내보낸다. 월식은 드물어서 기간 안에 없으면 볼 수 있는 다음 월식을 6년까지 찾는다.
 */
export function* findEvents({ latitude, longitude, from = new Date(), days = 365 }) {
  const site = { latitude, longitude };
  const start = new Date(from);
  const until = start.getTime() + days * DAY;
  const ongoing = event => event && event.end > start.getTime() ? event : null;
  for (const item of SHOWERS) yield ongoing(shower(item, site, start));
  let info = SearchLunarEclipse(new Date(start.getTime() - DAY));
  for (let seen = 0; info.peak.date.getTime() < start.getTime() + 6 * 366 * DAY; info = NextLunarEclipse(info.peak)) {
    if (info.peak.date.getTime() > until && seen) break;
    const event = ongoing(eclipse(info, site));
    if (event) seen += 1;
    yield event;
  }
  const moments = closestMoments(start.getTime(), until);
  yield null;
  for (const moment of moments) yield ongoing(conjunction(moment, site));
}

export const KINDS = { shower: "유성우", conjunction: "행성 근접", eclipse: "월식" };

/** 무엇이 보이는지 한 줄 */
export function eventNote(event) {
  if (event.kind === "eclipse") {
    const cover = event.totalMinutes ? `달 전체가 ${event.totalMinutes}분 동안 지구 그림자에 들어가요` : `달의 ${Math.max(1, Math.round(event.obscuration * 100))}%까지 지구 그림자에 가려져요`;
    return `${cover}. ${event.whole ? "처음부터 끝까지 볼 수 있어요." : "달이 떠 있는 동안만 볼 수 있어요."}`;
  }
  if (event.kind === "conjunction") {
    return `${event.separation < 1 ? `${event.separation.toFixed(1)}°` : `약 ${Math.round(event.separation)}°`} 떨어져 보여요. ${
      event.separation <= 1 ? "망원경 한 시야에도 들어와요." : event.separation <= 5 ? "쌍안경 한 시야에 함께 들어와요." : "맨눈으로 나란히 볼 수 있어요."}${
      event.plannable ? "" : " 하늘 낮은 곳에서 잠깐만 보여서 계획은 세워 드리지 못해요."}`;
  }
  const percent = Math.round(event.moonFraction * 100);
  const moon = !event.moonUp || percent < 20 ? "달빛 방해가 거의 없어요." : percent < 60 ? `달빛이 조금 있어요(밝은 면 ${percent}%).` : `달이 밝아서 어두운 유성은 보기 어려워요(밝은 면 ${percent}%).`;
  return `하늘이 아주 어두울 때 한 시간에 최대 ${event.zhr}개쯤이에요. 실제로는 더 적게 보여요. ${moon}`;
}
