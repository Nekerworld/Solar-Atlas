// 아틀라스 5호 함선 세 종의 형태 정의(단위 m).
// 좌표: +X 오른쪽, +Y 위, -Z 기수 방향. 착륙 발판 바닥이 y = 0.
// 이 데이터 하나로 격납고 미리보기(임시 3D 모델)와 블렌더용 삼면도를 함께 만든다.
//
// 부품 종류
//   box    { p:[x,y,z], s:[폭,높이,길이], rot?:[rx,ry,rz](도) }
//   cyl    { p, r, r2?, l, axis:"x"|"y"|"z", rot? }  r = +축 쪽 반지름, r2 = -축 쪽 반지름(z축이면 기수 쪽)
//   sphere { p, s:[x,y,z 반지름] }
// 공통: m = 재질(hull·accent·dark·metal·glass·glow·navR·navG), mirror = 좌우 대칭 복제, name = 블렌더 이름 규칙

export const SHIPS = [
  {
    id: "sparrow",
    name: "스패로",
    role: "파이터",
    size: [15.2, 9.0, 5.2], // 전장·전폭·높이(m), 삼면도 생성기가 잰 값
    summary: "바늘처럼 가는 기수와 꼬리 위로 솟은 지느러미. 작고 빠르고 날카로운 실루엣이에요.",
    palette: { hull: 0x3a434d, accent: 0xe8662a, dark: 0x22282e, metal: 0x8b96a1, glass: 0x0e2a36, glow: 0x7fd8ff },
    parts: [
      { type: "cyl", p: [0, 2.2, 0.5], r: 0.9, r2: 0.7, l: 9, axis: "z", m: "hull", name: "hull" },
      { type: "cyl", p: [0, 2.2, -6.0], r: 0.7, r2: 0.06, l: 4, axis: "z", m: "hull" },
      { type: "cyl", p: [0, 2.2, -7.75], r: 0.32, r2: 0.02, l: 0.9, axis: "z", m: "accent" },
      { type: "box", p: [0, 2.9, 1.6], s: [0.8, 0.5, 4.2], m: "dark" },
      { type: "sphere", p: [0, 2.95, -2.2], s: [0.62, 0.52, 1.8], m: "glass", name: "canopy" },
      { type: "box", p: [2.3, 2.1, 0.5], s: [3.6, 0.18, 1.6], rot: [0, 25, -6], m: "hull", mirror: true },
      { type: "box", p: [3.95, 1.95, -0.3], s: [0.55, 0.22, 1.1], rot: [0, 25, -6], m: "accent", mirror: true },
      { type: "box", p: [0.85, 3.6, 3.8], s: [0.16, 2.4, 1.5], rot: [22, 0, -12], m: "hull", mirror: true },
      { type: "box", p: [1.12, 4.75, 4.27], s: [0.2, 0.3, 1.55], rot: [22, 0, -12], m: "accent", mirror: true },
      { type: "cyl", p: [1.15, 2.0, 5.0], r: 0.56, l: 3, axis: "z", m: "dark", mirror: true },
      { type: "cyl", p: [1.15, 2.0, 6.7], r: 0.62, r2: 0.52, l: 0.4, axis: "z", m: "metal", mirror: true },
      { type: "cyl", p: [1.15, 2.0, 6.95], r: 0.42, l: 0.1, axis: "z", m: "glow", mirror: true, name: "nozzle_main" },
      { type: "cyl", p: [0, 3.22, 2.6], r: 0.34, l: 0.14, axis: "y", m: "metal", name: "scanner" },
      { type: "box", p: [0, 0.8, -4], s: [0.18, 1.4, 0.18], m: "metal", name: "gear_front" },
      { type: "box", p: [0, 0.05, -4], s: [0.7, 0.1, 0.7], m: "accent", name: "gear_front_foot" },
      { type: "box", p: [1.3, 0.8, 3], s: [0.2, 1.4, 0.2], m: "metal", mirror: true, name: "gear_rear" },
      { type: "box", p: [1.3, 0.05, 3], s: [0.75, 0.1, 0.75], m: "accent", mirror: true, name: "gear_rear_foot" },
      { type: "sphere", p: [-4.35, 2.0, -0.95], s: [0.13, 0.13, 0.13], m: "navR", name: "navlight_L" },
      { type: "sphere", p: [4.35, 2.0, -0.95], s: [0.13, 0.13, 0.13], m: "navG", name: "navlight_R" },
    ],
  },
  {
    id: "tundra",
    name: "툰드라",
    role: "운반선",
    size: [22.1, 9.2, 4.9],
    summary: "넓고 납작한 판 모양 선체 아래에 이착륙 포드 3개. 묵직하게 내려앉는 화물선이에요.",
    palette: { hull: 0x8a6a32, accent: 0xe8662a, dark: 0x4a3a1c, metal: 0xa48a5a, glass: 0x0e2a36, glow: 0xfac775 },
    parts: [
      { type: "box", p: [0, 2.6, 0], s: [8, 2, 18], m: "hull", name: "hull" },
      { type: "box", p: [0, 2.6, -10], s: [6.4, 1.6, 2.4], m: "hull" },
      { type: "box", p: [0, 3.75, -6.6], s: [3.2, 0.5, 3.4], m: "hull" },
      { type: "box", p: [0, 2.95, -11.25], s: [3.4, 0.75, 0.16], rot: [-30, 0, 0], m: "glass", name: "canopy" },
      { type: "box", p: [0, 1.95, -10.9], s: [5.2, 0.6, 1.4], rot: [30, 0, 0], m: "dark" },
      { type: "box", p: [4.2, 2.6, 0], s: [0.4, 0.6, 15], m: "dark", mirror: true },
      { type: "box", p: [0, 3.66, 1.5], s: [5, 0.12, 8], m: "dark" },
      { type: "box", p: [3, 3.9, -4.5], s: [0.16, 0.5, 1.6], m: "dark", mirror: true },
      { type: "box", p: [3, 3.9, 5.5], s: [0.16, 0.5, 1.6], m: "dark", mirror: true },
      { type: "box", p: [0, 2.6, 7.4], s: [8.1, 2.06, 0.6], m: "accent" },
      { type: "cyl", p: [0, 1.25, -5], r: 1.0, l: 0.7, axis: "y", m: "dark" },
      { type: "cyl", p: [0, 0.86, -5], r: 0.7, l: 0.08, axis: "y", m: "glow", name: "nozzle_vtol" },
      { type: "cyl", p: [2.6, 1.25, 4], r: 1.0, l: 0.7, axis: "y", m: "dark", mirror: true },
      { type: "cyl", p: [2.6, 0.86, 4], r: 0.7, l: 0.08, axis: "y", m: "glow", mirror: true, name: "nozzle_vtol" },
      { type: "cyl", p: [2.4, 2.6, 9.6], r: 0.72, l: 1.4, axis: "z", m: "dark", mirror: true },
      { type: "cyl", p: [2.4, 2.6, 10.35], r: 0.5, l: 0.1, axis: "z", m: "glow", mirror: true, name: "nozzle_main" },
      { type: "cyl", p: [2.2, 3.85, 7.2], r: 0.5, l: 0.15, axis: "y", m: "metal", name: "scanner" },
      { type: "cyl", p: [-2.4, 4.3, 7.2], r: 0.05, l: 1.2, axis: "y", m: "metal" },
      { type: "box", p: [3.4, 0.85, -6], s: [0.45, 1.6, 0.45], m: "metal", mirror: true, name: "gear_front" },
      { type: "box", p: [3.4, 0.08, -6], s: [1.4, 0.16, 1.4], m: "accent", mirror: true, name: "gear_front_foot" },
      { type: "box", p: [3.4, 0.85, 6], s: [0.45, 1.6, 0.45], m: "metal", mirror: true, name: "gear_rear" },
      { type: "box", p: [3.4, 0.08, 6], s: [1.4, 0.16, 1.4], m: "accent", mirror: true, name: "gear_rear_foot" },
      { type: "sphere", p: [-4.45, 2.6, -8], s: [0.14, 0.14, 0.14], m: "navR", name: "navlight_L" },
      { type: "sphere", p: [4.45, 2.6, -8], s: [0.14, 0.14, 0.14], m: "navG", name: "navlight_R" },
    ],
  },
  {
    id: "orbiter",
    name: "오르비터",
    role: "탐사선",
    size: [16.5, 11.5, 8.8],
    summary: "작은 조종 캡슐 뒤에 거대한 원통 엔진 네 기를 묶었어요. 뒤에서 보면 압도적인 탐사선이에요.",
    palette: { hull: 0x24484a, accent: 0xe8662a, dark: 0x152a2c, metal: 0x7f9a9a, glass: 0x0e2a36, glow: 0x5dcaa5 },
    parts: [
      { type: "cyl", p: [1.6, 2.6, 3], r: 1.3, l: 9, axis: "z", m: "hull", mirror: true, name: "engine_low" },
      { type: "cyl", p: [1.6, 5.4, 3], r: 1.3, l: 9, axis: "z", m: "hull", mirror: true, name: "engine_high" },
      { type: "cyl", p: [1.6, 2.6, 0], r: 1.36, l: 0.4, axis: "z", m: "accent", mirror: true },
      { type: "cyl", p: [1.6, 5.4, 0], r: 1.36, l: 0.4, axis: "z", m: "accent", mirror: true },
      { type: "cyl", p: [1.6, 2.6, 7.85], r: 1.45, r2: 1.25, l: 0.7, axis: "z", m: "metal", mirror: true },
      { type: "cyl", p: [1.6, 5.4, 7.85], r: 1.45, r2: 1.25, l: 0.7, axis: "z", m: "metal", mirror: true },
      { type: "cyl", p: [1.6, 2.6, 8.25], r: 1.0, l: 0.1, axis: "z", m: "glow", mirror: true, name: "nozzle_main" },
      { type: "cyl", p: [1.6, 5.4, 8.25], r: 1.0, l: 0.1, axis: "z", m: "glow", mirror: true, name: "nozzle_main" },
      { type: "box", p: [0, 4, 4], s: [1.0, 1.0, 5], m: "glow", name: "core" },
      { type: "box", p: [0, 4, -1], s: [4.4, 4.4, 1.2], m: "dark" },
      { type: "cyl", p: [0, 4.1, -2.4], r: 0.9, l: 2, axis: "z", m: "dark" },
      { type: "sphere", p: [0, 4.2, -4.6], s: [1.7, 1.6, 3.0], m: "hull", name: "hull" },
      { type: "sphere", p: [0, 4.95, -5.6], s: [1.1, 0.9, 1.7], m: "glass", name: "canopy" },
      { type: "cyl", p: [0, 4.0, -7.75], r: 0.5, r2: 0.05, l: 0.9, axis: "z", m: "accent" },
      { type: "box", p: [3.9, 4, 1.5], s: [2.6, 0.2, 2.4], rot: [0, 0, 20], m: "dark", mirror: true },
      { type: "box", p: [5.1, 4.45, 1.5], s: [0.4, 0.24, 2.4], rot: [0, 0, 20], m: "accent", mirror: true },
      { type: "cyl", p: [0, 7.6, 2], r: 0.06, l: 2, axis: "y", m: "metal" },
      { type: "sphere", p: [0, 8.65, 2], s: [0.2, 0.2, 0.2], m: "accent" },
      { type: "cyl", p: [0, 6.85, 5], r: 0.6, l: 0.15, axis: "y", m: "metal", name: "scanner" },
      { type: "box", p: [0, 1.5, -4.2], s: [0.4, 2.6, 0.4], m: "metal", name: "gear_front" },
      { type: "box", p: [0, 0.08, -4.2], s: [1.2, 0.16, 1.2], m: "accent", name: "gear_front_foot" },
      { type: "box", p: [1.6, 0.72, 5], s: [0.45, 1.3, 0.45], m: "metal", mirror: true, name: "gear_rear" },
      { type: "box", p: [1.6, 0.08, 5], s: [1.2, 0.16, 1.2], m: "accent", mirror: true, name: "gear_rear_foot" },
      { type: "sphere", p: [-5.6, 4.85, 1.5], s: [0.14, 0.14, 0.14], m: "navR", name: "navlight_L" },
      { type: "sphere", p: [5.6, 4.85, 1.5], s: [0.14, 0.14, 0.14], m: "navG", name: "navlight_R" },
    ],
  },
];

export const NAV_COLORS = { navR: 0xff3b3b, navG: 0x3bff6e };

// 대칭 부품을 펼친 목록. 이름 뒤에 _L·_R을 붙인다.
export function expandParts(ship) {
  const out = [];
  for (const part of ship.parts) {
    if (!part.mirror) { out.push(part); continue; }
    const [rx = 0, ry = 0, rz = 0] = part.rot || [];
    const right = { ...part, mirror: false, name: part.name && `${part.name}_R` };
    const left = { ...part, mirror: false, name: part.name && `${part.name}_L`, p: [-part.p[0], part.p[1], part.p[2]] };
    if (part.rot) left.rot = [rx, -ry, -rz];
    out.push(right, left);
  }
  return out;
}

export function shipById(id) {
  return SHIPS.find((ship) => ship.id === id) || SHIPS[0];
}
