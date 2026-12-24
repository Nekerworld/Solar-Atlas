// 제네시스 선택기의 배치.
// 배경은 왼쪽 위(우주의 시작)에서 오른쪽 아래(우주의 끝)로 팽창하는 우주(깔때기)이고, 모든 이야기는 그 안에 놓인다.
// 연결선은 없다. 서로 이어지는 이야기(태양-태양계, 은하-우주의 끝)는 가까이 둔다.
// 자리는 깔때기 좌표로 정한다: s(0 꼭짓점 → 1 우주의 끝, 시간 축)와 k(-1 위쪽 가장자리 → 1 아래쪽 가장자리).
export const CATEGORY = {
  cosmos: { label: "우주", color: "#7fa8ff" },
  galaxy: { label: "은하", color: "#b48cff" },
  star: { label: "별", color: "#fd9a4a" },
  planet: { label: "행성계", color: "#5bd08a" },
  remnant: { label: "잔해", color: "#ff7aa8" },
  end: { label: "우주", color: "#9aa3b5" },
};

// 깔때기: 안전 영역 % 기준 꼭짓점·끝과 폭. 컴포넌트도 같은 값으로 배경을 그린다.
export const FUNNEL = { from: { x: 6, y: 9 }, to: { x: 90, y: 88 }, width: 0.36 };
export const spread = t => 0.6 * (1 - Math.exp(-9 * t)) + 0.4 * t * t * t;
// 노드 % 계산에 쓰는 기준 안전 영역(1440×900 화면)
const REF = { w: 1312, h: 740 };

// order: 좁은 화면(세로)에서의 순서
// label: 갈래 이름(크게). 있으면 대표(name, 없으면 이야기 제목)가 그 밑에 작게 붙는다
const PLACES = [
  { story: "cosmic-dawn", cat: "cosmos", s: 0, k: 0, size: "lg" },
  // 시작과 끝 사이 일곱 이야기는 시간 축을 따라 고르게 놓고, 축 위(별 갈래)·아래(태양 → 태양계 → 쌍성)로 번갈아 둔다
  { story: "proxima", cat: "star", s: 0.22, k: -0.5, label: "적색왜성" },
  { story: "sun", cat: "star", s: 0.33, k: 0.5, label: "태양형 별" },
  { story: "betelgeuse", cat: "star", s: 0.43, k: -0.46, label: "무거운 별" },
  { story: "solar-system", cat: "planet", s: 0.52, k: 0.52 },
  { story: "eta-carinae", cat: "star", s: 0.63, k: -0.4, label: "극대질량 별" },
  { story: "binary", cat: "star", s: 0.73, k: 0.44, label: "쌍성계", name: "시리우스 · 알골\n북쪽왕관자리 T · GW170817" }, // 두 줄로
  { story: "galaxies", cat: "galaxy", s: 0.85, k: -0.34 },
  // 우주의 끝은 화면 오른쪽 아래, 도감·설정 버튼 사이 위에 붙는다(음악 플레이어가 펼쳐지는 자리를 피해). 깔때기 입구도 그 자리로 맞춘다
  { story: "cosmic-end", cat: "end", s: 1, k: 0, size: "lg", dock: true },
];

function place(s, k) {
  const ax = FUNNEL.from.x / 100 * REF.w, ay = FUNNEL.from.y / 100 * REF.h;
  const bx = FUNNEL.to.x / 100 * REF.w, by = FUNNEL.to.y / 100 * REF.h;
  const L = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / L, uy = (by - ay) / L;
  const w = k * FUNNEL.width * L * spread(s);
  return { x: (ax + ux * s * L - uy * w) / REF.w * 100, y: (ay + uy * s * L + ux * w) / REF.h * 100 };
}

export const NODES = PLACES.map((n, i) => ({ size: "md", ...n, order: i, ...place(n.s, n.k) }));
