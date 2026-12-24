// 전용 GLB가 없는 인공위성의 임무별 절차 모형(단위: m, 원점 = 어댑터 접합면, +Y = 발사 방향).
// 자료로 확인되는 외형(버스 모양·크기, 태양전지판, 안테나)만 단순하게 따른다.
import * as THREE from "three";

const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...options });
const GOLD = () => mat("#d8b25a", { metalness: 0.8, roughness: 0.35 });
const FOIL = () => mat("#c9a24a", { metalness: 0.9, roughness: 0.28 });
const WHITE = () => mat("#e9ecef", { metalness: 0.2, roughness: 0.6 });
const GREY = () => mat("#9aa1aa", { metalness: 0.7, roughness: 0.3 });
const CELLS = () => mat("#1d3c78", { metalness: 0.4, roughness: 0.3, emissive: "#0a1530" });
const DARK = () => mat("#2b2f36", { metalness: 0.3, roughness: 0.6 });

const add = (group, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); group.add(mesh); return mesh; };
const cyl = (rTop, rBottom, h, material, sides = 24) => new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, sides), material);
const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
const rod = (length, material, radius = 0.01) => cyl(radius, radius, length, material, 6);

// 바깥으로 뻗은 휩 안테나 여러 개
function whips(group, count, length, y, radius, tilt = 0.6) {
  const material = GREY();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = rod(length, material);
    r.position.set(Math.cos(a) * (radius + Math.sin(tilt) * length / 2), y + Math.cos(tilt) * length / 2, Math.sin(a) * (radius + Math.sin(tilt) * length / 2));
    r.rotation.set(0, -a, 0);
    r.rotateZ(-tilt);
    group.add(r);
  }
}
// 양쪽 태양전지판 날개
function wings(group, { span, width, y, offset, panels = 1 }) {
  const cells = CELLS();
  const frame = GREY();
  for (const side of [-1, 1]) {
    const yoke = rod(offset, frame, 0.03);
    yoke.rotation.z = Math.PI / 2;
    add(group, yoke, side * offset / 2, y, 0);
    const each = span / panels;
    for (let i = 0; i < panels; i++) add(group, box(each * 0.96, 0.03, width, cells), side * (offset + each * (i + 0.5)), y, 0);
  }
}
function dish(group, radius, y, material = WHITE()) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 8, 0, Math.PI * 2, 0, 0.55), material);
  mesh.material.side = THREE.DoubleSide;
  mesh.rotation.x = Math.PI;
  return add(group, mesh, 0, y, 0);
}

const BUILDERS = {
  // 아스테릭스(A-1): 지름 55cm 이중 원뿔, 무게 42kg
  asterix: g => {
    add(g, cyl(0.27, 0.12, 0.3, GOLD()), 0, 0.15);
    add(g, cyl(0.06, 0.27, 0.25, GOLD()), 0, 0.42);
    whips(g, 4, 0.5, 0.3, 0.27);
  },
  // 오스미: 람다 4S 4단과 한몸인 소형 원통
  ohsumi: g => {
    add(g, cyl(0.24, 0.24, 0.6, DARK()), 0, 0.3);
    add(g, cyl(0.05, 0.24, 0.35, GREY()), 0, 0.78);
    whips(g, 4, 0.6, 0.55, 0.24);
  },
  // 둥팡훙 1호: 지름 1m의 72면체에 가까운 구, 휩 안테나 4개
  "dfh-1": g => {
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat("#b8bcc2", { metalness: 0.85, roughness: 0.3, flatShading: true })), 0, 0.5);
    whips(g, 4, 2.5, 0.25, 0.4, 2.2);
  },
  // 프로스페로(X-3): 지름 1.1m의 다면 드럼, 옆면 전체가 태양전지
  prospero: g => {
    add(g, cyl(0.55, 0.55, 0.7, CELLS(), 12), 0, 0.35);
    add(g, cyl(0.2, 0.55, 0.15, GOLD(), 12), 0, 0.78);
    whips(g, 4, 0.8, 0.1, 0.55, 2.4);
  },
  // 아리아바타: 지름 1.47m, 높이 1.16m의 26면 다면체
  aryabhata: g => {
    add(g, cyl(0.6, 0.6, 0.7, CELLS(), 13), 0, 0.58);
    add(g, cyl(0.38, 0.6, 0.23, CELLS(), 13), 0, 1.04);
    add(g, cyl(0.6, 0.38, 0.23, CELLS(), 13), 0, 0.12);
  },
  // 로히니 RS-1: 지름 약 0.5m의 작은 다면 드럼
  "rohini-slv3": g => {
    add(g, cyl(0.26, 0.26, 0.45, CELLS(), 8), 0, 0.23);
    whips(g, 4, 0.5, 0.45, 0.26);
  },
  // 사키가케: 지름 1.4m·높이 0.7m 원통, 위에 고이득 안테나
  "sakigake-suisei": g => {
    add(g, cyl(0.7, 0.7, 0.7, CELLS(), 24), 0, 0.35);
    add(g, rod(0.4, GREY(), 0.05), 0, 0.9);
    dish(g, 0.4, 1.15);
  },
  // 오페크 1호: 높이 약 2.3m의 팔각 기둥(위가 좁다)
  "ofeq-1": g => {
    add(g, cyl(0.45, 0.6, 1.6, GOLD(), 8), 0, 0.8);
    add(g, cyl(0.2, 0.45, 0.4, GREY(), 8), 0, 1.8);
    whips(g, 2, 0.8, 1.6, 0.45);
  },
  // 우리별 1호(KITSAT-1): 35×35×67cm 상자, 위로 중력경사 붐
  "uribyol-1": g => {
    add(g, box(0.35, 0.67, 0.35, CELLS()), 0, 0.34);
    add(g, box(0.36, 0.05, 0.36, GREY()), 0, 0.03);
    add(g, rod(1.2, GREY(), 0.01), 0, 1.27);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), GREY()), 0, 1.87);
  },
  // 나일샛 101: 유로스타 2000 정지궤도 위성(상자 버스, 접힌 태양전지판, 반사판 안테나)
  "nilesat-101": g => {
    add(g, box(1.8, 2.3, 1.6, FOIL()), 0, 1.15);
    add(g, box(0.05, 2.1, 1.5, CELLS()), 0.95, 1.15);
    add(g, box(0.05, 2.1, 1.5, CELLS()), -0.95, 1.15);
    const a = dish(g, 0.9, 2.5, WHITE());
    a.rotation.x = Math.PI * 0.75;
  },
  // 아리랑 1호(KOMPSAT-1): 지름 1.3m·높이 2.3m 육각 기둥, 태양전지판 한 장
  "arirang-1": g => {
    add(g, cyl(0.68, 0.68, 2.3, FOIL(), 6), 0, 1.15);
    add(g, box(0.05, 2.0, 1.1, CELLS()), 0.72, 1.2);
    add(g, cyl(0.15, 0.2, 0.4, DARK()), 0, 2.5);
  },
  // 광명성 3호 2호기: 약 1m 상자와 태양전지판 세 장
  "kms-3-2": g => {
    add(g, box(0.9, 0.9, 0.9, FOIL()), 0, 0.45);
    for (let i = 0; i < 3; i++) {
      const p = box(0.03, 0.9, 0.7, CELLS());
      const a = (i / 3) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.48, 0.45, Math.sin(a) * 0.48);
      p.rotation.y = -a;
      g.add(p);
    }
  },
  // 팰컨 1 4차: 탑재체는 질량 모사체(RatSat) 원통
  "falcon1-flight4": g => {
    add(g, cyl(0.5, 0.55, 1.1, GREY(), 6), 0, 0.55);
  },
  // 오미드: 40cm 정육면체
  omid: g => {
    add(g, box(0.4, 0.4, 0.4, CELLS()), 0, 0.2);
    whips(g, 4, 0.5, 0.4, 0.2);
  },
  // 'Still Testing': 플래닛 큐브샛(도브) 세 기와 킥 스테이지 위의 위성들
  "electron-still-testing": g => {
    for (let i = 0; i < 3; i++) add(g, box(0.1, 0.34, 0.1, CELLS()), (i - 1) * 0.2, 0.17, 0);
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat("#d8d8d8", { metalness: 0.9, roughness: 0.15, flatShading: true })), 0, 0.85);
  },
  // 스젠 17호(창정 5호 첫 비행): 정지궤도 실험위성
  "long-march-5": g => {
    add(g, box(2.2, 3.4, 2.2, FOIL()), 0, 1.7);
    wings(g, { span: 7, width: 2.2, y: 2.0, offset: 1.3, panels: 3 });
  },
  // 차세대중형위성 1호(CAS500-1): 육각 버스와 날개 두 장
  "cas500-1": g => {
    add(g, cyl(0.85, 0.85, 1.9, FOIL(), 6), 0, 0.95);
    add(g, cyl(0.35, 0.35, 0.6, DARK()), 0, 2.2);
    wings(g, { span: 2.6, width: 1.1, y: 1.1, offset: 0.9, panels: 2 });
  },
  // 가이아: 지름 10m로 펴지는 차양(발사 때는 접힌 상태)
  gaia: g => {
    add(g, cyl(1.75, 1.75, 1.6, FOIL(), 12), 0, 0.8);
    add(g, cyl(1.9, 1.9, 0.6, CELLS(), 12), 0, 0.3);
    add(g, cyl(1.2, 1.5, 1.2, WHITE(), 12), 0, 2.2);
  },
};

export const hasSatellite = id => Object.hasOwn(BUILDERS, id);

export function buildSatellite(id) {
  const build = BUILDERS[id];
  if (!build) return null;
  const group = new THREE.Group();
  group.name = "chronicle-satellite:" + id;
  build(group);
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  group.userData.size = Math.max(size.x, size.y, size.z);
  return group;
}
