// 지구가 아닌 천체의 지표는 천구 엔진이 매끈한 구로 그려 지평선이 자로 그은 듯 평평하다.
// 관측 지점 둘레에 무작위 능선(먼 산·중간 언덕·가까운 둔덕) 세 겹을 세워 지평선의 높낮이를 바꾼다.
// 능선은 엔진의 땅 재질(같은 지도·같은 빛)과 땅 원판의 지표 텍스처를 그대로 써서 땅과 같은 색·결로 보인다.
// 지구는 건드리지 않는다.

import { isSuperLowQuality } from "../data/preferences";
import { continuousU, createSurfaceMaterial, seamWidth, soilOf } from "./skyGroundTexture";

/** 엔진이 선(좌표 격자·별자리선·궤도선)을 마지막에 따로 그리는 레이어 */
export const LINE_LAYER = 1;
/** 가림막이 쓰는 고정 깊이(z/w). 엔진 선의 고정 깊이 0.9997보다 앞이어야 한다 */
export const LINE_OCCLUDER_DEPTH = 0.9;

/** 능선을 세우지 않는 관측 천체 */
export const HORIZON_TERRAIN_EXCLUDED = Object.freeze(["earth"]);

export function hasHorizonTerrain(body) {
  const id = String(body ?? "").toLowerCase();
  return Boolean(id) && !HORIZON_TERRAIN_EXCLUDED.includes(id);
}

// 천체별 기복의 세기(1이 보통): 달·명왕성은 산이 많고, 타이탄은 모래 언덕 평원, 작은 위성은 울퉁불퉁하다
const RELIEF = { moon: 1.25, mercury: 1.1, mars: 1, venus: 0.8, titan: 0.5, pluto: 1.2, charon: 1, phobos: 1.5, deimos: 1.3,
  mimas: 1.4, enceladus: 0.9, tethys: 1.1, dione: 1, rhea: 1.1, iapetus: 1.3, miranda: 1.5, io: 0.9, europa: 0.5 };
export function horizonRelief(body) {
  return RELIEF[String(body ?? "").toLowerCase()] ?? 1;
}

/**
 * 능선 세 겹. distance는 눈높이 2 m에서 본 기하학적 지평선 거리의 배수(작은 천체는 지평선이 가깝다),
 * angle은 능선이 지평선 위로 솟아 보이는 각(도)의 평균과 흔들림 폭.
 */
export const HORIZON_LAYERS = Object.freeze([
  Object.freeze({ distance: 4.5, base: 1.8, swing: 2.4, harmonics: 18 }), // 먼 산줄기
  Object.freeze({ distance: 2.2, base: 0.8, swing: 1.2, harmonics: 28 }), // 중간 언덕
  Object.freeze({ distance: 1.25, base: 0.25, swing: 0.5, harmonics: 40 }), // 가까운 둔덕
]);
/** 능선 한 바퀴의 방위 칸 수 */
export const HORIZON_SEGMENTS = 360;
const EYE_HEIGHT_M = 2;

function seeded(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  let state = hash >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * 관측 지점 둘레 능선의 모양. 방위(북 0°, 동 90°)마다 능선 꼭대기가 지평선 위로 솟는 각(도)과 거리(m).
 * 같은 천체·같은 장소면 늘 같은 능선이다. 무작위 위상의 사인파를 겹쳐 한 바퀴가 이음매 없이 이어진다.
 *
 * @param {string} body
 * @param {number} latitude
 * @param {number} longitude
 * @param {number} radius 천체 반지름(m)
 * @returns {{distance: number, angles: Float32Array}[]}
 */
export function horizonProfile(body, latitude, longitude, radius) {
  const random = seeded(`${String(body).toLowerCase()}|${latitude.toFixed(2)}|${longitude.toFixed(2)}`);
  const relief = horizonRelief(body);
  const horizonDistance = Math.sqrt(2 * radius * EYE_HEIGHT_M);
  return HORIZON_LAYERS.map((layer) => {
    const distance = Math.min(9000, Math.max(120, layer.distance * horizonDistance));
    const waves = Array.from({ length: layer.harmonics }, (_, i) => {
      const k = i + 1;
      return { k, phase: random() * Math.PI * 2, amplitude: (0.4 + random() * 0.6) / k ** 1.15 };
    });
    const norm = waves.reduce((sum, wave) => sum + wave.amplitude, 0) * 0.55;
    const angles = new Float32Array(HORIZON_SEGMENTS);
    for (let i = 0; i < HORIZON_SEGMENTS; i++) {
      const azimuth = (i / HORIZON_SEGMENTS) * Math.PI * 2;
      let sum = 0;
      for (const wave of waves) sum += wave.amplitude * Math.sin(wave.k * azimuth + wave.phase);
      // 봉우리는 뾰족하고 골짜기는 넓게: 위쪽만 키운다
      const shape = sum / norm;
      const lifted = shape > 0 ? shape * (1 + 0.6 * shape) : shape * 0.6;
      angles[i] = Math.max(0.02, (layer.base + layer.swing * lifted) * relief);
    }
    return { distance, angles };
  });
}

/**
 * 방위마다 지표 눈높이에서 가장 높이 솟아 보이는 능선(실루엣)의 각(도), 거리(m), 땅에서 솟은 높이(m). 대기 막이 쓴다.
 *
 * @param {{distance: number, angles: Float32Array}[]} profile
 * @param {number} radius 천체 반지름(m)
 */
export function horizonSilhouette(profile, radius) {
  const angles = new Float32Array(HORIZON_SEGMENTS);
  const distances = new Float32Array(HORIZON_SEGMENTS);
  const heights = new Float32Array(HORIZON_SEGMENTS);
  for (let i = 0; i < HORIZON_SEGMENTS; i++) {
    for (const layer of profile) {
      if (layer.angles[i] >= angles[i]) {
        angles[i] = layer.angles[i];
        distances[i] = layer.distance;
        heights[i] = Math.max(0, ridgeHeight(layer.distance, layer.angles[i], radius));
      }
    }
  }
  return { angles, distances, heights };
}

/** 지평선 거리 d에서 각 a(도)로 솟아 보이려면 땅에서 몇 m 높아야 하나(구의 휨 포함) */
export function ridgeHeight(distance, angle, radius) {
  return distance * Math.tan((angle * Math.PI) / 180) + (distance * distance) / (2 * radius) - EYE_HEIGHT_M;
}

/**
 * 천구 엔진 장면에 세우는 능선.
 *
 * @param {object} three 엔진의 three 모듈
 */
export function createHorizonTerrain(three) {
  let mesh = null;
  let key = "";
  let silhouette = null;

  function dispose() {
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.userData.lineOccluder?.material.dispose();
    mesh = null;
    silhouette = null;
    key = "";
  }

  function surfaceOf(observer) {
    let surface = null;
    observer.traverse?.((child) => {
      if (!surface && child.isMesh && child.name === "planet surface") surface = child;
    });
    return surface;
  }

  function build(observer, surface, body, latitude, longitude, detail) {
    const radius = observer.props.radius.scalar;
    const profile = horizonProfile(body, latitude, longitude, radius);
    const d = Math.PI / 180, p = latitude * d, l = longitude * d;
    // 천체 고정 좌표(atlasSurfacePosition과 같음): y = 극, x = cos l, z = −sin l
    const up = new three.Vector3(Math.cos(p) * Math.cos(l), Math.sin(p), -Math.cos(p) * Math.sin(l));
    const site = up.clone().multiplyScalar(radius);
    const east = new three.Vector3(-Math.sin(l), 0, -Math.cos(l));
    const north = new three.Vector3(-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l));
    const positions = [];
    const uvs = [];
    const planes = [];
    const indices = [];
    let referenceU = null;
    const point = new three.Vector3();
    const direction = new three.Vector3();
    const local = new three.Vector3();
    const sphere = surface.geometry.parameters ?? {};
    const phiStart = sphere.phiStart ?? 0, phiLength = sphere.phiLength ?? Math.PI * 2;
    const thetaStart = sphere.thetaStart ?? 0, thetaLength = sphere.thetaLength ?? Math.PI;
    // 땅 지도에서 그 자리의 색을 읽도록 엔진 구(SphereGeometry)의 uv를 거꾸로 구한다
    const uvOf = (vertex) => {
      local.copy(vertex);
      observer.localToWorld(local);
      surface.worldToLocal(local);
      const r = local.length();
      const phi = Math.atan2(local.z, -local.x);
      const theta = Math.acos(Math.max(-1, Math.min(1, local.y / r)));
      const u = ((((phi - phiStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / phiLength;
      referenceU ??= u;
      return [continuousU(u, referenceU), 1 - (theta - thetaStart) / thetaLength];
    };
    // 한 능선 = 앞 비탈(밑단 → 꼭대기) + 뒤 비탈(꼭대기 → 뒤 밑단). 방위 한 칸마다 정점 세 줄.
    const pushVertex = (azimuth, distance, height) => {
      direction.copy(north).multiplyScalar(Math.cos(azimuth)).addScaledVector(east, Math.sin(azimuth));
      // 땅 위 거리 distance만큼 간 자리(구 위)에서 height만큼 솟은 점
      const angle = distance / radius;
      point.copy(up).multiplyScalar(Math.cos(angle)).addScaledVector(direction, Math.sin(angle)).normalize()
        .multiplyScalar(radius + height);
      // 정점은 관측 지점 기준(작은 값)으로 둔다: 천체 중심 기준(수천 km)이면 GPU float32 반올림(약 0.1 m)이
      // 시점을 돌릴 때마다 달라져, 눈높이 2 m에서 가까운 땅이 화면에서 들썩인다(드래그 글리치)
      positions.push(point.x - site.x, point.y - site.y, point.z - site.z);
      const uv = uvOf(point);
      uvs.push(uv[0], uv[1]);
      // 지표 텍스처 좌표(관측 지점 기준 동·북 m): 땅 원판과 같은 결이 능선까지 이어진다
      planes.push(Math.sin(azimuth) * distance, Math.cos(azimuth) * distance);
    };
    // 엔진의 땅 구는 평평한 삼각형 조각이라 조각 가운데가 참 구면보다 낮다(화성 512×256 조각이면 약 64 m).
    // 능선 밑단을 그보다 깊이 묻어야 능선과 땅 사이에 틈이 생기지 않는다.
    const sag = radius * (1 - Math.cos(Math.PI / Math.min(sphere.widthSegments ?? 512, (sphere.heightSegments ?? 256) * 2)));
    const buried = -(sag * 1.5 + 10);
    // 초저사양에서는 지평선 능선 방위각 샘플을 2칸씩 건너뛰어(step 2) 정점과 삼각형을 절반으로 줄인다.
    const step = isSuperLowQuality() ? 2 : 1;
    const segs = HORIZON_SEGMENTS / step;
    let base = 0;
    for (const layer of profile) {
      const rows = 3;
      for (let i = 0; i <= segs; i++) {
        const index = (i * step) % HORIZON_SEGMENTS;
        const azimuth = (index / HORIZON_SEGMENTS) * Math.PI * 2;
        const crest = Math.max(0, ridgeHeight(layer.distance, layer.angles[index], radius));
        // 밑단은 땅 조각 아래로 묻는다
        pushVertex(azimuth, layer.distance * 0.6, buried);
        pushVertex(azimuth, layer.distance, crest);
        pushVertex(azimuth, layer.distance * 1.35, buried);
      }
      for (let i = 0; i < segs; i++) {
        const a = base + i * rows, b = a + rows;
        // 관측자 쪽에서 앞면(반시계)이 보이게 감는다. 뒤집히면 법선이 반대로 서 능선이 검게 보인다
        for (let r = 0; r < rows - 1; r++) indices.push(a + r, b + r, a + r + 1, b + r, b + r + 1, a + r + 1);
      }
      base += (segs + 1) * rows;
    }
    const geometry = new three.BufferGeometry();
    geometry.setAttribute("position", new three.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new three.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("groundPlane", new three.Float32BufferAttribute(planes, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // 비탈의 음영은 반만 살리고 나머지는 땅(구)의 법선을 따라, 능선이 땅과 같은 밝기로 이어지게 한다
    const normals = geometry.attributes.normal;
    for (let i = 0; i < normals.count; i++) {
      local.fromBufferAttribute(geometry.attributes.position, i).add(site).normalize();
      point.fromBufferAttribute(normals, i).add(local).normalize();
      normals.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeBoundingSphere();
    // 땅과 같은 지도·같은 빛·같은 지표 텍스처를 쓴다(엔진 셰이더 고침도 함께)
    const material = createSurfaceMaterial(three, surface.material, { detail, site, name: "atlas-horizon-terrain", seam: seamWidth(radius, latitude), soil: soilOf(body) });
    // 앞면만 그린다. 양면이면 꼭대기 근처에서 뒤 비탈(뒤집힌 법선)이 앞 비탈과 깊이를 다투며 군데군데 비쳐,
    // 뒤집힌 법선이 지평선 아래 해를 받아 밤에도 능선 위에 별빛 같은 점이 줄지어 보였다
    material.side = three.FrontSide;
    mesh = new three.Mesh(geometry, material);
    mesh.name = "atlas-horizon-terrain";
    // 땅 원판(skyGroundTexture, 땅 구 + 1) 뒤에 그려 원판의 깊이로 앞부분이 가려지게 한다
    mesh.renderOrder = surface.renderOrder + 2;
    mesh.frustumCulled = false;
    mesh.position.copy(site);
    // 엔진은 좌표 격자·별자리선·궤도선(레이어 1)을 다 그린 화면 위에 마지막으로 따로 그린다. 그 선들은 수학적 지평선 아래만
    // 스스로 숨기므로, 그보다 솟은 능선 위로 선이 비쳤다. 같은 모양의 깊이 전용 가림막을 그 패스에 넣어 능선 뒤로 숨긴다.
    // 격자는 실제 거리가 아니라 고정 깊이(z/w = 0.9997)에 그려지고, 수 km 떨어진 능선의 실제 깊이(약 0.9999)는 그보다 뒤라
    // 가림막도 고정 깊이(LINE_OCCLUDER_DEPTH)로 쓴다.
    const occluder = new three.Mesh(geometry, new three.ShaderMaterial({
      colorWrite: false,
      side: three.FrontSide,
      vertexShader: `void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w * ${LINE_OCCLUDER_DEPTH.toFixed(2)};
}`,
      fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    }));
    occluder.name = "atlas-horizon-terrain-line-occluder";
    occluder.layers.set(LINE_LAYER);
    occluder.renderOrder = -1000;
    occluder.frustumCulled = false;
    mesh.add(occluder);
    mesh.userData.lineOccluder = occluder;
    observer.add(mesh);
    silhouette = horizonSilhouette(profile, radius);
  }

  return {
    /**
     * @param {{camera: object, observer: object|null, body: string, latitude: number, longitude: number,
     *   active: boolean, detail: object|null}} options detail = 땅 원판과 같은 지표 텍스처
     */
    update({ camera, observer, body, latitude, longitude, active, detail = null }) {
      const on = Boolean(active && hasHorizonTerrain(body) && observer && camera.platform?.parent === observer
        && observer.props?.radius?.scalar > 0 && Number.isFinite(latitude) && Number.isFinite(longitude));
      const surface = on ? surfaceOf(observer) : null;
      if (!on || !surface?.material || !detail) {
        if (mesh) mesh.visible = false;
        return;
      }
      const next = `${body}|${latitude}|${longitude}|${surface.material.uuid}|${surface.material.map?.uuid}|${detail.uuid}`;
      if (next !== key) {
        dispose();
        key = next;
        build(observer, surface, body, latitude, longitude, { value: detail });
      }
      mesh.visible = true;
    },
    /** 지금 세운 능선의 실루엣(없으면 null) */
    silhouette() {
      return mesh?.visible ? silhouette : null;
    },
    dispose,
  };
}
