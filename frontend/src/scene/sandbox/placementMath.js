import { circularSpeed } from "../../data/sandbox/presets";
import { lagrangePoints, primaryOf } from "./orbit";

// 샌드박스 배치 도구의 계산(화면·상태와 무관한 순수 함수)

export const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 힐 반지름: 이 안에서는 body의 중력이 주천체보다 우세하다
export function hillExtent(body, list) {
  const primary = primaryOf(body, list);
  return primary ? gap(body.position, primary.position) * Math.cbrt(body.mass / (3 * primary.mass)) : Infinity;
}

// 기준 천체를 도는 원궤도 속도. tilt: 놓는 자리를 승교점으로 궤도면을 기울이는 각(rad)
export function orbitVelocity(point, ref, mass, { retrograde = false, tilt = 0 } = {}) {
  if (!ref) return [0, 0, 0];
  const x = point[0] - ref.position[0];
  const z = point[2] - ref.position[2];
  const r = Math.hypot(x, z);
  if (r === 0) return [...ref.velocity];
  const speed = circularSpeed(ref.mass + mass, r) * (retrograde ? -1 : 1);
  const t = [-z / r * Math.cos(tilt), Math.sin(tilt), x / r * Math.cos(tilt)];
  return t.map((value, axis) => ref.velocity[axis] + value * speed);
}

// 발사: 기준 천체 중심을 향해 곧장 쏜다. 속력은 그 거리의 탈출 속도(떨어지며 더 빨라져 확실히 부딪힌다)
export function launchVelocity(point, ref, mass) {
  if (!ref) return [0, 0, 0];
  const to = ref.position.map((value, axis) => value - point[axis]);
  const r = Math.hypot(...to);
  if (!(r > 0)) return [...ref.velocity];
  const speed = circularSpeed(ref.mass + mass, r) * Math.SQRT2;
  return to.map((value, axis) => ref.velocity[axis] + value / r * speed);
}

// L4·L5 스냅: 기준 천체를 도는 동반 천체의 L4·L5 근처(동반 천체 궤도 반지름의 6% 안)면 그 자리와 함께 도는 속도로 맞춘다
export const LAGRANGE_SNAP = 0.06;
export function findLagrangeSnap(point, ref, bodies, mass) {
  if (!ref) return null;
  let list = bodies.filter(body => !body.particle && body.id !== ref.id && body.mass > mass && body.mass < ref.mass);
  if (list.length > 48) list = list.sort((a, b) => b.mass - a.mass).slice(0, 48);
  let best = null;
  for (const body of list) {
    if (primaryOf(body, bodies)?.id !== ref.id) continue;
    const result = lagrangePoints(body, ref);
    if (!result) continue;
    for (const index of [3, 4]) {
      const d = gap(point, result.points[index]);
      if (d < result.distance * LAGRANGE_SNAP && (!best || d < best.gap)) {
        best = { bodyId: body.id, name: body.name, index, gap: d, point: result.points[index], velocity: result.velocities[index] };
      }
    }
  }
  return best;
}

// 스냅 대상의 지금 L4·L5(동반 천체가 움직이면 따라간다)
export function currentLagrangeSnap(snap, bodies) {
  const body = bodies.find(item => item.id === snap.bodyId);
  const primary = body && primaryOf(body, bodies);
  const result = primary && lagrangePoints(body, primary);
  return result ? { ...snap, point: result.points[snap.index], velocity: result.velocities[snap.index] } : null;
}
