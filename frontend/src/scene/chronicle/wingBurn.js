// 컬럼비아의 왼쪽 날개: 깨진 앞전으로 들어온 뜨거운 공기가 안쪽 뼈대를 앞에서부터 녹이는 모습.
// 겉면은 실제 모형을 조각내 쓰고, 안쪽 뼈대(날개보와 갈비대)는 겉면의 윤곽을 재서 단순하게 만든다.
import * as THREE from "three";
import { createStreaks, lag, randomFrom, shatter } from "./entryBreakup";
import { NOISE } from "./entryHeat";

const smooth = THREE.MathUtils.smoothstep, { lerp } = THREE.MathUtils;
const WOUND_X = -5.2; // 강화 탄소 앞전 8번 패널
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// 진입 뒤 초 → 달아오른 범위의 반지름(m). 270초 첫 이상 신호, 487초 앞쪽 날개보가 뚫림, 555초 날개 변형, 577초 첫 조각
const FRONT = [[0, 0], [270, 0], [400, 1.1], [487, 1.9], [515, 3.4], [577, 5.2], [640, 6.3], [760, 7.4], [925, 9]];
export function burnFront(t) {
  const i = FRONT.findIndex(([at]) => at > t);
  if (i < 0) return FRONT.at(-1)[1];
  if (i === 0) return 0;
  const [a, from] = FRONT[i - 1], [b, to] = FRONT[i];
  return lerp(from, to, (t - a) / (b - a));
}

const HEAT = `
vec3 burnRamp(float h){ return vec3(0.95, 0.05, 0.008) * smoothstep(0.0, 1.0, h) + vec3(1.5, 0.42, 0.04) * smoothstep(0.7, 1.9, h) + vec3(1.2, 1.25, 0.55) * smoothstep(1.7, 2.6, h); }
`;
/** 상처에서 번지는 열을 재질에 더한다. melt: 이만큼 달아오르면 녹아 없어진다 */
function burnMaterial(source, uniforms, { melt, late, xray, ghost = 0 }) {
  const material = source.clone();
  const previous = source.onBeforeCompile, key = source.customProgramCacheKey.call(source);
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute vec3 burnAt; varying vec3 vBurn;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBurn = burnAt;");
    let { fragmentShader } = shader;
    if (!fragmentShader.includes("float ehNoise")) fragmentShader = `${NOISE}\n${fragmentShader}`;
    shader.fragmentShader = `uniform float burn; uniform float cutaway; uniform vec3 wound; varying vec3 vBurn;\n${fragmentShader}`
      .replace("void main() {", `${HEAT}\nvoid main() {
        vec3 burnGap = (vBurn - wound) * vec3(1.0, 0.8, 1.0);
        float burnHeat = burn - length(burnGap) - ${late.toFixed(2)} + (ehNoise(vBurn * 1.7) - 0.5) * 1.3 + (ehNoise(vBurn * 6.0) - 0.5) * 0.5;
        if (burnHeat > ${melt.toFixed(2)}) discard;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += burnRamp(burnHeat * ${(2.6 / melt).toFixed(3)}) ${xray ? "" : "+ vec3(0.05, 0.055, 0.06)"};`)
      // 비쳐 보이는 겉면: 가장자리는 또렷하게, 달아오른 곳은 진하게. 어두운 하늘에서도 날개가 남아 있음을 알 수 있게 조금 밝힌다
      .replace("#include <dithering_fragment>", xray ? `#include <dithering_fragment>
        float burnRim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
        gl_FragColor.a *= mix(1.0, clamp(0.34 + 0.5 * burnRim + 0.42 * smoothstep(0.0, 1.8, burnHeat), 0.0, 1.0), cutaway);
        gl_FragColor.rgb += vec3(0.10, 0.13, 0.17) * cutaway;` : ghost ? `#include <dithering_fragment>
        gl_FragColor.a *= mix(1.0, ${ghost.toFixed(2)}, cutaway);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.7 + 0.06, cutaway);` : "#include <dithering_fragment>");
  };
  material.customProgramCacheKey = () => `${key}|burn${xray ? "Skin" : ghost ? "Mark" : "Frame"}`;
  return material;
}

/** 겉면 삼각형에서 (x, y) 자리의 아래·위 높이를 잰다 */
function sampler(pieces) {
  const triangles = [];
  for (const { group, center } of pieces) for (const mesh of group.children) {
    const { array } = mesh.geometry.attributes.position;
    for (let i = 0; i + 8 < array.length; i += 9) triangles.push(Array.from({ length: 9 }, (_, k) => array[i + k] + center.getComponent(k % 3)));
  }
  return (x, y) => {
    let low = Infinity, high = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of triangles) {
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const z = u * az + v * bz + (1 - u - v) * cz;
      low = Math.min(low, z); high = Math.max(high, z);
    }
    return high > low + 0.02 ? [low, high] : null;
  };
}

/** 날개 윤곽 안에 갈비대(앞뒤 방향)와 날개보(좌우 방향)를 트러스로 세운다 */
function buildFrame(heightAt, box) {
  const position = [], normal = [];
  const beam = (a, b, wide) => {
    const along = b.clone().sub(a);
    if (along.lengthSq() < 1e-4) return;
    along.normalize();
    const s = V3().crossVectors(along, Math.abs(along.z) < 0.9 ? V3(0, 0, 1) : V3(1, 0, 0)).normalize(), t = V3().crossVectors(s, along);
    const corner = (p, i) => p.clone().addScaledVector(s, (i === 0 || i === 3 ? 1 : -1) * wide).addScaledVector(t, (i < 2 ? 1 : -1) * wide);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, n = [t, s.clone().negate(), t.clone().negate(), s][i];
      for (const p of [corner(a, i), corner(b, i), corner(b, j), corner(a, i), corner(b, j), corner(a, j)]) { position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); }
    }
  };
  const truss = points => {
    let before = null;
    points.forEach(([x, y], i) => {
      const range = heightAt(x, y);
      if (!range) { before = null; return; }
      const inset = Math.min(0.05, (range[1] - range[0]) * 0.2);
      const now = [V3(x, y, range[0] + inset), V3(x, y, range[1] - inset)];
      if (before) {
        beam(before[0], now[0], 0.042);
        beam(before[1], now[1], 0.042);
        beam(before[i % 2], now[1 - i % 2], 0.024);
      }
      if (now[1].z - now[0].z > 0.12) beam(now[0], now[1], 0.024);
      before = now;
    });
  };
  const line = (from, to, step, make) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => make(from + i * step));
  for (let x = box.min.x + 0.7; x < box.max.x - 0.1; x += 0.95) truss(line(box.min.y + 0.1, box.max.y, 0.62, y => [x, y]));
  for (let y = box.min.y + 0.5; y < box.max.y - 4; y += 2.35) truss(line(box.min.x + 0.2, box.max.x, 0.5, x => [x, y]));
  // 앞전 바로 뒤의 앞쪽 날개보: 앞전을 따라 비스듬히 간다
  const edge = x => { for (let y = box.max.y; y > box.min.y; y -= 0.1) if (heightAt(x, y)) return y; return null; };
  truss(line(box.min.x + 0.4, box.max.x - 0.1, 0.4, x => [x, (edge(x) ?? box.min.y) - 0.85]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("burnAt", geometry.attributes.position);
  return { geometry, edge };
}

/**
 * body: 기체를 담은 그룹(원점이 무게중심, +Y 기수, +Z 등쪽). shed: 조각이 떨어진 [시각, 크기] 목록.
 * attitudeAt(t): 그때의 자세, size: 기체 길이(m)
 */
export function buildWingBurn({ body, holder, shed, size, palette, attitudeAt }) {
  const isWing = mesh => /^Double-delta[ _]wing$/.test(mesh.name) || /^Double-delta[ _]wing$/.test(mesh.parent?.name ?? "");
  const wings = [];
  const marks = [];
  body.traverse(node => {
    if (node.isMesh && isWing(node)) wings.push(node);
    if (/port[ _](wing|insignia)|^Wing[ _]identification$/i.test(node.name)) marks.push(node);
  });
  const { pieces } = shatter(body, { weak: /^$/, size, seed: 23, cell: 1.25, accept: isWing });
  for (const wing of wings) wing.visible = false;
  const box = new THREE.Box3();
  for (const { center, radius } of pieces) box.expandByPoint(center.clone().addScalar(radius)).expandByPoint(center.clone().addScalar(-radius));
  const heightAt = sampler(pieces);
  const { geometry, edge } = buildFrame(heightAt, box);
  const front = edge(WOUND_X) ?? box.max.y - 8;
  const [low, high] = heightAt(WOUND_X, front - 0.3) ?? [-0.5, 0];
  const wound = V3(WOUND_X, front - 0.1, (low + high) / 2);
  const uniforms = { burn: { value: 0 }, cutaway: { value: 0 }, wound: { value: wound } };

  const frame = new THREE.Mesh(geometry, burnMaterial(new THREE.MeshStandardMaterial({ color: "#aab2ba", metalness: 0.35, roughness: 0.5 }), uniforms, { melt: 2.7, late: 0.7, xray: false }));
  frame.name = "wing_frame";
  body.add(frame);
  // 뼈대도 기체가 부서질 때 겉면과 함께 뜯긴다
  const bones = shatter(body, { weak: /^$/, size, seed: 31, cell: 3.4, accept: mesh => mesh === frame }).pieces;
  const skins = new Map();
  const stuck = new THREE.Group(), loose = new THREE.Group();
  body.add(stuck);
  holder.add(loose);
  for (const piece of pieces) {
    stuck.add(piece.group);
    for (const mesh of piece.group.children) {
      const { array, count } = mesh.geometry.attributes.position;
      mesh.geometry.setAttribute("burnAt", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => array[i] + piece.center.getComponent(i % 3)), 3));
      if (!skins.has(mesh.material)) skins.set(mesh.material, burnMaterial(mesh.material, uniforms, { melt: 5.4, late: 0.9, xray: true }));
      mesh.material = skins.get(mesh.material);
    }
  }
  // 날개 위의 로고와 이름도 조각내 가장 가까운 겉면 조각에 붙인다: 겉면이 비쳐 보일 때 옅게 남아
  // 날개가 떨어져 나간 것이 아님을 알려 주고, 겉면과 함께 녹고 뜯긴다
  const isMark = mesh => { for (let node = mesh; node && node !== body; node = node.parent) if (marks.includes(node)) return true; return false; };
  const stickers = shatter(body, { weak: /^$/, size, seed: 23, cell: 1.25, accept: isMark }).pieces;
  const inks = new Map();
  for (const { group, center } of stickers) {
    const under = pieces.reduce((best, piece) => (piece.center.distanceToSquared(center) < best.center.distanceToSquared(center) ? piece : best));
    for (const mesh of [...group.children]) {
      const { array, count } = mesh.geometry.attributes.position;
      mesh.geometry.setAttribute("burnAt", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => array[i] + center.getComponent(i % 3)), 3));
      if (!inks.has(mesh.material)) {
        const ink = burnMaterial(mesh.material, uniforms, { melt: 5.4, late: 0.9, xray: false, ghost: 0.9 });
        inks.set(mesh.material, { ink, transparent: ink.transparent, depthWrite: ink.depthWrite });
      }
      mesh.material = inks.get(mesh.material).ink;
      mesh.position.copy(center).sub(under.center);
      mesh.renderOrder = 2; // 비쳐 보이는 겉면 위에 그린다
      under.group.add(mesh);
    }
  }
  for (const mark of marks) mark.visible = false;
  for (const piece of bones) {
    piece.frame = true;
    piece.group.visible = false;
    stuck.add(piece.group);
    for (const mesh of piece.group.children) {
      const { array, count } = mesh.geometry.attributes.position;
      mesh.geometry.setAttribute("burnAt", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => array[i] + piece.center.getComponent(i % 3)), 3));
    }
  }
  // 상처에 가까운 조각부터 목격 시각에 맞춰 떨어진다
  const rnd = randomFrom(77);
  const torn = [...pieces].sort((a, b) => a.center.distanceTo(wound) - b.center.distanceTo(wound));
  shed.filter(([at]) => at < 900).forEach(([at], i) => {
    const piece = torn[i];
    if (!piece) return;
    Object.assign(piece, { at, axis: V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rate: 0.5 + rnd(), spread: V3(1.4 * (rnd() - 0.2), rnd() - 0.4, 0), light: 1.5 + rnd() });
  });
  // 끝까지 붙어 있던 조각: 기체가 부서지기 시작하면 분해 장면(entryScene)이 넘겨받아 움직인다
  const rest = [...torn.filter(piece => piece.at === undefined), ...bones];
  for (const piece of rest) piece.kept = true;
  // 날개 안을 훑는 뜨거운 공기
  const jets = createStreaks(26, palette);
  body.add(jets);
  jets.flow.set(0.5, -0.86, 0.02).normalize();
  const spot = V3(), drift = V3();

  return {
    wound, rest,
    /** 이 장면이 따로 그리는 메시인가(기체를 조각낼 때 뺀다) */
    owns: mesh => { if (mesh === frame) return true; for (let node = mesh; node; node = node.parent) if (node === stuck) return true; return false; },
    /** 가까이 볼 날개의 가운데(기체 좌표) */
    center: V3(-5.4, wound.y - 4.4, wound.z),
    update(t, cutaway, handed = false) {
      const burn = burnFront(t);
      uniforms.burn.value = burn;
      uniforms.cutaway.value = cutaway;
      for (const skin of skins.values()) {
        skin.transparent = cutaway > 0.01;
        skin.depthWrite = cutaway < 0.5;
      }
      for (const { ink, transparent, depthWrite } of inks.values()) {
        ink.transparent = transparent || cutaway > 0.01;
        ink.depthWrite = depthWrite && cutaway < 0.5;
      }
      frame.visible = !handed && (cutaway > 0.01 || burn > 5);
      if (!handed) for (const { group, center } of bones) {
        if (group.parent !== stuck) { stuck.add(group); group.position.copy(center); group.quaternion.identity(); group.scale.setScalar(1); }
        group.visible = false;
      }
      for (const piece of torn) {
        const { group, at, kept } = piece;
        if (kept && handed) continue;
        if (kept || t < at) {
          if (group.parent !== stuck) { stuck.add(group); group.position.copy(piece.center); group.quaternion.identity(); group.scale.setScalar(1); }
          group.visible = true;
          continue;
        }
        const s = t - at;
        group.visible = s < 24;
        if (!group.visible) continue;
        piece.turn ??= attitudeAt(at);
        loose.add(group);
        // 처음에는 날개 위로 들렸다가 뒤로 휩쓸려 간다
        group.position.copy(piece.center).applyQuaternion(piece.turn).add(lag(drift, size, s, piece.light, piece.spread));
        group.position.addScaledVector(spot.set(0, 0, 1).applyQuaternion(piece.turn), 1.6 * smooth(s, 0, 5));
        group.quaternion.setFromAxisAngle(piece.axis, piece.rate * s * Math.min(1, s / 3)).multiply(piece.turn);
      }
      jets.begin();
      const reach = Math.max(0, burn - 1.3);
      if (cutaway > 0.01 && reach > 0) {
        const time = performance.now() / 1000;
        for (let i = 0; i < 24; i++) {
          const side = ((i * 0.618) % 1 - 0.35) * Math.min(3.2, reach * 0.75), deep = ((i * 0.382) % 1) * 0.55 * reach;
          const pulse = 0.7 + 0.3 * Math.sin(time * (6 + i % 5) + i * 1.7);
          spot.copy(wound).add(drift.set(side + deep * 0.35, -0.25 - deep, 0.12 * Math.sin(i * 2.4)));
          jets.put(spot, (0.09 + 0.05 * (i % 3)) * (1 + 0.12 * reach), (0.8 + reach * 0.8) * pulse, 0.62 * pulse * cutaway);
        }
      }
      jets.end();
    },
  };
}
