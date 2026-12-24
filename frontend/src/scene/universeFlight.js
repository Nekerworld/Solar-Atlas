// 모드를 바꾸는 동안 유니버스 카메라를 대신 움직이는 비행.
// 렌더 직전에 카메라를 옮기고 직후에 되돌리므로 사용자가 보던 시점, 줌, 초점은 바뀌지 않는다.
import { MathUtils, Quaternion, Vector3 } from "three";

const { smoothstep } = MathUtils;
const SURFACE = 1.07; // 지표에 다 내려왔을 때 중심까지의 거리(천체 반지름 배수)
const X = new Vector3(1, 0, 0);

/** 출발 거리에서 지표까지 내려가는 거리. 로그로 줄여 멀든 가깝든 속도가 일정하게 느껴진다. */
export function descentDistance(start, radius, t) {
  const end = radius * SURFACE;
  return end * (Math.max(start, end) / end) ** (1 - smoothstep(t, 0, 1));
}

/** 내려가는 동안 고개를 드는 각도(라디안). 끝에서는 지평선이 화면 가운데보다 조금 아래에 놓인다. */
export function descentPitch(distance, radius, t) {
  const horizon = Math.asin(Math.min(1, radius / distance));
  return (horizon + .06) * smoothstep(t, .35, 1);
}

/** 다른 모드로 갈 때의 짧은 카메라 움직임: 보던 거리의 몇 배로, 얼마나 위에서 볼지 */
export const FLIGHT_MOVES = {
  odyssey: { zoom: .5, lift: 0 }, // 보던 천체로 다가간다
  genesis: { zoom: 30, lift: 0 }, // 모든 것이 한 점으로 모인다
  sandbox: { zoom: 1.4, lift: .9 }, // 궤도면을 위에서 내려다본다
  chronicle: { zoom: .8, lift: 0 },
};

const offset = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();

/** 지표 하강: start(중심에서 본 출발 위치)와 base(출발 자세)에서 t만큼 내려간 자리에 카메라를 놓는다. */
export function placeDescent(camera, { center, radius, start, base }, t) {
  const distance = descentDistance(start.length(), radius, t);
  camera.position.copy(center).addScaledVector(offset.copy(start).normalize(), distance);
  camera.quaternion.copy(base).multiply(turn.setFromAxisAngle(X, descentPitch(distance, radius, t)));
  camera.near = Math.min(camera.near, radius * .02);
}

/** 짧은 움직임: target을 바라본 채 거리와 높이만 바꾼다. */
export function placeMove(camera, { target, start, base }, { zoom, lift }, t) {
  const e = smoothstep(t, 0, 1);
  offset.copy(start);
  camera.quaternion.copy(base);
  if (lift) {
    // 위쪽(극)을 넘어가지 않는 만큼만 올라간다
    const polar = Math.acos(MathUtils.clamp(offset.y / offset.length(), -1, 1));
    const angle = Math.min(lift, Math.max(0, polar - .15)) * e;
    axis.copy(X).applyQuaternion(base);
    turn.setFromAxisAngle(axis, -angle);
    offset.applyQuaternion(turn);
    camera.quaternion.premultiply(turn);
  }
  camera.position.copy(target).add(offset.multiplyScalar(zoom ** e));
}

let pilot = null;
/** 유니버스 장면이 자기를 등록한다. pilot.fly(options) → Promise 또는 날 수 없으면 null */
export function setUniversePilot(scene) { pilot = scene; }
export function flyUniverse(options) {
  const flight = pilot?.fly(options);
  // 그래픽 장치가 멈춰 프레임이 오지 않아도 전환은 끝나야 한다
  return flight ? Promise.race([flight, new Promise(resolve => setTimeout(resolve, options.ms * 3 + 1000))]) : null;
}
export const cancelUniverseFlight = () => pilot?.endFlight();
