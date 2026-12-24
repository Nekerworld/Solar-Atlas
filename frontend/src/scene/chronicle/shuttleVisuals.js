import { BufferGeometry, Float32BufferAttribute, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  BoxGeometry, PlaneGeometry, Raycaster, sRGBEncoding, Vector3 } from "three";
import { assetUrl } from "../../assetUrl";

export const SHUTTLE_BAY_OPEN = 100 * Math.PI / 180;

const flag = "/data/chronicle/flags/us.svg";
let flagImage;
function loadFlag() {
  return flagImage ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = assetUrl(flag);
  });
}

function placeMark(orbiter, wing, canvas, x, y, width, height, name) {
  const geometry = new PlaneGeometry(width, height, 8, 4);
  const positions = geometry.attributes.position;
  const normal = new Vector3(0, 0, -1).transformDirection(orbiter.matrixWorld);
  const origin = new Vector3();
  const ray = new Raycaster();
  for (let i = 0; i < positions.count; i++) {
    const px = x + positions.getX(i), py = y + positions.getY(i);
    ray.set(orbiter.localToWorld(origin.set(px, py, 5)), normal);
    const hit = ray.intersectObject(wing, true)[0];
    if (!hit) { geometry.dispose(); return false; }
    const p = orbiter.worldToLocal(hit.point);
    positions.setXYZ(i, px, py, p.z + 0.012);
  }
  const map = new CanvasTexture(canvas);
  map.encoding = sRGBEncoding;
  const mark = new Mesh(geometry, new MeshBasicMaterial({
    map, transparent: true, alphaTest: 0.12, depthWrite: false, color: 0xc5c5c5,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mark.name = name;
  orbiter.add(mark);
  return true;
}

// 조종면의 단면을 따라 열차폐 띠를 표면에 붙인다.
function controlSurfaceTiles(panel, rudder, material) {
  const geometry = panel.geometry;
  const positions = geometry.attributes.position;
  const index = geometry.index;
  geometry.computeBoundingBox();
  const span = rudder ? "z" : "x";
  const spanAt = vertex => rudder ? positions.getZ(vertex) : positions.getX(vertex);
  const min = geometry.boundingBox.min[span];
  const max = geometry.boundingBox.max[span];
  const outward = rudder ? Math.sign(geometry.boundingBox.min.x + geometry.boundingBox.max.x) : 1;
  const ray = new Raycaster();
  const normal = new Vector3(rudder ? outward : 0, 0, rudder ? 0 : 1).transformDirection(panel.matrixWorld);
  for (const [from, to] of [[0.015, rudder ? 0.29 : 0.18], [rudder ? 0.87 : 0.91, 0.992]]) {
    const vertices = [], faces = [];
    for (let row = 0; row <= 48; row++) {
      const station = min + (max - min) * (0.004 + 0.992 * row / 48);
      let aft = Infinity, fore = -Infinity;
      for (let n = 0; n < (index?.count ?? positions.count); n += 3) {
        for (let edge = 0; edge < 3; edge++) {
          const a = index ? index.getX(n + edge) : n + edge;
          const b = index ? index.getX(n + (edge + 1) % 3) : n + (edge + 1) % 3;
          const sa = spanAt(a), sb = spanAt(b);
          if ((sa < station) === (sb < station) || sa === sb) continue;
          const y = positions.getY(a) + (positions.getY(b) - positions.getY(a)) * (station - sa) / (sb - sa);
          aft = Math.min(aft, y);
          fore = Math.max(fore, y);
        }
      }
      const rowStart = vertices.length / 3;
      if (!(fore > aft)) continue;
      const pair = [from, to].map(fraction => {
        const y = fore - (fore - aft) * fraction;
        const origin = rudder ? new Vector3(outward * 3, y, station) : new Vector3(station, y, 3);
        ray.set(panel.localToWorld(origin), normal.clone().negate());
        const hit = ray.intersectObject(panel, false)[0];
        if (!hit) return null;
        const point = panel.worldToLocal(hit.point);
        if (rudder) point.x += outward * 0.014;
        else point.z += 0.014;
        return point;
      });
      if (pair.some(point => !point)) continue;
      vertices.push(...pair.flatMap(point => point.toArray()));
      if (rowStart) faces.push(rowStart - 2, rowStart - 1, rowStart, rowStart - 1, rowStart + 1, rowStart);
    }
    if (!faces.length) continue;
    const strip = new BufferGeometry();
    strip.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    strip.setIndex(faces);
    strip.computeVertexNormals();
    const mesh = new Mesh(strip, material);
    mesh.name = rudder ? "Rudder thermal protection strip" : "Elevon thermal protection strip";
    panel.add(mesh);
  }
}

function fitShuttleRudder(orbiter, panel) {
  const sections = new Map();
  const point = new Vector3();
  orbiter.traverse(node => {
    if (!node.isMesh || !(/^Swept_vertical_stabilizer/i.test(node.name) || /^Swept_vertical_stabilizer/i.test(node.parent?.name ?? ""))) return;
    const positions = node.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      orbiter.worldToLocal(node.localToWorld(point.fromBufferAttribute(positions, i)));
      const station = Number(point.z.toFixed(2));
      sections.set(station, Math.min(sections.get(station) ?? Infinity, point.y));
    }
  });
  const stations = [...sections].sort(([a], [b]) => a - b);
  if (stations.length < 2) return;

  const geometry = panel.geometry.clone();
  const positions = geometry.attributes.position;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  for (let i = 0; i < positions.count; i++) {
    const localZ = positions.getZ(i);
    const t = (localZ - min.z) / (max.z - min.z);
    const z = 3.1 + t * 8.1;
    const j = stations.findIndex(([station]) => station >= z);
    if (j < 1) continue;
    const [za, ya] = stations[j - 1], [zb, yb] = stations[j];
    const joint = ya + (yb - ya) * (z - za) / (zb - za);
    const oldCenter = 0.58 - 5.05 * t;
    const forward = positions.getY(i) >= oldCenter;
    const y = forward ? joint + 0.045 : joint - (2.25 - 1.45 * t);
    point.set(positions.getX(i), y, z);
    panel.worldToLocal(orbiter.localToWorld(point));
    positions.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  panel.geometry = geometry;
}

// 날개 표식은 1998년에 NASA 원형 휘장으로 바뀌었고(컬럼비아는 2000년대 정비 뒤), 드래그슈트는 1992년부터 달렸다.
// 모형에 두 배치가 모두 들어 있으므로 비행 날짜에 맞는 쪽만 남긴다.
export function dressShuttle(root, at) {
  const orbiter = root?.getObjectByName("orbiter");
  if (!orbiter?.getObjectByName("split_rudder_skin_l")) return;
  const year = Number(String(at).slice(0, 4));
  const late = !!orbiter.getObjectByName("port_insignia") && year >= (orbiter.getObjectByName("silts_pod") ? 2000 : 1998);
  orbiter.traverse(node => {
    if (/^(port_insignia|starboard_flag)$/.test(node.name)) node.scale.setScalar(late ? 1 : 0);
    else if (/^(Orbiter_port_wing_painted_flag|Wing_identification)/.test(node.name)) node.scale.setScalar(late ? 0 : 1);
    else if (/^drag_chute_(housing|stowed)$/.test(node.name)) node.visible = year >= 1992;
  });
}

export async function applyShuttleMarkings(orbiter, name) {
  const wings = [orbiter.getObjectByName("wing_L"), orbiter.getObjectByName("wing_R")];
  const surfaces = wings.map(wing => wing?.children.find(node => /^Double.delta_wing/i.test(node.name)));
  if (surfaces.some(surface => !surface)) return;
  orbiter.updateWorldMatrix(true, true);
  const [left, right] = surfaces;
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 270;
  canvas.getContext("2d").drawImage(await loadFlag(), 0, 0, 512, 270);
  if (placeMark(orbiter, left, canvas, -6.35, 8.05, 2.15, 2.15 / 1.9, "Port wing US flag")) {
    wings[0].traverse(node => {
      if (/painted_flag|^Wing_identification/i.test(node.name)) node.visible = false;
    });
  }
  const word = document.createElement("canvas");
  word.width = 768; word.height = 160;
  const ctx = word.getContext("2d");
  ctx.fillStyle = "#15181e";
  ctx.font = "bold 112px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, word.width / 2, word.height / 2, 744);
  if (placeMark(orbiter, right, word, 6.35, 8.05, 3.2, 0.67, "Starboard wing orbiter name")) {
    wings[1].traverse(node => {
      if (/Wing_wordmark|^Wing_identification/i.test(node.name)) node.visible = false;
    });
    // Some exports store the wordmark one level above the wing.
    orbiter.traverse(node => { if (/Wing_wordmark/i.test(node.name)) node.visible = false; });
  }
  // 챌린저는 애틀랜티스 모형을 빌려 쓰므로 동체 이름도 바꿔 단다
  const hullName = name === "Challenger" ? orbiter.getObjectByName("Orbiter_name") : null;
  if (hullName) {
    hullName.visible = false;
    const map = new CanvasTexture(word);
    map.encoding = sRGBEncoding;
    const label = new Mesh(new PlaneGeometry(1.75, 1.75 * word.height / word.width), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    label.name = "Orbiter hull name";
    label.position.copy(hullName.position).setZ(hullName.position.z + 0.02);
    orbiter.add(label);
  }
  const panels = [];
  orbiter.traverse(node => {
    if (node.isMesh && /^(Inboard_elevon_panel|Outboard_elevon|Split_rudder)/i.test(node.name)) panels.push(node);
  });
  if (panels.length) {
    const tiles = new MeshBasicMaterial({ color: 0x22232a, side: DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (const panel of panels) {
      const rudder = /^Split_rudder/i.test(panel.name);
      if (rudder) fitShuttleRudder(orbiter, panel);
      controlSurfaceTiles(panel, rudder, tiles);
    }
  }
}

export function buildHubbleArrays(model) {
  const hinges = [];
  const frame = new MeshStandardMaterial({ color: 0xaca49b, metalness: 0.6, roughness: 0.45 });
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#9b7147";
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 5; y < 252; y += 16) {
    for (let x = 5; x < 508; x += 16) {
      ctx.fillStyle = (x + y) % 3 ? "#4d586a" : "#60667a";
      ctx.fillRect(x, y, 14, 14);
    }
  }
  const map = new CanvasTexture(canvas);
  map.encoding = sRGBEncoding;
  const cells = new MeshStandardMaterial({ map, roughness: 0.66, side: DoubleSide });
  for (const sign of [-1, 1]) {
    const hinge = new Group();
    hinge.position.set(sign * 1.76, 6.35, 0);
    const boom = new Mesh(new BoxGeometry(1.15, 0.09, 0.09), frame);
    boom.position.x = sign * 0.575;
    const blanket = new Mesh(new PlaneGeometry(6.1, 2.55), cells);
    blanket.position.x = sign * 4.15;
    hinge.add(boom, blanket);
    hinge.visible = false;
    model.add(hinge);
    hinges.push(hinge);
  }
  return open => {
    for (const hinge of hinges) {
      hinge.visible = open > 0.001;
      hinge.scale.x = Math.max(0.001, open);
    }
  };
}
