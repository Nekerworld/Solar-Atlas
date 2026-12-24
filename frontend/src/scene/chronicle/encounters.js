// 작은 천체 근접 통과와 충돌: 탐사선 쪽 망원 시점, DART 궤적 잇기, 충돌 분출물
import * as THREE from "three";
import { sampleTrack } from "../../utils/missionClock";
import { buildMarker } from "./models";
import { TARGETS } from "./synthetic";
import { V } from "./stageShared";

// DART: JPL 궤적은 충돌 4분 24초 전에 끝난다. 마지막 속도로 디모르포스까지 잇고,
// 충돌 뒤에는 뒤따르던 LICIACube가 약 57 km 거리를 지나는 직선을 붙인다.
const LICIACUBE_DELAY = 167;
const LICIACUBE_MISS_KM = 56.7;
const DIMORPHOS_KM = 0.087; // 부딪힌 적도 쪽 반지름
export function extendDartWindow(win) {
  const a = win.craft.at(-2);
  const b = win.craft.at(-1);
  const seconds = (b[0] - a[0]) * 86400;
  const velocity = [1, 2, 3].map(k => (b[k] - a[k]) / seconds);
  const speed = Math.hypot(...velocity);
  const along = velocity.map(v => v / speed);
  const target = win.bodies.Dimorphos.at(-1).slice(1);
  const surface = target.map((p, k) => p - along[k] * DIMORPHOS_KM);
  const day = b[0] + [0, 1, 2].reduce((sum, k) => sum + (surface[k] - b[k + 1]) * along[k], 0) / speed / 86400;
  // 진행 방향에 수직인 쪽으로 비켜 지난다
  const flat = Math.hypot(along[0], along[1]);
  const miss = [-along[1] / flat, along[0] / flat, 0];
  const cube = t => [day + t / 86400, ...target.map((p, k) => p + along[k] * speed * (t - LICIACUBE_DELAY) + miss[k] * LICIACUBE_MISS_KM)];
  return {
    ...win,
    craft: [...win.craft, [day, ...surface], cube(0.01), cube(LICIACUBE_DELAY), cube(900)],
    impact: { day, pos: surface, normal: along.map(v => -v), body: "Dimorphos", speeds: [0.003, 0.09] },
  };
}
// 탐사선 바로 뒤에서 표적을 바라보는 망원 시점. 탐사선은 화면 한쪽에 일정한 크기로 두고, 표적은 다가갈수록 커진다
// clear: 큰 천체에 바짝 붙어 지날 때 카메라를 물릴 최소 거리(표적 중심에서), lead: 표적 거리에 견준 카메라와 탐사선의 간격
export function encounterView(craftPos, target, fov, clear = 0, lead = 0.04) {
  const rel = V().subVectors(craftPos, target);
  const r = rel.length();
  const out = rel.clone().normalize();
  const right = V().crossVectors(V().set(0, 1, 0), out).normalize();
  const up = V().crossVectors(out, right);
  const half = Math.tan(fov * Math.PI / 360);
  const back = Math.max(r * lead, clear - r);
  rel.addScaledVector(out, back).addScaledVector(right, back * half * 0.62).addScaledVector(up, back * half * 0.42);
  return { target: target.clone(), dist: rel.length(), dir: rel.normalize(), up, fov, probe: true, probeRadiusRatio: half * 0.34, lock: true, follow: true };
}

export function smallFlybyFov(win) {
  const R = TARGETS[win.target].radius;
  return THREE.MathUtils.clamp(2 * Math.atan(2.6 * R / (win.synthetic.periKm + R)) * 180 / Math.PI, 0.05, 42);
}

// 충돌 섬광과 원뿔 모양 분출물. 입자는 충돌 뒤 시간으로 바로 계산하므로 되감아도 맞는다
const EJECTA = 900;
export function createImpact(world, camera, impact, R) {
  const toScene = p => new THREE.Vector3(p[0], p[2], -p[1]);
  const origin = toScene(impact.pos).divideScalar(R);
  const axis = toScene(impact.normal).normalize();
  const side = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
  const other = new THREE.Vector3().crossVectors(axis, side);
  const velocities = [];
  const noise = i => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < EJECTA; i++) {
    const angle = noise(i) * Math.PI * 2;
    const tilt = (28 + 36 * Math.sqrt(noise(i + 0.31))) * Math.PI / 180;
    const [slow, fast] = impact.speeds;
    const speed = slow * (fast / slow) ** noise(i + 0.67) / R;
    velocities.push(axis.clone().multiplyScalar(Math.cos(tilt))
      .addScaledVector(side, Math.sin(tilt) * Math.cos(angle)).addScaledVector(other, Math.sin(tilt) * Math.sin(angle)).multiplyScalar(speed));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(EJECTA * 3), 3));
  const material = new THREE.PointsMaterial({ color: "#e9dcc6", size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  const flash = buildMarker("#fff1c4", 8);
  flash.position.copy(origin);
  const size = flash.scale.x;
  world.far.add(cloud, flash);
  return day => {
    const t = (day - impact.day) * 86400;
    cloud.visible = t > 0;
    flash.visible = t >= 0 && t < 3;
    if (flash.visible) {
      flash.material.opacity = 1 - t / 3;
      flash.scale.setScalar(size * Math.min(1, Math.tan(camera.fov * Math.PI / 360) / Math.tan(21 * Math.PI / 180)));
    }
    if (!cloud.visible) return;
    const position = geometry.attributes.position;
    velocities.forEach((v, i) => position.setXYZ(i, origin.x + v.x * t, origin.y + v.y * t, origin.z + v.z * t));
    position.needsUpdate = true;
    material.opacity = 0.85 / (1 + t / 600);
  };
}

export function impactFromCraft(win, day, speeds, R) {
  // 충돌체는 본체보다 앞서 표적에 닿았다: 본체가 다가오던 쪽 표면에 부딪힌 것으로 둔다
  const from = sampleTrack(win.craft, day, [0, 0, 0]);
  const length = Math.hypot(...from);
  const normal = from.map(v => v / length);
  return { day, pos: normal.map(v => v * R * 0.9), normal, speeds };
}
