// Chronicle 첫 화면의 git graph 배치.
// 가로축은 시간(임무마다 고유한 열), 세로축은 레인(국가·계획·발사체 계열).
// - 레인 안의 임무는 순서대로 이어진다(커밋 줄기).
// - 여러 레인에 속한 임무(공동 임무)는 주 레인에 놓이고 다른 레인 줄기가 그 노드로 합류한다(병합).
// - heritage는 레인을 건너는 계승선으로 그린다.

export const graphAxes = [
  { id: "country", label: "국가" },
  { id: "program", label: "임무" },
  { id: "family", label: "발사체" },
];

// 국가 레인 색(전략 게임의 국가색을 바탕으로). 소련/러시아 레인은 1991년 소련 해체 뒤 러시아 색으로 바뀐다.
export const COUNTRY_COLORS = { su: "#EF4444", us: "#3B82F6", spacex: "#E2E8F0", eu: "#FACC15", ca: "#FB7185", jp: "#D946EF", cn: "#F97316", in: "#22C55E", kr: "#22D3EE", other: "#A78BFA" };
export const RUSSIA_COLOR = "#84CC16";
export const SOVIET_END = "1991-12-26";
// 그라데이션 구간(연도): 소련 해체 앞뒤
export const SOVIET_FADE = [1991.3, 1992.5];
// 소련 해체일 당일까지는 소련 색, 그 뒤 날짜는 러시아 색(임무·사건 공통)
export const laneColorAt = (key, date) => (key === "su" && date > SOVIET_END ? RUSSIA_COLOR : COUNTRY_COLORS[key]);
export const LANE_COLORS = ["#1f8fff", "#e8258e", "#f0900f", "#22c55e", "#a23cf0", "#22c7d6", "#f5c518", "#ff5c5c", "#8bd450", "#ff8ad8"];

const COUNTRY_ORDER = ["su", "us", "spacex", "eu", "ca", "jp", "cn", "in", "kr", "other"];
const COUNTRY_NAMES = { su: "소련/러시아", us: "미국", spacex: "스페이스X (미국)", eu: "유럽", ca: "캐나다", jp: "일본", cn: "중국", in: "인도", kr: "대한민국", other: "기타" };
// 소련과 러시아는 한 레인으로, ESA 이전 유럽 각국(나치 독일·프랑스·영국)은 유럽 레인으로 묶는다
export const PRE_ESA = new Set(["de", "ger", "fr", "gb"]);
// 레인을 따로 두기엔 임무가 적은 나라는 '기타 국가' 레인에 모은다
export const MINOR = new Set(["ae", "il", "ir", "kp", "eg", "ch"]);
export const laneCountry = code => (code === "ru" ? "su" : PRE_ESA.has(code) ? "eu" : MINOR.has(code) ? "other" : code);
// 묶인 레인 안에서 국기·국가명을 노드 아래에 따로 보여 줄 나라
export const nationalTag = mission => mission.countries.find(code => PRE_ESA.has(code) || MINOR.has(code)) ?? null;
// 스페이스X 자체 임무는 미국에서 떼어 별도 레인에, NASA와 함께한 임무는 두 레인 합동으로 둔다
const SPACEX_OWN = new Set(["falcon9-landing", "falcon-heavy-demo", "starship-ift5", "inspiration4", "falcon1-flight4"]);
const SPACEX_JOINT = new Set(["crew-dragon-demo2", "dragon-c2"]);
// 스페이스X 외 민간 기업은 '기타' 레인에 로고와 "회사 (국가)" 이름으로 표시한다
export const OTHER_COMPANIES = {
  "new-shepard-ns16": { logo: "blueorigin", name: "블루 오리진 (미국)", aspect: 479 / 230 },
  "unity-22": { logo: "virgingalactic", name: "버진 갤럭틱 (미국)", aspect: 486 / 173 },
  "electron-still-testing": { logo: "rocketlab", name: "로켓랩 (미국·뉴질랜드)", aspect: 476 / 73 },
};
function countryCodes(mission) {
  if (OTHER_COMPANIES[mission.id]) return ["other"];
  const codes = mission.countries.map(laneCountry);
  if (SPACEX_OWN.has(mission.id)) return codes.map(code => (code === "us" ? "spacex" : code));
  if (SPACEX_JOINT.has(mission.id)) return [...codes, "spacex"];
  return codes;
}

export function lanesOf(mission, axis) {
  if (axis === "country") return [...new Set(countryCodes(mission))].sort((a, b) => COUNTRY_ORDER.indexOf(a) - COUNTRY_ORDER.indexOf(b));
  const value = mission.lineage?.[axis];
  return [value ?? (axis === "program" ? "개별 임무" : "기타")];
}

function laneLabel(key, axis) {
  return axis === "country" ? COUNTRY_NAMES[key] ?? key : key;
}

const years = date => {
  const d = new Date(date + (date.length === 10 ? "T00:00:00Z" : "Z"));
  return d.getUTCFullYear() + (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / (365.25 * 864e5);
};

// 시간 → x: 임무 날짜 사이를 압축(빈 시대는 좁게, 몰린 시기는 최소 간격 보장)
// extras(우주사 사건)도 자기 열을 받되, 사건이 낀 간격은 좁게(lightGap) 잡는다
export function columnLayout(missions, { minGap = 132, maxGap = 250, unit = 34, lightGap = 92, extras = [] } = {}) {
  const sorted = [...missions, ...extras.map(e => ({ ...e, light: true }))].sort((a, b) => a.timelineDate.localeCompare(b.timelineDate));
  const anchors = [];
  let x = 0;
  sorted.forEach((mission, i) => {
    const t = years(mission.timelineDate);
    if (i) {
      const light = mission.light || anchors.at(-1).light;
      const min = light ? lightGap : minGap;
      // 맨 앞의 외톨이 사건(쥘 베른 등)은 빈 세월을 건너뛰고 바로 옆에 붙인다
      if (i === 1 && light) { x += lightGap; anchors.push({ id: mission.id, t, x, light: !!mission.light }); return; }
      x += Math.min(maxGap, Math.max(min, unit * Math.sqrt(Math.max(0, t - anchors.at(-1).t)) + min * 0.6));
    }
    anchors.push({ id: mission.id, t, x, light: !!mission.light });
  });
  const toX = date => {
    const t = typeof date === "number" ? date : years(date);
    if (t <= anchors[0].t) return anchors[0].x - (anchors[0].t - t) * 4;
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1];
      const b = anchors[i];
      if (t <= b.t) return b.t === a.t ? b.x : a.x + (b.x - a.x) * (t - a.t) / (b.t - a.t);
    }
    const last = anchors.at(-1);
    return last.x + (t - last.t) * 18;
  };
  return { columns: new Map(anchors.map(a => [a.id, a.x])), toX, width: anchors.at(-1).x, anchors };
}

export function buildGraph(missions, axis, today = 2026.92, extras = []) {
  const layout = columnLayout(missions, { extras });
  const laneKeys = [];
  const members = new Map();
  for (const mission of [...missions].sort((a, b) => a.timelineDate.localeCompare(b.timelineDate))) {
    for (const key of lanesOf(mission, axis)) {
      if (!members.has(key)) { members.set(key, []); laneKeys.push(key); }
      members.get(key).push(mission);
    }
  }
  // 레인 순서: 첫 임무 시각 순, 단 국가 축은 고정 순서
  if (axis === "country") laneKeys.sort((a, b) => COUNTRY_ORDER.indexOf(a) - COUNTRY_ORDER.indexOf(b));
  const lanes = laneKeys.map((key, index) => ({ key, label: laneLabel(key, axis), index, flag: axis === "country" ? (key === "other" ? "world" : key) : null, color: (axis === "country" && COUNTRY_COLORS[key]) || LANE_COLORS[index % LANE_COLORS.length] }));
  const laneIndex = new Map(lanes.map(lane => [lane.key, lane.index]));
  const nodes = missions.map(mission => {
    const keys = lanesOf(mission, axis);
    const lane = laneIndex.get(keys[0]);
    const end = mission.lineage?.end;
    return {
      id: mission.id, mission, lane, color: axis === "country" ? laneColorAt(lanes[lane].key, mission.timelineDate) ?? lanes[lane].color : lanes[lane].color, x: layout.columns.get(mission.id),
      endX: end === null ? layout.toX(today) : end ? layout.toX(end) : null,
      ongoing: end === null, extraLanes: keys.slice(1).map(key => laneIndex.get(key)),
    };
  });
  const byId = new Map(nodes.map(node => [node.id, node]));
  const edges = [];
  for (const lane of lanes) {
    const list = members.get(lane.key).map(mission => byId.get(mission.id));
    lane.start = list[0].x;
    lane.first = list[0].id;
    lane.end = list.at(-1).x;
    // 그 나라의 우주사 사건이 첫 임무보다 앞서거나 마지막 임무보다 뒤면 레인 줄기를 그 사건까지 늘린다
    for (const extra of extras) {
      // 나라가 없는 국제 사건(우주조약 등)은 '기타' 레인에 속한다
      if (laneCountry(extra.country ?? "other") !== lane.key || axis !== "country") continue;
      const x = layout.columns.get(extra.id);
      if (x < lane.start) { lane.start = x; lane.lead = x; }
      if (x > lane.end) { lane.end = x; lane.tail = x; }
    }
    for (let i = 1; i < list.length; i++) {
      edges.push({ kind: "lane", from: list[i - 1].id, to: list[i].id, lane: lane.index, color: lane.color,
        fromLane: list[i - 1].lane === lane.index ? lane.index : lane.index, toLane: list[i].lane });
    }
  }
  for (const node of nodes) {
    for (const extra of node.extraLanes) {
      edges.push({ kind: "merge", from: node.id, to: node.id, lane: extra, color: lanes[extra].color, fromLane: extra, toLane: node.lane });
    }
    for (const parent of node.mission.lineage?.heritage ?? []) {
      const source = byId.get(parent);
      if (source) edges.push({ kind: "heritage", from: source.id, to: node.id, color: node.color, fromLane: source.lane, toLane: node.lane });
    }
  }
  // 타임라인은 마지막 노드(진행 중 막대 포함)에서 끝난다
  layout.width = Math.max(layout.width, ...nodes.map(node => node.endX ?? node.x));
  return { lanes, nodes, edges, layout };
}

// 배경 시대 구간(연도)
export const ERAS = [
  { label: "선구자들의 시대", from: 1865.7, to: 1957.76 },
  { label: "우주 경쟁의 시대", from: 1957.76, to: 1975.55 },
  { label: "우주정거장과 행성 탐사의 시대", from: 1975.55, to: 1998.89 },
  { label: "국제 협력의 시대", from: 1998.89, to: 2010 },
  { label: "신흥국과 민간 분야의 시대", from: 2010, to: 2100 },
];

// 우주 경쟁의 '최초' 기록(임무 id → 문구)
export const FIRSTS = {
  "sputnik-1": "최초 인공위성",
  "luna-2": "최초 달 도달",
  "luna-3": "최초 달 뒷면 사진",
  "vostok-1": "최초 유인 비행",
  "mariner-4": "최초 화성 근접 촬영",
  "voskhod-2": "최초 우주유영",
  "luna-9": "최초 달 연착륙",
  "apollo-8-earthrise": "최초 유인 달 궤도",
  "apollo-11": "최초 유인 달 착륙",
  "venera-7": "최초 다른 행성 착륙",
  "salyut-1": "최초 우주정거장",
  "voyager-1": "최초 성간우주 진입",
  "falcon9-landing": "최초 궤도 로켓 재사용 회수",
  "new-horizons-pluto": "최초 명왕성 탐사",
  "change-4": "최초 달 뒷면 착륙",
  "chandrayaan-3": "최초 달 남극 착륙",
  goddard: "최초 액체연료 로켓",
  "sputnik-2": "최초 우주 궤도 포유류",
  "vostok-6": "최초 여성 우주인",
  mir: "최초 모듈형 정거장",
  stardust: "최초 혜성 표본",
  hayabusa: "최초 소행성 표본",
  "rosetta-philae": "최초 혜성 착륙",
  perseverance: "최초 외계 동력비행",
  "change-6": "최초 달 뒷면 표본",
  "starship-ift5": "최초 부스터 포획",
  "falcon1-flight4": "최초 민간 로켓 궤도",
  "dragon-c2": "최초 민간 우주선 ISS 도킹",
};

// 나라별 '최초' 기록(은색 실선 고리). 세계 최초와 겹치면 위로 쌓아 둘 다 보여 준다
export const NATIONAL_FIRSTS = {
  "explorer-1": "미국 최초 인공위성",
  "freedom-7": "미국 최초 유인 비행",
  asterix: "프랑스 최초 인공위성",
  ohsumi: "일본 최초 인공위성",
  "dfh-1": "중국 최초 인공위성",
  prospero: "영국 최초 자력 위성",
  aryabhata: "인도 최초 인공위성",
  "rohini-slv3": "인도 최초 자력 발사",
  "ofeq-1": "이스라엘 최초 자력 위성",
  "uribyol-1": "한국 최초 인공위성",
  "shenzhou-5": "중국 최초 유인 비행",
  "chandrayaan-1": "인도 최초 달 탐사",
  omid: "이란 최초 자력 위성",
  "naro-3": "한국 최초 우주발사체",
  mangalyaan: "인도 최초 화성 탐사",
  "change-3": "중국 최초 달 착륙",
  hope: "UAE 최초 화성 탐사",
  "tianwen-1": "중국 최초 화성 착륙",
  "nuri-2": "한국 최초 독자 발사체 궤도",
  danuri: "한국 최초 달 탐사",
  slim: "일본 최초 달 착륙",
  "sts-1": "미국 최초 재사용 우주선",
  "apollo-11": "미국 최초 유인 달 착륙",
};

// 노드 색상 기준(레인은 항상 국가)
// 임무(계획) 정보는 발사체 격납고 안에서 함께 보여 준다
export const colorModes = [
  { id: "country", label: "타임라인" },
  { id: "family", label: "발사체 격납고" },
];
export const colorKey = (mission, mode) => mission.lineage?.[mode] ?? (mode === "program" ? "개별 임무" : "기타");
