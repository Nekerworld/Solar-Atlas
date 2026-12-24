// 샌드박스 하단 카드 선반 카탈로그
// 질량은 M☉, 반지름은 AU. 원자료: NASA 행성 팩트시트·JPL 위성 물리량(대표값)
import { GALAXY, makeBody, SATURN_RING } from "./presets";

export const EARTH_MASS = 3.0035e-6;
export const EARTH_RADIUS = 4.2588e-5;
const SUN_RADIUS = 0.00465;
const KG = 1 / 1.989e30;
const KM = 1 / 1.496e8;

export const SHELF_CATEGORIES = ["모두", "항성", "행성", "위성", "왜소행성", "개체", "블랙홀", "고리", "은하", "내 개체", "발사"];

// [분류, kind, 이름, 질량(M☉), 반지름(AU), 색, 고리]
const earth = (m, r) => [m * EARTH_MASS, r * EARTH_RADIUS];
const sun = (m, r) => [m, r * SUN_RADIUS];
const rows = [
  ["항성", "star", "태양", ...sun(1, 1), "#ffcb84"],
  ["항성", "star", "시리우스 A", ...sun(2.06, 1.71), "#cfe0ff"],
  ["항성", "star", "프록시마 센타우리", ...sun(0.122, 0.154), "#ff9a6b"],
  ["항성", "star", "베텔게우스", ...sun(16.5, 764), "#ff8a55"],
  ["항성", "star", "시리우스 B (백색왜성)", ...sun(1.02, 0.0084), "#e6eeff"],
  ["항성", "pulsar", "펄서", 1.4, 12 * KM, "#b0baff"],
  ["행성", "planet", "수성", ...earth(0.0553, 0.383), "#a9a29a"],
  ["행성", "planet", "금성", ...earth(0.815, 0.949), "#e3c48f"],
  ["행성", "planet", "지구", ...earth(1, 1), "#71c6f1"],
  ["행성", "planet", "화성", ...earth(0.107, 0.532), "#d38867"],
  ["행성", "planet", "목성", ...earth(317.8, 11.21), "#d7b99a"],
  ["행성", "planet", "토성", ...earth(95.2, 9.45), "#e6d3a3", SATURN_RING],
  ["행성", "planet", "천왕성", ...earth(14.5, 4.01), "#a8e1e8"],
  ["행성", "planet", "해왕성", ...earth(17.1, 3.88), "#5d86e0"],
  ["위성", "moon", "달", ...earth(0.0123, 0.273), "#cdc8bc"],
  ["위성", "moon", "이오", ...earth(0.015, 0.286), "#e8d77a"],
  ["위성", "moon", "유로파", ...earth(0.008, 0.245), "#d9cdb5"],
  ["위성", "moon", "가니메데", ...earth(0.025, 0.413), "#a89f92"],
  ["위성", "moon", "칼리스토", ...earth(0.018, 0.378), "#7f7568"],
  ["위성", "moon", "타이탄", ...earth(0.0225, 0.404), "#d9a85a"],
  ["위성", "moon", "트리톤", ...earth(0.00359, 0.212), "#d8cfc8"],
  ["위성", "moon", "포보스", 1.066e16 * KG, 11.1 * KM, "#8a7f74"],
  ["왜소행성", "planet", "명왕성", ...earth(0.0022, 0.186), "#d9c2a5"],
  ["왜소행성", "planet", "에리스", ...earth(0.0028, 0.183), "#e8e4dd"],
  ["왜소행성", "planet", "하우메아", ...earth(0.00067, 0.12), "#e5e2dc"],
  ["왜소행성", "planet", "마케마케", ...earth(0.0005, 0.112), "#d6a37f"],
  ["왜소행성", "planet", "세레스", ...earth(0.00016, 0.074), "#9a948b"],
  ["개체", "comet", "핼리 혜성", 2.2e14 * KG, 5.5 * KM, "#a2e7e0"],
  ["개체", "comet", "베스타", 2.59e20 * KG, 262.7 * KM, "#b7aa98"],
  ["개체", "comet", "베누", 7.3e10 * KG, 0.245 * KM, "#7d756d"],
  ["개체", "comet", "아포피스", 6.1e10 * KG, 0.17 * KM, "#8b8378"],
  // 가상의 고리 행성: 로슈 한계(주천체 반지름의 약 2.5배) 안쪽에 고리를 둔다
  ["고리", "planet", "고리 두른 지구형 행성", ...earth(1, 1), "#7fb2d6", { ...SATURN_RING, profile: null, inner: 1.35, outer: 2.2, color: "#cbb9a6" }],
  ["고리", "planet", "고리 두른 얼음 행성", ...earth(8, 2.3), "#bfe0ec", { ...SATURN_RING, profile: null, inner: 1.6, outer: 2.6, color: "#dcecf4", normal: [0.5, 0.82, 0.28] }],
  ["블랙홀", "blackHole", "항성 블랙홀", 10, 29.5 * KM, "#322650"],
  ["블랙홀", "blackHole", "중간질량 블랙홀", 1000, 2950 * KM, "#3b2a63"],
];

export const shelfCards = rows.map(([category, kind, name, mass, radius, color, ring]) => ({
  ...makeBody(null, kind, undefined, undefined, { name, mass, radius }), color, category, ...(ring ? { ring: structuredClone(ring) } : {}),
}));

// 별 입자 구름(GPU)을 거느린 카드. 은하는 한눈에 담기게 줄인 모형이다
const cloudCard = (category, kind, name, body) => ({ ...makeBody(null, kind, undefined, undefined, { name, ...structuredClone(body) }), category });
shelfCards.push(
  cloudCard("고리", "star", "먼지 원반 항성", { color: "#ffcb84",
    cloud: { type: "ring", inner: 0.5, outer: 3.6, thickness: 0.012, normal: [0, 1, 0], seed: 31, color: "#d9b48a" } }),
  cloudCard("은하", "blackHole", "나선은하", GALAXY),
  cloudCard("은하", "blackHole", "타원은하", { ...GALAXY, mass: 5, halo: 0.5, color: "#ffd9ae",
    cloud: { type: "elliptical", inner: 0.02, outer: 2.2, normal: [0, 1, 0], seed: 41 } }),
  cloudCard("은하", "blackHole", "왜소은하", { ...GALAXY, mass: 0.35, halo: 0.16, cloud: { ...GALAXY.cloud, outer: 0.7, seed: 51 } }),
);

// 발사 분류: 던지기 좋은 작은 천체(위성·개체)를 발사 모드로 놓는다
export function cardsFor(category, saved) {
  if (category === "모두") return shelfCards;
  if (category === "내 개체") return saved;
  if (category === "고리") return shelfCards.filter(card => card.ring || card.category === "고리");
  if (category === "발사") return shelfCards.filter(card => card.category === "개체" || card.category === "위성");
  return shelfCards.filter(card => card.category === category);
}

// "위성 추가": 행성 이름별 실제 주요 위성 [이름, 궤도 장반경(km), 질량(kg), 반지름(km), 역행?]
// 원자료: JPL 위성 평균 궤도 요소·물리량
export const KNOWN_MOONS = {
  지구: [["달", 384400, 7.342e22, 1737.4]],
  화성: [["포보스", 9376, 1.0659e16, 11.27], ["데이모스", 23463, 1.4762e15, 6.2]],
  목성: [["이오", 421700, 8.93e22, 1821.6], ["유로파", 671034, 4.8e22, 1560.8],
    ["가니메데", 1070412, 1.4819e23, 2634.1], ["칼리스토", 1882709, 1.0759e23, 2410.3]],
  토성: [["미마스", 185539, 3.75e19, 198.2], ["엔셀라두스", 237948, 1.08e20, 252.1], ["테티스", 294619, 6.17e20, 531.1],
    ["디오네", 377396, 1.095e21, 561.4], ["레아", 527108, 2.307e21, 763.8], ["타이탄", 1221870, 1.3452e23, 2574.7],
    ["이아페투스", 3560820, 1.806e21, 734.5]],
  천왕성: [["미란다", 129390, 6.4e19, 235.8], ["아리엘", 191020, 1.25e21, 578.9], ["움브리엘", 266000, 1.27e21, 584.7],
    ["티타니아", 435910, 3.4e21, 788.4], ["오베론", 583520, 3.08e21, 761.4]],
  해왕성: [["트리톤", 354759, 2.14e22, 1353.4, true]],
  명왕성: [["카론", 19591, 1.586e21, 606]],
};
export function knownMoons(name) {
  return (KNOWN_MOONS[name] ?? []).map(([moonName, a, mass, radius, retrograde]) =>
    ({ name: moonName, distance: a * KM, mass: mass * KG, radius: radius * KM, retrograde: Boolean(retrograde) }));
}
