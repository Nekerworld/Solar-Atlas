import {
  AmbientLight, DirectionalLight, EquirectangularReflectionMapping, Euler, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhongMaterial, Quaternion, SphereGeometry, Texture, Vector3, sRGBEncoding,
} from "three";
import { bodyLabelDescription, DEFAULT_CATEGORY_VISIBILITY, isBodyVisible, VISIBILITY_PRESETS } from "../../data/bodyCatalog";
import { realSolarSystemData } from "../../data/astronomicalBodyData";
import { openOrbitPoint, orbitPoint, solveEccentricAnomaly } from "../orbitalMotion";
import { createDeepSpace } from "./deepSpace";
import { fillTexture } from "../textureBitmaps";
import { isSuperLowQuality, textureMaxWidth } from "../../data/preferences";
import { attachBodyModel, bodyTexture, clearOdysseyBodyCache, createTexturedRing } from "./bodyAppearance";
import { createTerrain, hasSolidSurface } from "./terrainTile";
import { createAirportModel, runwayAlignment, runwaySpawn } from "./airportModel";
import { earthRunway, runwayGround } from "../../data/odysseyAirports";
import { applyPlanetaryRingShadow, createPlanetaryRings, updatePlanetaryRings } from "../planetaryRings";

export const LEO_ALTITUDE_KM = 400;
const METRES_PER_KM = 1000;
const UP = new Vector3(0, 1, 0);
const MOON_LABEL_RANGE_KM = 1000000;
const ASTEROID_LABEL_RANGE_KM = 5000000;
const KIND_LABELS = { star: "항성", planet: "행성", dwarf: "왜행성", asteroid: "소행성", comet: "혜성", artifact: "인공물" };
// 유니버스의 태양계 트리에서 점으로 다룰 수 있는 천체. 영역(소행성대·오르트 구름 등)은 제외한다.
const NATURAL_BODIES = new Set(["star", "planet", "moon", "dwarf", "asteroid", "comet", "artifact"]);
// 태양계 밖 천체(deepSpace.js)는 추후 확장 범위라 지금은 끈다. true로 바꾸면 유니버스의 항성·성운 등이 들어온다.
const INCLUDE_DEEP_SPACE = false;
const NO_DEEP_SPACE = {
  entries: [], update() {}, updateLabels() {}, targetAtReticle: () => null, targetById: () => null, catalog: () => [], dispose() {},
};
// 대기: 꼭대기 높이(km), 척도 높이(km), 기준면 밀도(kg/m³). 가스 행성은 1기압면(반경)이 "대기 표면"이다.
// sky: 대기 안에서 낮 하늘 색
const ATMOSPHERES = {
  Earth: { top: 120, scale: 8.5, density: 1.225, sky: 0x6aa6e8 },
  Venus: { top: 250, scale: 15.9, density: 65, sky: 0xe3c286 },
  Mars: { top: 125, scale: 11.1, density: 0.02, sky: 0xc99a72 },
  Titan: { top: 600, scale: 40, density: 5.4, sky: 0xc4964c },
  Jupiter: { top: 330, scale: 27, density: 0.16, sky: 0xc8a878 },
  Saturn: { top: 700, scale: 59.5, density: 0.19, sky: 0xd8c08c },
  Uranus: { top: 330, scale: 27.7, density: 0.42, sky: 0x8fd3dc },
  Neptune: { top: 240, scale: 19.7, density: 0.45, sky: 0x5a7fe0 },
};
// 중력장 안의 최고 속도: v(h) = max(100 km/h, h / tau). 중력장 끝에서 표면까지 30초가 걸리도록 tau를 정한다.
export const WELL_MIN_SPEED = 100 / 3.6;
const WELL_DESCENT_SECONDS = 30;
function wellTau(depthMetres) {
  // tau·(ln(H / (vmin·tau)) + 1) = 30 을 이분법으로 푼다
  let low = 1e-3, high = WELL_DESCENT_SECONDS;
  for (let i = 0; i < 60; i++) {
    const tau = (low + high) / 2;
    const time = depthMetres <= WELL_MIN_SPEED * tau ? depthMetres / WELL_MIN_SPEED : tau * (Math.log(depthMetres / (WELL_MIN_SPEED * tau)) + 1);
    if (time > WELL_DESCENT_SECONDS) high = tau;
    else low = tau;
  }
  return (low + high) / 2;
}

const earthData = realSolarSystemData.satellites.find(({ name }) => name === "Earth");
export const EARTH_RADIUS_KM = earthData.radius;

// 유니버스 태양계의 첫 화면(기본 표시 프리셋 + 기본 분류 표시)에 나오는 천체만 오디세이에 둔다
const defaultPreset = VISIBILITY_PRESETS.find(({ id }) => id === "default");
const inDefaultView = (body) => body.name === "Sun" || (defaultPreset.includes(body) && isBodyVisible(body, DEFAULT_CATEGORY_VISIBILITY));

function catalogPositions() {
  const result = [];
  function visit(body, parentPosition, index, parent = null) {
    const orbit = body.orbit;
    const phase = orbit.initialMeanAnomaly ?? (index + 1) * 2.3999632297;
    const position = new Vector3();
    if (body.markerPosition) position.fromArray(body.markerPosition);
    else if (orbit.pathType === "flyby" || orbit.pathType === "escape") {
      openOrbitPoint(orbit, orbit.initialProgress ?? 0.5, position);
    } else if (orbit.keplerian) {
      orbitPoint(orbit, solveEccentricAnomaly(phase, orbit.eccentricity), position);
    } else position.set(orbit.radius * Math.cos(phase), 0, -orbit.radius * Math.sin(phase));
    position.add(parentPosition);
    if (NATURAL_BODIES.has(body.category) && inDefaultView(body)) result.push({ body, position, parent, parentPosition: parentPosition.clone(), phase });
    body.satellites.forEach((satellite, index) => visit(satellite, position, index, body));
  }
  visit(realSolarSystemData, new Vector3(), 0);
  return result;
}

// 지구 구름 껍질: 반지름 1(부모 메시가 천체 반지름으로 키운다) 바깥 약 12km. 구름 지도의 밝기를 불투명도로 쓴다.
function createCloudShell() {
  const material = new MeshPhongMaterial({
    color: 0xffffff, alphaMap: bodyTexture("/assets/4k_earth_clouds.jpg"), transparent: true, depthWrite: false, shininess: 0, opacity: 0,
  });
  // 초저사양에서는 궤도 구름 껍질의 분할 수도 절반(48×24)으로 낮춰 정점 부하를 줄인다.
  const shell = new Mesh(new SphereGeometry(1.0019, isSuperLowQuality() ? 48 : 96, isSuperLowQuality() ? 24 : 48), material);
  shell.name = "Earth orbital clouds";
  shell.renderOrder = 1;
  shell.visible = false;
  return shell;
}

export function createFlightSpace(scene, labelHost) {
  const catalog = catalogPositions();
  const earth = catalog.find(({ body }) => body.name === "Earth").position;
  const sun = catalog.find(({ body }) => body.isLight).position;
  const sunward = sun.clone().sub(earth).normalize();
  // In the launch frame, +Y is radially outward at the sunlit starting position.
  const launchFrame = new Quaternion().setFromUnitVectors(sunward, UP);
  // 겉보기 크기에 따라 바꾸는 구 LOD: 멀리서는 가볍게, 가까이서는 윤곽이 매끈하게 (초저사양은 폴리곤·VRAM 절감)
  const lods = isSuperLowQuality()
    ? [
        { geometry: new SphereGeometry(1, 24, 14), minAngle: 0 },
        { geometry: new SphereGeometry(1, 48, 32), minAngle: 0.01 },
        { geometry: new SphereGeometry(1, 64, 48), minAngle: 0.08 },
      ]
    : [
        { geometry: new SphereGeometry(1, 32, 16), minAngle: 0 },
        { geometry: new SphereGeometry(1, 96, 64), minAngle: 0.01 },
        { geometry: new SphereGeometry(1, 256, 160), minAngle: 0.08 },
      ];
  const textures = [];
  const cameraOffset = new Vector3();
  const moonOffset = new Vector3();
  const screenPoint = new Vector3();
  const toward = new Vector3();
  const lastLabelOffset = new Vector3(Infinity, Infinity, Infinity);
  const lastLabelAttitude = new Quaternion();
  let labelWidth = 0;
  let labelHeight = 0;
  let lastAngularRadius = -1;
  let disposed = false;

  function loadTexture(path, apply, background = false) {
    if (!path) return;
    const texture = new Texture();
    fillTexture(texture, path, (loaded) => {
      if (!disposed) apply(loaded);
    }, background ? (isSuperLowQuality() ? 1024 : 4096) : Math.min(4096, textureMaxWidth()));
    texture.encoding = sRGBEncoding;
    if (background) texture.mapping = EquirectangularReflectionMapping;
    textures.push(texture);
  }

  const bodies = catalog.map(({ body, position, parent, parentPosition, phase }) => {
    const material = body.isLight
      ? new MeshBasicMaterial({ color: body.color, fog: false })
      : new MeshPhongMaterial({ color: body.color, shininess: 4 });
    const mesh = new Mesh(lods[0].geometry, material);
    mesh.name = body.name;
    mesh.scale.setScalar(body.radius);
    // 자전축 기울기까지 적용한 기준 자세. 매 프레임 자전 각을 더한다.
    const base = launchFrame.clone().multiply(new Quaternion().setFromEuler(new Euler(0, 0, body.axialTilt)));
    mesh.quaternion.copy(base);
    scene.add(mesh);
    // 포보스·데이모스처럼 구형이 아닌 천체는 가까워질 때 실제 모형을 지연 로드한다
    const ensureModel = () => {
      if (!body.modelSrc || material.userData.modelRequested) return;
      material.userData.modelRequested = true;
      attachBodyModel(mesh, body, () => disposed);
    };
    // 고리: 유니버스와 같은 고리 단면. 실제 크기 배치(모프 0)를 쓰고, 자전하지 않는 적도면(또는 관측된 극 방향)에 둔다.
    const rings = createPlanetaryRings(body.name);
    // 토성 고리(텍스처 고리)는 별도 메시
    const ring = createTexturedRing(body);
    if (ring) {
      ring.scale.setScalar(body.radius);
      ring.quaternion.copy(base);
      scene.add(ring);
    }
    if (rings) {
      updatePlanetaryRings(rings, body.radius, true);
      if (!rings.userData.observedPlane) rings.material.opacity = 0.22;
      rings.quaternion.premultiply(rings.userData.observedPlane ? launchFrame : base);
      rings.userData.outerRadius = rings.geometry.boundingSphere.radius * body.radius;
      scene.add(rings);
    }
    // 유니버스와 같은 표면 텍스처. 태양·지구·달은 바로, 나머지는 화면에 보일 만큼 가까워지면 불러온다.
    const applyTexture = () => {
      if (!body.textureSrc || material.userData.textureRequested) return;
      material.userData.textureRequested = true;
      material.map = bodyTexture(body.textureSrc);
      material.color.setHex(0xffffff);
      material.needsUpdate = true;
    };
    if (body.isLight || body.name === "Earth" || body.name === "Moon") applyTexture();
    // 궤도에서 본 지구 구름: 표면 텍스처 위의 얇은 구름 껍질(유니버스와 같은 구름 지도).
    // 대기 안의 구름 판(cloudLayer)은 고도 30km 위로 가면 사라지므로, 그보다 높은 곳에서는 이 껍질이 구름을 맡는다.
    const cloudShell = body.name === "Earth" ? createCloudShell() : null;
    if (cloudShell) mesh.add(cloudShell);
    const asteroid = body.category === "asteroid" || body.classification?.includes("소행성");
    const labelRange = body.category === "planet" ? Infinity
      : body.category === "moon" || body.category === "artifact" ? MOON_LABEL_RANGE_KM
      : asteroid ? ASTEROID_LABEL_RANGE_KM : 0;
    return {
      mesh, body, applyTexture, base, rings, ring, cloudShell, position: position.clone().sub(earth).applyQuaternion(launchFrame),
      // 지도 뷰용: 유니버스 장면 좌표(km)의 위치·부모 위치와 공전 위상
      scenePosition: position.clone(), parent, parentScenePosition: parentPosition, phase,
      labelRangeSq: labelRange ? (body.radius + labelRange) ** 2 : 0,
      // 워프가 멈추는 거리: 중심에서 반경의 약 1.9배(천체가 화면을 크게 채운다). 고리가 있으면 고리 조금 바깥에서 멈춘다.
      warpRadius: Math.max(body.radius * 1.9, (rings?.userData.outerRadius ?? 0) * 1.12, (ring?.userData.outerRadius ?? 0) * 1.12, body.radius + 100),
      // 중력장 범위는 예전 워프 정지 거리(반경 2.9배, 고리 1.25배)를 그대로 쓴다(비행 속도 곡선이 바뀌지 않게)
      // 목적지가 아닌 천체를 피해 갈 때의 반경: 몸체(고리) 바로 바깥. 정지 반경을 쓰면 안쪽 위성이 늘 가려져 모천체를 빙빙 돌았다
      avoidRadius: Math.max(body.radius * 1.15, (rings?.userData.outerRadius ?? 0) * 1.02, (ring?.userData.outerRadius ?? 0) * 1.02, body.radius + 50),
      wellRadius: Math.max(body.radius * 2.9, (rings?.userData.outerRadius ?? 0) * 1.25, (ring?.userData.outerRadius ?? 0) * 1.25, body.radius + 100),
      atmosphere: ATMOSPHERES[body.name] ?? null,
      // 천체 지형(15개 고체 천체 워커 초기화)은 1.65×R 이내로 다가오거나 접지 높이를 물을 때만 지연 생성한다.
      hasSolid: hasSolidSurface(body),
      terrain: null,
      ensureModel,
    };
  });
  // 고체 천체에 실제 접근하기 전까지는 createTerrain() 호출을 미뤄 초기 진입 정체와 워커 메모리 사용을 없앤다.
  const ensureTerrain = (entry) => {
    if (!entry.hasSolid || entry.terrain || disposed) return entry.terrain;
    entry.terrain = createTerrain(entry.body, () => entry.mesh.material.map);
    return entry.terrain;
  };
  // 중력장: 워프가 멈추는 거리(고리가 있으면 고리 조금 바깥)까지. 그 안에서 표면까지 30초가 걸리는 속도 곡선을 쓴다.
  for (const entry of bodies) {
    entry.wellReach = entry.wellRadius * 1.02;
    entry.wellTau = wellTau((entry.wellReach - entry.body.radius) * METRES_PER_KM);
  }
  const earthEntry = bodies.find(({ body }) => body.name === "Earth");
  const airport = earthEntry && createAirportModel(earthEntry.mesh, EARTH_RADIUS_KM * METRES_PER_KM);
  const airportInverse = new Quaternion();
  const airportPosition = new Vector3();
  const airportDirection = new Vector3();
  const sunMesh = bodies.find(({ body }) => body.isLight)?.mesh;
  for (const { rings } of bodies) if (rings) applyPlanetaryRingShadow(rings, sunMesh);
  const labelCandidates = bodies.filter(({ labelRangeSq }) => labelRangeSq > 0);
  const earthMesh = bodies.find(({ mesh }) => mesh.name === "Earth").mesh;
  const moon = bodies.find(({ mesh }) => mesh.name === "Moon").position;
  // 햇빛: 태양 자리의 점광원(거리 감쇠 없음). 햇빛 받는 면은 밝게, 밤쪽은 주변광으로 어둡게만 보이게 한다
  // 햇빛: 실제 태양 자리의 점광원은 너무 멀어(1억 km 이상) 낮쪽이 제대로 밝지 않다.
  // 고증보다 가독성: 가장 가까운 천체마다 태양 쪽 바로 옆에 보이지 않는 "가상 태양"(평행광)을 두어 낮쪽을 확실히 밝힌다.
  const ambient = new AmbientLight(0xffffff, 0.12);
  const sunLight = new DirectionalLight(0xfff4e6, 1.7);
  scene.add(ambient, sunLight, sunLight.target);
  const sunToward = new Vector3();
  const sunEntry = bodies.find(({ body }) => body.isLight);
  loadTexture("/assets/stars.jpeg", (texture) => { scene.background = texture; }, true);
  const deep = INCLUDE_DEEP_SPACE
    ? createDeepSpace(scene, labelHost, (vector) => vector.sub(earth).applyQuaternion(launchFrame))
    : NO_DEEP_SPACE;
  const kindOf = (body) => body.isLight ? "항성" : body.category === "moon"
    ? `${body.parentDisplayName || body.parentName || ""}의 위성`
    : KIND_LABELS[body.category] || "천체";
  // 레이더·카탈로그·락온이 함께 쓰는 항법 목록 (태양계 + 태양계 밖)
  const navEntries = [
    ...bodies.map(entry => ({
      id: `sol:${entry.body.name}`, key: entry.body.name, name: entry.body.displayName || entry.body.name,
      kind: kindOf(entry.body), bodyRadius: entry.body.radius, position: entry.position, warpRadius: entry.warpRadius,
    })),
    ...deep.entries,
  ];
  const navById = new Map(navEntries.map(entry => [entry.id, entry]));

  const radarOffset = new Vector3();
  const radarContact = new Vector3();
  const radarAttitude = new Quaternion();
  const localUpVector = new Vector3();
  const wellOffset = new Vector3();
  const wellCenter = new Vector3();
  const wellShip = new Vector3();
  const terrainOffset = new Vector3();

  const api = {
    radarContacts(position, attitude, targetName) {
      const origin = radarOffset.copy(position).divideScalar(METRES_PER_KM);
      const inverse = radarAttitude.copy(attitude).invert();
      const nearest = navEntries.map(entry => ({
        entry, distanceSq: entry.position.distanceToSquared(origin),
      })).sort((a, b) => a.distanceSq - b.distanceSq).slice(0, 8);
      return nearest.map(({ entry, distanceSq }) => {
        const direction = radarContact.copy(entry.position).sub(origin).applyQuaternion(inverse);
        const distance = Math.sqrt(distanceSq);
        const azimuth = Math.atan2(direction.x, -direction.z);
        const radius = Math.min(41, 8 + 4 * Math.log10(1 + distance));
        const name = entry.hidden ? "???" : entry.name;
        const unit = distance ? 1 / distance : 0;
        return {
          id: entry.id, name, distance,
          bodyRadius: entry.bodyRadius,
          kind: entry.kind,
          // 기체 기준 방향(x 오른쪽, y 위, -z 기수)과 0~1로 압축한 거리: 조종석 홀로그램용
          dir: [direction.x * unit, direction.y * unit, direction.z * unit],
          reach: radius / 41,
          x: 50 + Math.sin(azimuth) * radius, y: 50 - Math.cos(azimuth) * radius,
          elevation: distance ? direction.y / distance : 0,
          targeted: targetName === name || targetName === entry.key,
        };
      });
    },
    // 중력권: 반경의 10배 + 2,000 km 안. 여러 곳이면 표면에 가장 가까운 천체를 고른다. 위치 단위는 m.
    gravityWell(position) {
      const origin = wellOffset.copy(position).divideScalar(METRES_PER_KM);
      let best = null;
      let bestScore = Infinity;
      for (const entry of bodies) {
        if (entry.body.isLight || entry.body.category === "artifact") continue;
        const reach = entry.wellReach;
        const distanceSq = entry.position.distanceToSquared(origin);
        if (distanceSq > reach * reach) continue;
        const score = Math.sqrt(distanceSq) / reach;
        if (score < bestScore) {
          bestScore = score;
          best = entry;
        }
      }
      if (!best) return null;
      // 지면: 지형 타일이 있으면 기체 바로 아래 지면 높이를 더한다
      const shipOffset = wellShip.copy(origin).sub(best.position);
      const runway = best === earthEntry ? airportPosition.copy(shipOffset)
        .applyQuaternion(airportInverse.copy(best.mesh.quaternion).invert()).normalize() : null;
      const pavedGround = runway && runwayGround(runway.x, runway.y, runway.z, best.body.radius * METRES_PER_KM);
      const ground = pavedGround?.weight === 1 ? (pavedGround.height + .15) / METRES_PER_KM
        : best.hasSolid ? ensureTerrain(best).groundHeight(best.mesh, shipOffset) : 0;
      const atmosphere = best.atmosphere;
      return {
        center: wellCenter.copy(best.position).multiplyScalar(METRES_PER_KM),
        radius: best.body.radius * METRES_PER_KM,
        surface: (best.body.radius + ground) * METRES_PER_KM,
        reach: best.wellReach * METRES_PER_KM,
        tau: best.wellTau,
        atmosphere: atmosphere && { top: atmosphere.top * METRES_PER_KM, scale: atmosphere.scale * METRES_PER_KM, density: atmosphere.density, sky: atmosphere.sky },
        // 착륙: 단단한 표면이 있는지, 착륙 지점이 자전을 따라가도록 천체의 현재 자세
        solid: Boolean(best.hasSolid),
        runway: pavedGround?.onRunway ? earthRunway : null,
        quaternion: best.mesh.quaternion,
        name: best.body.displayName || best.body.name,
        id: `sol:${best.body.name}`,
      };
    },
    localUp(position) {
      const well = api.gravityWell(position);
      return well ? localUpVector.copy(position).sub(well.center).normalize() : null;
    },
    // 지도 뷰: 장면 좌표 → 비행 좌표 변환(launchFrame × (p - 지구))과 천체 목록
    mapFrame: { earth: earth.clone(), launchFrame: launchFrame.clone() },
    mapBodies: bodies.map(entry => ({
      id: `sol:${entry.body.name}`, body: entry.body, position: entry.position,
      scenePosition: entry.scenePosition, parentScenePosition: entry.parentScenePosition,
      parentId: entry.parent ? `sol:${entry.parent.name}` : null, phase: entry.phase, base: entry.base,
    })),
    // 천체 정보 화면용 요약 (id는 sol:이름)
    describe(id, position) {
      const entry = navById.get(id);
      if (!entry) return null;
      const origin = wellOffset.copy(position).divideScalar(METRES_PER_KM);
      return { id, name: entry.hidden ? "???" : entry.name, kind: entry.kind, bodyRadius: entry.bodyRadius, distance: entry.position.distanceTo(origin) };
    },
    targetById(id) {
      const entry = navById.get(id);
      if (!entry) return null;
      return { id, position: entry.position, radiusKm: entry.warpRadius, name: entry.hidden ? "???" : entry.name };
    },
    catalog() {
      const solarGroups = [
        ["태양 · 행성 · 왜행성", ["star", "planet", "dwarf"]],
        ["위성", ["moon"]],
        ["소행성 · 혜성", ["asteroid", "comet"]],
        ["인공물", ["artifact"]],
      ].map(([title, categories]) => ({
        title,
        // 태양은 데이터에 분류가 없어 목록에서 빠졌다: 빛을 내는 천체는 항성(star)으로 본다
        items: bodies.filter(entry => categories.includes(entry.body.isLight ? "star" : entry.body.category)).map(entry => ({
          id: `sol:${entry.body.name}`, name: entry.body.displayName || entry.body.name, kind: kindOf(entry.body),
        })),
      }));
      return [...solarGroups, ...deep.catalog()].filter(group => group.items.length);
    },
    far: Math.max(...bodies.map(({ mesh, position }) => position.length() + mesh.scale.x)) * 1.1,
    runwayGuide(position, attitude, well) {
      if (well?.id !== "sol:Earth") return null;
      airportInverse.copy(well.quaternion).invert();
      airportPosition.copy(position).sub(well.center).applyQuaternion(airportInverse);
      airportDirection.set(0, 0, -1).applyQuaternion(attitude).applyQuaternion(airportInverse);
      return runwayAlignment(airportPosition, airportDirection, well.radius);
    },
    spawnAtRunway(state) {
      if (!earthEntry) return;
      const radius = EARTH_RADIUS_KM * METRES_PER_KM;
      const { point, up, basis } = runwaySpawn(radius);
      const center = earthEntry.position.clone().multiplyScalar(METRES_PER_KM);
      const quaternion = earthEntry.mesh.quaternion;
      const localAttitude = new Quaternion().setFromRotationMatrix(basis);
      state.position.copy(point).addScaledVector(up, state.shipHeight + .15).applyQuaternion(quaternion).add(center);
      state.attitude.copy(quaternion).multiply(localAttitude);
      state.velocity.set(0, 0, 0);
      state.landing = { phase: "landed", t: 0, center, quaternion, fromUp: up.clone(),
        localUp: up, localAttitude, startDistance: point.length(), name: earthRunway.name, runway: true };
    },
    // 출발: 지구 저궤도, 기수는 황도면 위 진행 방향(궤도 경사 0°)으로 두고 지구가 보이게 15° 숙인다
    spawn(state) {
      state.position.set(0, (EARTH_RADIUS_KM + LEO_ALTITUDE_KM) * METRES_PER_KM, 0);
      const up = new Vector3(0, 1, 0);
      const eclipticNorth = new Vector3(0, 1, 0).applyQuaternion(launchFrame);
      const forward = new Vector3().crossVectors(eclipticNorth, up).normalize();
      const back = forward.clone().negate();
      const right = new Vector3().crossVectors(up, back).normalize();
      state.attitude.setFromRotationMatrix(new Matrix4().makeBasis(right, up, back))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 12));
    },
    eclipticNorth: new Vector3(0, 1, 0).applyQuaternion(launchFrame),
    sunPosition: bodies.find(({ body }) => body.isLight)?.position ?? new Vector3(),
    update(position, minimumAngularRadius) {
      const shipKm = terrainOffset.copy(position).multiplyScalar(1 / METRES_PER_KM);
      if (airport) airport.update(wellShip.copy(shipKm).sub(earthEntry.position));
      for (const entry of bodies) {
        if (!entry.hasSolid) continue;
        const shipOffset = wellShip.copy(shipKm).sub(entry.position);
        // 기체가 천체 반경의 1.65배 안으로 접근한 시점에 해당 천체 지형 워커를 처음 기동한다.
        if (!entry.terrain && shipOffset.length() <= entry.body.radius * 1.65) ensureTerrain(entry);
        if (entry.terrain) entry.terrain.update(entry.mesh, shipOffset);
      }
      // Keep the camera at the origin to avoid sending heliocentric coordinates to WebGL.
      const offset = moonOffset.copy(position).multiplyScalar(1 / METRES_PER_KM);
      if (cameraOffset.equals(offset) && lastAngularRadius === minimumAngularRadius) return;
      cameraOffset.copy(offset);
      lastAngularRadius = minimumAngularRadius;
      deep.update(cameraOffset);
      const thresholdSq = minimumAngularRadius ** 2;
      for (const entry of bodies) {
        const { mesh, body } = entry;
        mesh.position.copy(entry.position).sub(cameraOffset);
        const distanceSq = mesh.position.lengthSq();
        if (entry.ring) {
          entry.ring.position.copy(mesh.position);
          entry.ring.visible = entry.ring.userData.outerRadius ** 2 >= distanceSq * thresholdSq * 4;
        }
        if (entry.rings) {
          entry.rings.position.copy(mesh.position);
          entry.rings.visible = entry.rings.userData.outerRadius ** 2 >= distanceSq * thresholdSq * 4;
        }
        mesh.visible = body.radius ** 2 >= distanceSq * thresholdSq;
        if (!mesh.visible) continue;
        const angle = body.radius / Math.sqrt(distanceSq);
        const lod = angle >= lods[2].minAngle ? lods[2] : angle >= lods[1].minAngle ? lods[1] : lods[0];
        if (mesh.geometry !== lod.geometry) mesh.geometry = lod.geometry;
        if (angle > 0.002) {
          entry.applyTexture();
          entry.ensureModel();
        }
        if (entry.cloudShell) {
          // 고도(km) 18 → 60에서 서서히 나타난다(그 아래는 대기 안 구름 판의 몫)
          const height = Math.sqrt(distanceSq) - body.radius;
          const t = Math.min(1, Math.max(0, (height - 18) / 42));
          entry.cloudShell.material.opacity = 0.92 * t * t * (3 - 2 * t);
          entry.cloudShell.visible = t > 0;
        }
      }
      if (sunEntry) {
        // 카메라에서 가장 가까운(표면 기준) 태양이 아닌 천체
        let nearest = null;
        let nearestGap = Infinity;
        for (const entry of bodies) {
          if (entry.body.isLight) continue;
          const gap = entry.position.distanceTo(cameraOffset) - entry.body.radius;
          if (gap < nearestGap) {
            nearestGap = gap;
            nearest = entry;
          }
        }
        const focus = nearest ? nearest.position : cameraOffset;
        sunToward.copy(sunEntry.position).sub(focus).normalize();
        const reach = nearest ? nearest.body.radius * 4 : 1;
        sunLight.target.position.copy(focus).sub(cameraOffset);
        sunLight.position.copy(sunLight.target.position).addScaledVector(sunToward, reach);
        sunLight.target.updateMatrixWorld();
      }
    },
    // occludes(ndcX, ndcY): 그 화면 지점이 조종석 모델에 가려지면 true. 가려진 라벨은 숨긴다.
    updateLabels(camera, width, height, occludes = () => false) {
      if (lastLabelOffset.equals(cameraOffset) && lastLabelAttitude.equals(camera.quaternion)
        && width === labelWidth && height === labelHeight && !occludes.changed) return;
      lastLabelOffset.copy(cameraOffset);
      lastLabelAttitude.copy(camera.quaternion);
      labelWidth = width;
      labelHeight = height;
      deep.updateLabels(camera, width, height);

      const earthDistanceSq = earthMesh.position.lengthSq();
      for (const entry of labelCandidates) {
        const { mesh, body, labelRangeSq } = entry;
        const rangeSq = mesh.position.lengthSq();
        let visible = rangeSq <= labelRangeSq;
        const point = screenPoint;
        if (visible) {
          point.copy(mesh.position).project(camera);
          visible = point.z >= -1 && point.z <= 1 && Math.abs(point.x) < 0.95 && point.y > -0.68 && point.y < 0.94
            && !occludes(point.x, point.y);
        }
        if (visible && mesh !== earthMesh) {
          const depth = toward.copy(mesh.position).normalize().dot(earthMesh.position);
          visible = depth <= 0 || depth * depth >= rangeSq
            || earthDistanceSq - depth * depth >= EARTH_RADIUS_KM ** 2;
        }
        if (!visible) {
          if (entry.label && !entry.label.hidden) entry.label.hidden = true;
          continue;
        }
        if (!entry.label) {
          const label = document.createElement("div");
          label.className = body.isMajorMoon ? "canvas-body-object major-moon-label" : "canvas-body-object";
          label.dataset.body = body.name;
          label.dataset.category = body.category;
          label.title = bodyLabelDescription(body);
          const text = document.createElement("p");
          text.textContent = body.displayName || body.name;
          label.append(text);
          labelHost.append(label);
          entry.label = label;
        }
        const x = Math.round((point.x + 1) * width / 2);
        const y = Math.round((1 - point.y) * height / 2);
        if (entry.labelX !== x || entry.labelY !== y) {
          entry.label.style.transform = `translate3d(${x}px,${y}px,0)`;
          entry.labelX = x;
          entry.labelY = y;
        }
        if (entry.label.hidden) entry.label.hidden = false;
      }
    },
    targetAtReticle(width, height) {
      if (labelHost.hidden) return null;
      let nearest = (Math.min(width, height) * 0.17) ** 2;
      let nearestRange = Infinity;
      let target = null;
      for (const entry of labelCandidates) {
        if (!entry.label || entry.label.hidden) continue;
        const distance = (entry.labelX - width / 2) ** 2 + (entry.labelY - height / 2) ** 2;
        const range = entry.mesh.position.lengthSq();
        if (distance > nearest || (distance === nearest && range >= nearestRange)) continue;
        nearest = distance;
        nearestRange = range;
        target = {
          position: entry.position,
          radiusKm: entry.warpRadius,
          id: `sol:${entry.body.name}`,
          name: entry.body.displayName || entry.body.name,
        };
      }
      return target || deep.targetAtReticle(width, height);
    },
    // destination: 목적지 이름. 목적지는 정지 반경에서 멈추고, 다른 천체는 몸체 바로 바깥(avoidRadius)만 피한다. 없으면(직진 워프) 모두 정지 반경
    warpClearance(position, direction, distance, destination = null) {
      const offset = moonOffset.copy(position).multiplyScalar(1 / METRES_PER_KM);
      const step = distance / METRES_PER_KM;
      let nearest = step;
      let target = null;
      let hitRadius = 0;
      for (const entry of bodies) {
        toward.copy(entry.position).sub(offset);
        const distanceSq = toward.lengthSq();
        const name = entry.body.displayName || entry.body.name;
        const radius = destination && name !== destination ? entry.avoidRadius : entry.warpRadius;
        if (distanceSq > (radius + step) ** 2) continue;
        const along = toward.dot(direction);
        if (along <= 0) continue;
        const discriminant = radius ** 2 - (distanceSq - along * along);
        if (discriminant < 0) continue;
        const hit = Math.max(0, along - Math.sqrt(discriminant));
        if (hit > nearest) continue;
        nearest = hit;
        target = entry;
        hitRadius = radius;
      }
      return target ? {
        distance: nearest * METRES_PER_KM, body: target.body.displayName || target.body.name,
        // 경로 우회용: 부딪힌 천체의 중심(m)과 워프 정지 반경(m)
        center: target.position.clone().multiplyScalar(METRES_PER_KM), radius: hitRadius * METRES_PER_KM,
      } : null;
    },
    // 디버그: 지금 지형을 그리는 천체들의 지형 지표(패치·바위·생성 시간)
    terrainStats() {
      const out = [];
      for (const entry of bodies) {
        if (!entry.terrain) continue;
        const stats = entry.terrain.readStats();
        if (stats.drawn || stats.inFlight) out.push({ name: entry.body.displayName || entry.body.name, ...stats });
      }
      return out;
    },
    readout(position) {
      return {
        altitude: position.length() / METRES_PER_KM - EARTH_RADIUS_KM,
        moonRange: moonOffset.copy(position).multiplyScalar(1 / METRES_PER_KM).distanceTo(moon),
      };
    },
    dispose() {
      disposed = true;
      deep.dispose();
      labelHost.replaceChildren();
      for (const texture of textures) texture.dispose();
      airport?.dispose();
      for (const { mesh, rings, ring, terrain, cloudShell } of bodies) {
        terrain?.dispose();
        cloudShell?.geometry.dispose();
        cloudShell?.material.dispose();
        mesh.material.dispose();
        ring?.userData.dispose();
        rings?.geometry.dispose();
        rings?.material.dispose();
      }
      for (const { geometry } of lods) geometry.dispose();
      // 초저사양에서는 오디세이를 나갈 때 모듈 캐시에 남은 천체 텍스처·GLTF 템플릿까지 비워 RAM/VRAM을 확보한다.
      if (isSuperLowQuality()) clearOdysseyBodyCache();
    },
  };
  return api;
}
