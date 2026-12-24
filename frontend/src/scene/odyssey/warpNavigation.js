import { Vector3 } from "three";

export const STRAIGHT_WARP_SPEED = 100000 / 3.6;
// 속도 곡선의 기준 거리(m). 출발 직후와 도착 직전 속도가 이 거리 / tau 정도가 된다.
const WARP_SOFTENING_M = 2e6;

export function planTargetWarp(position, target) {
  const direction = new Vector3().copy(target.position).multiplyScalar(1000).sub(position);
  const distance = Math.max(0, direction.length() - target.radiusKm * 1000);
  direction.normalize();
  // 거리의 로그로 시간을 정한다: 1,000 km 약 2초, 달(38만 km) 약 10초, 해왕성(45억 km) 약 22초, 최대 30초.
  const duration = Math.min(30, 2 + 8 * Math.max(0, (Math.log10(Math.max(1000, distance / 1000)) - 3) / 2.6));
  // 속도 = min(지나온 거리, 남은 거리) / tau. 출발할 때는 점점 가속하고, 다가갈수록 점점 느려져
  // 천체가 서서히 커진다. tau는 전체 시간이 duration이 되도록 정한다(양쪽 지수 곡선의 합).
  const half = distance / 2 + WARP_SOFTENING_M;
  const tau = duration / (2 * Math.max(0.5, Math.log(half / WARP_SOFTENING_M)));
  return { direction, distance, total: distance, traveled: 0, duration, tau, speed: distance / duration, name: target.name };
}

// 이번 프레임의 워프 속도(m/s)
export function warpLegSpeed(leg) {
  return (Math.min(leg.traveled, leg.distance) + WARP_SOFTENING_M) / leg.tau;
}
