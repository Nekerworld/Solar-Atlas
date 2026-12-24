import { G } from "../../data/sandbox/presets";

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);

// 가장 강하게 붙잡고 있는 천체(자신보다 무겁고 가속도 기여가 가장 큰 천체)
export function primaryOf(body, bodies) {
  let best = null;
  let pull = 0;
  for (const other of bodies) {
    if (other.id === body.id || other.mass <= body.mass) continue;
    const d = len(sub(other.position, body.position));
    const value = other.mass / Math.max(d * d, 1e-18);
    if (value > pull) { pull = value; best = other; }
  }
  return best;
}

// 접촉 궤도 요소(AU, 년). a<0 이면 쌍곡선(탈출).
export function orbitElements(body, primary) {
  if (!primary) return null;
  const r = sub(body.position, primary.position);
  const v = sub(body.velocity, primary.velocity);
  const mu = G * (primary.mass + body.mass);
  const rl = len(r);
  const v2 = dot(v, v);
  if (rl === 0) return null;
  const energy = v2 / 2 - mu / rl;
  const h = cross(r, v);
  const evec = sub(cross(v, h).map(x => x / mu), r.map(x => x / rl));
  const e = len(evec);
  const a = -mu / (2 * energy);
  const bound = energy < 0 && e < 1;
  const period = bound ? Math.sqrt(a ** 3 / (primary.mass + body.mass)) : null;
  const incl = Math.acos(Math.max(-1, Math.min(1, h[1] / (len(h) || 1))));
  return {
    primaryId: primary.id, primaryName: primary.name, distance: rl, speed: Math.sqrt(v2),
    a, e, bound, period, periapsis: bound ? a * (1 - e) : null, apoapsis: bound ? a * (1 + e) : null,
    inclination: incl, escapeSpeed: Math.sqrt(2 * mu / rl), circularSpeed: Math.sqrt(mu / rl),
    evec, h,
  };
}

// 궤도 타원 점(주천체 기준 상대좌표 + 주천체 위치)
// focus(절대 좌표)를 주면 그 점에 가장 가까운 궤도 쪽에 점을 몰아 찍는다(화면 근처 LOD).
// E = E0 + π(0.04u + 0.96u³): 초점 근처 간격이 균일 분포의 약 1/25 → 확대해도 선이 천체를 지난다
export function orbitPoints(elements, primary, count = 160, focus = null) {
  if (!elements?.bound) return null;
  const { a, e, evec, h } = elements;
  const hn = h.map(x => x / (len(h) || 1));
  const p = e > 1e-6 ? evec.map(x => x / e) : (() => {
    const t = Math.abs(hn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const c = cross(t, hn);
    return c.map(x => x / len(c));
  })();
  const q = cross(hn, p);
  const b = a * Math.sqrt(1 - e * e);
  let E0 = null;
  if (focus) {
    const rel = [0, 1, 2].map(k => focus[k] - primary.position[k]);
    const x = rel[0] * p[0] + rel[1] * p[1] + rel[2] * p[2];
    const y = rel[0] * q[0] + rel[1] * q[1] + rel[2] * q[2];
    E0 = Math.atan2(y / (b || 1e-30), x / a + e);
  }
  const points = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count * 2 - 1;
    const E = E0 === null ? i / count * Math.PI * 2 : E0 + Math.PI * (0.04 * u + 0.96 * u * u * u);
    const x = a * (Math.cos(E) - e);
    const y = b * Math.sin(E);
    points.push([0, 1, 2].map(k => primary.position[k] + p[k] * x + q[k] * y));
  }
  return points;
}

export function hillRadius(body, primary, elements) {
  if (!elements?.bound) return null;
  return elements.a * (1 - elements.e) * Math.cbrt(body.mass / (3 * primary.mass));
}

// 두 천체(주천체 + 동반 천체)의 라그랑주점 L1~L5(절대 좌표).
// L1·L2·L3은 힐 반지름 근사, L4·L5는 공전면에서 동반 천체를 주천체 둘레로 ±60° 돌린 자리(L4가 공전 방향 앞).
// velocities: 그 자리를 함께 도는 속도(동반 천체의 상대 속도를 같은 각만큼 돌림) — L4·L5 배치 스냅용
export function lagrangePoints(body, primary) {
  if (!primary) return null;
  const d = sub(body.position, primary.position);
  const v = sub(body.velocity, primary.velocity);
  const r = len(d);
  const h = cross(d, v);
  const hl = len(h);
  if (!(r > 0) || !(hl > 0)) return null;
  const n = h.map(x => x / hl);
  const mu = body.mass / (body.mass + primary.mass);
  const k = Math.cbrt(mu / 3);
  const along = s => primary.position.map((p, i) => p + d[i] * s);
  // 법선 n 둘레로 벡터를 각 a만큼 회전(로드리게스)
  const rotate = (a, angle) => {
    const c = Math.cos(angle), s = Math.sin(angle), nd = dot(n, a), nx = cross(n, a);
    return a.map((x, i) => x * c + nx[i] * s + n[i] * nd * (1 - c));
  };
  const points = [along(1 - k), along(1 + k), along(-(1 + 5 * mu / 12))];
  const velocities = [null, null, null];
  for (const angle of [Math.PI / 3, -Math.PI / 3]) {
    const p = rotate(d, angle);
    const q = rotate(v, angle);
    points.push(primary.position.map((x, i) => x + p[i]));
    velocities.push(primary.velocity.map((x, i) => x + q[i]));
  }
  return { points, velocities, normal: n, distance: r };
}
