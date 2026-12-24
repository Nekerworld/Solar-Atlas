// 아폴로 11호의 지구 → 달 비행을 중력과 추력으로 적분해 표본으로 굽는다.
//   실행: node scripts/chronicle/bake-apollo11.mjs
// 힘: 지구와 달의 중력(달의 위치는 앱의 moonScene) + 엔진 추력. 태양의 중력은 넣지 않는다.
// 풀이: 점화 시각과 길이는 NASA SP-4029 시각표로 고정하고, 추력의 크기와 방향을 미지수로 두어 결과(달 최근접 시각·고도, 궤도면)를 맞춘다.
// 단위: 1000 km, 초. 시각은 0초 = 1969-07-16 13:32:00 UTC.
import { moonSurface, siteAt, EARTH_R, MOON_R } from "../../frontend/src/scene/chronicle/paths.js";
import { jdOf } from "../../frontend/src/utils/missionClock.js";
import { MU_E, MU_M, T0, add, cross, dot, fly, len, moonR, moonV, mul, norm, sub } from "../../frontend/src/scene/chronicle/threeBody.js";
export { MU_E, MU_M, T0, add, cross, dot, fly, len, moonR, moonV, mul, norm, sub };

const DEG = Math.PI / 180;
export const at = text => (jdOf(`1969-07-${text}`) - T0) * 86400;

// 뉴턴법(수치 미분). f(x) → 오차 배열
export function solve(f, x, scale, { tol = 1e-9, limit = 40, name = "" } = {}) {
  const n = x.length;
  let e = f(x), size = Math.hypot(...e);
  for (let k = 0; k < limit && size > tol; k++) {
    const J = Array.from({ length: n }, (_, j) => {
      const y = [...x]; y[j] += scale[j];
      const z = [...x]; z[j] -= scale[j];
      const p = f(y), q = f(z);
      return p.map((value, i) => (value - q[i]) / (2 * scale[j]));
    });
    // 가우스 소거 J·dx = -e
    const A = Array.from({ length: n }, (_, i) => [...J.map(col => col[i]), -e[i]]);
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < n; r++) if (r !== i) { const g = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= g * A[i][c]; }
    }
    const dx = A.map((row, i) => row[n] / row[i]);
    let s = 1, next, ne, ns;
    for (; s > 1e-3; s /= 2) { next = x.map((value, i) => value + dx[i] * s); ne = f(next); ns = Math.hypot(...ne); if (ns < size) break; }
    if (!(ns < size)) break;
    x = next; e = ne; size = ns;
  }
  if (process.env.VERBOSE) console.log(name, "잔차", size.toExponential(2), "해", x.map(value => value.toPrecision(6)).join(" "));
  return { x, size };
}
// 달 기준 상태의 이체 문제 요소: 근월점 거리, 원월점 거리, 근월점까지 남은 시간, 근월점 방향, 각운동량
export function lunarElements(t, r, v) {
  const p = sub(r, moonR(t)), u = sub(v, moonV(t));
  const h = cross(p, u), rn = len(p);
  const ev = sub(mul(cross(u, h), 1 / MU_M), mul(p, 1 / rn)), e = len(ev);
  const energy = dot(u, u) / 2 - MU_M / rn, a = -MU_M / (2 * energy);
  const rp = dot(h, h) / MU_M / (1 + e), ra = e < 1 ? a * (1 + e) : Infinity;
  const nu = Math.atan2(dot(cross(ev, p), h) / len(h), dot(ev, p));
  let left = null;
  if (e > 1) {
    const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2));
    left = -(e * Math.sinh(F) - F) * Math.sqrt((-a) ** 3 / MU_M);
  }
  return { rp, ra, e, left, peri: norm(ev), h: norm(h), speed: len(u), alt: rn - MOON_R, p, u };
}

// ── 시각표(NASA SP-4029 "Apollo by the Numbers", 아폴로 11호)
export const TIMES = {
  tli: at("16 16:16:16"), tliEnd: at("16 16:22:03.3"), mcc: at("17 16:16:58"), mccEnd: at("17 16:17:01.1"),
  loi: at("19 17:21:50"), loiEnd: at("19 17:27:47.5"),
  landing: at("20 20:17:40"), ascent: at("21 17:54:00"),
  homeMcc: at("22 20:01:57"), homeMccEnd: at("22 20:02:07"), entry: at("24 16:35:05.7"),
};
const SITE = [0.674, 23.473];
const PARK_R = EARTH_R + 0.1855; // 약 100해리

export function outbound({ periAfterTli = 1.30, periTime = at("19 17:25:30"), periAlt = 0.1125 } = {}) {
  // 주차 궤도면: 경사 32.52도로 발사장 위를 지나는 면. 승교점 방향은 조금(turn) 돌릴 수 있게 둔다
  // (앱의 달 위치가 간략식이라 실제와 1도쯤 다르다. 주차 궤도는 재현에서 건너뛰는 구간이다)
  const up = norm(siteAt(28.608, -80.604, T0)), east = norm(cross([0, 1, 0], up)), north = cross(up, east);
  const incl = 32.521 * DEG, az = Math.asin(Math.cos(incl) / Math.sqrt(1 - up[1] ** 2));
  const plane0 = norm(cross(up, add(mul(north, Math.cos(az)), mul(east, Math.sin(az)))));
  const frame = turn => {
    const plane = [plane0[0] * Math.cos(turn) + plane0[2] * Math.sin(turn), plane0[1], -plane0[0] * Math.sin(turn) + plane0[2] * Math.cos(turn)];
    const ex = norm(cross(plane, [0, 1, 0]));
    return { plane, ex, ey: cross(plane, ex) };
  };
  const rate = Math.sqrt(MU_E / PARK_R ** 3), parkV = rate * PARK_R;
  const parking = (phase, turn, t) => {
    const { ex, ey } = frame(turn);
    const a = phase + rate * (t - TIMES.tli);
    return [add(mul(ex, PARK_R * Math.cos(a)), mul(ey, PARK_R * Math.sin(a))), add(mul(ex, -parkV * Math.sin(a)), mul(ey, parkV * Math.cos(a)))];
  };
  // 달 궤도면: 착륙 시각과 다음 날 이륙 시각의 착륙지를 모두 지나고, 달의 공전과 반대로 돈다
  const site = t => norm(sub(moonSurface(...SITE, T0 + t / 86400), moonR(t)));
  let lunarPlane = norm(cross(site(TIMES.landing), site(TIMES.ascent)));
  if (dot(lunarPlane, cross(moonR(TIMES.loi), moonV(TIMES.loi))) > 0) lunarPlane = mul(lunarPlane, -1);

  // S-IVB: 배기 속도 약 4.13 km/s(비추력 421초). 추력은 진행 방향
  const burnTli = ([phase, a0, turn]) => {
    const ve = 4.13e-3;
    const thrust = (t, r, v) => mul(norm(v), a0 / (1 - a0 * (t - TIMES.tli) / ve));
    return { thrust, start: parking(phase, turn, TIMES.tli) };
  };
  const leg1 = (x, t1, options) => {
    const { thrust, start } = burnTli(x);
    const [r, v] = fly(TIMES.tli, TIMES.tliEnd, start[0], start[1], { thrust, record: options?.record });
    return fly(TIMES.tliEnd, t1, r, v, options);
  };
  // 1) 달 중력 없이 만나는 점부터: 주차 궤도 위치를 훑어 가장 가까운 해를 찾고, 달 중심을 겨눈다
  const meet = periTime - 14 * 3600; // 중력권에 들어서기 전까지만 적분하고, 달 기준 요소로 맞춘다
  const goalAt = (x, target) => {
    const [r, v] = leg1(x, meet);
    const m = moonR(meet), rel = sub(r, m), relV = sub(v, moonV(meet));
    // 직진했을 때 달 곁을 지나는 점(b 평면)과 시각
    const s = norm(relV), tau = -dot(rel, s) / len(relV);
    const b = add(rel, mul(relV, tau));
    const side = norm(cross(s, lunarPlane)), over = cross(side, s);
    return [dot(b, side) - target.b, dot(b, over) - target.z, (meet + tau - target.t) / 3600];
  };
  let best = null;
  const reach = len(moonR(meet)) - 30; // 중력권에 닿을 무렵의 지구 거리
  for (let k = 0; k < 72; k++) {
    let lo = 6.0e-6, hi = 6.4e-6;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (len(leg1([k * 5 * DEG, mid, 0], meet, { fine: 0.05 })[0]) < reach) lo = mid; else hi = mid;
    }
    const x = [k * 5 * DEG, (lo + hi) / 2, 0];
    const size = len(sub(leg1(x, meet, { fine: 0.05 })[0], moonR(meet)));
    if (!best || size < best.size) best = { x, size };
  }
  if (process.env.VERBOSE) console.log("처음 추정", best);
  let sol = { x: best.x };
  const scale = [1e-5, 1e-10, 1e-5];
  sol = solve(x => goalAt(x, { b: 0, z: 0, t: periTime }), sol.x, scale, { name: "달 중심 겨누기", tol: 1e-4 });
  // 2) 달 중력까지 넣어 최근접 고도, 시각, 궤도면을 맞춘다. 부호 있는 b: 달의 뒤편을 돌아 공전과 반대로
  const arrive = (state, t, goal) => {
    const el = lunarElements(t, ...state);
    // 궤도면 조건: 근월점이 목표 달 궤도면 위에 있다. 도는 방향이 반대면 부호로 알린다
    const sense = Math.sign(dot(el.h, lunarPlane)) || 1;
    return [sense * el.rp - (MOON_R + goal.alt), (t + el.left - goal.t) / 600, dot(el.peri, lunarPlane) * 5];
  };
  const near = periTime - 1.5 * 3600;
  const side1 = [8, -8].map(b => solve(x => goalAt(x, { b, z: 0, t: periTime }), sol.x, scale, { name: `b=${b}`, tol: 1e-4 }))
    .map(s => ({ ...s, el: lunarElements(near, ...leg1(s.x, near)) })).find(s => dot(s.el.h, lunarPlane) > 0);
  const tli = solve(x => arrive(leg1(x, near), near, { alt: periAfterTli, t: periTime }), side1.x, scale, { name: "TLI", tol: 1e-7 });
  // 3) 궤도 수정: 3초 점화(가속도 벡터 셋)로 최근접 고도를 낮춘다
  const before = leg1(tli.x, TIMES.mcc);
  const leg2 = (x, t1, options) => {
    const thrust = () => x;
    const [r, v] = fly(TIMES.mcc, TIMES.mccEnd, before[0], before[1], { thrust });
    return fly(TIMES.mccEnd, t1, r, v, options);
  };
  const mcc = solve(x => arrive(leg2(x, near), near, { alt: periAlt, t: periTime }), [0, 0, 0], [1e-9, 1e-9, 1e-9], { name: "MCC-2", tol: 1e-7 });
  // 4) 달 궤도 진입: 진행 반대 방향. 배기 속도 약 3.08 km/s(비추력 314초)
  const start = leg2(mcc.x, TIMES.loi);
  const loiThrust = ([a0, pitch, yaw]) => (t, r, v) => {
    const u = sub(v, moonV(t)), p = sub(r, moonR(t));
    const f = norm(u), w = norm(cross(p, u)), n = cross(w, f);
    const d = add(add(mul(f, -Math.cos(pitch) * Math.cos(yaw)), mul(n, Math.sin(pitch))), mul(w, Math.sin(yaw)));
    return mul(norm(d), a0 / (1 - a0 * (t - TIMES.loi) / 3.08e-3));
  };
  const loiEndState = x => fly(TIMES.loi, TIMES.loiEnd, start[0], start[1], { thrust: loiThrust(x) });
  const loiError = x => {
    const el = lunarElements(TIMES.loiEnd, ...loiEndState(x));
    return [el.rp - MOON_R - 0.1111, el.ra - MOON_R - 0.3143, dot(cross(el.h, lunarPlane), norm(el.p))];
  };
  let loi = null;
  for (const a0 of [2.1e-6, 2.15e-6, 2.2e-6]) for (const pitch of [-0.1, 0, 0.1]) {
    const found = solve(loiError, [a0, pitch, 0], [1e-10, 1e-5, 1e-5], { name: "LOI", tol: 1e-7 });
    if (!loi || found.size < loi.size) loi = found;
  }
  return { lunarPlane, parking: t => parking(tli.x[0], tli.x[2], t), tli, mcc, loi, leg1: (t, o) => leg1(tli.x, t, o), leg2: (t, o) => leg2(mcc.x, t, o),
    mccFly: record => fly(TIMES.mcc, TIMES.mccEnd, before[0], before[1], { thrust: () => mcc.x, record }),
    loiFly: record => fly(TIMES.loi, TIMES.loiEnd, start[0], start[1], { thrust: loiThrust(loi.x), record }), loiStart: start, near, meet };
}
