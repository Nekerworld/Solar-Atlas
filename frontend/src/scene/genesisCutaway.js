import * as THREE from "three";
import { NOISE_GLSL } from "./genesisEffects";
import { ELEMENTS } from "../utils/stellarInterior";

// 별 내부 단면: 1/8(x>0, y>0, z>0 팔분공간)을 잘라내고, 세 절단면에 층 구조를 그린다.
// 바깥 표면은 별 셰이더에 같은 절단 평면을 걸어 자르고, 절단면(1/4 원판 3장)이 속을 막는다.

export const CUT_PLANES = [
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),
  new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), 0),
];
const MAX_LAYERS = 8;
const KIND = { inert: 0, burn: 1, conv: 2, rad: 3, degenerate: 4, atmosphere: 5 };

const faceVertex = `
  varying vec2 vFace;
  varying vec3 vWorld;
  void main() {
    vFace = position.xy;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const faceFragment = `
  uniform float radii[${MAX_LAYERS}];
  uniform vec3 colors[${MAX_LAYERS}];
  uniform float kinds[${MAX_LAYERS}];
  uniform float convective[${MAX_LAYERS}];
  uniform float count;
  uniform float time;
  uniform float flash;
  uniform float scale;
  varying vec2 vFace;
  varying vec3 vWorld;
  ${NOISE_GLSL}
  void main() {
    float r = length(vFace);
    float rin = 0.0;
    float rout = 1.0;
    vec3 color = vec3(0.5);
    float kind = 0.0;
    float conv = 0.0;
    for (int i = 0; i < ${MAX_LAYERS}; i++) {
      if (float(i) >= count) break;
      if (r <= radii[i]) { rout = radii[i]; color = colors[i]; kind = kinds[i]; conv = convective[i]; break; }
      rin = radii[i];
    }
    vec3 p = vWorld / scale;
    vec3 col = color;
    // 대류·복사층: 성분색 대신 온도색(바깥 검붉음 → 중심 주황). 성분은 살짝만 비친다.
    if (kind < 3.5 && !(kind > 0.5 && kind < 1.5)) {
      vec3 hot = mix(vec3(0.42, 0.09, 0.05), vec3(1.0, 0.58, 0.2), pow(1.0 - r, 0.75));
      col = mix(hot, color, 0.14);
    }
    if (kind > 1.5 && kind < 2.5 || conv > 0.5) {
      // 대류: 끓어오르는 세포
      float n = snoise(vec3(p * 7.0 + vec3(0.0, 0.0, time * 0.12)));
      float ridge = 1.0 - abs(n);
      col *= 0.62 + 0.5 * ridge * ridge;
    }
    if (kind > 2.5 && kind < 3.5) {
      // 복사: 가는 동심 물결(빛이 천천히 새어 나감)
      float w = sin(r * 140.0 - time * 1.2) * 0.5 + 0.5;
      col *= 0.8 + 0.12 * w + 0.08 * snoise(p * 18.0);
    }
    if (kind > 3.5 && kind < 4.5) {
      // 축퇴: 빽빽한 격자 점
      vec2 g = fract(vFace * 46.0) - 0.5;
      float dotv = smoothstep(0.28, 0.12, length(g));
      col *= 0.55 + 0.55 * dotv;
    }
    if (kind < 0.5) col *= 0.72 + 0.08 * snoise(p * 10.0);
    if (kind > 4.5) col *= 0.55;
    if (kind > 0.5 && kind < 1.5) {
      // 핵융합: 하얗게 달아오르고 일렁인다
      float f = 0.85 + 0.15 * sin(time * 3.0 + r * 40.0) + 0.1 * snoise(p * 9.0 + vec3(time * 0.3));
      col = mix(col, vec3(1.0, 0.86, 0.6), 0.55) * (1.15 + flash * 1.5) * f;
    }
    // 중심일수록 뜨겁다
    col *= 0.85 + 0.45 * (1.0 - r);
    // 층 경계선
    float edge = min(r - rin, rout - r);
    col *= 0.5 + 0.5 * smoothstep(0.0, 0.007, edge);
    if (r > 0.998) col *= 0.4;
    gl_FragColor = vec4(col, 1.0);
  }`;

function quarterDisc() {
  return new THREE.CircleGeometry(1, 96, 0, Math.PI / 2);
}

export function createCutaway() {
  const group = new THREE.Group();
  const uniforms = {
    radii: { value: new Array(MAX_LAYERS).fill(1) },
    colors: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Color()) },
    kinds: { value: new Array(MAX_LAYERS).fill(0) },
    convective: { value: new Array(MAX_LAYERS).fill(0) },
    count: { value: 1 }, time: { value: 0 }, flash: { value: 0 }, scale: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: faceVertex, fragmentShader: faceFragment, side: THREE.DoubleSide });
  const geometry = quarterDisc();
  // 세 절단면: z=0(xy 1/4), x=0(yz), y=0(xz)
  const faces = [new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material)];
  faces[1].rotation.y = -Math.PI / 2;
  faces[2].rotation.x = Math.PI / 2;
  group.add(...faces);

  // 힘의 균형 화살표(y=0 면 위): 중력(안쪽, 파랑)과 압력(바깥, 주황)
  const arrows = new THREE.Group();
  const gravity = [];
  const pressure = [];
  for (const deg of [22, 45, 68]) {
    const dir = new THREE.Vector3(Math.cos(deg * Math.PI / 180), 0, Math.sin(deg * Math.PI / 180));
    const g = new THREE.ArrowHelper(dir.clone().negate(), new THREE.Vector3(), 0.3, 0x8fd2ff, 0.08, 0.06);
    const p = new THREE.ArrowHelper(dir.clone(), new THREE.Vector3(), 0.3, 0xfff4c8, 0.08, 0.06);
    // 뜨거운 단면 위에서도 묻히지 않게 항상 위에 그린다
    for (const a of [g, p]) a.traverse(o => { if (o.material) { o.material.depthTest = false; o.renderOrder = 10; } });
    g.userData.dir = dir; p.userData.dir = dir;
    gravity.push(g); pressure.push(p);
    arrows.add(g, p);
  }
  group.add(arrows);

  // 에너지 흐름: 복사층의 광자 무작위 행보(선)와 대류층의 오르내리는 덩어리(점) — z=0 면 위
  const walkMax = 900;
  const walkGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(walkMax * 3), 3));
  const walk = new THREE.Line(walkGeometry, new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, depthTest: false }));
  walk.renderOrder = 5;
  const photon = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
  photon.renderOrder = 6;
  const blobCount = 6;
  const blobGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(blobCount * 3), 3));
  const blobs = new THREE.Points(blobGeometry, new THREE.PointsMaterial({ color: 0xffd08a, size: 7, sizeAttenuation: false, transparent: true, depthTest: false }));
  blobs.renderOrder = 5;
  group.add(walk, photon, blobs);

  let signature = "";
  let walkPoints = 0;
  let zones = { radIn: 0, radOut: 0, convIn: 1, convOut: 1, hasRad: false, hasConv: false };
  const labelAnchors = [];

  function rebuild(interior) {
    const layers = interior.layers;
    uniforms.count.value = Math.min(MAX_LAYERS, layers.length);
    layers.slice(0, MAX_LAYERS).forEach((l, i) => {
      uniforms.radii.value[i] = l.r;
      uniforms.colors.value[i].set(ELEMENTS[l.el]?.color ?? "#888888");
      uniforms.kinds.value[i] = KIND[l.kind] ?? 0;
      uniforms.convective.value[i] = l.convective ? 1 : 0;
    });
    // 이름표 기준점: x=0 면의 45° 방향, 층 가운데 반경
    labelAnchors.length = 0;
    let prev = 0;
    for (const l of layers) {
      const mid = (prev + l.r) / 2;
      labelAnchors.push({ id: l.id, local: new THREE.Vector3(0, mid * Math.SQRT1_2, mid * Math.SQRT1_2) });
      prev = l.r;
    }
    // 에너지 구역: 바깥쪽 대류층과 그 안쪽 복사층
    const fusing = interior.reactions.length > 0;
    const conv = [...layers].reverse().find(l => l.kind === "conv");
    const rad = layers.filter(l => l.kind === "rad");
    const burnOuter = Math.max(0.08, ...layers.filter(l => l.kind === "burn").map(l => l.r));
    zones = {
      hasConv: !!conv && fusing,
      convIn: conv ? (layers[layers.indexOf(conv) - 1]?.r ?? 0) : 1,
      convOut: conv ? conv.r : 1,
      hasRad: rad.length > 0 && fusing,
      radIn: burnOuter,
      radOut: rad.length ? Math.max(...rad.map(l => l.r)) : burnOuter,
    };
    if (conv && zones.convIn < 0.05) zones.convIn = burnOuter; // 완전 대류 별: 중심 근처부터
    // 광자 행보: 바깥으로 약간 치우친 무작위 걸음
    let seed = 91;
    const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    const pos = walkGeometry.attributes.position.array;
    walkPoints = 0;
    if (zones.hasRad && zones.radOut > zones.radIn + 0.02) {
      let a = Math.PI / 4;
      let r = zones.radIn;
      const span = zones.radOut - zones.radIn;
      while (walkPoints < walkMax && r < zones.radOut) {
        pos[walkPoints * 3] = Math.cos(a) * r;
        pos[walkPoints * 3 + 1] = Math.sin(a) * r;
        pos[walkPoints * 3 + 2] = 0.002;
        walkPoints++;
        const step = span * 0.035;
        const ang = rnd() * Math.PI * 2;
        const dr = Math.cos(ang) * step + span * 0.0016;
        r = Math.max(zones.radIn, r + dr);
        a = THREE.MathUtils.clamp(a + Math.sin(ang) * step / Math.max(r, 0.05), 0.12, Math.PI / 2 - 0.12);
      }
    }
    walkGeometry.attributes.position.needsUpdate = true;
  }

  return {
    group,
    material,
    labelAnchors,
    zones: () => zones,
    update(interior, radius, time, { energy = true, showForces = true } = {}) {
      const sig = interior.layers.map(l => `${l.id}:${l.r.toFixed(3)}:${l.el}:${l.kind}`).join("|") + interior.reactions.join(",");
      if (sig !== signature) { signature = sig; rebuild(interior); }
      group.scale.setScalar(radius);
      uniforms.time.value = time;
      uniforms.scale.value = radius;
      uniforms.flash.value = interior.layers.some(l => l.flash) ? 0.5 + 0.5 * Math.sin(time * 14) : 0;

      const weak = interior.support === "none";
      arrows.visible = showForces;
      gravity.forEach((g, i) => {
        g.position.copy(g.userData.dir).multiplyScalar(0.96).setY(0.004);
        g.setLength(0.34, 0.07, 0.05);
        pressure[i].position.copy(pressure[i].userData.dir).multiplyScalar(0.28).setY(0.004);
        pressure[i].setLength(weak ? 0.08 : 0.34, 0.07, 0.05);
      });

      // 광자: 경로를 따라 천천히 그려지고(8초 주기) 끝에 밝은 점
      walk.visible = false; // 광자 행보는 그리지 않는다(무엇인지 알아보기 어려워 뺐다)
      photon.visible = walk.visible;
      if (walk.visible) {
        const shown = Math.max(2, Math.floor(((time % 9) / 8) * walkPoints));
        walkGeometry.setDrawRange(0, Math.min(walkPoints, shown));
        const k = Math.min(walkPoints, shown) - 1;
        const pos = walkGeometry.attributes.position.array;
        photon.position.set(pos[k * 3], pos[k * 3 + 1], 0.004);
        photon.scale.setScalar(0.012);
      }
      // 대류 덩어리: 대류층 안에서 원을 그리며 오르내린다
      blobs.visible = false;
      if (blobs.visible) {
        const p = blobGeometry.attributes.position.array;
        const mid = (zones.convIn + zones.convOut) / 2;
        const amp = Math.max(0.01, (zones.convOut - zones.convIn) * 0.38);
        for (let i = 0; i < blobCount; i++) {
          const base = 0.18 + (i / (blobCount - 1)) * (Math.PI / 2 - 0.36);
          const ph = time * 0.7 + i * 1.7 * (i % 2 ? 1 : -1);
          const rr = mid + Math.sin(ph) * amp;
          const aa = base + Math.cos(ph) * amp * 0.6 / Math.max(mid, 0.1);
          p[i * 3] = Math.cos(aa) * rr; p[i * 3 + 1] = Math.sin(aa) * rr; p[i * 3 + 2] = 0.003;
        }
        blobGeometry.attributes.position.needsUpdate = true;
      }
    },
    // 이름표 화면 좌표(픽셀)
    project(camera, width, height) {
      const v = new THREE.Vector3();
      return labelAnchors.map(a => {
        v.copy(a.local).applyMatrix4(group.matrixWorld).project(camera);
        return { id: a.id, x: (v.x + 1) / 2 * width, y: (1 - v.y) / 2 * height, behind: v.z > 1 };
      });
    },
    dispose() {
      material.dispose(); geometry.dispose(); walkGeometry.dispose(); walk.material.dispose();
      photon.geometry.dispose(); photon.material.dispose(); blobGeometry.dispose(); blobs.material.dispose();
      arrows.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    },
  };
}
