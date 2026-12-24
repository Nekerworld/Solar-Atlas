import { MathUtils, Vector3 } from "three";

// 태양을 등지되 정면으로 비추지는 않게 비켜서, 밝은 면과 그늘의 경계가 함께 보이는 각도
const PHASE = MathUtils.degToRad(42);
const UP = new Vector3(0, 1, 0);
const toSun = new Vector3();
const flat = new Vector3();

// 천체에 도착할 때 카메라가 설 자리(천체 중심 기준). 거리와 내려다보는 높이는 offset 그대로 두고
// 방향만 태양이 비추는 쪽으로 돌린다. 태양은 원점에 있다.
export function arrivalOffset(position, offset, out = new Vector3()) {
  out.set(-offset.x, offset.y, offset.z);
  toSun.copy(position).negate().setY(0);
  if (toSun.lengthSq() < 1e-12) return out;
  const reach = Math.hypot(offset.x, offset.z);
  toSun.normalize();
  flat.set(out.x, 0, out.z);
  const left = toSun.clone().applyAxisAngle(UP, PHASE);
  const right = toSun.applyAxisAngle(UP, -PHASE);
  // 두 쪽 가운데 원래 서던 쪽에 가까운 곳
  const side = left.dot(flat) >= right.dot(flat) ? left : right;
  return out.set(side.x * reach, offset.y, side.z * reach);
}

// 화면에 보이는 천체 반지름(px)
export function screenRadius(radius, distance, fov, height) {
  if (!(distance > radius)) return Infinity;
  return radius / Math.sqrt(distance * distance - radius * radius) / Math.tan(MathUtils.degToRad(fov) / 2) * height / 2;
}
