// 격납고 "단 분리 보기": 발사 무대와 같은 단 구성(launcherLayout)으로 부스터 → 1단 → 페어링·탈출탑 → 위 단 순서로
// 하나씩 떨어져 나가는 모습을 보여 준다. 탑재체는 임무마다 다르므로 따로 분리하지 않는다.
import { launcherLayout } from "./bakedMissionAssets";

const STEP = 1.6; // 사건 사이 간격(초)
const FALL = 3.2; // 떨어져 나간 부품이 보이는 시간(초)

const FADE = 1.15;
const HANGAR_BOOSTERS = { falcon_heavy: ["booster_0", "booster_1"] };

function setFade(item, opacity) {
  if (opacity === 1 || opacity === 0) {
    if (!item.fade) return;
    for (const [mesh, original] of item.fade.meshes) mesh.material = original;
    for (const material of item.fade.materials.values()) material.dispose();
    item.fade = null;
    return;
  }
  if (!item.fade) {
    const meshes = new Map();
    const materials = new Map();
    const clone = material => {
      if (!materials.has(material)) {
        const copy = material.clone();
        copy.transparent = true;
        copy.depthWrite = false;
        materials.set(material, copy);
      }
      return materials.get(material);
    };
    item.node.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material) return;
      const original = mesh.material;
      meshes.set(mesh, original);
      mesh.material = Array.isArray(original) ? original.map(clone) : clone(original);
    });
    item.fade = { meshes, materials };
  }
  for (const [original, copy] of item.fade.materials) copy.opacity = original.opacity * opacity;
}

export function stageCountOf(model) {
  let n = 0;
  model.traverse(o => { const m = /^stage(\d+)$/.exec(o.name); if (m) n = Math.max(n, Number(m[1])); });
  return n;
}

// 실제 모형에 존재하는 분리 부품만 사용한다.
function separationEvents(model, modelKey) {
  const layout = launcherLayout(null, modelKey, stageCountOf(model));
  const find = names => names.map(name => model.getObjectByName(name)).filter(Boolean);
  const kind = name => (/booster|skirt/i.test(name) ? "booster" : /fairing/i.test(name) ? "fairing" : /les|escape/i.test(name) ? "tower" : "stage");
  const events = [];
  const jett = [...layout.jettison];
  const sideBoosters = HANGAR_BOOSTERS[modelKey]?.filter(name => !jett.some(event => event.nodes.includes(name)));
  if (sideBoosters?.length) jett.unshift({ nodes: sideBoosters, sec: 0 });
  jett.sort((a, b) => (a.sec ?? 1e9) - (b.sec ?? 1e9));
  // 1) 부스터(옆에 붙은 것)
  for (const j of jett.filter(j => j.nodes.every(n => kind(n) === "booster"))) events.push({ nodes: find(j.nodes), kind: "booster" });
  // 2) 아래 단부터: 1단이 떨어진 뒤 탈출탑·페어링, 그 다음 위 단들(맨 위 단은 남긴다)
  const groups = layout.groups.filter(g => g.length);
  const rest = jett.filter(j => !j.nodes.every(n => kind(n) === "booster"));
  groups.slice(0, -1).forEach((group, i) => {
    events.push({ nodes: find(group), kind: group.some(n => /^stage/.test(n)) ? "stage" : kind(group[0]) === "booster" ? "booster" : "stage" });
    if (i === 0) for (const j of rest) events.push({ nodes: find(j.nodes), kind: kind(j.nodes[0]) });
  });
  if (groups.length < 2) for (const j of rest) events.push({ nodes: find(j.nodes), kind: kind(j.nodes[0]) });
  return events.filter(e => e.nodes.length);
}

export function canSeparate(model, modelKey) {
  return separationEvents(model, modelKey).length > 0;
}

export function planSeparation(THREE, model, modelKey) {
  const list = separationEvents(model, modelKey);
  if (!list.length) return null;

  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const box = new THREE.Box3().setFromObject(model).applyMatrix4(toModel);
  const height = Math.max(1, box.max.y - box.min.y);
  // 부품마다 원래 자리와 바깥 방향(모형 축 기준)을 기억한다
  const parts = list.map((event, index) => ({
    ...event,
    at: 0.6 + index * STEP,
    until: (0.6 + index * STEP) + FALL,
    items: event.nodes.map(node => {
      const b = new THREE.Box3().setFromObject(node).applyMatrix4(toModel);
      const c = b.getCenter(new THREE.Vector3());
      const out = new THREE.Vector3(c.x, 0, c.z);
      if (out.lengthSq() < 1e-6) out.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      out.normalize();
      return { node, pos: node.position.clone(), quat: node.quaternion.clone(), visible: node.visible, out, spin: new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), out).normalize() };
    }),
  }));
  let t = 0;
  const end = parts.at(-1).until;
  const local = new THREE.Vector3();
  const q = new THREE.Quaternion();
  function apply() {
    for (const part of parts) {
      const finished = t >= part.until;
      const s = t - part.at;
      for (const item of part.items) {
        const { node } = item;
        node.position.copy(item.pos);
        node.quaternion.copy(item.quat);
        node.visible = item.visible && !finished;
        if (part.kind !== "tower") {
          const fade = THREE.MathUtils.smoothstep(t, part.until - FADE, part.until);
          setFade(item, 1 - fade);
        }
        if (s <= 0 || finished) continue;
        // 모형 좌표의 변위를 노드 부모 좌표로 옮긴다(부모 배율·회전 반영)
        const k = s * s;
        if (part.kind === "booster") local.copy(item.out).multiplyScalar(height * (0.05 * s + 0.02 * k)).add(new THREE.Vector3(0, -height * 0.05 * k, 0));
        else if (part.kind === "fairing") local.copy(item.out).multiplyScalar(height * (0.06 * s + 0.03 * k)).add(new THREE.Vector3(0, -height * 0.02 * k, 0));
        else if (part.kind === "tower") local.set(0, height * (0.12 * s), 0);
        else local.set(0, -height * (0.04 * s + 0.05 * k), 0);
        const parent = node.parent;
        const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(model.matrixWorld);
        const a = new THREE.Vector3().applyMatrix4(inv);
        const b = local.clone().applyMatrix4(inv);
        node.position.add(b.sub(a));
        const angle = part.kind === "stage" ? 0.15 * k : part.kind === "tower" ? 0.4 * s : 0.5 * s;
        q.setFromAxisAngle(item.spin, part.kind === "stage" ? angle * 0.3 : angle);
        node.quaternion.premultiply(q);
      }
    }
  }
  return {
    count: parts.length,
    get done() { return t >= end; },
    update(dt) { if (t < end) { t = Math.min(end, t + dt); apply(); } },
    reset() { t = 0; apply(); },
  };
}
