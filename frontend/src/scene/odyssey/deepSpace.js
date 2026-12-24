import { BufferGeometry, Color, Float32BufferAttribute, Points, PointsMaterial, Vector3 } from "three";
import {
  addedNearbyStars, clusters, compactObjects, constellationStars, exoplanetHosts, galacticCepheids,
  KM_PER_PC, kerbolSystem, nearbySystems, nebulae, SOLAR_SYSTEM_ID,
} from "../../data/universeCatalog";
import { isUndiscoveredSurfaceEgg } from "../../data/easterEggs";

// 유니버스 모드의 태양계 밖 천체를 오디세이 비행 공간에 옮긴다.
// 위치는 태양 중심 적도 좌표(pc)이고, 유니버스와 같이 황도 기울기만큼 돌려 장면 좌표로 맞춘다.
const OBLIQUITY = 23.43928 * Math.PI / 180;
const X_AXIS = new Vector3(1, 0, 0);
const RENDER_SHELL_KM = 5e8; // 점은 방향만 중요하므로 이 거리 안쪽으로 당겨 그린다
const STAR_STANDOFF_KM = 0.05 * 1.496e8;
const NEAREST_LABELS = 10;
const ALWAYS_LABELED = new Set(["nearby", "constellation", "cluster", "nebula", "kerbol"]);
const RETICLE_ANGLE = 2.5 * Math.PI / 180;

const GROUPS = [
  { key: "nearby", title: "가까운 항성계", list: () => nearbySystems.filter(system => system.id !== SOLAR_SYSTEM_ID), kind: "항성계", color: 0xdfeaff, size: 3 },
  { key: "constellation", title: "별자리 별", list: () => constellationStars, kind: "별자리 별", color: 0xcfe3ff, size: 2.5 },
  { key: "exoplanet", title: "외계행성계", list: () => exoplanetHosts, kind: "외계행성계", color: 0xb8f5c0, size: 2 },
  { key: "cluster", title: "성단", list: () => clusters, kind: "성단", color: 0xffe08a, size: 4, standoffPc: 2 },
  { key: "nebula", title: "성운", list: () => nebulae, kind: "성운", color: 0xff9ad5, size: 5, nebula: true },
  { key: "cepheid", title: "세페이드 변광성", list: () => galacticCepheids, kind: "세페이드 변광성", color: 0xffd0a0, size: 2 },
  { key: "gaia", title: "Gaia 별", list: () => addedNearbyStars, kind: "Gaia 별", color: 0xc4d6f0, size: 1.6 },
  { key: "compact", title: "백색왜성 · 중성자별", list: () => compactObjects, kind: "밀집 천체", color: 0x9ff0ff, size: 1.6, standoffKm: 1e6 },
];

export function createDeepSpace(scene, labelHost, toFlightFrame) {
  const entries = [];
  const byId = new Map();
  const kerbolHidden = isUndiscoveredSurfaceEgg(kerbolSystem);

  function add(group, object, positionKm, extra = {}) {
    const entry = {
      id: object.id, group: group.key, kind: group.kind,
      name: object.displayName || object.name || object.id,
      position: positionKm, color: group.color, size: group.size,
      bodyRadius: extra.bodyRadius ?? 0,
      warpRadius: extra.warpRadius ?? STAR_STANDOFF_KM,
      hidden: extra.hidden ?? false,
      ...extra,
    };
    entries.push(entry);
    byId.set(entry.id, entry);
    return entry;
  }

  const sceneFromPc = (positionPc) => toFlightFrame(new Vector3(...positionPc).applyAxisAngle(X_AXIS, -OBLIQUITY).multiplyScalar(KM_PER_PC));
  for (const group of GROUPS) {
    for (const object of group.list()) {
      if (!object.positionPc || byId.has(object.id)) continue;
      const warpRadius = group.nebula ? Math.max(0.2, object.halfExtentPc ?? 1) * KM_PER_PC
        : group.standoffPc ? group.standoffPc * KM_PER_PC : group.standoffKm ?? STAR_STANDOFF_KM;
      add(group, object, sceneFromPc(object.positionPc), { warpRadius });
    }
  }

  // 커볼계(이스터에그): 발견 전에는 이름을 숨긴다. 행성은 단순 원궤도 위상으로 배치한다.
  const kerbolGroup = { key: "kerbol", kind: "항성계", color: 0xffc48a, size: 3 };
  const kerbol = add(kerbolGroup, kerbolSystem, sceneFromPc(kerbolSystem.positionPc), { hidden: kerbolHidden, easterEgg: true });
  const kerbolPositions = new Map([["Sun", kerbol.position]]);
  for (const body of kerbolSystem.bodies ?? []) {
    const parent = kerbolPositions.get(body.parent) ?? kerbol.position;
    const phase = (body.phaseDeg ?? 0) * Math.PI / 180;
    const position = parent.clone().add(new Vector3(Math.cos(phase) * body.axisKm, 0, -Math.sin(phase) * body.axisKm));
    kerbolPositions.set(body.name, position);
    add({ key: "kerbol", kind: body.parent === "Sun" ? "커볼계 행성" : "커볼계 위성", color: 0xffc48a, size: 2.5 }, body, position,
      { bodyRadius: body.radiusKm, warpRadius: body.radiusKm * 3 + 200, hidden: kerbolHidden, easterEgg: true });
  }

  const label = (entry) => entry.hidden ? "???" : entry.name;

  // 점 구름
  const geometry = new BufferGeometry();
  const positions = new Float32Array(entries.length * 3);
  const colors = new Float32Array(entries.length * 3);
  const color = new Color();
  entries.forEach((entry, index) => {
    color.setHex(entry.color);
    colors.set([color.r, color.g, color.b], index * 3);
  });
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const material = new PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -1;
  scene.add(points);

  const offset = new Vector3();
  const relative = new Vector3();
  const forward = new Vector3();
  const screen = new Vector3();
  let nearest = [];
  let nearestAt = -Infinity;
  const labels = new Map();

  function update(cameraOffsetKm) {
    offset.copy(cameraOffsetKm);
    const array = geometry.attributes.position.array;
    entries.forEach((entry, index) => {
      relative.copy(entry.position).sub(offset);
      const distance = relative.length();
      entry.range = distance;
      if (distance > RENDER_SHELL_KM) relative.multiplyScalar(RENDER_SHELL_KM / distance);
      array[index * 3] = relative.x;
      array[index * 3 + 1] = relative.y;
      array[index * 3 + 2] = relative.z;
    });
    geometry.attributes.position.needsUpdate = true;
  }

  function nearestEntries(now) {
    if (now - nearestAt > 500) {
      nearestAt = now;
      // 늘 띄우는 라벨은 이름 있는 무리만. 밀집 천체·Gaia·외계행성계·세페이드는 조준할 때만 이름을 보인다.
      nearest = entries.filter(entry => ALWAYS_LABELED.has(entry.group)).sort((a, b) => a.range - b.range).slice(0, NEAREST_LABELS);
    }
    return nearest;
  }

  let reticleEntry = null;
  function updateLabels(camera, width, height) {
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    // 조준점에 가장 가까운 방향의 천체 (같은 각도면 가까운 쪽)
    reticleEntry = null;
    let bestAngle = RETICLE_ANGLE;
    for (const entry of entries) {
      relative.copy(entry.position).sub(offset);
      const angle = relative.angleTo(forward);
      if (angle < bestAngle) {
        bestAngle = angle;
        reticleEntry = entry;
      }
    }
    const shown = new Set(nearestEntries(performance.now()));
    if (reticleEntry) shown.add(reticleEntry);
    for (const [id, element] of labels) {
      if (![...shown].some(entry => entry.id === id)) element.hidden = true;
    }
    for (const entry of shown) {
      relative.copy(entry.position).sub(offset);
      screen.copy(relative).normalize().multiplyScalar(1e6).project(camera);
      const visible = screen.z >= -1 && screen.z <= 1 && Math.abs(screen.x) < 0.95 && screen.y > -0.68 && screen.y < 0.94;
      let element = labels.get(entry.id);
      if (!visible) {
        if (element) element.hidden = true;
        continue;
      }
      if (!element) {
        element = document.createElement("div");
        element.className = "canvas-body-object deep-space-label";
        element.dataset.body = entry.id;
        const text = document.createElement("p");
        element.append(text);
        labelHost.append(element);
        labels.set(entry.id, element);
      }
      element.firstChild.textContent = label(entry);
      const x = Math.round((screen.x + 1) * width / 2);
      const y = Math.round((1 - screen.y) * height / 2);
      element.style.transform = `translate3d(${x}px,${y}px,0)`;
      entry.labelX = x;
      entry.labelY = y;
      element.hidden = false;
    }
  }

  function target(entry) {
    return entry ? { id: entry.id, position: entry.position, radiusKm: entry.warpRadius, name: label(entry) } : null;
  }

  return {
    entries,
    update,
    updateLabels,
    label,
    // 조준점 반경(픽셀) 안에 라벨이 있는 천체
    targetAtReticle(width, height) {
      if (!reticleEntry || labels.get(reticleEntry.id)?.hidden !== false) return null;
      const distance = Math.hypot(reticleEntry.labelX - width / 2, reticleEntry.labelY - height / 2);
      return distance <= Math.min(width, height) * 0.17 ? target(reticleEntry) : null;
    },
    targetById: (id) => target(byId.get(id)),
    catalog() {
      const groups = new Map();
      for (const entry of entries) {
        if (entry.hidden) continue;
        const title = GROUPS.find(group => group.key === entry.group)?.title ?? "커볼계";
        if (!groups.has(title)) groups.set(title, []);
        groups.get(title).push({ id: entry.id, name: entry.name, kind: entry.kind });
      }
      return [...groups].map(([title, items]) => ({ title, items }));
    },
    dispose() {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
      for (const element of labels.values()) element.remove();
    },
  };
}
