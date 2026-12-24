// 도감 상세 화면의 비교 눈금: 크기(아는 천체와 같은 비율로), 궤도 위치, 거리.
import { figureTint } from "./codexFigure";

const EARTH_KM = 6371;
const AU_KM = 149597870.7;
const LY_PER_PC = 3.26156;
const number = new Intl.NumberFormat("ko", { maximumFractionDigits: 1 });
const positive = value => Number.isFinite(value) && value > 0;
/** 1.4만, 254만처럼 만·억 단위로 짧게 */
export function shortNumber(value) {
  if (value >= 1e8) return `${number.format(value / 1e8)}억`;
  if (value >= 1e4) return `${number.format(value / 1e4)}만`;
  return new Intl.NumberFormat("ko", { maximumSignificantDigits: 3 }).format(value);
}

const REFERENCES = [
  { id: "sol:Sun", label: "태양", radius: 695700, color: "#ffd98f" },
  { id: "sol:Jupiter", label: "목성", radius: 69911, color: "#d9b48a" },
  { id: "sol:Earth", label: "지구", radius: EARTH_KM, color: "#6f9fd8" },
  { id: "sol:Moon", label: "달", radius: 1737.4, color: "#b4b4b8" },
  // 작은 위성·소행성은 견줄 천체가 없어 땅 위의 길이와 비교한다
  { label: "제주도 동서 길이 73 km", radius: 36.5, bar: true, color: "#8fc0a0" },
  { label: "롯데월드타워 높이 555 m", radius: .2775, bar: true, color: "#8fc0a0" },
];

/** 실제 비율로 나란히 놓을 두 대상. 지구와 12배 안쪽이면 지구, 아니면 크기가 가장 가까운 대상을 고른다. */
export function sizeComparison(entry) {
  const r = entry.record;
  const radius = entry.category === "exoplanets" ? r.radiusEarth * EARTH_KM
    : entry.category === "solar" && !["region", "artifact"].includes(r.category) ? r.physicalRadiusKm ?? r.radius : NaN;
  if (!positive(radius)) return null;
  const gap = reference => Math.abs(Math.log(radius / reference.radius));
  const candidates = REFERENCES.filter(reference => reference.id !== entry.id);
  const earth = candidates.find(reference => reference.id === "sol:Earth");
  const reference = earth && gap(earth) <= Math.log(12) ? earth : candidates.reduce((best, item) => gap(item) < gap(best) ? item : best);
  const ratio = radius / reference.radius;
  return { self: { label: entry.title, radius, color: figureTint(entry) }, reference, ratio,
    text: reference.bar ? `지름 약 ${shortNumber(radius * 2)} km` : ratio >= 1 ? `${reference.label} 지름의 ${number.format(ratio)}배` : `${reference.label} 지름의 ${number.format(1 / ratio)}분의 1` };
}

const PLANETS = [["수성", .387], ["금성", .723], ["지구", 1], ["화성", 1.524], ["목성", 5.203], ["토성", 9.58], ["천왕성", 19.2], ["해왕성", 30.05]];

function axis(low, high, ticks, value, extra) {
  const at = x => 100 * Math.log(x / low) / Math.log(high / low);
  return { ...extra, value: at(value), ticks: ticks.filter(([, x]) => x >= low && x <= high).map(([label, x, major]) => ({ label, at: at(x), major })) };
}

/** 궤도 위치(로그 눈금). 태양을 도는 천체와 외계행성은 태양계 행성 궤도에, 위성은 같은 행성의 주요 위성에 견준다. */
export function orbitScale(entry, siblings = []) {
  const r = entry.record;
  const exoplanet = entry.category === "exoplanets";
  if (exoplanet ? !positive(r.axisAu) : entry.category !== "solar" || !positive(r.orbit?.radius) || r.category === "region") return null;
  if (exoplanet || r.parentName === "Sun") {
    const au = exoplanet ? r.axisAu : r.orbit.radius / AU_KM;
    return axis(Math.min(.25, au / 1.6), Math.max(45, au * 1.4), PLANETS.map(([label, x]) => [label, x, true]).filter(([label]) => label !== entry.title), au, {
      title: exoplanet ? "태양계와 견준 궤도" : "태양에서의 거리", center: exoplanet ? "모항성" : "태양", color: figureTint(entry),
      text: `${number.format(au >= .1 ? au : 0) !== "0" ? number.format(au) : au.toPrecision(2)} AU · 빛으로 ${au * 8.317 >= 90 ? `${number.format(au * 8.317 / 60)}시간` : `${number.format(au * 8.317)}분`}`,
    });
  }
  const km = r.orbit.radius;
  const others = siblings.filter(item => item.id !== entry.id && item.record.isMajorMoon && positive(item.record.orbit?.radius)).map(item => [item.title, item.record.orbit.radius, true]);
  const ticks = [...others, ...(r.name === "Moon" ? [["정지궤도 위성", 42164, true]] : [["지구–달 거리", 384400, false]])];
  const all = [km, ...ticks.map(([, x]) => x)];
  return axis(Math.min(...all) / 1.6, Math.max(...all) * 1.4, ticks, km, {
    title: `${r.parentDisplayName ?? "중심 천체"}에서의 거리`, center: r.parentDisplayName ?? "중심 천체", color: figureTint(entry), text: `${shortNumber(km)} km`,
  });
}

/** 지구에서의 거리(로그 눈금, 광년) */
export function distanceScale(entry, parent) {
  if (["solar", "places", "constellations"].includes(entry.category)) return null;
  const pc = [entry.record, parent?.record].map(r => r && (r.distancePc ?? r.distance)).find(positive);
  if (!pc) return null;
  const ly = pc * LY_PER_PC;
  return axis(Math.min(1.5, ly / 1.6), Math.max(4e4, ly * 2), [["프록시마 센타우리", 4.25, true], ["플레이아데스", 444, true], ["은하 중심", 26700, true], ["안드로메다은하", 2.54e6, true]]
    .filter(([label]) => !entry.title.startsWith(label.slice(0, 5))), ly, {
    title: "지구에서의 거리", center: "지구", color: figureTint(entry), text: `약 ${shortNumber(ly)}광년 · 지금 보는 빛은 ${shortNumber(ly)}년 전에 출발했다`,
  });
}
