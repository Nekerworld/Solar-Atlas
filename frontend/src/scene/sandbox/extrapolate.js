import { G } from "../../data/sandbox/presets";
import { primaryOf } from "./orbit";

// 물리 스텝(약 2시간) 사이의 화면을 메우려고 천체 위치를 지금 시각까지 앞당겨 그린다.
// 주천체가 있으면 두 천체 궤도로 정확히(케플러), 없으면 직선으로 앞당긴다.

// 두 천체 궤도를 dt만큼 정확히 앞당긴다(케플러 방정식 + f·g 함수). 묶인 궤도만, 아니면 null.
// 바짝 도는 위성은 물리 한 스텝(약 2시간) 동안 반 바퀴 넘게 돌아서, 일정한 각속도로 돌리고 거리를 직선으로 늘리는
// 근사로는 그린 위치·속도가 크게 틀어졌고, 그걸로 계산한 궤도가 위상에 따라 정원↔타원으로 바뀌어 보였다
export function keplerAdvance(r, v, mu, dt) {
  const r0 = Math.hypot(...r);
  const v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  const inverseA = 2 / r0 - v2 / mu;
  if (!(inverseA > 0) || !(mu > 0)) return null;
  const a = 1 / inverseA;
  const sqrtA = Math.sqrt(a);
  const n = Math.sqrt(mu * inverseA ** 3);
  const sigma = (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / Math.sqrt(mu);
  const c = 1 - r0 / a; // e·cos E0
  const s = sigma / sqrtA; // e·sin E0
  const M = n * dt;
  let x = M;
  for (let i = 0; i < 30; i++) {
    const f = x - c * Math.sin(x) + s * (1 - Math.cos(x)) - M;
    const step = f / (1 - c * Math.cos(x) + s * Math.sin(x));
    x -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  const cos = Math.cos(x), sin = Math.sin(x);
  const radius = a + (r0 - a) * cos + sigma * sqrtA * sin;
  if (!(radius > 0)) return null;
  const f = 1 - a / r0 * (1 - cos);
  const g = dt - (x - sin) / n;
  const fDot = -Math.sqrt(mu * a) / (radius * r0) * sin;
  const gDot = 1 - a / radius * (1 - cos);
  return [r.map((value, axis) => f * value + g * v[axis]), r.map((value, axis) => fDot * value + gDot * v[axis])];
}

// 다음 스텝 전까지 화면에서 앞당겨 그리기.
// 직선(위치 + 속도×시간)으로 밀면, 한 스텝(약 2시간)보다 훨씬 빨리 도는 가까운 위성이 접선 방향으로 튀어 나가
// 궤도가 바깥으로 풀리는 것처럼 보였다 → 주천체 둘레로 회전시켜 앞당긴다(원궤도에선 정확, 타원도 짧은 구간은 충분)
export function extrapolate(list, dt) {
  const linear = body => ({ ...body, position: body.position.map((value, axis) => value + body.velocity[axis] * dt) });
  if (list.length > 300) return list.map(linear);
  const byId = new Map();
  const place = body => {
    if (byId.has(body.id)) return byId.get(body.id);
    byId.set(body.id, null);
    const primary = body.particle ? null : primaryOf(body, list);
    let result;
    if (!primary) result = linear(body);
    else {
      const base = byId.get(primary.id) ?? place(primary);
      const r = body.position.map((value, axis) => value - primary.position[axis]);
      const v = body.velocity.map((value, axis) => value - primary.velocity[axis]);
      const h = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]];
      const r2 = r[0] ** 2 + r[1] ** 2 + r[2] ** 2;
      const hLength = Math.hypot(...h);
      const angle = r2 > 0 ? hLength / r2 * dt : 0;
      let rel;
      let relV = v;
      const kepler = angle >= 0.01 && hLength ? keplerAdvance(r, v, G * (primary.mass + body.mass), dt) : null;
      if (kepler) [rel, relV] = kepler;
      else if (angle < 0.01 || !hLength) rel = r.map((value, axis) => value + v[axis] * dt);
      else {
        // 로드리게스 회전 + 지름 방향 속도만큼 거리 변화
        const k = h.map(value => value / hLength);
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const kxr = [k[1] * r[2] - k[2] * r[1], k[2] * r[0] - k[0] * r[2], k[0] * r[1] - k[1] * r[0]];
        const kdr = k[0] * r[0] + k[1] * r[1] + k[2] * r[2];
        const radial = (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / r2 * dt;
        const grow = Math.max(0.5, Math.min(1.5, 1 + radial));
        rel = r.map((value, axis) => (value * cos + kxr[axis] * sin + k[axis] * kdr * (1 - cos)) * grow);
        // 속도도 같은 각도로 돌린다: 위치만 돌리고 속도를 그대로 두면 궤도 요소(이심률)가 틀어져
        // 정원 궤도가 타원으로 그려졌다
        const kxv = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
        const kdv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
        relV = v.map((value, axis) => value * cos + kxv[axis] * sin + k[axis] * kdv * (1 - cos));
      }
      // 앞당겨 그린 위치가 주천체 안으로 파고들지 않게: 지금은 떨어져 있는데 예측 위치가 겹치면 표면이 닿는 자리에서 멈춘다.
      // (물리는 다음 스텝에서 닿는 순간을 정확히 찾아 충돌시킨다. 예전에는 그 전까지 대기가 겹쳐 보였다)
      const touch = body.radius + primary.radius;
      const reach = Math.hypot(...rel);
      if (reach < touch && r2 >= touch * touch && reach > 0) rel = rel.map(value => value * touch / reach);
      result = { ...body, position: rel.map((value, axis) => value + base.position[axis]),
        velocity: relV.map((value, axis) => value + base.velocity[axis]) };
    }
    byId.set(body.id, result);
    return result;
  };
  return list.map(place);
}
