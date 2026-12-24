// 크로니클 무대의 우주선 모형: 절차적 로켓·캡슐·정거장과 GLB 탐사선.
// 모든 절차 모형은 미터 단위, +Y가 로켓의 위쪽(진행 방향)이다.
import * as THREE from "three";
import { buildGroundField, launchGroundMaterial } from "./launchGround";
import { buildStyledPlume, pointGround } from "./plumeStyles";
import { disposeSpacecraftTemplates, loadSpacecraftTemplates, SpacecraftModel } from "../spacecraftModel";

const GLB = {
  "voyager-1": "/assets/models/voyager.glb", "voyager-2": "/assets/models/voyager.glb",
  "pioneer-10": "/assets/models/pioneer/pioneer.glb", juno: "/assets/models/juno.glb",
  "new-horizons-pluto": "/assets/models/new-horizons.glb", hubble: "/assets/models/hubble.glb",
  iss: "/assets/models/iss.glb", jwst: "/assets/models/webb.glb",
};
// GLB의 실제 크기(긴 변 기준 반지름, m)
const GLB_RADIUS = { "voyager-1": 9, "voyager-2": 9, "pioneer-10": 1.5, juno: 10, "new-horizons-pluto": 1.5, hubble: 6.6, iss: 55, jwst: 11 };

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, ...extra });
const cyl = (r0, r1, h, material, y = 0, seg = 20) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), material);
  mesh.position.y = y;
  return mesh;
};
const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);

// 로켓 단 하나: 원통 + 엔진 노즐(+ 측면 부스터). 아래 끝이 y=0.
export function buildStage(spec, index, total) {
  const group = new THREE.Group();
  const radius = spec.radius ?? Math.max(0.6, spec.length / (index === 0 ? 12 : 9));
  const body = mat(spec.color ?? "#e9ecef");
  const dark = mat("#2a2d33", { metalness: 0.6 });
  group.add(cyl(radius, radius, spec.length, body, spec.length / 2));
  group.add(cyl(radius * 1.002, radius * 1.002, spec.length * 0.08, dark, spec.length * 0.94));
  const nozzle = cyl(radius * 0.35, radius * 0.6, radius * 0.9, dark, -radius * 0.45, 14);
  nozzle.name = "engine_core";
  group.add(nozzle);
  if (spec.boosters) {
    const n = spec.boosters;
    const blen = spec.length * 0.72;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const b = new THREE.Group();
      b.add(cyl(radius * 0.55, radius * 0.55, blen, body, blen / 2));
      b.add(new THREE.Mesh(new THREE.ConeGeometry(radius * 0.55, radius * 1.4, 16), body).translateY(blen + radius * 0.7));
      const nozzle = cyl(radius * 0.25, radius * 0.4, radius * 0.6, dark, -radius * 0.3, 10);
      nozzle.name = "engine_booster_" + i;
      b.add(nozzle);
      b.position.set(Math.cos(a) * radius * 1.55, 0, Math.sin(a) * radius * 1.55);
      b.userData.booster = i;
      group.add(b);
    }
  }
  if (spec.shuttle) {
    // 외부 탱크 옆의 궤도선
    const orbiter = new THREE.Group();
    orbiter.add(cyl(radius * 0.55, radius * 0.55, spec.length * 0.7, mat("#f4f4f2"), spec.length * 0.4));
    orbiter.add(new THREE.Mesh(new THREE.ConeGeometry(radius * 0.55, radius * 1.3, 16), mat("#f4f4f2")).translateY(spec.length * 0.75 + radius * 0.65));
    const wing = box(radius * 3.2, spec.length * 0.32, radius * 0.12, mat("#f4f4f2"));
    wing.position.set(0, spec.length * 0.22, -radius * 0.2);
    orbiter.add(wing);
    orbiter.position.z = radius * 1.7;
    group.add(orbiter);
    body.color.set("#c8763b");
  }
  if (index === total - 1 && !spec.noFairing) {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(radius, radius * 2.4, 24), body).translateY(spec.length + radius * 1.2));
  }
  group.userData = { length: spec.length, radius };
  return group;
}

export function buildPayload(payload, date) {
  const kind = payload?.kind ?? "satellite";
  const g = new THREE.Group();
  const gold = mat("#d8b25a", { metalness: 0.8, roughness: 0.35 });
  const white = mat("#eef0f2");
  const panel = mat("#1d3c78", { metalness: 0.4, roughness: 0.3, emissive: "#0a1530" });
  const grey = mat("#9aa1aa", { metalness: 0.7, roughness: 0.3 });
  if (kind === "none") return g;
  if (kind === "sputnik") {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.29, 24, 16), mat("#d7dbe0", { metalness: 0.95, roughness: 0.15 })));
    for (let i = 0; i < 4; i++) {
      const ant = cyl(0.008, 0.008, 2.6, grey, 0, 4);
      ant.rotation.z = Math.PI / 2 + 0.35;
      ant.rotation.y = (i - 1.5) * 0.25;
      ant.position.x = -1.2;
      g.add(ant);
    }
  } else if (kind === "explorer") {
    g.add(cyl(0.08, 0.08, 2.03, grey, 0));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 12), grey).translateY(1.16));
  } else if (kind === "vostok" || kind === "voskhod") {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 16), mat("#b9bbb5")));
    g.add(cyl(0.6, 1.2, 2.2, mat("#a8adb3"), -2.0));
    if (kind === "voskhod") g.add(cyl(0.6, 0.6, 2.5, mat("#d9d9d0"), 1.6).rotateZ(0.3));
  } else if (kind === "capsule") {
    g.add(cyl(0.3, 0.95, 2.3, mat("#2b2c30"), 0));
    g.add(cyl(0.02, 0.12, 4.2, mat("#ef4d30"), 3.2, 6));
  } else if (kind === "dragon") {
    g.add(cyl(0.9, 1.9, 2.4, white, 0));
    g.add(cyl(1.85, 1.85, 2.8, white, -2.6));
    const p = box(0.05, 2.6, 2.4, panel);
    p.position.set(1.9, -2.6, 0);
    g.add(p);
  } else if (kind === "hubble") {
    g.add(cyl(2.1, 2.1, 13.2, mat("#c9ccd0", { metalness: 0.85, roughness: 0.25 }), 0));
    for (const s of [-1, 1]) {
      const p = box(0.05, 12, 2.6, panel);
      p.position.set(s * 3.6, 0, 0);
      g.add(p);
    }
  } else if (kind === "skylab") {
    g.add(cyl(3.3, 3.3, 14.6, gold, 0));
    g.add(cyl(1.5, 1.5, 5, white, 9.8));
    const p = box(0.08, 9, 4.5, panel);
    p.position.set(5.8, 0, 0);
    g.add(p);
    const atm = box(10, 0.08, 10, panel);
    atm.position.y = 13.5;
    g.add(atm);
  } else if (kind === "station") {
    buildStation(g, payload.modules ?? [], date);
  } else if (kind === "roadster") {
    const car = box(1.8, 1.1, 4, mat("#c3202f", { metalness: 0.6, roughness: 0.3 }));
    g.add(car);
  } else if (kind === "satellites") {
    for (let i = 0; i < 11; i++) {
      const s = box(1, 0.6, 1, gold);
      s.position.set(Math.cos(i) * 2.5, (i - 5) * 0.9, Math.sin(i) * 2.5);
      g.add(s);
    }
  } else {
    g.add(box(1.4, 1.4, 1.4, gold));
    for (const s of [-1, 1]) {
      const p = box(3, 0.04, 1.2, panel);
      p.position.x = s * 2.3;
      g.add(p);
    }
  }
  return g;
}

// 날짜까지 붙은 모듈로 정거장을 조립한다(모듈 이름별 대략 배치)
const MODULE_LAYOUT = {
  "mir-core": [0, 0, 0, 13, 2.1], kvant: [0, 0, -9, 5.8, 2.1], kvant2: [0, 8, 6.8, 13, 2.2], kristall: [0, -8, 6.8, 13, 2.2],
  spektr: [8, 0, 6.8, 13, 2.2], docking: [0, 0, 10, 4.7, 1.1], priroda: [-8, 0, 6.8, 13, 2.2],
  zarya: [0, 0, 0, 12.6, 2.05], unity: [0, 0, 8.4, 5.5, 2.3], zvezda: [0, 0, -13, 13.1, 2.15], p6: [0, 15, 8.4, 2, 1],
  destiny: [0, 0, 16.6, 8.5, 2.15], s0: [0, 4, 16.6, 13, 1], harmony: [0, 0, 25, 7.2, 2.2], columbus: [6, 0, 25, 6.9, 2.2],
  kibo: [-8, 0, 25, 11.2, 2.2], tianhe: [0, 0, 0, 16.6, 2.1], wentian: [9, 0, 6, 17.9, 2.1], mengtian: [-9, 0, 6, 17.9, 2.1], s6: [0, 40, 16.6, 13, 1], tranquility: [5, 0, 8.4, 6.7, 2.2], ams: [0, 10, 16.6, 3, 1.5],
};
function buildStation(group, modules, date) {
  const white = mat("#e8eaec");
  const panel = mat("#1d3c78", { metalness: 0.4, roughness: 0.3, emissive: "#0a1530" });
  const truss = mat("#b9bcc2", { metalness: 0.7 });
  const present = modules.filter(([d]) => !date || d <= date).map(([, name]) => name);
  group.userData.moduleCount = present.length;
  for (const name of present) {
    const [x, y, z, len, r] = MODULE_LAYOUT[name] ?? [0, 0, 0, 5, 1.5];
    if (["p6", "s0", "s6"].includes(name)) {
      const t = box(len * (name === "s0" ? 1 : 0.4), 1, 1, truss);
      t.position.set(0, y, z);
      if (name !== "p6") {
        t.scale.set(1, 1, 1);
        t.geometry = new THREE.BoxGeometry(1, 1, 1);
        t.scale.set(name === "s0" ? 13 : 30, 1, 1);
        t.position.set(name === "s6" ? 22 : 0, 4, z);
      }
      group.add(t);
      const p = box(0.1, 34, 11, panel);
      p.position.set(name === "s6" ? 38 : name === "p6" ? 0 : 0, name === "p6" ? 18 : 4, z);
      if (name !== "s0") { p.rotation.z = Math.PI / 2; group.add(p); }
      if (name === "s6") { const q = p.clone(); q.position.x = -38; group.add(q); }
      continue;
    }
    const m = cyl(r, r, len, white, 0);
    m.name = name;
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    if (x) m.rotation.set(0, 0, Math.PI / 2), m.position.set(x + Math.sign(x) * len / 2, y, z);
    if (y && !["p6", "s0", "s6", "ams"].includes(name)) m.rotation.set(0, 0, 0), m.position.set(x, y, z);
    group.add(m);
    if (["mir-core", "zvezda", "zarya", "kvant2", "kristall", "spektr", "priroda", "tianhe", "wentian", "mengtian"].includes(name)) {
      for (const s of [-1, 1]) {
        const p = box(0.08, 3, len * 0.9, panel);
        p.position.set(x + s * (r + 1.6), y, z);
        p.rotation.z = Math.PI / 2;
        group.add(p);
      }
    }
  }
}

// 불꽃: 아래로 뻗는 가산 혼합 원뿔
export function buildPlume(radius, length, style = "kerolox") {
  return buildStyledPlume(radius, style);
}

// 엔진 노드(engine_*)의 노즐 위치를 frame 좌표로 잰다(OMS·IUS 같은 궤도용 엔진은 뺀다).
// 엔진 노드가 없으면 기체 전체의 바닥 가운데 하나를 돌려준다.
const ORBITAL_ENGINE = /oms|ius/i;
const NOZZLE_MESH = /nozzle[ _-]*(bell|exit)|exhaust[ _-]*bell/i;
export function nozzleBoxes(frame, roots = [frame], shift = new THREE.Vector3()) {
  frame.updateWorldMatrix(true, true);
  const inverse = frame.matrixWorld.clone().invert();
  const relative = new THREE.Matrix4();
  const boxOf = (node, engineName = node.name) => {
    const box = new THREE.Box3();
    node.traverseVisible(child => {
      if (!child.isMesh || !child.geometry) return;
      child.geometry.boundingBox ?? child.geometry.computeBoundingBox();
      box.union(child.geometry.boundingBox.clone().applyMatrix4(relative.multiplyMatrices(inverse, child.matrixWorld)));
    });
    if (box.isEmpty()) box.setFromCenterAndSize(node.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse), new THREE.Vector3(1, 0, 1));
    box.translate(shift);
    box.engine = engineName;
    return box;
  };
  const engines = [];
  for (const root of roots) root.traverseVisible(node => {
    if (/^engine/i.test(node.name) && !ORBITAL_ENGINE.test(node.name) && !engines.some(e => e === node || isAncestor(e, node))) engines.push(node);
  });
  const nozzles = [];
  for (const root of roots) root.traverseVisible(node => {
    if (!node.isMesh || !NOZZLE_MESH.test(node.name)) return;
    if (engines.includes(node)) return;
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (ORBITAL_ENGINE.test(parent.name) || engines.includes(parent)) return;
    }
    if (!nozzles.includes(node)) nozzles.push(node);
  });
  if (engines.length || nozzles.length) {
    const boxes = engines.flatMap(engine => {
      const bells = [];
      engine.traverseVisible(node => {
        if (node.isMesh && NOZZLE_MESH.test(node.name)) bells.push(boxOf(node, engine.name));
      });
      return bells.length ? bells : [boxOf(engine)];
    });
    return boxes.concat(nozzles.map(node => boxOf(node)));
  }
  const whole = new THREE.Box3();
  for (const root of roots) whole.union(boxOf(root));
  return whole.isEmpty() ? [] : [whole];
}
const isAncestor = (a, b) => { for (let p = b.parent; p; p = p.parent) if (p === a) return true; return false; };

// 노즐마다 불꽃 하나(추진제별 모양). 깜빡임(scale.y)이 노즐을 옮기지 않도록 묶음의 원점을 노즐 출구 높이에 둔다.
// style: 추진제 이름, 또는 엔진 이름을 받아 추진제를 돌려주는 함수
export function nozzlePlumes(boxes, length, style) {
  const group = new THREE.Group();
  if (!boxes.length) return group;
  const exit = Math.min(...boxes.map(b => b.min.y));
  group.position.y = exit;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  // 서로 가까운(노즐 반지름의 4.5배 이내로 이어진) 같은 추진제 노즐끼리 한 묶음으로 본다.
  // 팰컨 9의 멀린 9기는 한 덩어리, 왕복선의 두 SRB는 따로.
  const styleName = box => (typeof style === "function" ? style(box.engine ?? "") : style);
  const info = boxes.map(box => {
    const c = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    return { box, c, r: Math.max(0.3, Math.max(sz.x, sz.z) / 2), style: styleName(box), group: null };
  });
  let groups = 0;
  for (const seed of info) {
    if (seed.group !== null) continue;
    seed.group = groups;
    const queue = [seed];
    while (queue.length) {
      const cur = queue.pop();
      for (const other of info) {
        if (other.group !== null || other.style !== cur.style) continue;
        if (Math.hypot(cur.c.x - other.c.x, cur.c.z - other.c.z) <= 4.5 * Math.max(cur.r, other.r)) { other.group = groups; queue.push(other); }
      }
    }
    groups += 1;
  }
  const clusterRadius = info.map(item => {
    const union = new THREE.Box3();
    for (const other of info) if (other.group === item.group) union.union(other.box);
    const sz = union.getSize(new THREE.Vector3());
    return Math.max(sz.x, sz.z) / 2;
  });
  for (const box of boxes) {
    box.getSize(size);
    box.getCenter(center);
    const radius = Math.max(0.3, Math.max(size.x, size.z) / 2);
    const index = boxes.indexOf(box);
    const plume = buildStyledPlume(radius * 0.92, info[index].style, clusterRadius[index]);
    plume.position.set(center.x, box.min.y - exit, center.z);
    group.add(plume);
  }
  group.userData.length = length;
  return group;
}

// holder 안의 옛 불꽃을 노즐 위치 불꽃으로 바꾼다
export function replacePlume(holder, old, boxes, length, style) {
  if (!boxes.length) return old;
  const plume = nozzlePlumes(boxes, length, style);
  plume.visible = false;
  if (old) { old.parent?.remove(old); disposeObject(old); }
  holder.add(plume);
  return plume;
}

// 심우주 탐사선: GLB가 있으면 그것, 없으면 접시 안테나 달린 상자
export function hasProbeAsset(missionId) {
  return Object.hasOwn(GLB, missionId);
}

export async function buildProbe(missionId, color = "#ffd28f") {
  const path = GLB[missionId];
  if (path) {
    try {
      const templates = await loadSpacecraftTemplates({ modelSrc: path, satellites: [] });
      const template = templates.get(path);
      if (template) {
        const model = new SpacecraftModel(template, missionId);
        model.group.scale.setScalar(GLB_RADIUS[missionId] ?? 3);
        const g = new THREE.Group();
        g.add(model.group);
        g.userData.dispose = () => disposeSpacecraftTemplates(templates);
        g.userData.size = GLB_RADIUS[missionId] ?? 3;
        return g;
      }
    } catch (error) {
      console.warn("probe model failed", error);
    }
  }
  const g = new THREE.Group();
  g.add(box(1.6, 1, 1.6, mat("#d8b25a", { metalness: 0.8, roughness: 0.35 })));
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.8, 24, 8, 0, Math.PI * 2, 0, 0.5), mat("#eef0f2", { side: THREE.DoubleSide }));
  dish.position.y = -1.2;
  g.add(dish);
  const boom = cyl(0.04, 0.04, 5, mat("#9aa1aa"), 0, 6);
  boom.rotation.z = Math.PI / 2;
  boom.position.x = 2.5;
  g.add(boom);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color }));
  glow.position.y = 0.8;
  g.add(glow);
  g.userData.size = 3;
  return g;
}

// 화면에서 일정 크기로 보이는 점 표지(행성·탐사선 위치)
export function buildMarker(color, size = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "#ffffff");
  grd.addColorStop(0.25, color);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, sizeAttenuation: false }));
  sprite.scale.setScalar(0.022 * size);
  return sprite;
}

// 태양계 지도용 천체 아이콘: 빛번짐 없는 납작한 원(흰 테두리 + 색 채움). 색은 material.color로 바꿀 수 있게 흰색으로 그린다
export function buildBodyIcon(color, size = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.beginPath();
  ctx.arc(32, 32, 27, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(10,14,22,0.85)";
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color, transparent: true, depthWrite: false, sizeAttenuation: false }));
  sprite.scale.setScalar(0.012 * size);
  sprite.userData.baseScale = 0.012 * size;
  sprite.userData.baseColor = new THREE.Color(color);
  return sprite;
}

export function disposeObject(root) {
  root.traverse(node => {
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const m of materials) {
      m.map?.dispose?.();
      m.dispose?.();
    }
    node.userData?.dispose?.();
  });
}

// ───────────────────────── 발사장
// 원점 = 로켓 밑면, +Y = 연직, +X = 발사탑·화염 배출 방향(카메라는 +Z 쪽에서 본다). 단위 m.
// tower: lattice(붉은 격자탑, 케네디·케이프) · runway(공중 발사 모선의 활주로) · tulip(바이코누르 지지대) · gantry(회색 정비탑) · none
export function buildLaunchComplex({ stackHeight, radius, tower = "gantry", naturalGround = false, site }) {
  const g = new THREE.Group();
  const k = Math.min(1, Math.max(0.25, stackHeight / 110));
  const concrete = mat("#8f8c85", { roughness: 1, metalness: 0 });
  const darkConcrete = mat("#77746d", { roughness: 1, metalness: 0 });
  const steel = mat("#4c5058", { metalness: 0.5, roughness: 0.6 });
  const base = tower === "lattice" ? -12 * k : -3 * k;
  // 땅과 경사진 콘크리트 둔덕
  const groundMaterial = naturalGround
    ? new THREE.MeshBasicMaterial({ color: "#aaa99c" })
    : launchGroundMaterial(site);
  const field = buildGroundField(groundMaterial);
  field.rotation.x = -Math.PI / 2;
  field.position.y = naturalGround ? -0.025 : base - 8 * k;
  if (naturalGround) {
    g.add(field);
    return g;
  }
  // 모선에 매달려 활주로에서 뜨는 기체: 발사대 대신 바퀴 높이에 활주로만 둔다
  if (tower === "runway") {
    field.position.y = -0.1;
    const asphalt = box(3000, 0.06, 60, mat("#3b3d40", { roughness: 1, metalness: 0 }));
    const line = box(3000, 0.02, 0.9, mat("#b9b8b0", { roughness: 1, metalness: 0 }));
    asphalt.position.y = -0.07;
    line.position.y = -0.03;
    asphalt.rotation.y = line.rotation.y = Math.PI / 2; // 기체는 +Z를 본다
    g.add(field, asphalt, line);
    return g;
  }
  const berm = new THREE.Mesh(new THREE.CylinderGeometry(70 * k, 125 * k, 8 * k, 8), concrete);
  berm.position.y = base - 4 * k;
  berm.rotation.y = Math.PI / 8;
  const trench = box(28 * k, 8.2 * k, 16 * k, darkConcrete);
  trench.position.set(0, base - 4 * k, 0);
  g.add(field, berm, trench);
  // 이동식 발사대(케네디식)나 발사대 받침
  if (tower === "lattice") {
    const ml = box(48 * k, 7.6 * k, 40 * k, mat("#9a9a96", { roughness: 0.9 }));
    ml.position.set(14 * k, -3.8 * k, 0);
    const hole = box(radius * 3.2, 7.8 * k, radius * 3.2, mat("#1b1c1e"));
    hole.position.set(0, -3.8 * k, 0);
    g.add(ml, hole);
    for (const [x, z] of [[-8, -16], [-8, 16], [14, -16], [14, 16], [34, -16], [34, 16]]) {
      const leg = box(3 * k, 4.5 * k, 3 * k, darkConcrete);
      leg.position.set(x * k, -9.9 * k, z * k);
      g.add(leg);
    }
  } else {
    const plinth = cyl(radius * 2.4, radius * 2.8, 3 * k, darkConcrete, -1.5 * k, 16);
    g.add(plinth);
  }
  const arms = [];
  if (tower === "lattice" || tower === "gantry") {
    const red = tower === "lattice";
    const color = mat(red ? "#c2412a" : "#8d9399", { roughness: 0.7, metalness: 0.3 });
    const w = Math.max(6, stackHeight * 0.11);
    const H = stackHeight * (red ? 1.12 : 1.05) - base;
    const x0 = radius + w / 2 + w * 0.55;
    const t = w * 0.07;
    const levels = Math.max(4, Math.round(H / w));
    const L = H / levels;
    const member = (len, from, rot) => {
      const m = box(t, len, t, color);
      m.position.copy(from);
      m.rotation.copy(rot);
      g.add(m);
    };
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) member(H, new THREE.Vector3(x0 + sx * w / 2, base + H / 2, sz * w / 2), new THREE.Euler());
    const diag = Math.hypot(L, w);
    const ang = Math.atan2(w, L);
    for (let i = 0; i <= levels; i++) {
      const y = base + i * L;
      member(w, new THREE.Vector3(x0, y, -w / 2), new THREE.Euler(0, 0, Math.PI / 2));
      member(w, new THREE.Vector3(x0, y, w / 2), new THREE.Euler(0, 0, Math.PI / 2));
      member(w, new THREE.Vector3(x0 - w / 2, y, 0), new THREE.Euler(Math.PI / 2, 0, 0));
      member(w, new THREE.Vector3(x0 + w / 2, y, 0), new THREE.Euler(Math.PI / 2, 0, 0));
      if (i === levels) break;
      const yc = y + L / 2;
      const s = i % 2 ? 1 : -1;
      member(diag, new THREE.Vector3(x0, yc, -w / 2), new THREE.Euler(0, 0, s * ang));
      member(diag, new THREE.Vector3(x0, yc, w / 2), new THREE.Euler(0, 0, -s * ang));
      member(diag, new THREE.Vector3(x0 - w / 2, yc, 0), new THREE.Euler(s * ang, 0, 0));
      member(diag, new THREE.Vector3(x0 + w / 2, yc, 0), new THREE.Euler(-s * ang, 0, 0));
    }
    // 정비 배관과 엘리베이터 통
    const shaft = box(w * 0.3, H, w * 0.3, mat(red ? "#d8d4c8" : "#b8bcc2", { roughness: 0.8 }));
    shaft.position.set(x0 + w * 0.12, base + H / 2, -w * 0.1);
    g.add(shaft);
    // 로켓으로 뻗은 연결 팔
    const armCount = red ? 6 : 3;
    for (let i = 0; i < armCount; i++) {
      const y = stackHeight * (0.22 + 0.72 * i / Math.max(1, armCount - 1));
      const len = x0 - w / 2 - radius;
      const arm = new THREE.Group();
      const beam = box(len, w * 0.16, w * 0.22, color);
      beam.position.x = -len / 2;
      const cab = box(w * 0.28, w * 0.24, w * 0.3, mat("#d9d6cc"));
      cab.position.x = -len + w * 0.1;
      arm.add(beam, cab);
      arm.position.set(x0 - w / 2, y, 0);
      arm.userData.swing = i !== armCount - 1 || !red ? 1 : 0.6;
      g.add(arm);
      arms.push(arm);
    }
    // 꼭대기 크레인과 피뢰침
    if (red) {
      const jib = box(w * 2.1, w * 0.12, w * 0.16, color);
      jib.position.set(x0 - w * 0.2, base + H + w * 0.12, 0);
      const cab = box(w * 0.9, w * 0.42, w * 0.5, mat("#e3c23c"));
      cab.position.set(x0 + w * 0.25, base + H + w * 0.36, 0);
      g.add(jib, cab);
    }
    const mast = cyl(t * 0.35, t * 0.6, H * 0.14, steel, base + H * 1.07, 6);
    mast.position.x = x0;
    g.add(mast);
  } else if (tower === "tulip") {
    // 바이코누르: 네 개의 지지대가 로켓을 붙잡고 있다가 점화와 함께 벌어진다
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      const a = i / 4 * Math.PI * 2 + Math.PI / 4;
      pivot.position.set(Math.cos(a) * radius * 2.6, -1, Math.sin(a) * radius * 2.6);
      pivot.rotation.y = -a;
      const len = stackHeight * 0.33;
      const beam = box(radius * 0.35, len, radius * 0.5, mat("#9fa4aa", { metalness: 0.5 }));
      beam.position.y = len / 2;
      pivot.add(beam);
      pivot.userData.lean = 0.16;
      g.add(pivot);
      arms.push(pivot);
    }
  }
  // 조명탑
  for (const [x, z] of [[-70, 60], [60, -70], [90, 80]]) {
    const pole = cyl(0.5 * k, 0.7 * k, 40 * k, steel, base + 20 * k, 6);
    pole.position.x = x * k;
    pole.position.z = z * k;
    g.add(pole);
  }
  // 새턴 V·SLS만큼 큰 로켓은 천천히 떠올라 연기가 키에 비례해 커지면 기체가 통째로 묻힌다
  const smoke = buildSmoke(Math.min(k, 0.4 + k * 0.25));
  smoke.points.position.y = base;
  g.add(smoke.points);
  // 실제 발사대 모형을 쓰면 연기가 그 발사장 지면을 타고 퍼지게 한다
  g.userData.setGround = y => { smoke.points.position.y = y; };
  const glow = new THREE.PointLight("#ffb46b", 0, 1, 1.2);
  glow.position.y = -2 * k;
  g.add(glow);
  // 밤 발사: 투광등 세 개가 로켓과 발사대를 둘러싸 어느 쪽에서 보아도 비친다. elevation은 발사장에서 본 태양 고도의 사인값
  const floods = [[0.85, 0.95], [-1.2, 0.25], [0.35, -1.2]].map(([x, z]) => {
    const light = new THREE.PointLight("#fff1d6", 0, 1, 1.1);
    light.position.set(x * stackHeight, stackHeight * 0.18, z * stackHeight);
    light.visible = false;
    g.add(light);
    return light;
  });
  // age: 이륙 뒤 초. 밤에는 연기도 처음엔 불꽃 빛, 로켓이 떠난 뒤엔 투광등 빛만 받는다
  g.userData.setNight = (elevation, unit, age = 0) => {
    const night = 1 - THREE.MathUtils.smoothstep(elevation, -0.12, 0.03);
    const flame = Math.exp(-Math.max(0, age - 4) / 9);
    smoke.light.setRGB(1 - night * (0.82 - 0.78 * flame), 1 - night * (0.83 - 0.6 * flame), 1 - night * (0.83 - 0.4 * flame));
    for (const [i, light] of floods.entries()) {
      light.visible = night > 0;
      light.intensity = night * (i ? 0.6 : 0.9);
      light.userData.range = stackHeight * 5 * unit;
    }
  };
  // 닿는 거리(userData.range, 장면 단위)는 그릴 때 확대 배율에 맞춰 넣는다(stageScene)
  g.userData.lights = [glow, ...floods];
  // lead: 발사체의 점화 시점(이륙 몇 초 전). 연기·불빛은 이륙이 아니라 점화에 맞춰 시작한다
  g.userData.update = (age, burning, unit, pxScale, lead = 3) => {
    for (const arm of arms) {
      const open = Math.min(1, Math.max(0, (age + 2) / 6));
      if (arm.userData.swing !== undefined) arm.rotation.y = -open * 1.25 * arm.userData.swing;
      if (arm.userData.lean !== undefined) arm.rotation.z = -arm.userData.lean - open * 0.6;
    }
    // 연기 입자는 smokeAge -1.2초부터 태어나므로, 점화 순간(age = -lead)이 그 시작에 오도록 시간을 옮긴다
    // 소유스처럼 17초 전부터 예비 추력으로 버티는 로켓은 본격적으로 밀기 시작할 때 연기가 커진다
    smoke.update(age + Math.min(lead, lead > 10 ? 3 : 4) - 1.2, unit, pxScale);
    // 점화부터 발사대 아래가 점점 밝아진다
    glow.intensity = burning ? 4 * Math.min(1, Math.max(0, 1 - age / 40)) * Math.min(1, Math.max(0.05, (age + lead) / lead)) ** 1.5 : 0;
    glow.userData.range = 900 * k * unit;
  };
  return g;
}

// 점화 연기: 화염 배출구 양옆으로 퍼진 뒤 천천히 떠오르며 흩어진다. 시각(age, 초)만으로 정해져 되감기가 된다.
export function buildSmoke(k, count = 1700, landing = false) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const seeds = [];
  let seed = 11;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // 세 무리: 화염 도랑 양옆으로 뿜어지는 큰 구름(trench), 바닥을 타고 사방으로 구르는 띠(ring),
  // 기체를 감싸며 솟는 기둥(column). 실제 발사처럼 발사대가 몇 초 만에 연기에 파묻힌다.
  for (let i = 0; i < count; i++) {
    const r = rnd();
    const kind = landing ? "ring" : r < 0.45 ? "trench" : r < 0.8 ? "ring" : "column";
    const side = rnd() < 0.55 ? 0 : Math.PI;
    const theta = kind === "trench" ? side + (rnd() - 0.5) * (rnd() < 0.25 ? 1.6 : 0.6) : rnd() * Math.PI * 2;
    const reach = kind === "trench" ? 200 + rnd() * 450 : kind === "ring" ? 90 + rnd() * 280 : 35 + rnd() * 80;
    const rise = kind === "column" ? 60 + rnd() * 260 : kind === "trench" ? 40 + rnd() * 200 : 10 + rnd() * 70;
    seeds.push({ kind, birth: -1.2 + rnd() ** 1.3 * (landing ? 16 : 38), life: landing ? 20 + rnd() * 24 : 30 + rnd() * 60, theta, reach: reach * k, rise: rise * k,
      size: (kind === "ring" ? 22 + rnd() * 32 : kind === "column" ? 18 + rnd() * 30 : 28 + rnd() * 48) * k, wobble: rnd() * 6.28, tone: rnd() });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(Float32Array.from({ length: count }, () => rnd() * 100), 1));
  const order = new Uint16Array(count).map((_, i) => i);
  geometry.setIndex(new THREE.BufferAttribute(order, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { pxScale: { value: 500 }, uLight: { value: new THREE.Color(1, 1, 1) }, ...pointGround.uniforms },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      ${pointGround.vertex}
      attribute float size; attribute float alpha; attribute vec3 color; attribute float seed;
      uniform float pxScale;
      varying float vA; varying vec3 vC; varying float vSeed; varying float vLow;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // 크기(발사대 좌표, m)를 모델·뷰 변환 그대로 화면 길이로 바꾼다(부모 배율·카메라 배율 모두 반영)
        float s = length(mat3(modelViewMatrix) * vec3(size, 0.0, 0.0));
        gl_PointSize = min(1600.0, s * pxScale / max(1e-12, -mv.z));
        setPointGround(mv, gl_PointSize);
        vA = alpha; vC = color; vSeed = seed;
        vLow = clamp(position.y / (size * 2.0 + 1e-6), 0.0, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vA; varying vec3 vC; varying float vSeed; varying float vLow;
      uniform vec3 uLight;
      ${pointGround.fragment}
      float h2(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 q) {
        vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 q) { return 0.55 * vnoise(q) + 0.3 * vnoise(q * 2.1 + 3.1) + 0.15 * vnoise(q * 4.3 + 7.7); }
      void main() {
        #include <logdepthbuf_fragment>
        float groundAlpha = groundPointAlpha();
        if (groundAlpha <= 0.0) discard;
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        p.y = -p.y;
        vec2 off = vec2(vSeed, vSeed * 1.7);
        float n = fbm(p * 2.2 + off);
        float r = length(p);
        // 꽃양배추 같은 뭉게뭉게한 윤곽
        float edge = 0.62 + 0.34 * n;
        float mask = 1.0 - smoothstep(edge - 0.18, edge, r);
        float a = mask * vA * groundAlpha;
        if (a < 0.004) discard;
        // 구 모양 법선 + 잔 혹: 해를 받은 위쪽은 희고, 아래·안쪽은 회청색 그늘
        float rz = clamp(r / max(edge, 0.3), 0.0, 1.0);
        vec3 nrm = normalize(vec3(p + (vec2(fbm(p * 5.0 + off + 1.3), fbm(p * 5.0 + off + 9.1)) - 0.5) * 0.9, sqrt(max(0.0, 1.0 - rz * rz)) + 0.15));
        vec3 sun = normalize(vec3(-0.35, 0.75, 0.55));
        float lit = max(dot(nrm, sun), 0.0);
        vec3 shadow = vec3(0.56, 0.6, 0.68);
        vec3 col = vC * mix(shadow, vec3(1.08, 1.05, 1.0), 0.25 + 0.75 * lit);
        // 바닥 가까이는 화염 빛을 조금 받는다
        col += vec3(0.25, 0.12, 0.02) * (1.0 - vLow) * vA;
        gl_FragColor = vec4(col * uLight, a);
      }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  // 겹친 뭉게구름이 맞게 보이도록 먼 것부터 그린다(카메라 기준 정렬)
  const camLocal = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  const depth = new Float32Array(count);
  const alive = [];
  const byDepth = (x, y) => depth[y] - depth[x];
  let sortFrame = 0;
  points.onBeforeRender = (_renderer, _scene, camera) => {
    // 보이는 입자만 정렬하고 그린다(죽은 입자는 그리기 범위 밖으로). 정렬은 2프레임에 한 번이면 충분하다
    if ((sortFrame++ & 1) && alive.length === geometry.drawRange.count) return;
    inv.copy(points.matrixWorld).invert();
    camLocal.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
    alive.length = 0;
    for (let i = 0; i < count; i++) {
      if (!(alphas[i] > 0)) continue;
      const dx = positions[i * 3] - camLocal.x, dy = positions[i * 3 + 1] - camLocal.y, dz = positions[i * 3 + 2] - camLocal.z;
      depth[i] = dx * dx + dy * dy + dz * dz;
      alive.push(i);
    }
    alive.sort(byDepth);
    for (let j = 0; j < alive.length; j++) order[j] = alive[j];
    geometry.setDrawRange(0, alive.length);
    geometry.index.needsUpdate = true;
  };
  const hot = new THREE.Color("#ffe6c4");
  const warm = new THREE.Color("#ece6dc");
  const pale = new THREE.Color("#f6f4f0");
  const c = new THREE.Color();
  return {
    points,
    light: material.uniforms.uLight.value,
    update(age, unit, pxScale) {
      material.uniforms.pxScale.value = pxScale;
      for (let i = 0; i < count; i++) {
        const p = seeds[i];
        const a = age - p.birth;
        if (a < 0 || a > p.life) { alphas[i] = 0; continue; }
        const f = a / p.life;
        // 처음엔 빠르게 뿜어지고 점점 느려지며, 바람에 한쪽으로 조금씩 밀린다
        const d = p.reach * (1 - Math.exp(-a / (p.kind === "ring" ? 5 : 3))) + a * 1.2 * k;
        const x = Math.cos(p.theta) * d + a * 0.8 * k;
        const z = Math.sin(p.theta) * d + Math.sin(p.wobble + a * 0.3) * 8 * k;
        const y = 3 * k + p.rise * f ** 0.7 + d * (p.kind === "ring" ? 0.03 : 0.1);
        positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
        sizes[i] = p.size * (0.6 + 2.8 * f ** 0.5) + d * 0.15;
        alphas[i] = Math.min(1, a / 0.8) * (1 - f) ** 1.2 * (p.kind === "ring" ? 0.95 : p.kind === "column" ? 0.35 : 0.9);
        if (a < 1.5) c.copy(hot).lerp(warm, a / 1.5);
        else c.copy(warm).lerp(pale, Math.min(1, Math.max(0, (a - 2.5) / 8)));
        c.multiplyScalar(0.85 + p.tone * 0.25);
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
      geometry.attributes.alpha.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}
