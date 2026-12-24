// 지구 중심 합성 경로: 발사·궤도·재진입(launch)과 지구–달 비행(cislunar).
// 좌표: 지구 중심 적도 관성계를 장면 축으로 바꾼 것(x=춘분점, y=북극, z=-y_eq), 단위 1000 km, 시간은 율리우스일.
import { gmst, jdOf, moonPosition } from "../../utils/missionClock";
import { CLIMBS } from "../../data/chronicle/accidents";

export const EARTH_R = 6.371;
export const MOON_R = 1.737;
const DEG = Math.PI / 180;
const OBL = 23.4393 * DEG;
const MU_EARTH = 398600e-9 * 86400 ** 2; // (1000 km)³/day²
const MU_MOON = 4902.8e-9 * 86400 ** 2;
const SEC = 1 / 86400;

// ── 벡터 도우미(배열 3개)
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => mul(a, 1 / (len(a) || 1));
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = s => s * s * (3 - 2 * s);
export const vec = { add, sub, mul, dot, cross, len, norm, lerp };

// 황도 → 적도 → 장면
export function eclToScene(v) {
  const ye = v[1] * Math.cos(OBL) - v[2] * Math.sin(OBL);
  const ze = v[1] * Math.sin(OBL) + v[2] * Math.cos(OBL);
  return [v[0], ze, -ye];
}
export const moonScene = jd => eclToScene(moonPosition(jd));

// 지구 고정 위도·경도 → 장면(지구 회전 각 g = GMST)
export function earthFixed(lat, lon, r = EARTH_R) {
  const la = lat * DEG;
  const lo = lon * DEG;
  return [Math.cos(la) * Math.cos(lo) * r, Math.sin(la) * r, -Math.cos(la) * Math.sin(lo) * r];
}
export function rotateY(v, g) {
  return [v[0] * Math.cos(g) + v[2] * Math.sin(g), v[1], -v[0] * Math.sin(g) + v[2] * Math.cos(g)];
}
export const siteAt = (lat, lon, jd, alt = 0) => rotateY(earthFixed(lat, lon, EARTH_R + alt), gmst(jd));

// 원점 중심 평면 위 극좌표 보간(반지름은 부드럽게, 각속도 ∝ 1/r²)
function polarArc(q0, q1, normal, sweepHint = null) {
  const z0 = dot(q0, normal);
  const z1 = dot(q1, normal);
  const p0 = sub(q0, mul(normal, z0));
  const p1 = sub(q1, mul(normal, z1));
  const u = norm(p0);
  const w = norm(cross(normal, u));
  const r0 = len(p0);
  const r1 = len(p1);
  let phi = Math.atan2(dot(p1, w), dot(p1, u));
  if (phi < 0) phi += Math.PI * 2;
  if (sweepHint !== null && phi < sweepHint * 0.4) phi += Math.PI * 2;
  const N = 200;
  const radius = s => r0 + (r1 - r0) * (1 - Math.cos(Math.PI * s)) / 2;
  const acc = [0];
  for (let i = 1; i <= N; i++) acc.push(acc[i - 1] + 1 / radius((i - 0.5) / N) ** 2);
  return s => {
    const x = clamp01(s) * N;
    const i = Math.min(N - 1, Math.floor(x));
    const f = x - i;
    const a = phi * (acc[i] + (acc[i + 1] - acc[i]) * f) / acc[N];
    const r = radius(clamp01(s));
    return add(add(mul(u, r * Math.cos(a)), mul(w, r * Math.sin(a))), mul(normal, z0 + (z1 - z0) * smooth(clamp01(s))));
  };
}

// 케플러 타원: 근점 방향 u, 평면 법선 n, 근점 통과 시각 tp
function ellipse(u, n, rp, ra, tp, mu = MU_EARTH) {
  const a = (rp + ra) / 2;
  const e = (ra - rp) / (ra + rp);
  const period = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
  const w = norm(cross(n, u));
  return {
    period,
    at(jd) {
      const M = 2 * Math.PI * ((jd - tp) / period);
      // 이심률이 큰 전이 궤도에서도 수렴하도록: M을 [-π, π]로 접고 π에서 출발
      const turns = Math.round(M / (2 * Math.PI));
      const Mr = M - turns * 2 * Math.PI;
      let E = e > 0.8 ? Math.sign(Mr || 1) * Math.PI : Mr;
      for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
      E += turns * 2 * Math.PI;
      const x = a * (Math.cos(E) - e);
      const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
      return add(mul(u, x), mul(w, y));
    },
  };
}

// 발사장 기준 상승 평면: 방위각으로 정한다
function launchPlane(site, t0, spec) {
  const [lat, lon] = site;
  const r = norm(siteAt(lat, lon, t0));
  const north0 = [0, 1, 0];
  const east = norm(cross(north0, r));
  const north = cross(r, east);
  let az;
  if (spec.azimuth !== undefined) az = spec.azimuth * DEG;
  else {
    const ratio = Math.cos((spec.inclination ?? Math.abs(lat) + 1) * DEG) / Math.cos(lat * DEG);
    az = Math.asin(Math.max(-1, Math.min(1, ratio)));
    if (spec.azimuthSouth) az = Math.PI - az;
  }
  const dir = add(mul(north, Math.cos(az)), mul(east, Math.sin(az)));
  return { r, dir, normal: norm(cross(r, dir)) };
}
const inPlane = (plane, theta, radius) => add(mul(plane.r, radius * Math.cos(theta)), mul(plane.dir, radius * Math.sin(theta)));

// 지상 지점으로 내려오는 경로(재진입·부스터 귀환·착수)
function descend(from, t0, t1, lat, lon, loft = 0, verticalFinish = false) {
  return jd => {
    const s = clamp01((jd - t0) / (t1 - t0));
    const end = siteAt(lat, lon, jd);
    const start = typeof from === "function" ? from(t0) : from;
    const dirS = norm(start);
    const dirE = norm(end);
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(dirS, dirE))));
    const k = angle < 1e-6 ? 0 : 1;
    const secondsLeft = (t1 - jd) / SEC;
    const align = verticalFinish ? smooth(clamp01((85 - secondsLeft) / (85 - 28))) : 0;
    const f = 1 - (1 - s) ** 1.6 * (1 - align);
    const d = k ? norm(add(mul(dirS, Math.sin((1 - f) * angle)), mul(dirE, Math.sin(f * angle)))) : dirE;
    const h0 = len(start) - EARTH_R;
    // 솟구침(loft)은 끝에서 기울기가 0인 곡선으로: sin(πs)는 착지 순간에도 빠르게 내려와 땅에 처박혔다
    // 착지 직전 속도가 0에 가깝도록 끝이 납작한 곡선(남은 시간의 세제곱): 10초 전 약 11 m/s, 5초 전 약 3 m/s
    const settle = s * s * s * (s * (s * 6 - 15) + 10);
    const h = h0 * (1 - settle) + loft * 9.48 * s * (1 - s) ** 3;
    return mul(d, EARTH_R + Math.max(0, h));
  };
}

// 실측 비행 자료 키프레임 [초, 고도 km, 거리 km]을 단조 3차 보간(Fritsch–Carlson)한다: 값이 키프레임 사이에서 튀어 오르지 않는다
function keyframeTrack(keys) {
  const t = keys.map(k => k[0]);
  const column = c => {
    const y = keys.map(k => k[c]);
    const n = y.length;
    const d = t.slice(0, -1).map((_, i) => (y[i + 1] - y[i]) / (t[i + 1] - t[i]));
    const m = y.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i];
      const r = a * a + b * b;
      if (r > 9) { const k = 3 / Math.sqrt(r); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    return x => {
      if (x <= t[0]) return y[0];
      if (x >= t[n - 1]) return y[n - 1];
      let i = 0;
      while (x > t[i + 1]) i++;
      const h = t[i + 1] - t[i], u = (x - t[i]) / h;
      const u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  };
  return { alt: column(1), range: column(2) };
}

function boosterReturn(craft, at, land, target, droneShip, planeNormal, flipSeconds, verticalFinish, profile = null, boostSeconds = 30) {
  const start = craft(at);
  const initialVelocity = sub(craft(at + SEC), craft(at - SEC));
  const coast = ballistic(start, initialVelocity, at);
  const descent = descend(start, at, land, ...target, (len(start) - EARTH_R) * 0.8, verticalFinish);
  const flipEnd = at + flipSeconds * SEC;
  const boostEnd = flipEnd + boostSeconds * SEC;
  const joinEnd = droneShip ? at + 55 * SEC : boostEnd;
  const path = profile ?? (jd => {
    if (jd <= flipEnd) return coast(Math.max(at, jd));
    if (jd >= joinEnd) return descent(jd);
    const mix = smooth((jd - flipEnd) / (joinEnd - flipEnd));
    return lerp(coast(jd), descent(jd), mix);
  });
  // Use ground-relative motion for the flip, even when the playback is paused or scrubbed.
  const groundVelocity = (sample, jd) => sub(rotateY(sample(jd + SEC), gmst(jd) - gmst(jd + SEC)),
    rotateY(sample(jd - SEC), gmst(jd) - gmst(jd - SEC)));
  const forward = norm(groundVelocity(craft, at));
  const reverseVelocity = mul(norm(groundVelocity(coast, flipEnd)), -1);
  const retro = dot(forward, reverseVelocity) < -0.85 ? reverseVelocity : mul(forward, -1);
  function turn(from, to, fraction) {
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(from, to))));
    const tangent = sub(to, mul(from, dot(from, to)));
    const side = norm(len(tangent) > 1e-6 ? tangent : cross(planeNormal, from));
    return norm(add(mul(from, Math.cos(angle * fraction)), mul(side, Math.sin(angle * fraction))));
  }
  const entryStart = land - 78 * SEC;
  const entryEnd = entryStart + 19 * SEC;
  // 슈퍼 헤비는 재진입 점화 없이 낙하하고, 착륙 점화를 약 30초 한다
  const landingStart = land - (profile ? 31 : 24) * SEC;
  const entryNose = norm(mul(groundVelocity(path, entryStart), -1));
  return { path, land, pose(jd) {
    const up = norm(path(Math.min(jd, land)));
    if (jd < flipEnd) return { nose: turn(forward, retro, smooth(clamp01((jd - at - SEC) / (flipEnd - at - SEC)))), firing: false };
    if (!droneShip && jd < boostEnd) return { nose: retro, firing: true };
    if (jd < entryStart) return { nose: turn(retro, entryNose, smooth(clamp01((jd - joinEnd) / (entryStart - joinEnd)))), firing: false };
    const nose = len(entryNose) ? turn(entryNose, up, smooth(clamp01((jd - entryEnd) / (landingStart - entryEnd)))) : up;
    return { nose, firing: (!profile && jd < entryEnd) || jd >= landingStart && jd < land };
  } };
}

// ───────────── launch
// Approximate the published injection energy using tangential thrust under Earth gravity.
function departurePath(orbit, t0, injection) {
  const { startSec, cutoffSec, releaseSec, c3 } = injection;
  const start = t0 + startSec * SEC;
  const duration = cutoffSec - startSec;
  const steps = Math.ceil(duration / 2);
  const step = duration / steps;
  const mu = MU_EARTH * SEC ** 2;
  const initial = { p: orbit(start), v: sub(orbit(start + 0.5 * SEC), orbit(start - 0.5 * SEC)) };
  const acceleration = (p, v, thrust) => add(mul(p, -mu / len(p) ** 3), mul(norm(v), thrust));
  const advance = ({ p, v }, dt, thrust) => {
    const midV = add(v, mul(acceleration(p, v, thrust), dt / 2));
    const midP = add(p, mul(v, dt / 2));
    return { p: add(p, mul(midV, dt)), v: add(v, mul(acceleration(midP, midV, thrust), dt)) };
  };
  const powered = (thrust, samples) => {
    let state = initial;
    for (let i = 0; i < steps; i++) {
      state = advance(state, step, thrust);
      samples?.push(state.p);
    }
    return state;
  };
  let low = 0, high = 0.0001;
  for (let i = 0; i < 18; i++) {
    const thrust = (low + high) / 2;
    const { p, v } = powered(thrust);
    if ((dot(v, v) - 2 * mu / len(p)) * 1e6 < c3) low = thrust;
    else high = thrust;
  }
  const burn = [initial.p];
  let state = powered((low + high) / 2, burn);
  const coast = [state.p];
  for (let sec = cutoffSec; sec < releaseSec + 240; sec += 2) {
    state = advance(state, 2, 0);
    coast.push(state.p);
  }
  return jd => {
    if (jd <= start) return orbit(jd);
    const seconds = (jd - start) / SEC;
    const burning = seconds < duration;
    const samples = burning ? burn : coast;
    const offset = burning ? seconds / step : (seconds - duration) / 2;
    const index = Math.min(samples.length - 2, Math.floor(offset));
    return lerp(samples[index], samples[index + 1], offset - index);
  };
}

// 정해진 상승 고도 [초, km]: 첫 구간은 멈춘 상태에서 차츰 가속한다(보간 곡선은 출발 속도가 0이 아니라 기체가 튀어 올랐다)
function climbTrack(keys) {
  if (!keys) return null;
  const { alt } = keyframeTrack(keys.map(([sec, km]) => [sec, km, 0]));
  const [t1, h1] = keys[1];
  const slope = (alt(t1 + 0.01) - h1) / 0.01 * t1; // 첫 구간의 끝에서 높이와 속도가 보간 곡선과 이어지게 한다
  return sec => {
    if (sec >= t1) return alt(sec);
    const s = Math.max(0, sec) / t1;
    return (3 * h1 - slope) * s * s + (slope - 2 * h1) * s ** 3;
  };
}

export function buildLaunchPlan(stage, missionId) {
  const climb = climbTrack(CLIMBS[missionId]);
  const spec = stage.launch;
  const t0 = jdOf(spec.at ?? stage.epoch);
  const [lat, lon] = spec.site;
  const plane = launchPlane(spec.site, t0, spec);
  const sepJd = (spec.stages ?? []).map(s => (s.separateSec !== undefined ? t0 + s.separateSec * SEC : null));
  const phases = [];
  let craft;
  let profileAt = null;
  let insertJd = null;
  let endJd;
  if (spec.kind === "orbit") {
    const hp = spec.perigeeKm / 1000;
    const ha = spec.apogeeKm / 1000;
    const insertSec = spec.insertSec ?? 540;
    insertJd = t0 + insertSec * SEC;
    const thetaIns = insertSec * 2.4 / 6371;
    const decayJd = spec.decay ? jdOf(spec.decay) : null;
    const orbitAt = (jd) => {
      let rp = EARTH_R + hp;
      let ra = EARTH_R + ha;
      if (decayJd && jd > insertJd) {
        const f = clamp01((jd - insertJd) / (decayJd - insertJd)) ** 4;
        ra = ra - (ra - EARTH_R - 0.12) * f;
        rp = Math.min(rp, ra) - (Math.min(rp, ra) - EARTH_R - 0.1) * f;
      }
      const u = norm(inPlane(plane, thetaIns, 1));
      return ellipse(u, plane.normal, rp, Math.max(rp, ra), insertJd).at(jd);
    };
    const outbound = spec.injection ? departurePath(orbitAt, t0, spec.injection) : orbitAt;
    const reentry = spec.reentry;
    const reStart = reentry ? t0 + reentry.startSec * SEC : null;
    const reLand = reentry ? t0 + reentry.landSec * SEC : null;
    const fall = reentry ? descend(orbitAt, reStart, reLand, reentry.landing[0], reentry.landing[1]) : null;
    craft = jd => {
      if (jd <= t0) return siteAt(lat, lon, jd);
      if (jd < insertJd) {
        const s = (jd - t0) / (insertJd - t0);
        // 수직 상승(약 T+12초까지) → 피치 킥 → 중력 선회: 처음엔 아주 조금씩, 고도가 오를수록 빠르게 눕는다
        const theta = thetaIns * s ** 2.4 * smooth(clamp01((s - 0.024) / 0.2));
                // 실제 상승 고도에 맞춘 곡선(STS 기준 T+30초 약 3.5 km, T+60초 약 15 km, SRB 분리 T+2분 약 45 km):
        // 처음엔 느리게 가속하고, 삽입 직전에는 수직 속도가 0이 되어 궤도에 부드럽게 얹힌다
        const h = climb ? climb((jd - t0) / SEC) / 1000 : hp * Math.sin(Math.PI / 2 * s) ** 1.6 * smooth(Math.min(1, s / 0.1));
        // 발사대에서 출발하도록 처음 몇 초는 지구와 함께 돈다
        const p = inPlane(plane, theta, EARTH_R + h);
        // 저고도에서는 지구와 함께 도는 좌표(발사대 기준)로, 올라갈수록 관성 궤도로 넘어간다
        // 궤도면의 출발점과 실제 발사대 위치의 차이를 처음에 메운다
        const fix = mul(sub(siteAt(lat, lon, t0), inPlane(plane, 0, EARTH_R)), 1 - smooth(clamp01(s * 4)));
        const corotating = rotateY(add(p, fix), gmst(jd) - gmst(t0));
        return lerp(corotating, p, smooth(clamp01((s - 0.05) / 0.95)));
      }
      if (reentry && jd >= reStart) return jd >= reLand ? siteAt(reentry.landing[0], reentry.landing[1], jd) : fall(jd);
      return outbound(jd);
    };
    endJd = reLand ?? decayJd ?? t0 + 3;
    const injectionJd = spec.injection ? t0 + spec.injection.startSec * SEC : null;
    phases.push({ from: t0, to: insertJd, kind: "ascent" }, { from: insertJd, to: injectionJd ?? reStart ?? endJd, kind: "orbit" });
    if (injectionJd) phases.push({ from: injectionJd, to: t0 + (spec.injection.releaseSec + 120) * SEC, kind: "transfer" });
    if (reentry) phases.push({ from: reStart, to: reLand, kind: "reentry" });
  } else {
    const flight = spec.flightSec * SEC;
    const range = spec.rangeKm / 6371;
    const apo = spec.apogeeKm / 1000;
    const burn = (spec.stages?.[0]?.burnSec ?? spec.flightSec * 0.25) * SEC;
    endJd = t0 + flight;
    // 연소 구간: 수직으로 솟다가 서서히 기울고(높이 ∝ t², 거리 ∝ t³),
    // 연소가 끝나면 탄도 비행(높이는 포물선, 거리는 등속). 두 구간의 위치·속도가 이어지도록 정한다.
    const tb = Math.min(0.45, burn / flight);
    const rest = 1 - tb;
    const u = rest / (2 + tb / rest); // 연소 종료 → 정점
    const ta = tb + u; // 정점 시각(비율)
    const gAcc = 2 / (1 - ta) ** 2; // 정점 높이 1 기준
    const hb = tb * u * gAcc / 2;
    const vx = 1 / (rest + tb / 3);
    const xb = vx * tb / 3;
    // 실측 키프레임이 있으면(스타십) 상승·단 분리·탄도 비행을 그 자료대로 그린다
    const track = spec.profile ? keyframeTrack(spec.profile) : null;
    const alongPlane = (h, theta, jd) => {
      const f = norm(earthFixed(lat, lon));
      const dE = norm(rotateY(plane.dir, -gmst(t0)));
      return rotateY(add(mul(f, (EARTH_R + h) * Math.cos(theta)), mul(dE, (EARTH_R + h) * Math.sin(theta))), gmst(jd));
    };
    profileAt = keys => {
      const k = keyframeTrack(keys);
      return jd => { const sec = (jd - t0) / SEC; return alongPlane(Math.max(0, k.alt(sec)) / 1000, k.range(sec) / 6371, jd); };
    };
    if (track) craft = jd => { const sec = (jd - t0) / SEC; return alongPlane(Math.max(0, track.alt(sec)) / 1000, track.range(sec) / 6371, jd); };
    else craft = jd => {
      const s = clamp01((jd - t0) / flight);
      // 처음 몇 초는 수직 상승(발사탑을 벗어날 때까지), 그 뒤 서서히 기운다
      const sec = s * spec.flightSec;
      const vertical = smooth(clamp01((sec - 10) / 25));
      const x = (s < tb ? xb * (s / tb) ** 3 : xb + vx * (s - tb)) * (s < tb ? vertical : 1);
      const hn = s < tb ? hb * (s / tb) ** 2 : 1 - gAcc * (s - ta) ** 2 / 2;
      const theta = range * x;
      const h = apo * Math.max(0, hn);
      const f = norm(earthFixed(lat, lon));
      const dE = norm(rotateY(plane.dir, -gmst(t0)));
      return rotateY(add(mul(f, (EARTH_R + h) * Math.cos(theta)), mul(dE, (EARTH_R + h) * Math.sin(theta))), gmst(jd));
    };
    phases.push({ from: t0, to: endJd, kind: "flight" });
  }
  // 분리된 단들
  const spent = (spec.stages ?? []).map((s, i) => {
    const at = sepJd[i];
    if (!at || (i === spec.stages.length - 1 && !spec.showUpperStageSeparation)) return null;
    const p0 = craft(at);
    const v = sub(craft(at + 2 * SEC), p0);
    const items = [];

    if (s.returnSec) {
      let site = s.landingSite;
      if (s.catch) site = spec.site;
      // Demo-2 planned recovery point. Inspiration4 only has a documented downrange distance.
      if (missionId === "crew-dragon-demo2" && s.droneShip && !site) site = [32.06667, -77.11722];
      if (s.droneShip && !site) {
        const distance = missionId === "inspiration4" ? 0.543 / EARTH_R : 0.095;
        const launchRadial = norm(earthFixed(lat, lon));
        const groundHeading = norm(rotateY(plane.dir, -gmst(t0)));
        const dr = add(mul(launchRadial, Math.cos(distance)), mul(groundHeading, Math.sin(distance)));
        site = [Math.asin(dr[1] / len(dr)) / DEG, Math.atan2(-dr[2], dr[0]) / DEG];
      }
      const land = t0 + s.returnSec * SEC;
      const back = (target, side) => {
        let model;
        if (s.catch) model = "mechazillaRecovery";
        else if (s.droneShip) model = missionId === "inspiration4" ? "jrtiRecovery" : "ocislyRecovery";
        else if (missionId === "falcon9-landing" || missionId === "falcon-heavy-demo") {
          // LC-13 pad centers from Launch Library 2 (landing locations 4 and 5).
          model = side === 1 ? "lz2Recovery" : "lz1Recovery";
          target = side === 1 ? [28.48775, -80.544964] : [28.485712, -80.542963];
        }
        return {
          ...(s.returnProfile && profileAt
            // 실측 귀환 자료(스타십 슈퍼 헤비): 분리 → 플립 10초 → 부스트백 약 50초 → 탄도 낙하 → 착륙 점화
            ? boosterReturn(craft, at, land, target, false, plane.normal, 10, true, profileAt(s.returnProfile), 50)
            : boosterReturn(craft, at, land, target, Boolean(s.droneShip), plane.normal, s.sideLanding ? 16 : 25, Boolean(s.sideLanding))),
          target, facility: model && {
            model, tower: Boolean(s.catch), offshore: Boolean(s.droneShip),
            // Approximate loaded freeboard of the recovery barge, in metres.
            elevation: s.droneShip ? 2.3 : 0.06,
          },
        };
      };
      if (s.sideLanding) {
        s.sideLanding.forEach((target, k) => items.push({ part: "booster", index: k, ...back(target, k) }));
        items.push({ part: "core", path: ballistic(p0, v, at), fade: at + 120 * SEC });
      } else items.push({ part: "all", ...back(site ?? spec.site) });
    } else {
      items.push({ part: "all", path: ballistic(p0, v, at), fade: at + 90 * SEC });
    }
    return { index: i, at, items };
  });
  return { kind: "launch", t0, endJd, insertJd, plane, craft, spent: spent.filter(Boolean), sepJd, phases,
    dock: spec.dock ? jdOf(spec.dock) : null, undock: spec.undock ? jdOf(spec.undock) : null };
}

function ballistic(p0, v, at) {
  return jd => {
    const dt = (jd - at) * 86400;
    const fall = mul(norm(p0), -0.0000045 * dt * dt);
    return add(add(p0, mul(v, dt / 2)), fall);
  };
}

// ───────────── cislunar
const moonFrame = (jd) => {
  const m = moonScene(jd);
  const x = norm(mul(m, -1));
  const nOrbit = norm(cross(m, sub(moonScene(jd + 0.01), m)));
  const z = nOrbit;
  const y = cross(z, x);
  return { m, x, y, z };
};
// 달 중심 기준으로 방향은 구면 보간, 고도는 선형 보간(직선 보간은 달 속을 지나간다)
function moonArc(a, b, t, jd) {
  const m = moonFrame(jd).m;
  const ra = sub(a, m), rb = sub(b, m);
  const la = len(ra), lb = len(rb);
  const ua = mul(ra, 1 / la), ub = mul(rb, 1 / lb);
  const ang = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2])));
  const sn = Math.sin(ang);
  const dir = sn < 1e-9 ? ua : add(mul(ua, Math.sin((1 - t) * ang) / sn), mul(ub, Math.sin(t * ang) / sn));
  // 고도는 끝에서 천천히 내려앉도록(마지막 구간에 수직 강하)
  const r = lb + (la - lb) * (1 - t) ** 2;
  return add(m, mul(dir, r));
}
export function moonSurface(lat, lon, jd, alt = 0) {
  const f = moonFrame(jd);
  const la = lat * DEG;
  const lo = lon * DEG;
  const d = add(add(mul(f.x, Math.cos(la) * Math.cos(lo)), mul(f.y, Math.cos(la) * Math.sin(lo))), mul(f.z, Math.sin(la)));
  return add(f.m, mul(d, MOON_R + alt));
}

// 위치·속도(1000 km, 일)와 그 시각에서 지구 중심 타원을 만든다(ellipse와 같은 모양의 at(jd))
function conicFromState(r, v, t0) {
  const h = cross(r, v);
  const rn = len(r);
  const ev = sub(mul(cross(v, h), 1 / MU_EARTH), mul(r, 1 / rn));
  const e = len(ev);
  const a = 1 / (2 / rn - dot(v, v) / MU_EARTH);
  if (!(a > 0) || !(e < 1)) return null;
  const u = e > 1e-9 ? norm(ev) : norm(r);
  const n = norm(h);
  const w = norm(cross(n, u));
  const nu = Math.atan2(dot(r, w), dot(r, u));
  const E0 = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2));
  const M0 = E0 - e * Math.sin(E0);
  const tp = t0 - M0 / Math.sqrt(MU_EARTH / a ** 3);
  return ellipse(u, n, a * (1 - e), a * (1 + e), tp);
}

// 연소 경로 적분: 시작 위치·속도는 주차 궤도에서, 가속도 = 지구 중력 + 진행 방향 추력 a.
// 연소 끝의 비에너지가 전이 궤도(근지점 parkR, 원지점 raT)와 같아지는 a를 이분법으로 찾는다. 단위: 1000 km, 일.
function integrateBurn(orbitAt, start, end, raT, parkR) {
  const steps = Math.max(60, Math.round((end - start) * 86400)); // 1초 간격
  const dt = (end - start) / steps;
  const h = 1 / 86400;
  const r0 = orbitAt(start);
  const v0 = mul(sub(orbitAt(start + h), orbitAt(start - h)), 1 / (2 * h));
  const targetEnergy = -MU_EARTH / (parkR + raT);
  const run = (thrust, record) => {
    let r = r0, v = v0;
    const accel = (rr, vv) => add(mul(rr, -MU_EARTH / len(rr) ** 3), mul(norm(vv), thrust));
    for (let i = 0; i < steps; i++) {
      record?.(i, r);
      // RK4
      const k1v = accel(r, v), k1r = v;
      const k2v = accel(add(r, mul(k1r, dt / 2)), add(v, mul(k1v, dt / 2))), k2r = add(v, mul(k1v, dt / 2));
      const k3v = accel(add(r, mul(k2r, dt / 2)), add(v, mul(k2v, dt / 2))), k3r = add(v, mul(k2v, dt / 2));
      const k4v = accel(add(r, mul(k3r, dt)), add(v, mul(k3v, dt))), k4r = add(v, mul(k3v, dt));
      r = add(r, mul(add(add(k1r, mul(k2r, 2)), add(mul(k3r, 2), k4r)), dt / 6));
      v = add(v, mul(add(add(k1v, mul(k2v, 2)), add(mul(k3v, 2), k4v)), dt / 6));
    }
    record?.(steps, r);
    return { r, v, energy: dot(v, v) / 2 - MU_EARTH / len(r) };
  };
  let lo = 0, hi = 1;
  while (run(hi).energy < targetEnergy && hi < 1e6) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (run(mid).energy < targetEnergy) lo = mid; else hi = mid;
  }
  const samples = [];
  const last = run((lo + hi) / 2, (i, r) => { samples[i] = r; });
  return {
    end: last.r,
    // 연소 끝 상태(위치·속도)가 정하는 케플러 타원: 에너지가 전이 궤도와 정확히 같다
    coast: conicFromState(last.r, last.v, end),
    at(jd) {
      const x = Math.min(steps, Math.max(0, (jd - start) / dt));
      const i = Math.min(steps - 1, Math.floor(x));
      return lerp(samples[i], samples[i + 1], x - i);
    },
  };
}

export function buildCislunarPlan(stage) {
  const spec = stage.cislunar;
  const t0 = jdOf(stage.epoch);
  const mode = spec.mode ?? "orbit";
  const tli = jdOf(spec.tli);
  const arrive = jdOf(spec.arrive ?? spec.loi);
  const leave = spec.tei ? jdOf(spec.tei) : null;
  const splash = spec.splashdown ? jdOf(spec.splashdown) : null;
  const landingJd = spec.landing ? jdOf(spec.landing) : null;
  const ascentJd = spec.ascent ? jdOf(spec.ascent) : null;
  const endJd = splash ?? (spec.end ? jdOf(spec.end) : arrive + 3);
  const [lat, lon] = spec.launchSite;
  const mArrive = moonScene(arrive);
  const mHat = norm(mArrive);
  const site0 = siteAt(lat, lon, t0);
  let n = norm(cross(site0, mArrive));
  if (n[1] < 0) n = mul(n, -1);
  let u = mul(mHat, -1); // 근지점(TLI) 방향: 아래에서 케플러 전이 궤도에 맞춰 다시 잡는다
  let w = norm(cross(n, u));
  const parkR = EARTH_R + 0.185;
  const direct = tli - t0 < 0.02;
  const insert = direct ? t0 + 600 * SEC : t0 + 700 * SEC;
  const parkPeriod = 2 * Math.PI * Math.sqrt(parkR ** 3 / MU_EARTH);
  const phases = [];
  // 실제 TLI처럼 연소 한가운데에서 근지점(u)을 지나게 한다: 주차 궤도가 u에 닿는 시각과 전이 궤도의 근지점 시각을
  // 연소 시작이 아니라 연소 중간으로 둔다(주차 원궤도에 연소 끝 시각이 있을 때만).
  const burnHalf = !direct && !spec.phasing && !spec.heoRaise && spec.tliCutoff ? (jdOf(spec.tliCutoff) - tli) / 2 : 0;
  const perigeeJd = tli + burnHalf;

  // 지구 궤도(주차·위상 조정): TLI 순간 근지점 u에 있도록 맞춘다
  const phasing = spec.phasing ?? 0;
  let heo = null; // 아래에서 u가 정해진 뒤 만든다
  const raiseStart = insert;
  const phaseLen = phasing ? (tli - raiseStart) / phasing : 0;
  const earthOrbit = jd => {
    if (!phasing && heo) {
      // 고타원 지구 궤도(아르테미스 2호): 근지점 = TLI 지점, 한 바퀴 전에 원궤도에서 근지점 상승
      if (jd >= tli - heo.period) return heo.at(jd);
      const a = 2 * Math.PI * (jd - (tli - heo.period)) / parkPeriod;
      return add(mul(u, parkR * Math.cos(a)), mul(w, parkR * Math.sin(a)));
    }
    if (!phasing) {
      const a = 2 * Math.PI * (jd - perigeeJd) / parkPeriod;
      return add(mul(u, parkR * Math.cos(a)), mul(w, parkR * Math.sin(a)));
    }
    const k = Math.min(phasing - 1, Math.max(0, Math.floor((jd - raiseStart) / phaseLen)));
    const ra = EARTH_R + 0.17 * (150 / 0.17) ** ((k + 1) / phasing);
    const nat = 2 * Math.PI * Math.sqrt(((parkR + ra) / 2) ** 3 / MU_EARTH);
    const m = Math.max(1, Math.round(phaseLen / nat));
    const start = raiseStart + k * phaseLen;
    const rp = parkR;
    const a = (((phaseLen / m) / (2 * Math.PI)) ** 2 * MU_EARTH) ** (1 / 3);
    return ellipse(u, n, rp, Math.max(rp, 2 * a - rp), start).at(jd);
  };
  const ascent = jd => {
    const s = clamp01((jd - t0) / (insert - t0));
    const target = direct ? mul(u, parkR) : earthOrbit(insert);
    const pad = siteAt(lat, lon, jd);
    const d = norm(lerp(norm(pad), norm(target), smooth(s)));
    return mul(d, EARTH_R + (len(target) - EARTH_R) * Math.sin(Math.PI / 2 * s));
  };

  // 달 근처 기준점
  const lunarR = MOON_R + (spec.lunarAltKm ?? spec.periAltKm ?? 110) / 1000;
  const lead = norm(cross(n, mHat)); // 달이 공전해 가는 쪽
  const swing = ["free-return", "loop"].includes(mode);
  const swingHalf = swing ? 0.25 : 0;
  const approachJd = arrive - swingHalf;
  let arrivalPoint;
  if (mode === "impact" || (mode === "landing" && !spec.orbits)) arrivalPoint = jd => moonSurface(spec.landingSite[0], spec.landingSite[1], jd);
  else if (swing) arrivalPoint = jd => swingAt(jd);
  else arrivalPoint = jd => add(moonScene(jd), mul(lead, -lunarR));
  const tliStart = direct ? insert : tli;
  const tliCutoff = spec.tliCutoff ? jdOf(spec.tliCutoff) : tliStart;
  // 케플러 전이 궤도: 근지점(주차 궤도 고도)에서 출발해 정해진 시간에 도착 지점 거리에 닿는 타원.
  // 실제 궤도처럼 근지점 근처에서 빠르고 멀어질수록 느려지며, 속도로 그린 예측 궤도선도 깨끗한 타원이 된다.
  const arr0 = arrivalPoint(approachJd);
  const arrIn = sub(arr0, mul(n, dot(arr0, n)));
  const r1 = len(arrIn);
  const d1 = norm(arrIn);
  const transferStart = direct ? tliStart : perigeeJd;
  const dtT = approachJd - transferStart;
  const timeTo = ra => {
    const a = (parkR + ra) / 2, e = (ra - parkR) / (ra + parkR);
    const E = Math.acos(Math.min(1, Math.max(-1, (1 - r1 / a) / e)));
    return (E - e * Math.sin(E)) / Math.sqrt(MU_EARTH / a ** 3);
  };
  let lo = r1 * 1.0001, hi = r1 * 40;
  if (timeTo(lo) <= dtT) hi = lo;
  else for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (timeTo(mid) > dtT) lo = mid; else hi = mid; }
  const raT = hi;
  const eT = (raT - parkR) / (raT + parkR);
  const nu1 = Math.acos(Math.min(1, Math.max(-1, ((raT + parkR) / 2 * (1 - eT * eT) / r1 - 1) / eT)));
  u = norm(sub(mul(d1, Math.cos(nu1)), mul(cross(n, d1), Math.sin(nu1))));
  w = norm(cross(n, u));
  const transferOrbit = ellipse(u, n, parkR, raT, transferStart);
  // 고타원 궤도: 원지점 상승 시각(heoRaise)부터 TLI까지 정확히 한 바퀴가 되도록 원지점을 정한다
  if (spec.heoRaise && !phasing && !direct) {
    const P = tli - jdOf(spec.heoRaise);
    const aH = (MU_EARTH * (P / (2 * Math.PI)) ** 2) ** (1 / 3);
    heo = ellipse(u, n, parkR, 2 * aH - parkR, tli);
  }
  const p0 = direct ? mul(u, parkR) : earthOrbit(tli);
  void p0;
  const transferAt = jd => {
    const s = clamp01((jd - transferStart) / dtT);
    const base = transferOrbit.at(Math.min(jd, approachJd));
    // 끝부분: 궤도면 밖 성분과 움직이는 달의 위치 차이를 부드럽게 이어 붙인다
    const fix = sub(arrivalPoint(jd), transferOrbit.at(approachJd));
    return add(base, mul(fix, smooth(clamp01((s - 0.55) / 0.45))));
  };

  // 달 궤도: 관성 방향 고정, 도착 지점에서 시작
  const lunarPeriod = 2 * Math.PI * Math.sqrt(lunarR ** 3 / MU_MOON);
  const lunarOrbit = jd => {
    const a = 2 * Math.PI * (jd - arrive) / lunarPeriod;
    return add(moonScene(jd), add(mul(lead, -lunarR * Math.cos(a)), mul(mHat, lunarR * Math.sin(a))));
  };
  // 근접 스윙(자유 귀환·8자): 앞쪽 → 달 뒤편 → 뒤쪽
  function swingAt(jd) {
    const s = clamp01((jd - (arrive - swingHalf)) / (2 * swingHalf)); // 0..1
    const beta = -Math.PI * 0.75 + Math.PI * 1.5 * s;
    const r = lunarR * (1 + 3 * (2 * s - 1) ** 2);
    return add(moonScene(jd), add(mul(mHat, r * Math.cos(beta)), mul(lead, r * Math.sin(beta))));
  }

  const departJd = swing ? arrive + swingHalf : leave;
  let inbound = null;
  let entryJd = null;
  if (departJd && (splash || mode === "loop")) {
    const start = swing ? swingAt(departJd) : lunarOrbit(departJd);
    entryJd = splash ? splash - 900 * SEC : endJd;
    const endR = splash ? EARTH_R + 0.12 : 47.5;
    const sDir = norm(start);
    const backDir = norm(add(mul(sDir, Math.cos(Math.PI * 0.92)), mul(norm(cross(n, sDir)), Math.sin(Math.PI * 0.92))));
    const arc = polarArc(start, mul(backDir, endR), n, Math.PI);
    inbound = jd => arc((jd - departJd) / (entryJd - departJd));
  }
  const splashSite = spec.splashSite ?? [-15, -165];
  const finalFall = splash && inbound ? descend(inbound(entryJd), entryJd, splash, splashSite[0], splashSite[1]) : null;

  // TLI 연소(tli → tliCutoff): 주차 궤도에서 출발해 지구 중력 + 진행 방향 추력으로 적분한 경로.
  // 예전에는 주차 궤도와 전이 궤도의 위치를 섞었는데, 두 궤도가 벌어지는 만큼의 속도가 더해져 연소 도중 속력이
  // 12.8 km/s(쌍곡선)까지 튀었고, 예측 궤도선이 '탈출' 표시를 달았다. 추력 크기는 연소 끝의 에너지가 전이 궤도와
  // 같도록 이분법으로 고른다. 연소가 끝난 뒤에는 전이 궤도와의 위치 차이를 몇 시간에 걸쳐 천천히 지운다.
  const burn = !direct && tliCutoff > tliStart ? integrateBurn(earthOrbit, tliStart, tliCutoff, raT, parkR) : null;
  const BURN_BLEND = 0.25; // 일(6시간): 연소 끝 타원 → 계획된 전이 궤도로 넘겨받는 시간

  const craft = jd => {
    if (jd <= t0) return siteAt(lat, lon, jd);
    if (jd < insert) return ascent(jd);
    if (!direct && jd < tli) return earthOrbit(jd);
    if (jd < approachJd) {
      if (burn && jd >= tliStart && jd < tliCutoff) return burn.at(jd);
      if (burn?.coast && jd < tliCutoff + BURN_BLEND) {
        return lerp(burn.coast.at(jd), transferAt(jd), smooth(clamp01((jd - tliCutoff) / BURN_BLEND)));
      }
      return transferAt(jd);
    }
    if (swing && jd < arrive + swingHalf) return swingAt(jd);
    if (mode === "impact") return moonSurface(spec.landingSite[0], spec.landingSite[1], jd);
    if (mode === "landing") {
      if (!spec.orbits) return moonSurface(spec.landingSite[0], spec.landingSite[1], jd);
      const descentStart = landingJd - 0.012;
      if (jd < descentStart) return lunarOrbit(jd);
      if (jd < landingJd) {
        const s = smooth((jd - descentStart) / (landingJd - descentStart));
        return moonArc(lunarOrbit(jd), moonSurface(spec.landingSite[0], spec.landingSite[1], jd), s, jd);
      }
      return moonSurface(spec.landingSite[0], spec.landingSite[1], jd);
    }
    if (!swing && (!leave || jd < leave)) return lunarOrbit(jd);
    if (inbound && jd < entryJd) return inbound(jd);
    if (finalFall) return jd >= splash ? siteAt(splashSite[0], splashSite[1], jd) : finalFall(jd);
    return inbound ? inbound(entryJd) : lunarOrbit(jd);
  };
  // 착륙선(아폴로 17호): 하강·표면·상승
  const lander = mode === "landing-return" && landingJd ? jd => {
    const site = moonSurface(spec.landingSite[0], spec.landingSite[1], jd);
    const d0 = landingJd - 0.012;
    if (jd < d0 || jd > ascentJd + 0.16) return null;
    if (jd < landingJd) return moonArc(lunarOrbit(jd), site, smooth((jd - d0) / (landingJd - d0)), jd);
    if (jd < ascentJd) return site;
    return moonArc(lunarOrbit(jd), site, 1 - smooth((jd - ascentJd) / 0.16), jd);
  } : null;

  phases.push({ from: t0, to: insert, kind: "ascent" });
  if (!direct && heo) {
    phases.push({ from: insert, to: tli - heo.period, kind: "earth-orbit", period: parkPeriod });
    phases.push({ from: tli - heo.period, to: tli, kind: "earth-orbit", period: heo.period / 4 });
  } else if (!direct) phases.push({ from: insert, to: tli, kind: "earth-orbit", period: phasing ? phaseLen / 2 : parkPeriod });
  phases.push({ from: tliStart, to: approachJd, kind: "transfer" });
  if (swing) phases.push({ from: approachJd, to: arrive + swingHalf, kind: "swing" });
  const lunarEnd = mode === "landing" ? (spec.orbits ? landingJd : arrive) : leave;
  if (lunarEnd && lunarEnd > arrive && !swing) phases.push({ from: arrive, to: lunarEnd, kind: "lunar-orbit", period: lunarPeriod });
  if (inbound) phases.push({ from: departJd, to: entryJd, kind: "return" });
  if (finalFall) phases.push({ from: entryJd, to: splash, kind: "entry" });

  const event = spec.event ? { at: jdOf(spec.event.at), kind: spec.event.kind } : null;
  const impactJd = mode === "impact" ? arrive : null;
  return { kind: "cislunar", mode, t0, endJd, craft, lander, phases, event, impactJd, landingJd: landingJd ?? (mode === "landing" ? arrive : null),
    relayL2: !!spec.relayL2, lunarR, lunarPeriod, earthOrbit, moonLanded: mode === "landing" || mode === "impact" };
}

// 궤적선 표본: 구간마다 주기에 맞춘 해상도
export function samplePlan(plan, maxPerPhase = 900) {
  const out = [];
  for (const phase of plan.phases) {
    if (!(phase.to > phase.from)) continue;
    const span = phase.to - phase.from;
    const n = phase.period ? Math.min(maxPerPhase * 3, Math.max(60, Math.round(span / phase.period * 48))) : Math.min(maxPerPhase, 240);
    for (let i = 0; i <= n; i++) {
      const jd = phase.from + span * i / n;
      out.push([jd, ...plan.craft(jd)]);
    }
  }
  return out;
}
