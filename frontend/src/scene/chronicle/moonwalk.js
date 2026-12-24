// 아폴로 11호의 첫 달 산책: 암스트롱이 사다리를 내려와 첫발을 딛고, 올드린이 뒤따르고, 함께 성조기를 세운다.
// 시각은 NASA SP-4029 요약과 달 표면 저널(ALSJ)을 따른다. 걸어 다닌 자리와 동작은 꾸민 것이다.
// 좌표는 착륙선 기체 좌표(m): +Z가 사다리가 난 서쪽, +Y가 위, 땅은 y = -3.62
import { CylinderGeometry, DoubleSide, Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from "three";
import { jdOf } from "../../utils/missionClock";
import { buildAstronaut, buildFlag, printTexture, STANDING_HIP } from "./astronaut";

export const GROUND = -3.62;
export const FIRST_STEP = "1969-07-21 02:56:15";
const PAD = [-3.46, 4.5]; // 발판 위에 선 자리 [높이, 바깥쪽]
// 사다리 발판의 자리 [높이, 바깥쪽]. 앞의 둘은 문 앞 받침과 사다리를 잇는 발판이다
const LADDER_SHIFT = h => MathUtils.mapLinear(h, -0.67, -3.2, 0.43, 0.24); // 모델의 사다리를 다리 기둥 바깥으로 내보내는 거리
const LINK = [[0, 2.36], [-0.36, 2.51]];
const RUNGS = [...LINK, ...Array.from({ length: 9 }, (_, i) => [-0.725 - i * 0.315, 2.24 + i * 0.222 + LADDER_SHIFT(-0.675 - i * 0.315)])];
// 발이 닿는 자리: 문 앞 받침 → 사다리 발판들 → 착륙선 발판. 발목은 발판보다 조금 바깥이다
const STEPS = [[0.42, 2.16], ...RUNGS.map(([y, z]) => [y + 0.025, z + 0.08]), PAD];
const LAST = STEPS.length - 1;
const smooth = x => { const t = MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const mix = MathUtils.lerp;
const stepAt = i => {
  // 받침보다 위는 난간이다
  if (i <= 0) return [STEPS[0][0] - i * 0.32, STEPS[0][1] - 0.02];
  const k = Math.min(LAST, i), a = Math.floor(k), b = Math.min(LAST, a + 1), f = k - a;
  return [mix(STEPS[a][0], STEPS[b][0], f), mix(STEPS[a][1], STEPS[b][1], f)];
};

// 착륙선 모델의 사다리는 다리 기둥 안쪽에 묻혀 있다. 기둥 바깥으로 옮기고 문 앞 받침까지 잇는다
export function fitLadder(model) {
  const leg = model.getObjectByName("leg_0");
  if (!leg || leg.getObjectByName("ladder_link")) return;
  let metal = null;
  leg.traverse(node => {
    if (!node.isMesh) return;
    if (node.name.includes("aluminium")) metal = node.material;
    if (node.geometry.userData.ladderFitted) return;
    node.geometry.userData.ladderFitted = true;
    const p = node.geometry.attributes.position;
    // 다리의 회전축(높이 0.08, 바깥쪽 1.71)이 원점이다. 사다리의 꼭짓점만 x = ±0.31 곁에 있다
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) + 0.08, z = p.getZ(i) + 1.71;
      if (Math.abs(Math.abs(p.getX(i)) - 0.31) < 0.045 && h < -0.6 && Math.abs(z - 2.24 + (h + 0.67) * 0.704) < 0.08) p.setZ(i, p.getZ(i) + LADDER_SHIFT(h));
    }
    p.needsUpdate = true;
  });
  if (!metal) return;
  const link = new Group();
  link.name = "ladder_link";
  const bar = (from, to, r) => {
    const mesh = new Mesh(new CylinderGeometry(r, r, from.distanceTo(to), 10), metal);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
    link.add(mesh);
  };
  // 기체 좌표를 다리 좌표로(기체 좌표의 높이는 모델보다 0.05 낮다)
  const at = (x, [y, z]) => new Vector3(x, y - 0.03, z - 1.71);
  for (const x of [-0.31, 0.31]) bar(at(x, [0.33, 2.2]), at(x, RUNGS[2]), 0.036);
  for (const rung of LINK) bar(at(-0.31, rung), at(0.31, rung), 0.025);
  leg.add(link);
}

// 사다리를 내려오는 자세. q = 내려온 발판 수(0 ~ LAST + 1). 착륙선을 보고 뒷걸음으로 내려온다
export function climbPose(q) {
  const n = Math.floor(q), f = smooth(q - n), clampStep = i => Math.min(LAST, Math.max(0, i));
  // 왼발은 짝수 번째, 오른발은 홀수 번째에 두 칸씩 내려온다
  const left = n % 2 ? [clampStep(n), clampStep(n), 0] : [clampStep(n - 1), clampStep(n + 1), f];
  const right = n % 2 ? [clampStep(n - 1), clampStep(n + 1), f] : [clampStep(n), clampStep(n), 0];
  const foot = ([a, b, k]) => {
    const p = stepAt(a), r = stepAt(b), lift = a === b ? 0 : 0.09 * Math.sin(Math.PI * k);
    return [mix(p[0], r[0], k), mix(p[1], r[1], k) + lift];
  };
  const body = stepAt(Math.min(LAST, q));
  const settled = smooth((q - LAST + 1) / 2); // 발판에 다 내려서면 허리를 편다
  const hands = [q - 3.7, q - 4.3].map(i => stepAt(Math.min(LAST - 3.4, i)));
  return { at: body, feet: [foot(left), foot(right)], hip: [body[0] + mix(0.8, 0.9, settled), body[1] + mix(0.3, 0.12, settled)], lean: mix(0.3, 0.12, settled), hands: hands.map(([y, z]) => [y, z - 0.1]) };
}

// 땅 위의 길: [첫걸음부터의 초, x, z, 멈춰서 바라볼 방향(rad, 0 = 바깥쪽)]. 두 지점 사이는 발자국을 남기며 걷는다
const COMMANDER = [[16, 0, 5.02, Math.PI], [60, 0.4, 6.5, 0.5], [330, -2, 8.4, 2.2], [650, -4.8, 7, 1.2], [1000, -1.7, 7, 2.6], [1200, -1.7, 7, 2.6], [2350, -6.5, 8.85, 2.2], [2900, -6.5, 8.85, 2.2]];
const PILOT = [[1152, 0, 5.02, Math.PI], [1185, 0.3, 6.1, -0.6], [1500, -4.8, 9.8, -1.6], [2350, -4.2, 7.6, -0.8], [2900, -4.2, 7.6, -0.8]];
const FLAG = { x: -6, z: 8.45, yaw: 0.35, from: 2630, planted: 2728 }; // 03:41:43
const STRIDE = 0.62;

function walkAt(path, t) {
  const i = Math.max(0, Math.min(path.length - 2, path.findLastIndex(p => p[0] <= t)));
  const a = path[i], b = path[i + 1];
  const dx = b[1] - a[1], dz = b[2] - a[2], length = Math.hypot(dx, dz);
  const k = MathUtils.clamp((t - a[0]) / (b[0] - a[0]), 0, 1), s = smooth(k);
  const heading = length > 0.05 ? Math.atan2(dx, dz) : a[3];
  const turn = (from, to, x) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * smooth(x);
  const yaw = k < 0.5 ? turn(a[3], heading, k / 0.12) : turn(heading, b[3], (k - 0.88) / 0.12);
  return { x: a[1] + dx * s, z: a[2] + dz * s, yaw, gone: s * length, going: length > 0.05 ? Math.min(1, 6 * k * (1 - k)) : 0 };
}
// 걸은 길에 남는 발자국 [남은 시각, x, z, 방향]
function printsOf(path) {
  const out = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [t0, x0, z0] = path[i], [t1, x1, z1] = path[i + 1], length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 0.05) continue;
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let d = STRIDE / 2, n = 0; d < length; d += STRIDE / 2, n++) {
      // smooth의 역함수로 그 거리를 지난 시각을 찾는다
      const s = d / length, k = 0.5 - Math.sin(Math.asin(1 - 2 * s) / 3), side = n % 2 ? 0.1 : -0.1;
      out.push([t0 + (t1 - t0) * k, x0 + (x1 - x0) * s + Math.cos(yaw) * side, z0 + (z1 - z0) * s - Math.sin(yaw) * side, yaw]);
    }
  }
  return out;
}

// 카메라: [초, 볼 곳(x, y, z), 거리, 볼 방향(x, y, z)]. 하나의 시점이 끊기지 않고 움직인다
const SHOT = [
  [-299, [0, -0.6, 3], 8.6, [0.86, 0.1, 0.5]],
  [-60, [0, -2.3, 4], 6.2, [0.86, 0.12, 0.5]],
  [-8, [0, -2.72, 4.55], 4.3, [0.86, 0.13, 0.5]],
  [14, [0, -2.72, 4.65], 4.0, [0.86, 0.13, 0.5]],
  [60, [0, -2.4, 5.8], 8, [0.82, 0.15, 0.57]],
  [330, [-1.1, -2.3, 7], 11.5, [0.8, 0.16, 0.6]],
  [650, [-2.6, -2.3, 6.2], 12.5, [0.76, 0.16, 0.64]],
  [1000, [-1.4, -2.2, 5.6], 11.5, [0.76, 0.16, 0.64]],
  [1070, [-0.9, -2.0, 5.2], 9.4, [0.8, 0.14, 0.6]],
  [1160, [-0.9, -2.3, 5.4], 8.8, [0.8, 0.14, 0.6]],
  [2300, [-4.6, -2.2, 7.7], 10.8, [0.62, 0.14, 0.78]],
  [2900, [-5.1, -2.3, 8.1], 9.4, [0.6, 0.13, 0.8]],
];

export function createMoonwalk() {
  const group = new Group();
  const commander = buildAstronaut(), pilot = buildAstronaut();
  const flag = buildFlag();
  group.add(commander.group, pilot.group, flag);
  // 햇빛이 비친 땅에서 되비치는 빛: 그늘에 선 우주비행사도 이 빛으로 보인다
  const bounce = new HemisphereLight("#20242c", "#c9c0ae", 1.15);
  bounce.position.set(0, 1, 0);
  group.add(bounce);
  const marks = [[0, -0.105, 5.02, Math.PI], [12, 0.105, 5.02, Math.PI], ...printsOf(COMMANDER), [1141, -0.105, 5.03, Math.PI], ...printsOf(PILOT)].sort((a, b) => a[0] - b[0]);
  const sole = new PlaneGeometry(0.16, 0.34);
  sole.rotateX(-Math.PI / 2);
  const prints = new InstancedMesh(sole, new MeshBasicMaterial({ map: printTexture(), transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }), marks.length);
  prints.frustumCulled = false;
  const matrix = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
  marks.forEach(([, x, z, yaw], i) => prints.setMatrixAt(i, matrix.compose(new Vector3(x, GROUND + 0.012, z), turn.setFromAxisAngle(up, yaw), one)));
  group.add(prints);

  const place = (person, x, y, z, yaw) => { person.group.position.set(x, y, z); person.group.rotation.y = yaw; };
  // 착륙선을 보고 있을 때(yaw = π) 기체 좌표의 [높이, 바깥쪽]을 사람 좌표의 [앞, 높이]로
  const facing = ([y, z], root) => [root[1] - z, y - root[0]];
  const onLadder = (person, q) => {
    const p = climbPose(q), root = p.at;
    place(person, 0, root[0], root[1], Math.PI);
    person.pose({ hip: facing(p.hip, root), lean: p.lean, feet: p.feet.map(f => facing(f, root)), hands: p.hands.map(h => facing(h, root)) });
  };
  // 발판에서 땅으로: 왼발을 먼저 뒤로 내려 딛고, 오른발이 따라온다
  const stepDown = (person, t, follow) => {
    const down = smooth((t + 1.8) / 1.8), join = smooth((t - follow) / 2);
    const out = 5.02, z = mix(PAD[1], out, (down + join) / 2), root = [GROUND, z];
    const foot = k => [mix(PAD[0], GROUND, smooth(k * 1.15 - 0.15)) + 0.07 * Math.sin(Math.PI * k), mix(PAD[1], out, k)];
    const hold = 1 - smooth((t - 1) / 3); // 사다리를 잡고 있다가 놓는다
    place(person, 0, GROUND, z, Math.PI);
    const rail = stepAt(LAST - 3.6), rest = [STANDING_HIP + GROUND - 0.02, z - 0.3];
    person.pose({ hip: facing([mix(PAD[0], GROUND, down * 0.75 + join * 0.25) + 0.88, z + 0.06], root), lean: 0.12, feet: [foot(down), foot(join)].map(f => facing(f, root)),
      hands: [0, 1].map(i => facing([mix(rest[0], rail[0] + i * 0.12, hold), mix(rest[1], rail[1], hold)], root)) });
  };
  const walking = (person, path, t, busy = 0) => {
    const at = walkAt(path, t), phase = at.gone / STRIDE * 2 * Math.PI, g = at.going;
    place(person, at.x, GROUND, at.z, at.yaw);
    const foot = p => [0.24 * g * Math.cos(p), 0.11 * g * Math.max(0, Math.sin(p))];
    person.pose({ hip: [0, STANDING_HIP - 0.03 * g + 0.05 * g * Math.abs(Math.sin(phase))], lean: 0.07 + 0.1 * g + 0.22 * busy, feet: [foot(phase), foot(phase + Math.PI)],
      hands: busy > 0 ? [[mix(0.2, 0.52, busy), mix(0.95, 1.2, busy)], [mix(0.2, 0.52, busy), mix(0.95, 1.05, busy)]] : null, swing: [-0.35 * g * Math.cos(phase), 0.35 * g * Math.cos(phase)] });
  };
  const climb = (person, t, top, foot, touch, path, follow, busy) => {
    if (t < touch - 1.8) onLadder(person, (LAST + 1) * MathUtils.clamp((t - top) / (foot - top), 0, 1));
    else if (t < path[0][0]) stepDown(person, t - touch, follow);
    else walking(person, path, t, busy);
  };

  let now = 0;
  return {
    group,
    get people() { return [commander, pilot].filter(p => p.group.visible); },
    update(jd) {
      const t = now = (jd - jdOf(FIRST_STEP)) * 86400;
      const planting = smooth((t - 2560) / 60) * (1 - 0.8 * smooth((t - FLAG.planted) / 40));
      // 암스트롱: 문 앞 02:51:16, 사다리 아래 02:55:28, 첫걸음 02:56:15. 올드린: 사다리 03:11:57, 땅 03:15:16
      climb(commander, t, -235, -47, 0, COMMANDER, 10, planting);
      pilot.group.visible = t > 930;
      if (pilot.group.visible) climb(pilot, t, 1015, 1128, 1141, PILOT, 4, 0);
      prints.count = marks.filter(m => m[0] <= t).length;
      const raised = smooth((t - FLAG.from) / (FLAG.planted - FLAG.from));
      flag.visible = t > FLAG.from;
      flag.position.set(FLAG.x, GROUND - 0.18 * raised, FLAG.z);
      flag.rotation.set(0, FLAG.yaw, 1.15 * (1 - raised));
    },
    // 땅에 그릴 그림자 [시작, 끝, 반지름](기체 좌표)
    shadowParts() {
      const list = this.people.map(({ group: g }) => [[g.position.x, g.position.y + 0.3, g.position.z], [g.position.x, g.position.y + 1.62, g.position.z], 0.27]);
      if (flag.visible) list.push([[flag.position.x, GROUND, flag.position.z], [flag.position.x + 1.2 * Math.cos(FLAG.yaw), GROUND + 1.85, flag.position.z - 1.2 * Math.sin(FLAG.yaw)], 0.12]);
      return list;
    },
    // 지금 카메라(기체 좌표)
    view() {
      const i = Math.max(0, Math.min(SHOT.length - 2, SHOT.findLastIndex(s => s[0] <= now)));
      const [t0, p, d, u] = SHOT[i], [t1, q, e, w] = SHOT[i + 1], k = smooth((now - t0) / (t1 - t0));
      const blend = (a, b) => new Vector3(...a).lerp(new Vector3(...b), k);
      return { target: blend(p, q), dist: mix(d, e, k), dir: blend(u, w).normalize() };
    },
  };
}
