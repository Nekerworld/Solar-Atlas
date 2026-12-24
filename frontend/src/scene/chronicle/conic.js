// KSP식 궤도 예측: 지금 위치·속도만으로 중심 천체 기준 케플러 원뿔곡선 전체를 구한다.
// 지나온 경로를 그리지 않으므로 같은 궤도를 여러 번 돌아도 하나의 타원으로 겹친다.
//  r, v : 중심 천체 기준 위치·속도(같은 길이·시간 단위의 배열 [x, y, z])
//  mu   : 중력 상수(길이³/시간²)
//  minR : 표면(이보다 안쪽은 충돌), maxR : 중력권 반지름(밖은 탈출)
// 반환: { points, closed, end: "escape" | "impact" | null, endPoint, timeAt(i) }

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export function predictConic(r, v, mu, { minR = 0, maxR = Infinity, samples = 720 } = {}) {
  const rn = len(r);
  const h = cross(r, v);
  const hn = len(h);
  if (!(rn > 0) || !(hn > 1e-12 * rn * len(v)) || !(mu > 0)) return null;
  const ev = cross(v, h).map((x, i) => x / mu - r[i] / rn);
  const e = len(ev);
  const p = hn * hn / mu;
  const P = e > 1e-7 ? scale(ev, 1 / e) : scale(r, 1 / rn);
  const Q = scale(cross(h, P), 1 / hn);
  const nu0 = Math.atan2(dot(r, Q), dot(r, P));
  // 진근점이각 범위: 타원은 한 바퀴, 쌍곡선은 점근선 안쪽
  const limit = e < 1 ? Math.PI : Math.acos(-1 / e) * 0.9995;
  const radius = nu => p / (1 + e * Math.cos(nu));
  const ok = nu => { const rr = radius(nu); return rr > 0 && rr >= minR && rr <= maxR; };
  if (rn < minR * 0.999 || rn > maxR) return null;
  // 현재 위치에서 앞(운동 방향)과 뒤로 유효 구간을 넓힌다
  const step = 2 * limit / samples;
  const wrap = nu => (e < 1 ? ((nu + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI : nu);
  let fwd = 0;
  let end = null;
  while (fwd < samples) {
    const nu = nu0 + (fwd + 1) * step;
    if (e >= 1 && nu > limit) { end = "escape"; break; }
    if (!ok(wrap(nu))) { end = radius(wrap(nu)) < minR || radius(wrap(nu)) < 0 ? "impact" : "escape"; break; }
    fwd++;
  }
  const closed = e < 1 && end === null;
  let back = 0;
  if (!closed) {
    while (back < samples - fwd) {
      const nu = nu0 - (back + 1) * step;
      if (e >= 1 && nu < -limit) break;
      if (!ok(wrap(nu))) break;
      back++;
    }
  }
  // 끝점은 경계에 정확히 맞춘다
  let endNu = nu0 + fwd * step;
  if (end) {
    const bound = end === "impact" ? minR : maxR;
    const c = (p / bound - 1) / e;
    if (Math.abs(c) <= 1) {
      const a = Math.acos(c);
      const candidates = [a, -a, a + 2 * Math.PI, -a + 2 * Math.PI, a - 2 * Math.PI].filter(x => x > nu0 + fwd * step - 1e-9 && x <= nu0 + (fwd + 1) * step + 1e-9);
      if (candidates.length) endNu = candidates[0];
    }
  }
  const nus = [];
  const count = closed ? samples : back + fwd + 1;
  for (let i = 0; i < count; i++) nus.push(closed ? nu0 + i * step : nu0 + (i - back) * step);
  if (end) nus.push(endNu);
  if (closed) nus.push(nu0 + 2 * Math.PI);
  const points = nus.map(nu => {
    const rr = radius(nu);
    const c = Math.cos(nu), s = Math.sin(nu);
    return [rr * (c * P[0] + s * Q[0]), rr * (c * P[1] + s * Q[1]), rr * (c * P[2] + s * Q[2])];
  });
  // 현재 위치 기준 경과 시간(시간 단위는 mu를 따른다)
  const a = p / (1 - e * e);
  const n = Math.sqrt(mu / Math.abs(a * a * a));
  const meanAt = nu => {
    if (e < 1) {
      const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2));
      return E - e * Math.sin(E);
    }
    const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2));
    return e * Math.sinh(F) - F;
  };
  // 타원은 한 바퀴마다 평균근점이각에 2π를 더해 연속으로 만든다
  const meanUnwrapped = nu => (e < 1 ? meanAt(wrap(nu)) + 2 * Math.PI * Math.round((nu - wrap(nu)) / (2 * Math.PI)) : meanAt(nu));
  const m0 = meanUnwrapped(nu0);
  const period = e < 1 ? 2 * Math.PI / n : Infinity;
  const timeAt = i => (meanUnwrapped(nus[i]) - m0) / n;
  return { points, closed, end, endPoint: end ? points.at(-1) : null, e, period, timeAt, currentIndex: closed ? 0 : back };
}
