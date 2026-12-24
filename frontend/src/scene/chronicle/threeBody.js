// 지구와 달의 중력을 함께 넣은 비행 적분기. 아폴로 11호의 경로를 굽는 스크립트와, 지도 화면의 예측선이 함께 쓴다.
// 달의 위치는 앱의 moonScene을 따르고, 태양의 중력은 넣지 않는다.
// 단위: 1000 km, 초. 시각은 기준 시각(epoch, 율리우스일)부터 센 초.
import { EARTH_R, MOON_R, moonScene } from "./paths";

export const MU_E = 398600.4418e-9, MU_M = 4902.8e-9;
export const T0 = 2440419.0638888888; // 1969-07-16 13:32:00 UTC
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => mul(a, 1 / len(a));

export const moonR = t => moonScene(T0 + t / 86400);
export const moonV = t => mul(sub(moonR(t + 60), moonR(t - 60)), 1 / 120);

// ── 적분기: 지구 중심 상태 [r, v]. thrust(t, r, v) → 가속도 벡터
function acceleration(t, r, v, thrust) {
  const m = moonR(t);
  const d = sub(r, m);
  const kE = -MU_E / len(r) ** 3, kM = -MU_M / len(d) ** 3, kI = -MU_M / len(m) ** 3;
  let a = [kE * r[0] + kM * d[0] + kI * m[0], kE * r[1] + kM * d[1] + kI * m[1], kE * r[2] + kM * d[2] + kI * m[2]];
  if (thrust) a = add(a, thrust(t, r, v));
  return a;
}
function step(t, r, v, h, thrust) {
  const a1 = acceleration(t, r, v, thrust);
  const r2 = add(r, mul(v, h / 2)), v2 = add(v, mul(a1, h / 2)), a2 = acceleration(t + h / 2, r2, v2, thrust);
  const r3 = add(r, mul(v2, h / 2)), v3 = add(v, mul(a2, h / 2)), a3 = acceleration(t + h / 2, r3, v3, thrust);
  const r4 = add(r, mul(v3, h)), v4 = add(v, mul(a3, h)), a4 = acceleration(t + h, r4, v4, thrust);
  return [add(r, mul(add(add(v, mul(v2, 2)), add(mul(v3, 2), v4)), h / 6)), add(v, mul(add(add(a1, mul(a2, 2)), add(mul(a3, 2), a4)), h / 6))];
}
// t0 → t1. 걸음은 가까운 천체까지의 자유 낙하 시간에 비례한다. record(t, r, v)
export function fly(t0, t1, r, v, { thrust = null, record = null, fine = 0.02 } = {}) {
  let t = t0;
  record?.(t, r, v);
  while (t < t1 - 1e-6) {
    const dE = len(r), dM = len(sub(r, moonR(t)));
    let h = fine * Math.min(Math.sqrt(dE ** 3 / MU_E), Math.sqrt(dM ** 3 / MU_M));
    if (thrust) h = Math.min(h, 2);
    h = Math.min(h, 600, t1 - t);
    [r, v] = step(t, r, v, h, thrust);
    t += h;
    record?.(t, r, v);
  }
  return [r, v];
}

// 지금 엔진을 끄면 가게 될 길. 지구를 한 바퀴 돌아 제자리에 오거나, 천체에 닿거나, 달을 지나 중력권을 벗어나면 멈춘다.
// 반환: earth(달 중력권 밖의 점들), moon(달 중력권 안의 점들), 모두 지구 중심 좌표. peri: 달에 가장 가까운 때. times: 지나는 순서대로 [시각, 점]
const SOI = 66;
export function predictFlight(t0, r0, v0, { days = 12, fine = 0.035 } = {}) {
  const earth = [], moon = [], times = [];
  let t = t0, r = r0, v = v0, swept = 0, met = false, peri = null, end = "time";
  const limit = t0 + days * 86400;
  while (true) {
    const m = moonR(t), d = len(sub(r, m)), inside = d < SOI;
    if (inside && !met) { met = true; earth.push(r); }
    if (!inside && met) { moon.push(r); end = "passed"; break; }
    (inside ? moon : earth).push(r);
    times.push([t, r]);
    if (inside && (!peri || d < peri.distance)) peri = { distance: d, t, point: r, moon: m };
    if (d < MOON_R) { end = "moon"; break; }
    if (len(r) < EARTH_R) { end = "earth"; break; }
    if (t >= limit || earth.length + moon.length > 1400) break;
    const h = Math.min(fine * Math.min(Math.sqrt(len(r) ** 3 / MU_E), Math.sqrt(d ** 3 / MU_M)), 3600);
    const [next, speed] = step(t, r, v, h, null);
    swept += Math.acos(Math.min(1, Math.max(-1, dot(r, next) / (len(r) * len(next)))));
    r = next; v = speed; t += h;
    if (!met && swept > 2 * Math.PI) { earth.push(r); end = "closed"; break; }
  }
  return { earth, moon, peri, end, times };
}
