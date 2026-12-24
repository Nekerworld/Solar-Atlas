import {
  AmbientLight, Color, ConeGeometry, Group, Line, LineBasicMaterial, LineDashedMaterial, BufferGeometry, Float32BufferAttribute,
  Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene, SphereGeometry, Vector3,
} from "three";
import { attachBodyModel, bodyTexture, createTexturedRing } from "./bodyAppearance";
import { createPlanetaryRings, updatePlanetaryRings } from "../planetaryRings";
import { OrbitControls } from "three-stdlib";
import { solveEccentricAnomaly } from "../orbitalMotion";
import { createKeplerOrbitPath, createOrbitPath } from "../orbitPath";
import { odysseyProgress } from "../../data/odysseyProgress";

// 오디세이 지도 뷰(M). 유니버스와 같은 궤도선 생성기를 쓰고, 기체·락온 대상을 함께 보여준다.
// 좌표는 비행 좌표(km, 지구 기준)이며, 초점(기체나 고른 천체)을 원점으로 옮겨 그린다(부동 원점).
const MIN_PIXEL_RADIUS = 0.0045; // 카메라 거리 대비 최소 겉보기 반경
const LABEL_SEPARATION = 42; // 부모와 이 픽셀 이상 떨어져 보일 때만 라벨을 띄운다
const MAX_LABELS = 140;

export function createFlightMap(canvas, space, labelHost, { onFocus = () => {}, onLock = () => {}, waypoints = [] } = {}) {
  const scene = new Scene();
  scene.background = new Color(0x02040a);
  // 모형 천체(포보스 등)의 재질이 보이도록 고른 빛만 둔다
  scene.add(new AmbientLight(0xffffff, 1.6));
  const camera = new PerspectiveCamera(55, 1, 0.001, 1e10);
  // 유니버스 태양계처럼 롤을 잠근다: 화면 위쪽이 항상 황도 북쪽
  camera.up.copy(space.eclipticNorth);
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomSpeed = 1.4;
  controls.enablePan = false;
  // 황도면을 비스듬히 내려다보는 첫 시점
  const sideways = new Vector3(1, 0, 0).addScaledVector(space.eclipticNorth, -space.eclipticNorth.x).normalize();
  camera.position.copy(space.eclipticNorth).multiplyScalar(2.2e4).addScaledVector(sideways, 3.6e4);

  // 장면 좌표로 만든 궤도선을 비행 좌표로 옮기는 묶음. 바깥 묶음이 초점을 원점으로 당긴다.
  const focusShift = new Group();
  const flightFrame = new Group();
  flightFrame.quaternion.copy(space.mapFrame.launchFrame);
  flightFrame.position.copy(space.mapFrame.earth).negate().applyQuaternion(space.mapFrame.launchFrame);
  focusShift.add(flightFrame);
  scene.add(focusShift);

  const sphere = new SphereGeometry(1, 64, 32);
  let disposed = false;
  const bodies = space.mapBodies.map((entry) => {
    const { body } = entry;
    // 유니버스와 같은 표면 텍스처를 입힌 구. 구형이 아닌 천체는 실제 모형으로 바꾼다.
    const map = bodyTexture(body.textureSrc);
    const mesh = new Mesh(sphere, new MeshBasicMaterial(map ? { map } : { color: body.isLight ? 0xffe9b0 : body.color ?? 0x9aa6b8 }));
    mesh.position.copy(entry.position);
    mesh.quaternion.copy(entry.base);
    attachBodyModel(mesh, body, () => disposed);
    focusShift.add(mesh);
    // 고리도 비행 화면과 같은 방향·비율로 (천체 표시 크기를 따라 커진다)
    const ring = createTexturedRing(body);
    if (ring) {
      ring.quaternion.copy(entry.base);
      ring.position.copy(entry.position);
      focusShift.add(ring);
    }
    const rings = createPlanetaryRings(body.name);
    if (rings) {
      updatePlanetaryRings(rings, 1, true);
      if (!rings.userData.observedPlane) rings.material.opacity = 0.22;
      rings.quaternion.premultiply(rings.userData.observedPlane ? space.mapFrame.launchFrame : entry.base);
      rings.position.copy(entry.position);
      focusShift.add(rings);
    }
    let path = null;
    const orbit = body.orbit;
    if (entry.parentId && orbit && !body.markerPosition && !["flyby", "escape"].includes(orbit.pathType)) {
      if (orbit.keplerian) {
        path = createKeplerOrbitPath(orbit, solveEccentricAnomaly(entry.phase, orbit.eccentricity));
      } else {
        path = createOrbitPath(orbit.color ?? body.color ?? 0x8899aa, orbit.radius);
        path.rotation.y = entry.phase;
      }
      path.position.copy(entry.parentScenePosition);
      // 행성·왜행성 궤도만 또렷하게, 위성·소행성·혜성 궤도는 아주 흐리게
      const major = ["planet", "dwarf"].includes(body.category);
      path.material.opacity = major ? 0.85 : 0.07;
      flightFrame.add(path);
    }
    return { ...entry, mesh, path, rings, ring, label: null };
  });
  const byId = new Map(bodies.map(entry => [entry.id, entry]));

  // 기체 표시: 화면 크기에 맞춰 커지는 삼각뿔 + 진행 방향 선
  const ship = new Mesh(new ConeGeometry(0.5, 1.4, 4), new MeshBasicMaterial({ color: 0xffffff }));
  focusShift.add(ship);
  const headingGeometry = new BufferGeometry();
  headingGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
  const heading = new Line(headingGeometry, new LineBasicMaterial({ color: 0x5fd4f0, transparent: true, opacity: 0.8 }));
  focusShift.add(heading);
  // 락온 대상까지 점선과 대상 고리
  const lockGeometry = new BufferGeometry();
  lockGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
  const lockLine = new Line(lockGeometry, new LineDashedMaterial({ color: 0xff9a4a, dashSize: 1, gapSize: 1, transparent: true, opacity: 0.85 }));
  lockLine.visible = false;
  focusShift.add(lockLine);
  const lockRing = new Mesh(new RingGeometry(1.35, 1.55, 48), new MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.9, depthTest: false }));
  lockRing.visible = false;
  focusShift.add(lockRing);

  let focusId = "ship";
  const focus = new Vector3();
  const shipKm = new Vector3();
  const temp = new Vector3();
  const temp2 = new Vector3();
  let width = 1;
  let height = 1;
  let open = false;

  function focusPosition(target) {
    if (focusId === "ship") return target.copy(shipKm);
    return target.copy(byId.get(focusId)?.position ?? shipKm);
  }

  function setFocus(id) {
    focusId = id;
    const entry = byId.get(id);
    const radius = entry ? entry.body.radius : 0.01;
    controls.minDistance = radius * 1.6;
    const distance = camera.position.length();
    if (entry && distance < radius * 4) camera.position.setLength(radius * 4);
    onFocus(id === "ship" ? "기체" : entry?.body.displayName || entry?.body.name || "");
  }

  function label(entry) {
    if (entry.label) return entry.label;
    const element = document.createElement("button");
    element.type = "button";
    element.className = "map-label";
    element.textContent = entry.body.displayName || entry.body.name;
    element.title = "클릭: 초점 · 더블클릭: 락온";
    element.addEventListener("click", () => setFocus(entry.id));
    element.addEventListener("dblclick", () => onLock(entry.id));
    labelHost.append(element);
    entry.label = element;
    return element;
  }

  // 명소 착륙 미션(◇)과 현상 관측 지점(✦). 클릭하면 목표로 고정한다.
  const marks = waypoints.map((waypoint) => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = `map-label map-waypoint ${waypoint.kind}`;
    element.textContent = `${waypoint.kind === "land" ? "◇" : "✦"} ${waypoint.name}`;
    element.title = `${waypoint.bodyName} · 클릭: 목표로 정하고 락온\n${waypoint.text}`;
    element.hidden = true;
    element.addEventListener("click", () => onLock(waypoint.id));
    labelHost.append(element);
    const body = byId.get(waypoint.bodyId);
    const normal = body ? waypoint.position.clone().sub(body.position).normalize() : null;
    return { waypoint, element, body, normal };
  });
  const toCameraDirection = new Vector3();

  function project(position) {
    temp2.copy(position).sub(focus).project(camera);
    return { x: (temp2.x + 1) * width / 2, y: (1 - temp2.y) * height / 2, visible: temp2.z > -1 && temp2.z < 1 };
  }

  return {
    get open() { return open; },
    setOpen(value) {
      open = value;
      controls.enabled = value;
      labelHost.hidden = !value;
      if (value) setFocus(focusId);
    },
    setFocus,
    resize(w, h) {
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    render(renderer, state, lockedId, waypointId = null) {
      shipKm.copy(state.position).divideScalar(1000);
      focusPosition(focus);
      focusShift.position.copy(focus).negate();
      controls.update();
      const cameraDistance = camera.position.length();
      camera.near = Math.max(1e-4, cameraDistance * 1e-4);
      camera.far = cameraDistance * 1e5 + 1e7;
      camera.updateProjectionMatrix();

      // 천체: 너무 작으면 최소 겉보기 크기로 키운다. 자전하지 않는다.
      for (const entry of bodies) {
        entry.mesh.quaternion.copy(entry.base);
        const toCamera = temp.copy(entry.position).sub(focus).sub(camera.position).length();
        entry.mesh.scale.setScalar(Math.max(entry.body.radius, toCamera * MIN_PIXEL_RADIUS * (entry.body.isLight ? 1.6 : 1)));
        entry.rings?.scale.setScalar(entry.mesh.scale.x);
        entry.ring?.scale.setScalar(entry.mesh.scale.x);
      }
      // 기체와 진행 방향
      ship.position.copy(shipKm);
      const shipSize = Math.max(0.02, temp.copy(shipKm).sub(focus).sub(camera.position).length() * 0.012);
      ship.scale.setScalar(shipSize);
      ship.quaternion.copy(state.attitude);
      ship.rotateX(-Math.PI / 2);
      const forward = temp.set(0, 0, -1).applyQuaternion(state.attitude);
      const head = headingGeometry.attributes.position.array;
      head.set([shipKm.x, shipKm.y, shipKm.z, shipKm.x + forward.x * shipSize * 6, shipKm.y + forward.y * shipSize * 6, shipKm.z + forward.z * shipSize * 6]);
      headingGeometry.attributes.position.needsUpdate = true;
      // 락온 대상
      const target = lockedId ? byId.get(lockedId) : null;
      lockLine.visible = lockRing.visible = Boolean(target);
      if (target) {
        const line = lockGeometry.attributes.position.array;
        line.set([shipKm.x, shipKm.y, shipKm.z, target.position.x, target.position.y, target.position.z]);
        lockGeometry.attributes.position.needsUpdate = true;
        lockGeometry.computeBoundingSphere();
        lockLine.computeLineDistances();
        lockLine.material.dashSize = lockLine.material.gapSize = shipKm.distanceTo(target.position) / 60;
        lockRing.position.copy(target.position);
        lockRing.scale.setScalar(target.mesh.scale.x);
        lockRing.quaternion.copy(camera.quaternion);
      }

      renderer.clear();
      renderer.render(scene, camera);

      // 라벨: 부모와 충분히 떨어져 보이는 천체만 (확대할수록 위성 이름이 나타난다)
      let shown = 0;
      for (const entry of bodies) {
        const point = project(entry.position);
        let visible = point.visible && point.x > -40 && point.x < width + 40 && point.y > -20 && point.y < height + 20 && shown < MAX_LABELS;
        if (visible && entry.parentId && byId.has(entry.parentId)) {
          const parent = project(byId.get(entry.parentId).position);
          visible = Math.hypot(point.x - parent.x, point.y - parent.y) > LABEL_SEPARATION;
        }
        if (!visible) {
          if (entry.label) entry.label.hidden = true;
          continue;
        }
        shown++;
        const element = label(entry);
        element.hidden = false;
        element.classList.toggle("focused", entry.id === focusId);
        element.classList.toggle("locked", entry.id === lockedId);
        element.style.transform = `translate3d(${Math.round(point.x)}px,${Math.round(point.y)}px,0)`;
      }
      // 목표 지점: 관측 지점은 천체에서 떨어져 보일 때, 착륙 미션은 천체가 크게 보이고 그 지점이 이쪽을 향할 때
      for (const mark of marks) {
        const point = project(mark.waypoint.position);
        let visible = point.visible && point.x > 0 && point.x < width && point.y > 0 && point.y < height;
        if (visible && mark.body) {
          const center = project(mark.body.position);
          if (mark.waypoint.kind === "view") visible = Math.hypot(point.x - center.x, point.y - center.y) > 26;
          else {
            const radiusPx = Math.hypot(point.x - center.x, point.y - center.y);
            toCameraDirection.copy(camera.position).add(focus).sub(mark.waypoint.position).normalize();
            visible = mark.body.mesh.scale.x <= mark.body.body.radius * 1.01 && radiusPx > 18 && mark.normal.dot(toCameraDirection) > 0.05;
          }
        }
        if (mark.waypoint.id === waypointId && point.visible) visible = true;
        mark.element.hidden = !visible;
        if (!visible) continue;
        mark.element.classList.toggle("active", mark.waypoint.id === waypointId);
        mark.element.classList.toggle("done", Boolean(odysseyProgress.missions[mark.waypoint.id]));
        mark.element.style.transform = `translate3d(${Math.round(point.x)}px,${Math.round(point.y)}px,0)`;
      }
    },
    dispose() {
      disposed = true;
      controls.dispose();
      labelHost.replaceChildren();
      scene.traverse((object) => {
        // 공유 텍스처·모형 원본은 남기고 이 지도에서 만든 것만 지운다
        if (object.userData.bodyModel) object.userData.bodyModel.dispose();
        if (object.geometry === sphere) return;
        object.geometry?.dispose();
        object.material?.dispose();
      });
      sphere.dispose();
    },
  };
}
