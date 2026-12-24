// 아폴로 11호의 달 구간: 달 궤도의 컬럼비아와, 이글의 분리부터 착륙까지.
// 달 궤도는 달 중력만 쓰는 케플러 궤도다. 착륙 하강은 기록된 고도, 하강 속도, 전진 속도를 지나는 곡선이다.
//   기록: 아폴로 달 표면 일지(ALSJ)의 승무원 보고와 NASA SP-4029. 일지의 시각은 몇 초 어긋날 수 있어, 서로 맞는 값만 골랐다.
// 단위: 1000 km, 초(0초 = 1969-07-16 13:32:00 UTC). 좌표는 회전하지 않는 달 중심 좌표다.
import { EARTH_R, moonSurface, MOON_R } from "../../frontend/src/scene/chronicle/paths.js";
import { keplerState } from "../../frontend/src/scene/chronicle/flightTrack.js";
import { MU_E, MU_M, T0, add, at, cross, dot, fly, len, lunarElements, moonR, moonV, mul, norm, solve, sub } from "./apollo11-trajectory.js";

const LUNAR_START = { loiEnd: at("19 17:27:47.5") };
export const LUNAR = {
  loi2: at("19 21:43:45"), undock: at("20 17:44:00"), doi: at("20 19:08:29"), pdi: at("20 20:05:05"), landing: at("20 20:17:40"),
};
const FT = 0.3048e-6; // 피트 → 1000 km
export const SITE = [0.674, 23.473];
export const siteDir = t => norm(sub(moonSurface(...SITE, T0 + t / 86400), moonR(t)));
export const turn = (v, axis, a) => add(add(mul(v, Math.cos(a)), mul(cross(axis, v), Math.sin(a))), mul(axis, dot(axis, v) * (1 - Math.cos(a))));

// 구간별 3차 에르미트 곡선. knots: [t, 값, 기울기]
function hermite(knots) {
  return t => {
    let i = 0;
    while (i < knots.length - 2 && knots[i + 1][0] <= t) i++;
    const [t0, p, m] = knots[i], [t1, q, n] = knots[i + 1], h = t1 - t0, x = Math.min(1, Math.max(0, (t - t0) / h));
    return (2 * x ** 3 - 3 * x ** 2 + 1) * p + (x ** 3 - 2 * x ** 2 + x) * h * m + (3 * x ** 2 - 2 * x ** 3) * q + (x ** 3 - x ** 2) * h * n;
  };
}

// 하강: 점화 뒤 경과 초마다의 고도(피트)와 하강 속도(피트/초)
const HEIGHT = [
  [0, 50000, 0], [327, 33500, 138], [405, 21000, 152], [510, 7000, 128], [526, 5000, 100], [548, 3000, 70], [602, 700, 21], [621, 400, 9],
  [641, 300, 3.5], [662, 250, 2.5], [679, 200, 4.5], [695, 120, 5], [709, 75, 1.5], [732, 40, 2.2], [740, 24, 1.8], [755, 0, 1.7],
].map(([t, h, down]) => [t, h * FT, -down * FT]);
// 전진 속도(m/s). 착륙 직전 값은 승무원 보고, 앞부분은 추력 약 45 kN(처음 26초는 10%, 6분 26초 뒤에는 57%)에서 얻은 감속 모양
const PACE = [[510, 152], [548, 88], [580, 44], [602, 26], [621, 17.7], [641, 14.3], [662, 5.8], [671, 4], [695, 2.7], [709, 1.8], [740, 1], [755, 0.6]];

export function descent(plane) {
  const span = LUNAR.landing - LUNAR.pdi;
  const height = hermite(HEIGHT);
  // 궤도에서 이어받는 속도: 근월점 고도 15.2 km, 원월점 약 108 km
  const r0 = MOON_R + HEIGHT[0][1], orbitV = Math.sqrt(MU_M * (2 / r0 - 2 / (r0 + MOON_R + 0.1083)));
  const spin = len(cross(plane, mul(sub(siteDir(LUNAR.pdi + 1), siteDir(LUNAR.pdi - 1)), 0.5))) * MOON_R; // 땅이 마주 오는 속도
  const first = (orbitV * MOON_R / r0 + spin) * 1e6; // 거리는 달 표면을 따라 잰다
  const shape = t => (t < 26 ? 0.3 : t < 386 ? 2.8 + (t - 26) / 360 * 1.15 : 2.35);
  const smoothShape = t => { let s = 0; for (let k = -8; k <= 8; k++) s += shape(Math.max(0, t + k * 1.5)); return s / 17; };
  const N = 5100, dt = 510 / N; // 0.1초 간격
  const raw = [0];
  for (let i = 0; i < N; i++) raw.push(raw[i] + smoothShape((i + 0.5) * dt) * dt);
  const gain = (first - PACE[0][1]) / raw[N];
  const slope = PACE.map(([t, v], i) => {
    if (i === 0) return -smoothShape(510) * gain;
    if (i === PACE.length - 1) return 0;
    const a = (v - PACE[i - 1][1]) / (t - PACE[i - 1][0]), b = (PACE[i + 1][1] - v) / (PACE[i + 1][0] - t);
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  const late = hermite(PACE.map(([t, v], i) => [t, v, slope[i]]));
  const speed = t => (t < 510 ? first - gain * raw[Math.round(t / dt)] : late(t));
  // 남은 거리: 착륙점에서 거꾸로 더한다
  const total = Math.round(span / dt), left = new Float64Array(total + 1);
  for (let i = total - 1; i >= 0; i--) left[i] = left[i + 1] + (speed(i * dt) + speed((i + 1) * dt)) / 2 * dt * 1e-6;
  const range = t => { const x = Math.min(total, Math.max(0, t / dt)), i = Math.min(total - 1, Math.floor(x)); return left[i] + (left[i + 1] - left[i]) * (x - i) - 0; };
  const place = s => mul(turn(siteDir(LUNAR.pdi + s), plane, -range(s) / MOON_R), MOON_R + height(s));
  const rate = s => {
    const a = Math.max(0, s - 0.5), b = Math.min(span, s + 0.5);
    return mul(sub(place(b), place(a)), 1 / (b - a));
  };
  // 엔진이 미는 방향 = 가속도 - 중력. 이음매에서 갑자기 꺾이지 않도록 앞뒤 몇 초를 평균한다
  const thrust = s => {
    const w = s > 500 ? 5 : 9, a = Math.max(0.5, s - w), b = Math.min(span - 0.5, s + w);
    const acc = mul(sub(rate(b), rate(a)), 1 / (b - a)), p = place(s);
    return add(acc, mul(p, MU_M / len(p) ** 3));
  };
  return { span, height, speed, range, place, rate, thrust };
}

export function lunarStay(plane, afterLoi) {
  const down = descent(plane);
  // 분리한 이글은 하강 궤도로 반 바퀴를 돌아 동력 하강 지점에 온다: 하강 시작 상태에서 거꾸로 돌린다
  const start = { r: down.place(0), v: down.rate(0.5) };
  start.v = add(start.v, mul(norm(start.r), -dot(start.v, norm(start.r)))); // 근월점: 수평
  const eagle = t => keplerState(start.r, start.v, MU_M, t - LUNAR.pdi);
  // 컬럼비아: 하강 궤도 점화 자리(이글과 같은 곳)와, 전날 궤도 조정 점화 자리를 모두 지나는 궤도
  const here = eagle(LUNAR.doi), there = keplerState(afterLoi.r, afterLoi.v, MU_M, LUNAR.loi2 - afterLoi.t);
  const along = norm(cross(plane, here.r)), out = norm(here.r);
  const flat = p => sub(p, mul(plane, dot(p, plane)));
  const goal = flat(there.r);
  let best = null;
  for (let k = -30; k <= 30; k++) {
    const v0 = Math.sqrt(MU_M / len(here.r)) * (1 + k * 2e-4);
    const back = x => keplerState(here.r, add(mul(along, x[0]), mul(out, x[1])), MU_M, LUNAR.loi2 - LUNAR.doi);
    const found = solve(x => { const p = back(x).r; return [Math.atan2(dot(cross(norm(goal), p), plane), dot(norm(goal), p)), (len(p) - len(goal)) * 10]; },
      [v0, 0], [1e-8, 1e-8], { tol: 1e-9, limit: 25 });
    if (found.size > 1e-7) continue;
    const v = add(mul(along, found.x[0]), mul(out, found.x[1]));
    const el = lunarElements(LUNAR.doi, add(here.r, moonR(LUNAR.doi)), add(v, moonV(LUNAR.doi)));
    const miss = Math.abs((el.rp + el.ra) / 2 - MOON_R - 0.1115) + 0.2 * el.e;
    if (!best || miss < best.miss) best = { miss, v, el };
  }
  return { down, eagle, start, columbia: { r: here.r, v: best.v, t: LUNAR.doi }, columbiaOrbit: best.el, loi2: { before: there, after: keplerState(here.r, best.v, MU_M, LUNAR.loi2 - LUNAR.doi) }, doi: { before: best.v, after: here.v } };
}

// ── 이륙과 랑데부
export const RETURN = {
  liftoff: at("21 17:54:00.8"), insert: at("21 18:01:15.7"), csi: at("21 18:51:58"), tpi: at("21 20:36:03"), tpf: at("21 21:18:24"), dock: at("21 21:35:00"),
  tei: at("22 04:55:42.3"), teiEnd: at("22 04:58:13.7"), mcc: at("22 20:01:57"), mccEnd: at("22 20:02:07"), entry: at("24 16:35:05.7"),
};
// 달 중심 비행(달 중력 + 추력)
export function flyMoon(t0, t1, r, v, thrust, record, h0 = 1) {
  const acc = (t, p, u) => add(mul(p, -MU_M / len(p) ** 3), thrust(t, p, u));
  const n = Math.ceil((t1 - t0) / h0), h = (t1 - t0) / n;
  record?.(t0, r, v);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * h;
    const a1 = acc(t, r, v), v2 = add(v, mul(a1, h / 2)), a2 = acc(t + h / 2, add(r, mul(v, h / 2)), v2);
    const v3 = add(v, mul(a2, h / 2)), a3 = acc(t + h / 2, add(r, mul(v2, h / 2)), v3), v4 = add(v, mul(a3, h)), a4 = acc(t + h, add(r, mul(v3, h)), v4);
    r = add(r, mul(add(add(v, mul(v2, 2)), add(mul(v3, 2), v4)), h / 6));
    v = add(v, mul(add(add(a1, mul(a2, 2)), add(mul(a3, 2), a4)), h / 6));
    record?.(t + h, r, v);
  }
  return [r, v];
}
const elementsOf = (t, r, v) => lunarElements(t, add(r, moonR(t)), add(v, moonV(t)));
// 두 시각의 위치를 잇는 궤도: 처음 속도를 찾는다
function reachFrom(r, guess, dt, target) {
  const s = solve(v => { const p = keplerState(r, v, MU_M, dt).r; return sub(p, target).map(x => x * 10); }, guess, [1e-8, 1e-8, 1e-8], { tol: 1e-8, limit: 40 });
  return s.size < 1e-5 ? s.x : null;
}
export function climb(plane) {
  const t0 = RETURN.liftoff, ve = 3.05e-3;
  const site = t => mul(siteDir(t), MOON_R);
  const r0 = site(t0), v0 = mul(sub(site(t0 + 5), site(t0 - 5)), 0.1);
  const steer = ([a0, A, B]) => (t, p) => {
    const s = t - t0, up = norm(p), fwd = norm(cross(plane, p));
    const guided = Math.atan(A - B * (s - 14) / 400);
    const k = Math.min(1, Math.max(0, (s - 10) / 6)), pitch = Math.PI / 2 + (guided - Math.PI / 2) * k * k * (3 - 2 * k);
    return mul(add(mul(up, Math.sin(pitch)), mul(fwd, Math.cos(pitch))), a0 / (1 - a0 * s / ve));
  };
  const run = (x, record) => flyMoon(t0, RETURN.insert, r0, v0, steer(x), record);
  const error = x => { const [r, v] = run(x), el = elementsOf(RETURN.insert, r, v); return [len(r) - MOON_R - 0.01829, el.rp - MOON_R - 0.0174, (el.ra - MOON_R - 0.0889) / 3]; };
  let best = null;
  for (const A of [0.6, 0.8, 1.0]) for (const B of [0.4, 0.8]) {
    const s = solve(error, [3.2e-6, A, B], [1e-10, 1e-5, 1e-5], { tol: 1e-9 });
    if (!best || s.size < best.size) best = s;
  }
  const [r, v] = run(best.x);
  return { x: best.x, size: best.size, run: record => run(best.x, record), steer: steer(best.x), insert: { r, v } };
}
export function rendezvous(plane, csmAt, insert) {
  const low = keplerState(insert.r, insert.v, MU_M, RETURN.csi - RETURN.insert);
  const fwd = norm(cross(plane, low.r)), up = norm(low.r), base = Math.sqrt(MU_M / len(low.r));
  let best = null;
  for (let k = -60; k <= 60; k++) {
    const v = mul(fwd, base * (1 + k * 2.5e-4));
    const at1 = keplerState(low.r, v, MU_M, RETURN.tpi - RETURN.csi);
    const goal = csmAt(RETURN.tpf);
    const go = reachFrom(at1.r, at1.v, RETURN.tpf - RETURN.tpi, goal.r);
    if (!go) continue;
    const end = keplerState(at1.r, go, MU_M, RETURN.tpf - RETURN.tpi);
    const dv = [len(sub(v, low.v)), len(sub(go, at1.v)), len(sub(goal.v, end.v))];
    const cost = dv[0] + dv[1] + dv[2];
    if (!best || cost < best.cost) best = { cost, dv, v, at1, go };
  }
  void up;
  return best && { ...best, legs: [
    { from: RETURN.insert, to: RETURN.csi, epoch: RETURN.insert, r: insert.r, v: insert.v },
    { from: RETURN.csi, to: RETURN.tpi, epoch: RETURN.csi, r: low.r, v: best.v },
    { from: RETURN.tpi, to: RETURN.tpf, epoch: RETURN.tpi, r: best.at1.r, v: best.go },
  ] };
}

// ── 지구 귀환: 기계선 엔진을 약 2분 반 켜고, 이튿날 10초 점화로 대기권에 들어가는 각도를 맞춘다
const ENTRY_R = EARTH_R + 0.12192; // 40만 피트
// 지구 기준 요소: 근지점 거리, 대기권 경계에 닿을 때까지 남은 시간, 그때의 위치와 비행각
export function entryOf(r, v) {
  const h = cross(r, v), rn = len(r), hh = dot(h, h);
  const ev = sub(mul(cross(v, h), 1 / MU_E), mul(r, 1 / rn)), e = len(ev), p = hh / MU_E, rp = p / (1 + e);
  const a = 1 / (2 / rn - dot(v, v) / MU_E), n = Math.sqrt(MU_E / Math.abs(a) ** 3);
  const M = radius => { // 들어오는 쪽(근지점 전)의 근지점까지 남은 시간
    const c = (p / radius - 1) / e, nu = Math.acos(Math.max(-1, Math.min(1, c)));
    if (e < 1) { const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2)); return (E - e * Math.sin(E)) / n; }
    const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)); return (e * Math.sinh(F) - F) / n;
  };
  const inward = dot(r, v) < 0;
  const left = inward ? M(rn) - M(Math.max(rp, ENTRY_R)) : NaN;
  const nuE = -Math.acos(Math.max(-1, Math.min(1, (p / ENTRY_R - 1) / e))), x = norm(ev), y = norm(cross(h, ev));
  return { rp, e, left, where: add(mul(x, Math.cos(nuE)), mul(y, Math.sin(nuE))), h: norm(h), speed: Math.sqrt(MU_E * (2 / ENTRY_R - 1 / a)), angle: Math.acos(Math.min(1, Math.sqrt(hh) / (ENTRY_R * Math.sqrt(MU_E * (2 / ENTRY_R - 1 / a))))) };
}
export function homeward(csm) {
  const start = csm(RETURN.tei), ve = 3.08e-3;
  const s0 = [add(start.r, moonR(RETURN.tei)), add(start.v, moonV(RETURN.tei))];
  const thrust = ([a0, pitch, yaw]) => (t, r, v) => {
    const u = sub(v, moonV(t)), p = sub(r, moonR(t)), f = norm(u), w = norm(cross(p, u)), n = cross(w, f);
    return mul(norm(add(add(mul(f, Math.cos(pitch) * Math.cos(yaw)), mul(n, Math.sin(pitch))), mul(w, Math.sin(yaw)))), a0 / (1 - a0 * (t - RETURN.tei) / ve));
  };
  const burn = (x, record) => fly(RETURN.tei, RETURN.teiEnd, ...s0, { thrust: thrust(x), record });
  const near = RETURN.entry - 3 * 3600;
  const go = (x, t, options) => { const [r, v] = burn(x); return fly(RETURN.teiEnd, t, r, v, options); };
  // 근지점은 음수도 허용하는 b(각운동량)로 재서, 지구를 스치는 방향이 바뀌어도 끊기지 않게 한다
  const south = Math.sin(-3.19 * Math.PI / 180);
  const error = (state, rp) => { const el = entryOf(...state); return [(Math.sqrt(Math.max(0, el.rp)) - Math.sqrt(rp)) * 2, (el.left - 3 * 3600) / 3600, (el.where[1] - south)]; };
  // 비행각 -6.48도에 해당하는 근지점
  const speed = 11.032e-3, h = ENTRY_R * speed * Math.cos(6.48 * Math.PI / 180), energy = speed ** 2 / 2 - MU_E / ENTRY_R;
  const e = Math.sqrt(1 + 2 * energy * h * h / MU_E ** 2), rp = h * h / MU_E / (1 + e);
  // 처음 추정: 추력과 기울기를 훑어 지구 곁을 가장 가까이 지나는 것
  let best = null;
  for (let a = 5.2e-6; a < 6.2e-6; a += 0.04e-6) for (let pitch = -0.6; pitch <= 0.61; pitch += 0.1) {
    const miss = len(go([a, pitch, 0], near, { fine: 0.05 })[0]);
    if (!best || miss < best.miss) best = { miss, x: [a, pitch, 0] };
  }
  // 지구를 동쪽으로 도는 쪽으로 겨눈 다음, 근지점과 도착 시각과 위도를 맞춘다
  const aim = x => { const [r, v] = go(x, near - 9 * 3600, { fine: 0.03 }), side = cross(r, v); return [(side[1] - h * 0.8) * 1e3, side[0] * 1e3, (entryOf(r, v).left - 12 * 3600) / 3600]; };
  const first = solve(aim, best.x, [1e-10, 1e-5, 1e-5], { tol: 1e-4, limit: 60, name: "귀환 겨누기" });
  const tei = goal => solve(x => error(go(x, near), goal), first.x, [1e-11, 1e-6, 1e-6], { tol: 1e-7, limit: 60, name: "귀환 점화" });
  // 이튿날의 궤도 수정이 실제 크기(4.8피트/초 = 1.46 m/s)가 되도록 첫 점화가 살짝 높은 곳을 겨누게 한다
  const plan = high => {
    const x = tei(rp + high), before = go(x.x, RETURN.mcc);
    const after = (f, t, options) => { const [r, v] = fly(RETURN.mcc, RETURN.mccEnd, ...before, { thrust: () => f, record: options?.burn }); return t > RETURN.mccEnd ? fly(RETURN.mccEnd, t, r, v, options) : [r, v]; };
    const mcc = solve(f => error(after(f, near), rp), [0, 0, 0], [1e-11, 1e-11, 1e-11], { tol: 1e-7, name: "귀환 궤도 수정" });
    return { tei: x, mcc, dv: len(mcc.x) * (RETURN.mccEnd - RETURN.mcc), after: (t, options) => after(mcc.x, t, options) };
  };
  let lo = 0, hi = 0.2;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (plan(mid).dv < 1.463e-6) lo = mid; else hi = mid; }
  const done = plan((lo + hi) / 2);
  return { ...done, high: (lo + hi) / 2, burn: record => burn(done.tei.x, record), coast: (t, options) => go(done.tei.x, t, options), entry: entryOf(...done.after(near)), dvTei: -ve * Math.log(1 - done.tei.x[0] * (RETURN.teiEnd - RETURN.tei) / ve) };
}

// ── 표본으로 굽기
const round = (x, d) => Number(x.toFixed(d));
export function bakeLunar(outward) {
  const plane = outward.lunarPlane, end = LUNAR_START.loiEnd;
  const [lr, lv] = outward.loiFly();
  const afterLoi = { t: end, r: sub(lr, moonR(end)), v: sub(lv, moonV(end)) };
  const stay = lunarStay(plane, afterLoi), up = climb(plane);
  const csm = t => keplerState(stay.columbia.r, stay.columbia.v, MU_M, t - stay.columbia.t);
  const meet = rendezvous(plane, csm, up.insert), home = homeward(csm);
  const conic = (from, to, epoch, r, v) => ({ center: "moon", from: round(from, 3), to: round(to, 3), epoch: round(epoch, 3), r, v });
  const conics = [conic(end, LUNAR.loi2, end, afterLoi.r, afterLoi.v), conic(LUNAR.loi2, RETURN.tei, stay.columbia.t, stay.columbia.r, stay.columbia.v)];
  // 이글: 위치, 속도, 기체 위쪽(엔진 반대쪽) 방향
  const row = (r, v, u) => [...r.map(x => round(x, 8)), ...v.map(x => round(x, 11)), ...norm(u).map(x => round(x, 4))];
  const fall = { t: [], s: [] };
  const { down } = stay;
  for (let s = 0; ; s += s < 500 ? 4 : 2) {
    const k = Math.min(s, down.span);
    fall.t.push(round(LUNAR.pdi + k, 3));
    fall.s.push(row(down.place(k), k === down.span ? mul(sub(siteDir(LUNAR.landing + 1), siteDir(LUNAR.landing - 1)), MOON_R / 2) : k ? down.rate(k) : stay.start.v, k === down.span ? siteDir(LUNAR.landing) : k < 5 ? down.thrust(26) : down.thrust(Math.max(26, k))));
    if (k === down.span) break;
  }
  const rise = { t: [], s: [] };
  up.run((t, r, v) => { const s = t - RETURN.liftoff; if (Math.abs(s / 3 - Math.round(s / 3)) < 0.17 || t > RETURN.insert - 0.5) { rise.t.push(round(t, 3)); rise.s.push(row(r, v, up.steer(t, r))); } });
  const eagle = {
    from: round(LUNAR.doi, 3), landing: round(LUNAR.landing, 3), liftoff: round(RETURN.liftoff, 3), dock: round(RETURN.tpf, 3), site: SITE,
    conics: [conic(LUNAR.doi, LUNAR.pdi, LUNAR.pdi, stay.start.r, stay.start.v), ...meet.legs.map(l => conic(l.from, l.to, l.epoch, l.r, l.v))],
    segments: [{ center: "moon", ...fall }, { center: "moon", ...rise }],
  };
  const km = x => (x * 1000).toFixed(1), ms = x => (x * 1e6).toFixed(1);
  const orbit = stay.columbiaOrbit, y = down;
  return { conics, eagle, home, burns: [["tei", RETURN.tei, RETURN.teiEnd], ["mcc5", RETURN.mcc, RETURN.mccEnd]], report: [
    `컬럼비아 궤도 ${km(orbit.rp - MOON_R)} x ${km(orbit.ra - MOON_R)} km(실제 101 x 122), 궤도 조정 ${ms(len(sub(stay.loi2.after.v, stay.loi2.before.v)))} m/s, 하강 궤도 점화 ${ms(len(sub(stay.doi.after, stay.doi.before)))} m/s`,
    `하강 시작: 고도 ${km(y.height(0))} km, 착륙점까지 ${km(y.range(0))} km`,
    `이륙: 처음 가속도 ${(up.x[0] * 1e6).toFixed(2)} m/s2, 궤도 진입 속도 ${ms(len(up.insert.v))} m/s, 랑데부 점화 ${meet.dv.map(ms).join(" / ")} m/s`,
    `귀환 점화 ${ms(home.dvTei)} m/s, 궤도 수정 ${(home.dv * 1e6).toFixed(2)} m/s(실제 1.46), 수정 전 근지점 +${km(home.high)} km, 대기권 진입 ${ms(home.entry.speed)} m/s(실제 11032), 비행각 -${(home.entry.angle * 180 / Math.PI).toFixed(2)}도(실제 -6.48)`,
  ] };
}
