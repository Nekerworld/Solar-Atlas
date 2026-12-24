import { kinds } from "../../data/sandbox/presets";
import { preferences } from "../../data/preferences";
import { AU_METERS } from "./thermal";

// 샌드박스 화면 표기(숫자·단위). 화면 상태와 무관한 순수 함수.

const YEAR_SECONDS = 31557600;

export function format(value) {
  return value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e5)
    ? value.toExponential(3) : Number(value.toPrecision(5)).toLocaleString();
}

export function massText(mass) {
  if (mass >= 0.01) return `${format(mass)} M☉`;
  if (mass >= 1e-4) return `${format(mass / 9.546e-4)} 목성질량`;
  if (mass >= 1e-9) return `${format(mass / 3.0035e-6)} 지구질량`;
  return `${format(mass * 1.98847e30)} kg`;
}

export function periodText(years) {
  if (years == null) return "—";
  return years >= 2 ? `${format(years)} 년` : `${format(years * 365.25)} 일`;
}

export function radiusText(radius) {
  return preferences.automaticDistance && radius < 0.001 ? `${format(radius * 149597870.7)} km` : `${format(radius)} AU`;
}

export function bodyMassText(body) {
  if (body.kind === "moon") return format(body.mass / 3.694e-8) + " 달 질량";
  if (body.kind === "star" || body.kind === "blackHole" || body.kind === "pulsar") return format(body.mass) + " 태양 질량";
  return massText(body.mass);
}

export function bodyRadiusText(body) {
  if (body.kind === "star") return format(body.radius / kinds.star.radius) + " 태양 반경";
  if (body.kind === "planet") return format(body.radius / kinds.planet.radius) + " 지구 반경";
  return radiusText(body.radius);
}

export function rateLabel(seconds) {
  const units = [[YEAR_SECONDS, "년"], [86400, "일"], [3600, "시간"], [60, "분"], [1, "초"]];
  const [unit, name] = units.find(([size]) => seconds >= size * 0.999) ?? units.at(-1);
  const value = seconds / unit;
  const text = value >= 100 ? Math.round(value).toLocaleString() : Number(value.toPrecision(value >= 10 ? 3 : 2)).toString();
  return `${text}${name}/s`;
}

export function delta(a, b, unit = "", digits = 3) {
  if (a == null && b == null) return "—";
  const f = value => value == null ? "—" : Number(value.toPrecision(digits)).toLocaleString();
  return `${f(a)} → ${f(b)}${unit}`;
}

// 거리 표기: 1 AU 미만은 km, 이상은 AU
export function formatGap(au) {
  if (au < 1) {
    const km = au * AU_METERS / 1000;
    return `${km >= 1e5 ? Math.round(km).toLocaleString() : Number(km.toPrecision(3)).toLocaleString()} km`;
  }
  return `${au.toFixed(au < 10 ? 2 : 1)} AU`;
}
