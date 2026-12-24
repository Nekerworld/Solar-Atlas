// 발사대 GLB의 가동부(기립 장치·연결 팔·받침 집게)를 발사 기준 시각(T+초)에 맞춰 움직인다.
// 값은 GLB에 저장된 자세를 0으로 본 회전각(도) 또는 이동 거리(m)이고, 축은 부모 노드 좌표다.
// 되감기·건너뛰기를 해도 같은 자세가 나오도록 시각만으로 값을 정한다.
import { Quaternion, Vector3 } from "three";

const D = Math.SQRT1_2;
const turn = (node, axis, ...keys) => ({ node, kind: "turn", axis, keys });
const slide = (node, axis, ...keys) => ({ node, kind: "slide", axis, keys });
const radial = (names, axes, meters, at = 0, sec = 0.5) => names.map((node, i) => slide(node, axes[i], [at, 0], [at + sec, meters]));
const arms = (count, from = 0) => Array.from({ length: count }, (_, i) => "support_arm_" + (from + i));
const CROSS = [[1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1]];
const DIAGONAL = [[D, 0, -D], [-D, 0, -D], [-D, 0, D], [D, 0, D]];
const sin15 = 0.258819, cos15 = 0.965926;

// 팰컨 9 기립 장치: 위쪽 집게를 연 뒤 T-4분쯤 물러난다. 재건된 발사대는 이륙과 함께 크게 젖힌다
const CLAMP_OPEN = -260;
const strongback = (axis, early, late) => turn("strongback", axis, [-240, 0], [-190, early], ...(late > early ? [[-0.2, early], [7, late]] : []));

const SLC40_LATTICE = [strongback([0, 0, -1], 20, 20), turn("support_arm_4", [0, -1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 90]), turn("support_arm_5", [0, 1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 90])];
const SLC40_HOLD = radial(arms(4), CROSS, 0.55);
const SLC40_THROWBACK = [strongback([0, 0, -1], 2.5, 45), ...SLC40_LATTICE.slice(1)];
const LC39A = [
  strongback([-1, 0, 0], 2, 20),
  turn("support_arm_0", [0, -1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 70]),
  turn("support_arm_1", [0, 1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 70]),
  // 승무원 탑승 팔은 이륙 약 42분 전에 물러나 있다
  turn("crew_access_arm", [0, 1, 0], [-2520, 0], [-2460, 90]),
];

// 좌우 한 쌍씩 접히는 정비 발판: 짝수 팔은 +, 홀수 팔은 − 방향
const platforms = (count, deg, from, to) => Array.from({ length: count }, (_, i) => turn("service_arm_" + i, [0, 1, 0], [from, 0], [to, i % 2 ? -deg : deg]));

// 이름을 모두 적은 팔을 같은 각도로 함께 물린다
const swing = (names, deg, from, to) => names.map(node => turn(node, [0, 1, 0], [from, 0], [to, deg]));
const numbered = (name, count) => Array.from({ length: count }, (_, i) => name + "_" + i);

export const padRigs = {
  // 중국: 급유·전기 팔을 이륙 전에 물린다(주취안은 1분 전, 원창은 점화 직전)
  xichang_lc2: { moves: swing([...numbered("service_arm", 3), "crew_access_arm"], -90, -90, -60) },
  jiuquan_crewed: { moves: swing(numbered("service_arm", 4), 90, -60, -45) },
  wenchang_cz5: { moves: swing(numbered("umbilical", 6), 90, -10, -4) },
  // 나로우주센터: 기립 장치는 이륙 한참 전에 눕고, 누리호의 엄빌리컬 팔은 이륙과 함께 물러난다
  naro_lc1: { moves: [turn("erector", [1, 0, 0], [-1200, 0], [-900, 87])] },
  naro_lc2: { moves: [turn("erector", [1, 0, 0], [-3000, 0], [-2400, 87]),
    ...swing(["umbilical_0", "umbilical_1", "crew_access_arm", "umbilical_3"], 86, -0.3, 3.4)] },
  // 아리안 4: 극저온 급유 팔은 이륙 몇 초 전에 벌어진다
  kourou_ela2: { moves: swing(numbered("umbilical", 3), 90, -6, -1.5) },
  kourou_els: { moves: arms(4).map((node, i) => turn(node, [DIAGONAL[i][2], 0, -DIAGONAL[i][0]], [0.2, 0], [3.2, 52])) },
  // SLS: 승무원 팔은 이륙 6분 전에, 엄빌리컬은 이륙과 함께 물러난다
  sls_mobile_launcher: { moves: [...swing(["crew_access_arm"], 83, -355, -330), ...swing(numbered("umbilical", 3), 83, -0.3, 2.4)] },
  // R-7 튤립 발사대: 이륙과 함께 네 지지대가 평형추 무게로 바깥으로 젖혀진다.
  // 갑판은 지면(ground, m) 높이다. 갱 둘레 땅(steppe)은 깊이만 그려(mask) 앱의 지면이 그대로 이어져 보이게 한다
  gagarin_start: { ground: -3.54, mask: "steppe",
    dim: { excavation_0: 0.34, excavation_1: 0.36, excavation_2: 0.32, excavation_3: 0.38, concrete_0: 0.45, concrete_1: 0.45, concrete_2: 0.45, concrete_3: 0.45, deck_concrete: 0.6 },
    moves: arms(4).map((node, i) => turn(node, [DIAGONAL[i][2], 0, -DIAGONAL[i][0]], [0.2, 0], [3.2, 52])) },
  cape_slc40_falcon: { moves: [...SLC40_THROWBACK, ...SLC40_HOLD] },
  ksc_lc39a_falcon: { dim: { concrete: 0.6 }, moves: LC39A },
  vandenberg_slc4e: { moves: [
    strongback([0, 0, -1], 2, 20),
    turn("support_arm_4", [0, 1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 90]),
    turn("support_arm_5", [0, -1, 0], [CLAMP_OPEN, 0], [CLAMP_OPEN + 12, 90]),
    ...["umbilical_0", "umbilical_1", "umbilical_2"].map(node => turn(node, [0, 0, -1], [-0.2, 0], [1.4, -75])),
    ...radial(arms(4), DIAGONAL, 0.55),
  ] },
  baikonur_proton: { moves: [
    ...radial(arms(6), [[D, 0, -D], [-sin15, 0, -cos15], [-cos15, 0, -sin15], [-D, 0, D], [sin15, 0, cos15], [cos15, 0, sin15]], 0.72),
    slide("umbilical_0", [1, 0, 0], [0, 0], [0.8, 0.64]),
  ] },
  cape_lc36: { moves: [
    turn("umbilical_0", [0, 0, -1], [-0.2, 0], [2.6, 43]),
    turn("umbilical_1", [0, 0, -1], [-0.2, 0], [2.6, 30]),
    ...radial(arms(4), DIAGONAL, 0.51),
  ] },
  cape_lc41_titan: { moves: [] },
  cape_slc40_titan: { moves: [] },
  cape_slc17: { dim: { aged_concrete: 0.6 }, moves: [slide("support_arm_0", [0, -1, 0], [-1, 0], [0.4, 0.46])] },
  // 탑 쪽 부스터의 반대편으로 접는다(− 방향은 부스터를 뚫고 지나간다)
  cape_slc37_delta4: { moves: ["service_arm_0", "service_arm_1", "service_arm_2"].map(node => turn(node, [0, 1, 0], [-0.3, 0], [3.4, 90])) },
  vandenberg_slc3e: { moves: ["service_arm_0", "service_arm_1", "service_arm_2"].map(node => turn(node, [0, 1, 0], [-0.3, 0], [3.4, -90])) },
  cape_lc12: { moves: [turn("service_arm_0", [0, 0, -1], [-0.2, 0], [1.6, 9]), ...radial(arms(4), DIAGONAL, 0.48)] },
  // 탈출용 이동 승강대는 발사 직전에 캡슐에서 떨어진다
  // 화염 갱 바닥이 상판보다 낮아 상판이 떠 보인다: 상판 밑면을 지면에 맞추고 갱 안쪽은 숨긴다
  cape_lc14: { ground: -2.62, hide: ["Flame_trench_floor", "Sloping_deflector_bulkhead", "Sloping_deflector_bulkhead001"],
    moves: ["service_arm_0", "service_arm_1", "service_arm_2", "service_arm_3"].map(node => turn(node, [0, 1, 0], [-110, 0], [-70, 85])) },
  cape_lc19: { ground: -2.62, hide: ["Flame_trench_floor", "Sloping_deflector_bulkhead", "Sloping_deflector_bulkhead001"], moves: [] },
  cape_lc5: { dim: { concrete: 0.55, cream: 0.7, white: 0.8 }, moves: [turn("service_arm_0", [0, 1, 0], [-75, -20.4], [-45, 0])] },
  // 아리안 1: 3단 급유 팔은 이륙 몇 초 전에 벌어진다(파일에는 벌어진 자세로 저장됨)
  kourou_ela1: { moves: [turn("service_arm_0", [0, 1, 0], [-6, -68], [-2.5, 0]), turn("service_arm_1", [0, 1, 0], [-6, 85], [-2.5, 0])] },
  uchinoura_m3s2: { moves: [] },
  semnan_safir: { moves: platforms(8, 82, -110, -70) },
  // 67 m 물러난 정비탑이 카메라 바로 앞에 서므로 숨긴다
  jiuquan_dfh1: { hide: ["mst"], moves: platforms(12, 82, -110, -70) },
  sohae: { moves: platforms(8, 79, -110, -70) },
  vandenberg_576e: { hide: ["mst", "integration_tent"], moves: [turn("strongback", [0, 0, -1], [-0.5, -10], [1.5, 0])] },
  mahia_lc1: { moves: [turn("strongback", [0, 0, -1], [-0.5, 0], [2.5, 18])] },
  launch_site_one: { moves: [turn("service_arm_0", [0, 1, 0], [-150, 0], [-120, -90])] },
  hammaguir_brigitte: { moves: [slide("mst", [1, 0, 0], [-3600, 18], [-3000, 0]), turn("service_arm_0", [0, 1, 0], [-1.5, 0], [0, 87])] },
  // 절벽 받침이 평지 위에 떠 보이므로 윗면을 지면에 맞추고 바위 옆면은 숨긴다
  woomera_lc5b: { ground: -2.5, hide: ["apron_rust_brown_rock", "apron_rock_bedding"], moves: [slide("mst", [1, 0, 0], [-3600, 14], [-3000, 0]), turn("service_arm_0", [0, 1, 0], [-1.5, 0], [0, 88])] },
  // SLV-3: 팔을 접고 정비탑을 물린 뒤 발사 레일이 눕는다
  sriharikota_slv: { moves: [
    ...["service_arm_0", "service_arm_1", "service_arm_2"].map(node => turn(node, [0, 1, 0], [-1900, 0], [-1840, 85])),
    slide("mst", [0, 0, 1], [-1800, 0], [-1500, 10]),
    turn("strongback", [0, 0, -1], [-0.5, 0], [3.5, 40]),
  ] },
  palmachim_shavit: { dim: { concrete: 0.55, concrete_warm: 0.55 }, moves: [turn("strongback", [0, 0, -1], [-900, 0], [-780, 76])] },
  peenemunde_p7: { moves: [turn("service_arm_0", [0, 1, 0], [-1800, 0], [-1700, 86]), slide("mst", [0, 0, -1], [-1500, 0], [-1200, 21])] },
  omelek: { moves: [
    turn("service_arm_0", [0, 0, -1], [-2, 0], [0, 83]),
    turn("service_arm_1", [0, 0, -1], [-2, 0], [0, 83]),
    turn("strongback", [0, 0, -1], [-1, 0], [2, 14]),
  ] },
  kagoshima_lambda: { moves: [turn("service_arm_0", [0, 1, 0], [-0.4, 0], [0.2, -80]), turn("service_arm_1", [0, 1, 0], [-0.4, 0], [0.2, 80])] },
  // 코스모스-3M: 정비탑은 물러나 있고, 기립 장치는 이륙과 함께 뒤로 기운다
  kapustin_yar_107: { moves: [
    slide("mst", [1, 0, 0], [-3600, 0], [-3000, 15]),
    turn("service_arm_0", [0, 1, 0], [-2, 0], [0, -80]),
    turn("service_arm_1", [0, 1, 0], [-2, 0], [0, 80]),
    turn("strongback", [0, 0, 1], [-0.5, 0], [4, 18]),
  ] },
  // 연결 기둥은 꼬리날개에 닿지 않을 만큼만 세워 둔다(6도를 넘으면 날개를 파고든다)
  cape_lc26: { dim: { concrete: 0.55, cream: 0.7, white: 0.8 }, moves: [turn("umbilical_0", [0, 0, -1], [-0.2, 6], [1.4, -10])] },
  lc39b_saturn_ib: { moves: [
    // 승무원 팔은 이륙 5분 전에 완전히 물러나고, 나머지는 이륙과 함께 젖혀진다
    turn("swing_arm_4", [0, 1, 0], [-300, 12], [-275, 90]),
    turn("swing_arm_0", [0, 1, 0], [-0.3, 0], [3.6, 90]),
    ...["swing_arm_1", "swing_arm_2", "swing_arm_3"].map(node => turn(node, [0, 1, 0], [-0.3, 0], [5.8, 90])),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i + 2) * Math.PI / 4; // 바깥으로 젖히는 접선 축
      return turn("hold_down_" + i, [Math.cos(a), 0, -Math.sin(a)], [0, 0], [0.4, 51]);
    }),
    ...[["lox_mast", 0, 64], ["quench_0", 1, 54], ["cable_mast_0", 2, 64], ["quench_1", 3, 54], ["fuel_mast", 4, 64], ["quench_2", 5, 54], ["cable_mast_1", 6, 64], ["quench_3", 7, 54]].map(([node, i, deg]) => {
      const a = -Math.PI * (0.625 + i * 0.25);
      return turn(node, [Math.cos(a), 0, Math.sin(a)], [-0.2, 0], [1.4, deg]);
    }),
  ] },
};

// 같은 발사대라도 임무 시기에 따라 다른 부분
const SLC40_2012 = { moves: [strongback([0, 0, -1], 15, 15), ...SLC40_HOLD], hide: ["support_arm_4", "support_arm_5"] };
const missionRigs = {
  "dragon-c2": SLC40_2012,
  "falcon9-landing": { moves: [...SLC40_LATTICE, ...SLC40_HOLD] },
  // 승무원 탑승 팔은 시험 비행 반년 뒤에 설치됐다
  "falcon-heavy-demo": { moves: LC39A.slice(0, 3), hide: ["crew_access_arm", "crew_access_landing"] },
  "crew-dragon-demo2": { moves: LC39A, hide: ["heavy_mounts"] },
  inspiration4: { moves: LC39A, hide: ["heavy_mounts"] },
};

const smooth = x => x * x * (3 - 2 * x);
export function rigValue(keys, age) {
  if (age <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
    if (age < t1) return v0 + (v1 - v0) * smooth((age - t0) / (t1 - t0));
  }
  return keys.at(-1)[1];
}

export const padRigOf = (key, missionId) => missionRigs[missionId] ?? padRigs[key] ?? null;

/** 발사대 모형에 가동부 갱신 함수를 만든다. 정해 둔 동작이 없으면 null */
export function buildPadRig(model, key, missionId) {
  const spec = padRigOf(key, missionId);
  if (!spec) return null;
  for (const name of spec.hide ?? []) {
    const node = model.getObjectByName(name);
    if (node) node.visible = false;
  }
  if (spec.mask) model.traverse(node => {
    if (node.material?.name !== spec.mask) return;
    node.material.colorWrite = false;
    node.castShadow = node.receiveShadow = false;
    node.renderOrder = -10; // 갱 안쪽보다 먼저 그려 땅에 가려진 부분을 막는다
  });
  // 한낮에 하얗게 날아가는 바닥 재질을 어둡게 한다(재질은 임무끼리 함께 쓰므로 한 번만)
  if (spec.dim) model.traverse(({ material }) => {
    const factor = spec.dim[material?.name];
    if (!factor || material.userData.dimmed) return;
    material.color.multiplyScalar(factor);
    material.userData.dimmed = true;
  });
  const parts = spec.moves.map(move => {
    const node = model.getObjectByName(move.node);
    return node && { ...move, node, axis: new Vector3().fromArray(move.axis).normalize(), position: node.position.clone(), rotation: node.quaternion.clone() };
  }).filter(Boolean);
  const q = new Quaternion();
  return age => {
    for (const { node, kind, axis, keys, position, rotation } of parts) {
      const value = rigValue(keys, age);
      if (kind === "slide") node.position.copy(position).addScaledVector(axis, value);
      else node.quaternion.copy(q.setFromAxisAngle(axis, value * Math.PI / 180)).multiply(rotation);
    }
  };
}
