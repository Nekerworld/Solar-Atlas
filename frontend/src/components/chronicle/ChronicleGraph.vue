<script setup>
import { atlasLinkRequest } from "../../data/viewMode";
// 크로니클 첫 화면: 국가 스윔레인 위에 시대 구간과 우주 경쟁의 '최초' 기록을 겹쳐 보여 준다.
// 임무·발사체는 레인이 아니라 노드 색상과 필터로 구분한다.
import TimelineSky from "./TimelineSky.vue";
import { chromeHidden, viewMode } from "../../data/viewMode";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { MILESTONES } from "../../data/chronicle/milestones";
import LauncherHangar from "./LauncherHangar.vue";
import { milestoneVideo, missionVideo } from "../../data/chronicle/videos";
import { canFlyMission, launchSky, openLaunchSky, openMissionFlight } from "../../data/modeLinks";
import { buildGraph, colorKey, colorModes, ERAS, FIRSTS, LANE_COLORS, lanesOf, laneCountry, NATIONAL_FIRSTS, laneColorAt, nationalTag, OTHER_COMPANIES, SOVIET_FADE } from "../../utils/chronicleGraph";
const FLAG_BASE = `${import.meta.env.BASE_URL}data/chronicle/flags/`;
// 소련/러시아 레인은 두 국기를 반씩 보여 준다
const SPACEX_LOGO = `${import.meta.env.BASE_URL}data/chronicle/history/spacex.svg`;
const flagFiles = key => (key === "su" ? ["su-emblem", "ru"] : [key]); // su-emblem: 소련 국기에서 낫과 망치·별 부분만 자른 것

const props = defineProps({
  missions: { type: Array, required: true },
  countries: { type: Object, required: true },
  focusId: { type: String, default: null },
  highlight: { type: Array, default: null },
});
// 바깥(유니버스 콜아웃)에서 받은 강조 목록. 다른 곳을 누르면 풀린다
const spotlight = ref(props.highlight?.length ? new Set(props.highlight) : null);
watch(() => props.highlight, list => {
  spotlight.value = list?.length ? new Set(list) : null;
  colorMode.value = "country";
  if (list?.length) nextTick(() => scrollToNode(list[0]));
});
const emit = defineEmits(["open"]);

const axis = "country";
const colorMode = ref("country");
const hangar = computed(() => colorMode.value === "family");
const hangarQuery = ref("");
// 아틀라스 답변의 발사체 링크: 격납고(계열 보기)를 연다. 고르는 일은 격납고가 한다.
watch(() => atlasLinkRequest.hangar, request => { if (request) colorMode.value = "family"; }, { immediate: true });
// 임무 강조 요청이 오면 격납고에서 그래프로 돌아와 강조된 임무가 보이게 한다.
watch(() => props.highlight, list => { if (list?.length && colorMode.value === "family") colorMode.value = "country"; });
const picked = ref(null);
const query = ref("");
const hovered = ref(null);
const scroller = ref(null);
const areaHeight = ref(600);
const area = ref(null);
const TOP = 64; // 사건 줄을 레인으로 옮겨 위쪽 여백을 줄였다
// 하단에 비워 두는 높이: 모드 다이얼에 마우스를 올리면 다이얼 위에 뜨는 모드 이름·설명 바로 위까지 레인을 채운다
// (다이얼 위치를 재서 맞춘다. 못 재면 기본값)
const MODE_TEXT_H = 97; // 다이얼 윗변에서 호버 문구 윗변까지
const bottomUI = ref(276);
function measureBottom() {
  const box = scroller.value?.getBoundingClientRect();
  const dial = document.querySelector(".mode-switch")?.getBoundingClientRect();
  if (!box || !dial?.height) return;
  bottomUI.value = Math.max(60, box.bottom - (dial.top - MODE_TEXT_H) + 4);
}
const LEFT = 150;
const scrollTop = ref(0);
const scrollLeft = ref(0);
// 사건도 타임라인의 열로 끼워 넣어 임무·다른 사건과 겹치지 않게 한다(정확한 날짜는 툴팁에)
const msId = item => `ms:${item.date}:${item.short}`;
const graph = computed(() => buildGraph(props.missions, axis, undefined, MILESTONES.map(item => ({ id: msId(item), timelineDate: item.date, country: item.country }))));
// 국가 축은 국기 때문에 칸이 커야 하고, 레인이 많은 임무·발사체 축은 화면 높이에 다 들어오게 줄인다
const LANE_H = computed(() => {
  // 마지막 레인 아래 라벨(약 42px)까지 호버 문구 위에 들어오게, 남는 높이는 레인 사이로 나눈다
  const fit = (areaHeight.value - TOP - bottomUI.value - 42) / Math.max(1, graph.value.lanes.length - 0.5);
  return Math.max(46, Math.min(160, fit));
});
const width = computed(() => graph.value.layout.width + LEFT + 90);
const height = computed(() => TOP + graph.value.lanes.length * LANE_H.value + 60);
const laneY = lane => TOP + lane * LANE_H.value + LANE_H.value / 2;
const X = x => LEFT + x;
const nodeById = computed(() => new Map(graph.value.nodes.map(node => [node.id, node])));

const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
const matches = computed(() => {
  const q = normalize(query.value);
  if (!q) return spotlight.value;
  return new Set(props.missions.filter(m => [m.title, m.subtitle, m.year, ...(m.aliases ?? []), m.lineage?.launcher ?? "", m.lineage?.program ?? ""]
    .some(text => normalize(String(text)).includes(q))).map(m => m.id));
});

// 마우스를 올린 임무의 계보(조상·후손)
const related = computed(() => {
  if (!hovered.value) return null;
  const set = new Set([hovered.value]);
  const byId = new Map(props.missions.map(m => [m.id, m]));
  const up = id => (byId.get(id)?.lineage?.heritage ?? []).forEach(p => { if (!set.has(p)) { set.add(p); up(p); } });
  const down = id => props.missions.forEach(m => { if (m.lineage?.heritage?.includes(id) && !set.has(m.id)) { set.add(m.id); down(m.id); } });
  up(hovered.value);
  down(hovered.value);
  return set;
});
// 색상 기준(임무·발사체)별 범례와 색
const legend = computed(() => {
  if (colorMode.value === "country" || hangar.value) return [];
  const keys = [];
  for (const m of [...props.missions].sort((a, b) => a.timelineDate.localeCompare(b.timelineDate))) {
    const key = colorKey(m, colorMode.value);
    if (!keys.includes(key)) keys.push(key);
  }
  const count = key => props.missions.filter(m => colorKey(m, colorMode.value) === key).length;
  // 임무가 하나뿐인 분류는 '기타' 하나로 묶는다
  const many = keys.filter(key => count(key) > 1);
  const rest = keys.filter(key => count(key) === 1);
  const items = many.map((key, i) => ({ key, members: [key], color: LANE_COLORS[i % LANE_COLORS.length], count: count(key) }));
  if (rest.length) items.push({ key: OTHER, members: rest, color: "#8a94a8", count: rest.length });
  return items;
});
const OTHER = "기타";
const groupOf = mission => {
  const key = colorKey(mission, colorMode.value);
  return legend.value.find(item => item.members.includes(key))?.key ?? OTHER;
};
const legendColor = computed(() => new Map(legend.value.map(item => [item.key, item.color])));
const nodeColor = node => (colorMode.value === "country" ? node.color : legendColor.value.get(groupOf(node.mission)));
const pickedOut = id => picked.value && groupOf(nodeById.value.get(id).mission) !== picked.value;
watch(colorMode, () => { picked.value = null; });
const dimmed = id => (related.value && !related.value.has(id)) || (matches.value && !matches.value.has(id)) || pickedOut(id);
const eraBands = computed(() => ERAS.map((era, i) => {
  const x0 = X(graph.value.layout.toX(era.from));
  const x1 = X(graph.value.layout.toX(era.to));
  return { ...era, x: x0, w: x1 - x0, odd: i % 2 === 1 };
}));

const years = computed(() => {
  const ticks = [];
  let lastX = -1e9;
  for (let y = 1900; y <= 2030; y += 1) {
    const x = graph.value.layout.toX(y);
    if (x > graph.value.layout.width + 20) break;
    const step = y % 10 === 0 ? 0 : y % 5 === 0 ? 70 : 150;
    if (y % 10 !== 0 && x - lastX < step) continue;
    if (x - lastX < 46) continue;
    ticks.push({ y, x: X(x), major: y % 10 === 0 });
    lastX = x;
  }
  return ticks;
});

// 합동 임무는 사선 합류선 대신, 참여국 레인을 세로로 잇는 막대와 레인마다의 점으로 보여 준다
const joints = computed(() => graph.value.nodes.filter(node => node.extraLanes.length).map(node => {
  const ys = [node.lane, ...node.extraLanes].map(laneY);
  return { id: node.id, x: NX(node), y0: Math.min(...ys), y1: Math.max(...ys) };
}));
// 레인 선 색: 소련/러시아 레인은 1991년 부근에서 적색→러시아 녹색 그라데이션
const laneStroke = laneIndex => (graph.value.lanes[laneIndex]?.key === "su" ? "url(#su-ru-fade)" : graph.value.lanes[laneIndex]?.color);
const suFade = computed(() => ({ x1: X(graph.value.layout.toX(SOVIET_FADE[0])), x2: X(graph.value.layout.toX(SOVIET_FADE[1])) }));
const drawnEdges = computed(() => graph.value.edges.filter(edge => edge.kind !== "merge"));
// 다른 레인을 잇는 계승선: 소련→러시아 레인처럼 출발 노드 색에서 도착 노드 색으로 자연스럽게 바뀐다
const heritageGradients = computed(() => {
  const out = new Map();
  drawnEdges.value.forEach((edge, i) => {
    if (edge.kind !== "heritage") return;
    const a = nodeById.value.get(edge.from);
    const b = nodeById.value.get(edge.to);
    if (!a || !b || a.lane === b.lane) return;
    const from = nodeColor(a), to = nodeColor(b);
    if (!from || !to || from === to) return;
    out.set(i, { id: `heritage-fade-${i}`, x1: X(a.x), y1: laneY(a.lane), x2: X(b.x), y2: laneY(b.lane), from, to });
  });
  return out;
});
const edgeStroke = (edge, i) => {
  if (edge.kind === "lane") return laneStroke(edge.lane);
  const fade = heritageGradients.value.get(i);
  return fade ? `url(#${fade.id})` : edge.color;
};
// 첫 임무보다 앞선(또는 마지막보다 뒤인) 사건까지 레인 줄기를 잇는 구간
const laneExtensions = computed(() => graph.value.lanes.flatMap(lane => {
  const list = graph.value.nodes.filter(node => node.lane === lane.index || node.extraLanes.includes(lane.index)).map(node => node.x);
  const out = [];
  if (lane.lead !== undefined) out.push({ key: `${lane.key}:lead`, x0: lane.lead, x1: Math.min(...list), y: laneY(lane.index), lane: lane.index, color: lane.color });
  if (lane.tail !== undefined) out.push({ key: `${lane.key}:tail`, x0: Math.max(...list), x1: lane.tail, y: laneY(lane.index), lane: lane.index, color: lane.color });
  return out;
}));
// 레인의 마지막 임무·사건 뒤로는 오늘(2026년 12월)까지 서서히 사라지는 꼬리
const TODAY = 2026.92;
const laneFades = computed(() => graph.value.lanes.map(lane => {
  const x0 = X(lane.end), x1 = X(graph.value.layout.toX(TODAY));
  return x1 - x0 > 4 ? { key: lane.key, id: `lane-fade-${lane.key}`, x0, x1, y: laneY(lane.index), color: laneColorAt(lane.key, "2100-01-01") ?? lane.color } : null;
}).filter(Boolean));
// 계승선 툴팁: 무엇이 무엇으로 이어졌는지 한 줄 설명
const hoveredEdge = ref(null);
// 마우스를 올린 임무·사건이 속한 나라 레인(공동 임무는 참여국 모두)
const activeLanes = computed(() => {
  if (hovered.value) { const node = nodeById.value.get(hovered.value); return node ? new Set(lanesOf(node.mission, "country")) : null; }
  if (hoveredMs.value) return new Set([laneCountry(hoveredMs.value.country ?? "other")]);
  return null;
});
function heritageText(a, b) {
  const la = a.lineage ?? {};
  const lb = b.lineage ?? {};
  const parts = [];
  if (la.program && la.program === lb.program) parts.push(`같은 '${lb.program}'의 다음 임무로`);
  if (la.family && la.family === lb.family) parts.push(`같은 ${lb.family} 발사체를 쓰며`);
  const cross = !a.countries.some(code => b.countries.includes(code));
  const lead = parts.length ? `${parts.join(", ")} ` : cross ? "나라를 넘어 " : "";
  return `${lead}${a.title}에서 쌓은 기술과 경험을 이어받은 임무입니다.`;
}
function hoverEdge(edge, event) {
  if (edge.kind !== "heritage") return;
  clearTimeout(hideTimer);
  hovered.value = null;
  hoveredMs.value = null;
  const a = nodeById.value.get(edge.from).mission;
  const b = nodeById.value.get(edge.to).mission;
  hoveredEdge.value = { a, b, color: edge.color, text: heritageText(a, b) };
  anchor.value = { x: event.clientX, top: event.clientY, bottom: event.clientY };
}
const edgeCard = computed(() => {
  if (!hoveredEdge.value || !anchor.value) return null;
  const { x, top } = anchor.value;
  const below = top < 260;
  return { ...hoveredEdge.value, left: Math.min(window.innerWidth - 150, Math.max(150, x)), top: below ? top + 24 : top - 14, below };
});
function edgePath(edge) {
  const a = nodeById.value.get(edge.from);
  const b = nodeById.value.get(edge.to);
  if (edge.kind === "lane") {
    const y = laneY(edge.lane);
    return `M${X(a.x)},${y} L${X(b.x)},${y}`;
  }
  const x0 = X(a.x);
  const x1 = X(b.x);
  const y0 = laneY(a.lane);
  const y1 = laneY(b.lane);
  // 같은 레인 안의 계승은 레인 직선과 겹치지 않게 직선 위로 솟은 호로 그린다
  if (a.lane === b.lane) {
    const h = Math.min(LANE_H.value * 0.42, 8 + Math.abs(x1 - x0) * 0.12);
    return `M${x0},${y0} C${x0 + (x1 - x0) * 0.15},${y0 - h * 1.33} ${x1 - (x1 - x0) * 0.15},${y0 - h * 1.33} ${x1},${y1}`;
  }
  const mid = (x0 + x1) / 2;
  return `M${x0},${y0} C${mid},${y0} ${mid},${y1} ${x1},${y1}`;
}
const edgeDim = edge => related.value && !(related.value.has(edge.from) && related.value.has(edge.to));
const ghostPoints = computed(() => graph.value.nodes.flatMap(node => node.extraLanes.map(lane => ({ id: node.id, x: NX(node), y: laneY(lane), color: laneColorAt(graph.value.lanes[lane].key, node.mission.timelineDate) ?? graph.value.lanes[lane].color }))));

// 국기(14px)+간격+국가명 폭을 대략 잡아 가운데 정렬
// 노드 아래 [국기 또는 회사 로고][이름] 표시(묶인 레인의 개별 국가·민간 기업)
const HISTORY_BASE = `${import.meta.env.BASE_URL}data/chronicle/history/`;
const tagOf = mission => {
  const company = OTHER_COMPANIES[mission.id];
  if (company) return { src: `${HISTORY_BASE}${company.logo}.png`, w: 11 * company.aspect, h: 11, name: company.name };
  const code = nationalTag(mission);
  return code ? { src: `${FLAG_BASE}${code}.svg`, w: 16, h: 11, name: props.countries[code]?.name ?? code } : null;
};
const tagWidth = tag => tag.w + 4 + textWidth(tag.name, 11.5);
// 글자 폭 추정(한글은 거의 정사각, 라틴은 0.58em)
const textWidth = (text, size) => [...text].reduce((w, ch) => w + (/[ㄱ-힝]/.test(ch) ? size * 0.98 : size * 0.6), 0);
// 노드 라벨 배치: 같은 레인에서 옆 노드 라벨과 겹치면 위쪽으로 올린다(최초 배지가 있는 노드는 항상 아래).
const labelLayout = computed(() => {
  const out = new Map();
  const byLane = new Map();
  for (const node of graph.value.nodes) {
    if (!byLane.has(node.lane)) byLane.set(node.lane, []);
    byLane.get(node.lane).push(node);
  }
  for (const list of byLane.values()) {
    list.sort((a, b) => a.x - b.x);
    let belowEnd = -Infinity, aboveEnd = -Infinity;
    for (const node of list) {
      let x = X(node.x);
      const tag = tagOf(node.mission);
      const w = Math.max(textWidth(short(node.mission.title), 12.5), tag ? tagWidth(tag) : 0, 44) + 10;
      const badges = [];
      const world = FIRSTS[node.id], national = NATIONAL_FIRSTS[node.id];
      if (national) badges.push({ kind: "national", text: national, y: -22, w: textWidth(national, 11) + 16 });
      if (world) badges.push({ kind: "world", text: `★ ${world}`, y: national ? -41 : -22, w: textWidth(`★ ${world}`, 11) + 16 });
      const badgeW = Math.max(0, ...badges.map(b => b.w));
      let above = false;
      // 배지가 앞 노드의 배지와 겹치면 배지를 비켜 놓고, 노드·제목도 배지와 같이 옮겨 항상 한 줄로 정렬한다
      let shift = 0;
      if (badges.length) {
        shift = Math.max(0, aboveEnd + 6 - (x - badgeW / 2));
        for (const badge of badges) badge.dx = 0;
        x += shift;
        aboveEnd = Math.max(aboveEnd, x + badgeW / 2);
      }
      else if (x - w / 2 < belowEnd && x - w / 2 >= aboveEnd) above = true;
      if (above) aboveEnd = x + w / 2; else belowEnd = x + w / 2;
      out.set(node.id, above
        ? { shift, badges, tagY: -45, titleY: tag ? -29 : -30, yearY: tag ? -16 : -17 }
        : { shift, badges, tagY: 26, titleY: tag ? 42 : 28, yearY: tag ? 56 : 42 });
    }
  }
  return out;
});
const labelOf = node => labelLayout.value.get(node.id);
const NX = node => X(node.x) + (labelLayout.value.get(node.id)?.shift ?? 0);
const short = title => (title.length > 18 ? `${title.slice(0, 17)}…` : title);
// 툴팁은 body에 띄워(항상 맨 위) 화면 안에 들어오게 위/아래·좌우를 맞춘다
const anchor = ref(null);
function hoverNode(id, event) {
  clearTimeout(hideTimer);
  hoveredMs.value = null;
  hoveredEdge.value = null;
  hovered.value = id;
  const r = event.currentTarget.querySelector(".dot").getBoundingClientRect();
  anchor.value = { x: r.left + r.width / 2, top: r.top, bottom: r.bottom };
}
function unhover() { clearTimeout(hideTimer); hovered.value = null; hoveredMs.value = null; hoveredEdge.value = null; }
// 툴팁 안의 사진을 누를 수 있게, 노드에서 툴팁으로 마우스를 옮기는 동안은 바로 닫지 않는다
let hideTimer;
function scheduleUnhover() { clearTimeout(hideTimer); hideTimer = setTimeout(unhover, 220); }
function keepCard() { clearTimeout(hideTimer); }
// 사진 크게 보기(도감 이미지 모달과 같은 모양) + 출처
const viewer = ref(null);
const viewerDialog = ref(null);
function openPhoto(key, title, index = 0) {
  const list = photoList(key);
  if (!list.length) return;
  viewer.value = { title, list, index: Math.min(index, list.length - 1) };
  unhover();
  nextTick(() => viewerDialog.value?.showModal());
}
// 닫을 때도 페이드아웃이 끝난 뒤에 실제로 닫는다
const viewerClosing = ref(false);
function closeViewer() {
  if (viewerClosing.value || !viewerDialog.value?.open) return;
  viewerClosing.value = true;
  setTimeout(() => { viewerDialog.value?.close(); viewerClosing.value = false; }, 180);
}
const viewerPhoto = computed(() => viewer.value && viewer.value.list[viewer.value.index]);
function stepPhoto(delta) {
  const v = viewer.value;
  if (!v || v.list.length < 2) return;
  v.index = (v.index + delta + v.list.length) % v.list.length;
}
// 넘기기 버튼이 사진마다 움직이지 않도록, 가장 넓은 사진에 맞춘 고정 크기 무대를 쓴다
const viewerStage = computed(() => {
  const ratios = viewer.value?.list.map(p => (p.w && p.h ? p.w / p.h : 4 / 3)) ?? [];
  if (!ratios.length) return {};
  const wide = Math.max(...ratios), tall = Math.min(...ratios);
  // 사진마다 모달 크기가 바뀌지 않도록 너비·높이 모두 목록 전체 기준으로 고정
  const width = `min(calc(100vw - 50px), calc(68dvh * ${wide.toFixed(4)}))`;
  return { width, height: `min(68dvh, calc(${width} / ${tall.toFixed(4)}))` };
});
// 우주사 사건(임무 아님): 따로 줄을 두지 않고 해당 국가 레인의 타임라인 위에 마름모 노드로 놓는다.
// 국제 사건(국가 없음)은 '기타' 레인에. 라벨은 같은 레인 임무 라벨과 겹치지 않는 쪽(아래 → 위)에 둔다.
const hoveredMs = ref(null);
const milestones = computed(() => {
  const laneOf = new Map(graph.value.lanes.map(lane => [lane.key, lane]));
  const fallback = graph.value.lanes.at(-1);
  // 레인마다 이미 쓰인 라벨 구간(아래·위)
  const used = new Map();
  const spans = lane => {
    if (!used.has(lane)) used.set(lane, { below: [], above: [], dots: [] });
    return used.get(lane);
  };
  for (const node of graph.value.nodes) {
    const label = labelOf(node);
    const x = NX(node);
    const w = Math.max(textWidth(short(node.mission.title), 12.5), 44) + 10;
    spans(node.lane)[label.titleY < 0 ? "above" : "below"].push([x - w / 2, x + w / 2]);
    spans(node.lane).dots.push([x - 16, x + 16]); // 임무 노드 자리
    // 최초 기록 배지는 노드 위쪽을 실제 너비만큼 차지한다(+여백)
    for (const badge of label.badges) {
      const bx = x + (badge.dx ?? 0);
      spans(node.lane).above.push([bx - badge.w / 2 - 6, bx + badge.w / 2 + 6]);
      // 배지는 위 레인의 아래 라벨(연도 줄) 자리까지 닿는다
      if (node.lane > 0) spans(node.lane - 1).below.push([bx - badge.w / 2 - 6, bx + badge.w / 2 + 6]);
    }
  }
  return [...MILESTONES].sort((a, b) => a.date.localeCompare(b.date)).map(item => {
    const x = X(graph.value.layout.columns.get(msId(item)));
    const lane = laneOf.get(laneCountry(item.country ?? "other")) ?? fallback;
    const w = Math.max(textWidth(item.short, 11.5), 40) + 10;
    const room = spans(lane.index);
    // 아래 → 위 순으로, 제자리에서 좌우로 조금씩 비켜 가며 빈 자리를 찾는다. 없으면 가장 덜 겹치는 자리
    const overlap = (list, x0, x1) => list.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, x1) - Math.max(a, x0)), 0);
    const shifts = [0];
    for (let d = 12; d <= w * 1.6; d += 12) shifts.push(-d, d);
    let best = null;
    for (const shift of shifts) {
      for (const side of ["below", "above"]) {
        const x0 = x + shift - w / 2, x1 = x + shift + w / 2;
        // 사건 노드는 라벨과 함께 옮겨지므로, 옮긴 자리에 다른 노드가 있으면 안 된다
        const dot = x + shift;
        const cost = overlap(room[side], x0, x1) * 10 + overlap(room.dots, dot - 9, dot + 9) * 40 + Math.abs(shift) + (side === "above" ? 6 : 0);
        if (!best || cost < best.cost) best = { side, shift, cost, x0, x1 };
      }
      if (best.cost <= Math.abs(shift) + 6) break; // 겹침 없는 자리를 찾았다
    }
    room[best.side].push([best.x0, best.x1]);
    room.dots.push([x + best.shift - 12, x + best.shift + 12]);
    const above = best.side === "above";
    const labelDx = best.shift;
    return {
      ...item, x, y: laneY(lane.index), above, labelDx,
      color: laneColorAt(lane.key, item.date) ?? lane.color,
    };
  });
});
function hoverMilestone(item, event) {
  clearTimeout(hideTimer);
  hoveredEdge.value = null;
  hovered.value = null;
  hoveredMs.value = item;
  const r = event.currentTarget.querySelector(".ms-diamond").getBoundingClientRect();
  anchor.value = { x: r.left + r.width / 2, top: r.top, bottom: r.bottom };
}
// 사진이 든 툴팁: 사진은 자르지 않고 원래 비율대로 담고, 실제 렌더된 높이를 재서 화면 안에 놓는다
const CARD_W = 400;
const PHOTO_MAX_W = CARD_W - 32;
const cardH = ref(420);
const cardEl = ref(null);
function placeCard({ x, top, bottom }, gap = 30) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const h = Math.min(cardH.value, vh - 16);
  const clampX = v => Math.min(vw - CARD_W - 8, Math.max(8, v));
  const clampY = v => Math.min(vh - h - 8, Math.max(8, v));
  if (top - gap >= h) return { left: clampX(x - CARD_W / 2), top: top - gap - h + 18 };
  if (vh - bottom - gap >= h) return { left: clampX(x - CARD_W / 2), top: bottom + gap };
  const right = x + 28 + CARD_W <= vw;
  return { left: right ? x + 28 : x - 28 - CARD_W, top: clampY((top + bottom) / 2 - h / 2) };
}
// 툴팁 사진(위키미디어 공용, 출처·원본 크기는 photos/SOURCE.json)
const PHOTO_BASE = `${import.meta.env.BASE_URL}data/chronicle/photos/`;
const photos = ref({});
fetch(`${PHOTO_BASE}SOURCE.json`).then(r => (r.ok ? r.json() : {})).then(data => { photos.value = data; }).catch(() => {});
// 한 임무(사건)의 사진 목록: 첫 장이 대표 사진, more에 추가 사진
function photoList(key) {
  const p = photos.value[key];
  if (!p?.file) return [];
  return [p, ...(p.more ?? [])].filter(item => item.file).map(item => ({ ...item, src: `${PHOTO_BASE}${item.file}` }));
}
// 툴팁에서 보고 있는 사진 번호(미트볼 점으로 바꾼다). 다른 노드로 옮기면 대표 사진으로 돌아간다.
const photoIndex = ref(0);
watch([hovered, hoveredMs], () => { photoIndex.value = 0; });
function photoOf(key) {
  const list = photoList(key);
  if (!list.length) return null;
  // 사진 상자는 그 임무 사진 중 가장 세로로 긴 비율에 맞춰, 사진을 바꿔도 툴팁 크기가 그대로이게 한다
  const maxH = Math.max(180, Math.min(320, window.innerHeight - 230));
  const ratio = Math.max(...list.map(item => (item.h ?? 10) / (item.w ?? 16)));
  const w = Math.min(PHOTO_MAX_W, maxH / ratio);
  const index = Math.min(photoIndex.value, list.length - 1);
  return { list, index, src: list[index].src, w: Math.round(w), h: Math.round(w * ratio) };
}
// 툴팁이 그려진 뒤 실제 높이를 재고, 달라졌으면 위치를 다시 잡는다
watch(cardEl, async el => {
  await nextTick();
  if (el && Math.abs(el.offsetHeight - cardH.value) > 1) cardH.value = el.offsetHeight;
}, { flush: "post" });
const msCard = computed(() => {
  if (!hoveredMs.value || !anchor.value) return null;
  return { item: hoveredMs.value, photo: photoOf(`ms-${hoveredMs.value.date}`), ...placeCard(anchor.value) };
});
const card = computed(() => {
  const node = hovered.value && nodeById.value.get(hovered.value);
  if (!node || !anchor.value) return null;
  return { node, photo: photoOf(node.id), ...placeCard(anchor.value, 22) };
});

function wheel(event) {
  if (!scroller.value || Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) return;
  if (scroller.value.scrollHeight > scroller.value.clientHeight + 4 && (event.ctrlKey || event.altKey)) return;
  scroller.value.scrollLeft += event.deltaY;
  event.preventDefault();
}
function scrollToNode(id, smooth = true) {
  const node = nodeById.value.get(id);
  if (!node || !scroller.value) return;
  scroller.value.scrollTo({ left: X(node.x) - scroller.value.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
}
// 왼쪽 국가 이름을 누르면 그 줄의 첫 사건으로 옮긴다
// (임무 노드와 그 레인에 놓인 우주사 사건 마름모 중 가장 이른 것)
function scrollToLane(index) {
  const y = laneY(index);
  const xs = [
    ...graph.value.nodes.filter(node => node.lane === index || node.extraLanes.includes(index)).map(node => X(node.x)),
    ...milestones.value.filter(item => item.y === y).map(item => item.x),
  ];
  if (!xs.length || !scroller.value) return;
  scroller.value.scrollTo({ left: Math.min(...xs) - scroller.value.clientWidth / 2, behavior: "smooth" });
}
function submit() {
  const first = graph.value.nodes.filter(n => matches.value?.has(n.id)).sort((a, b) => a.x - b.x)[0];
  if (first) scrollToNode(first.id);
}
let observer;
onMounted(() => {
  // 숨겨진 동안(격납고)엔 높이가 0으로 읽히므로 무시해, 돌아올 때 레인이 다시 계산되며 튀지 않게 한다
  observer = new ResizeObserver(() => { const h = area.value?.clientHeight; if (h) { areaHeight.value = h; measureBottom(); } });
  observer.observe(area.value);
  areaHeight.value = area.value.clientHeight;
  measureBottom();
  nextTick(() => { if (props.focusId) scrollToNode(props.focusId, false); });
});
onBeforeUnmount(() => observer?.disconnect());
const countryText = mission => mission.countries.map(code => props.countries[code]?.name ?? code).join(" · ");
</script>

<template>
  <section class="chronicle-home" aria-label="크로니클 임무 계보">
    <header class="home-head">
      <div class="home-title">
        <h1>Chronicle</h1>
        <p>인류의 우주 탐사 돌아보기</p>
      </div>
      <div class="home-tools">
        <div class="axis-tabs" role="radiogroup" aria-label="보기 전환">
          <button v-for="item in colorModes" :key="item.id" type="button" role="radio" :aria-checked="colorMode === item.id"
            :class="{ active: colorMode === item.id }" @click="colorMode = item.id">{{ item.label }}</button>
        </div>
        <form v-if="hangar" class="home-search" role="search" @submit.prevent>
          <input v-model="hangarQuery" type="search" placeholder="임무·발사체 검색" aria-label="발사체 검색">
        </form>
        <form v-show="!hangar" class="home-search" role="search" @submit.prevent="submit">
          <input v-model="query" type="search" placeholder="임무·발사체 검색" aria-label="임무 검색">
        </form>
        <!-- 머리 줄 끝에 붙는 도구(크로니클 화면의 이야기 투어). 따로 띄우면 타임라인·격납고 머리와 겹쳤다 -->
        <slot name="tools" />
      </div>
    </header>
    <div v-if="spotlight && !query && !hangar" class="spotlight-chip" role="status">
      탐사 순간 {{ spotlight.size }}개 강조 중
      <button type="button" aria-label="강조 해제" @click="spotlight = null">×</button>
    </div>
    <div v-if="legend.length" class="color-legend" role="group" aria-label="색상 필터">
      <button v-for="item in legend" :key="item.key" type="button" :class="{ active: picked === item.key, off: picked && picked !== item.key }"
        :style="{ '--c': item.color }" :aria-pressed="picked === item.key" @click="picked = picked === item.key ? null : item.key">
        <i />{{ item.key }}<small>{{ item.count }}</small>
      </button>
    </div>
    <!-- 타임라인 ↔ 격납고: 들어오는 화면만 옆에서 미끄러지며 나타난다(나가는 화면은 즉시 빠져 레이아웃이 튀지 않게) -->
    <Transition name="swap-right">
      <LauncherHangar v-if="hangar" :missions="missions" :countries="countries" :query="hangarQuery" @open="emit('open', $event)" />
    </Transition>
    <Transition name="swap-left">
    <div v-show="!hangar" ref="area" class="graph-area">
    <TimelineSky :scroll-x="scrollLeft" :scroll-y="scrollTop" :paused="hangar || chromeHidden || viewMode !== 'chronicle'" />
    <div class="lane-labels" :style="{ transform: `translateY(${TOP - scrollTop}px)` }" aria-hidden="true" @wheel="wheel">
      <div v-for="lane in graph.lanes" :key="lane.key" class="lane-label" :class="{ inline: !lane.flag, on: activeLanes?.has(lane.key) }" :title="`${lane.label} · 첫 사건으로 이동`" :style="{ height: `${LANE_H}px`, '--lane': lane.color }" @click="scrollToLane(lane.index)">
        <span v-if="lane.flag === 'spacex'" class="company"><img :src="SPACEX_LOGO" alt="" class="logo"><img :src="`${FLAG_BASE}us.svg`" alt="" class="mini-flag"></span>
        <span v-else-if="lane.flag" class="flag"><img v-for="f in flagFiles(lane.flag)" :key="f" :src="`${FLAG_BASE}${f}.${f === 'world' ? 'png' : 'svg'}`" alt=""></span>
        <i v-else />
        <span class="name">{{ lane.label }}</span>
      </div>
    </div>
    <div ref="scroller" class="graph-scroll" @wheel="wheel" @scroll="scrollTop = $event.target.scrollTop; scrollLeft = $event.target.scrollLeft; unhover()">
      <svg :width="width" :height="height" class="graph-svg" role="list">
        <defs>
          <linearGradient id="su-ru-fade" gradientUnits="userSpaceOnUse" :x1="suFade.x1" :x2="suFade.x2" y1="0" y2="0">
            <stop offset="0" :stop-color="laneColorAt('su', '1900-01-01')" />
            <stop offset="1" :stop-color="laneColorAt('su', '2000-01-01')" />
          </linearGradient>
          <linearGradient v-for="g in heritageGradients.values()" :id="g.id" :key="g.id" gradientUnits="userSpaceOnUse" :x1="g.x1" :y1="g.y1" :x2="g.x2" :y2="g.y2">
            <stop offset="0.1" :stop-color="g.from" />
            <stop offset="0.9" :stop-color="g.to" />
          </linearGradient>
          <linearGradient v-for="f in laneFades" :id="f.id" :key="f.id" gradientUnits="userSpaceOnUse" :x1="f.x0" :x2="f.x1" y1="0" y2="0">
            <stop offset="0" :stop-color="f.color" stop-opacity="1" />
            <stop offset="1" :stop-color="f.color" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g class="eras">
          <g v-for="era in eraBands" :key="era.label">
            <rect :x="era.x" y="0" :width="era.w" :height="height" :class="{ odd: era.odd }" />
            <text :x="era.x + 10" y="16">{{ era.label }}</text>
          </g>
        </g>
        <g class="years">
          <g v-for="tick in years" :key="tick.y">
            <line :x1="tick.x" :x2="tick.x" :y1="TOP - 14" :y2="height - 20" :class="{ major: tick.major }" />
            <text :x="tick.x" :y="TOP - 22">{{ tick.y }}</text>
          </g>
        </g>
        <g class="lanes">
          <line v-for="lane in graph.lanes" :key="lane.key" :x1="X(lane.start)" :x2="X(lane.end)" :y1="laneY(lane.index)" :y2="laneY(lane.index)"
            class="lane-guide" :stroke="laneStroke(lane.index)" />
        </g>
        <g class="bars">
          <template v-for="node in graph.nodes" :key="node.id">
            <rect v-if="node.endX !== null && node.endX - node.x > 14" :x="X(node.x)" :y="laneY(node.lane) - 3" :width="node.endX - node.x" height="6" rx="3"
              :fill="nodeColor(node)" :class="['bar', { ongoing: node.ongoing, dim: dimmed(node.id) }]" />
          </template>
        </g>
        <g class="edges">
          <line v-for="f in laneFades" :key="`fade-${f.key}`" :x1="f.x0" :x2="f.x1" :y1="f.y" :y2="f.y" :stroke="`url(#${f.id})`" class="edge lane extension tail-fade" />
          <line v-for="ext in laneExtensions" :key="ext.key" :x1="X(ext.x0)" :x2="X(ext.x1)" :y1="ext.y" :y2="ext.y" :stroke="laneStroke(ext.lane)" class="edge lane extension" />
          <path v-for="(edge, i) in drawnEdges" :key="i" :d="edgePath(edge)" :stroke="edgeStroke(edge, i)" :class="['edge', edge.kind, { dim: edgeDim(edge), active: hoveredEdge && edge.kind === 'heritage' && hoveredEdge.a.id === edge.from && hoveredEdge.b.id === edge.to }]" />
        </g>
        <g class="edge-hits">
          <path v-for="(edge, i) in drawnEdges.filter(e => e.kind === 'heritage')" :key="i" :d="edgePath(edge)" class="edge-hit"
            @mouseenter="hoverEdge(edge, $event)" @mousemove="hoveredEdge && (anchor = { x: $event.clientX, top: $event.clientY, bottom: $event.clientY })" @mouseleave="scheduleUnhover" />
        </g>
        <g class="joints">
          <rect v-for="j in joints" :key="j.id" :x="j.x - 5" :y="j.y0 - 5" width="10" :height="j.y1 - j.y0 + 10" rx="5" class="joint" :class="{ dim: dimmed(j.id) }" />
        </g>
        <g class="ghosts">
          <circle v-for="(g, i) in ghostPoints" :key="i" :cx="g.x" :cy="g.y" r="5" :fill="g.color" class="ghost" :class="{ dim: dimmed(g.id) }" />
        </g>
        <g class="nodes">
          <g v-for="node in graph.nodes" :key="node.id" role="listitem" class="node" :class="{ dim: dimmed(node.id), hit: matches?.has(node.id) }"
            :transform="`translate(${NX(node)},${laneY(node.lane)})`" tabindex="0" :aria-label="`${node.mission.title}, ${node.mission.year}`"
            @mouseenter="hoverNode(node.id, $event)" @mouseleave="scheduleUnhover" @focus="hoverNode(node.id, $event)" @blur="unhover"
            @click="emit('open', node.mission)" @keydown.enter.prevent="emit('open', node.mission)">
            <circle r="15" class="hit-area" />
            <circle v-if="FIRSTS[node.id]" :r="NATIONAL_FIRSTS[node.id] ? 15 : 12.5" class="first-ring" />
            <circle v-if="NATIONAL_FIRSTS[node.id]" r="11.8" class="national-ring" />
            <circle r="8" :fill="nodeColor(node)" class="dot" />
            <!-- 최초 기록은 배지로(세계 최초=금색, 나라 최초=은색), 노드 위에 쌓는다 -->
            <g v-for="badge in labelOf(node).badges" :key="badge.kind" class="badge" :class="badge.kind" :transform="`translate(${badge.dx ?? 0},${badge.y})`">
              <rect :x="-badge.w / 2" y="-8.5" :width="badge.w" height="17" rx="8.5" />
              <text y="0.5">{{ badge.text }}</text>
            </g>
            <circle r="3.4" class="core" />
            <g v-if="tagOf(node.mission)" class="nation" :transform="`translate(0,${labelOf(node).tagY})`">
              <image :href="tagOf(node.mission).src" :x="-tagWidth(tagOf(node.mission)) / 2" :y="-4 - tagOf(node.mission).h / 2" :width="tagOf(node.mission).w" :height="tagOf(node.mission).h" preserveAspectRatio="none" />
              <text :x="-tagWidth(tagOf(node.mission)) / 2 + tagOf(node.mission).w + 4" y="0">{{ tagOf(node.mission).name }}</text>
            </g>
            <text :y="labelOf(node).titleY" class="title">{{ short(node.mission.title) }}</text>
            <text :y="labelOf(node).yearY" class="year">{{ node.mission.timelineDate.slice(0, 7).replace('-', '.') }}</text>
          </g>
        </g>
        <!-- 우주사 사건: 레인 위 마름모 노드(임무 노드 위에 그려 가려지지 않게) -->
        <g class="milestones">
          <g v-for="item in milestones" :key="item.date + item.short" class="milestone" :class="{ active: hoveredMs === item }" tabindex="0" :aria-label="`${item.title}, ${item.date}`"
            :transform="`translate(${item.x + item.labelDx},${item.y})`"
            @mouseenter="hoverMilestone(item, $event)" @mouseleave="scheduleUnhover" @focus="hoverMilestone(item, $event)" @blur="unhover">
            <rect x="-14" y="-14" width="28" height="28" class="hit-area" />
            <rect x="-6.5" y="-6.5" width="13" height="13" transform="rotate(45)" :stroke="item.color" class="ms-diamond" />
            <rect x="-2.6" y="-2.6" width="5.2" height="5.2" transform="rotate(45)" :fill="item.color" class="ms-core" />
            <text :y="item.above ? -28 : 28" class="ms-label">{{ item.short }}</text>
            <text :y="item.above ? -15 : 41" class="ms-year">{{ item.date.slice(0, 7).replace('-', '.') }}</text>
          </g>
        </g>
      </svg>
      <Teleport to="body">
      <Transition name="card-fade">
      <div v-if="msCard" :ref="el => { cardEl = el }" :key="`ms:${msCard.item.date}`" class="node-card photo-card ms-card" :style="{ left: `${msCard.left}px`, top: `${msCard.top}px` }" @mouseenter="keepCard" @mouseleave="scheduleUnhover">
        <strong>{{ msCard.item.title }}</strong>
        <span class="meta">{{ msCard.item.date }} · {{ countries[msCard.item.country]?.name ?? (msCard.item.country === 'spacex' ? 'SpaceX' : '국제') }}</span>
        <template v-if="msCard.photo">
          <button type="button" class="photo-button" aria-haspopup="dialog" aria-label="사진 크게 보기" @click="openPhoto(`ms-${msCard.item.date}`, msCard.item.title, msCard.photo.index)"><img :src="msCard.photo.src" :width="msCard.photo.w" :height="msCard.photo.h" alt="" class="card-photo"></button>
          <div v-if="msCard.photo.list.length > 1" class="photo-dots" role="group" aria-label="사진 고르기">
            <button v-for="(_, i) in msCard.photo.list" :key="i" type="button" :class="{ on: i === msCard.photo.index }" :aria-label="`사진 ${i + 1}`" :aria-pressed="i === msCard.photo.index" @click="photoIndex = i" @mouseenter="photoIndex = i" />
          </div>
        </template>
        <p>{{ msCard.item.text }}</p>
        <a v-if="milestoneVideo(msCard.item.date)" class="card-video" :href="milestoneVideo(msCard.item.date).href" :title="milestoneVideo(msCard.item.date).title" target="_blank" rel="noopener noreferrer"><i aria-hidden="true" />영상</a>
        <em class="ms-note">우주사 중대 사건</em>
      </div>
      </Transition>
      <Transition name="card-fade">
      <div v-if="edgeCard" class="node-card edge-card" :class="{ below: edgeCard.below }" :style="{ left: `${edgeCard.left}px`, top: `${edgeCard.top}px`, '--c': edgeCard.color }">
        <span class="meta">계승선</span>
        <strong>{{ edgeCard.a.title }} → {{ edgeCard.b.title }}</strong>
        <span class="meta">{{ edgeCard.a.timelineDate.slice(0, 4) }} → {{ edgeCard.b.timelineDate.slice(0, 4) }}</span>
        <p>{{ edgeCard.text }}</p>
      </div>
      </Transition>
      <Transition name="card-fade">
      <div v-if="card" :ref="el => { cardEl = el }" :key="card.node.id" class="node-card photo-card" :style="{ left: `${card.left}px`, top: `${card.top}px` }" @mouseenter="keepCard" @mouseleave="scheduleUnhover">
        <strong>{{ card.node.mission.title }}</strong>
        <span class="meta">{{ card.node.mission.timelineDate }} · {{ countryText(card.node.mission) }}</span>
        <template v-if="card.photo">
          <button type="button" class="photo-button" aria-haspopup="dialog" aria-label="사진 크게 보기" @click="openPhoto(card.node.id, card.node.mission.title, card.photo.index)"><img :src="card.photo.src" :width="card.photo.w" :height="card.photo.h" alt="" class="card-photo"></button>
          <div v-if="card.photo.list.length > 1" class="photo-dots" role="group" aria-label="사진 고르기">
            <button v-for="(_, i) in card.photo.list" :key="i" type="button" :class="{ on: i === card.photo.index }" :aria-label="`사진 ${i + 1}`" :aria-pressed="i === card.photo.index" @click="photoIndex = i" @mouseenter="photoIndex = i" />
          </div>
        </template>
        <p><span v-if="FIRSTS[card.node.id]" class="first-tag">★ {{ FIRSTS[card.node.id] }}<br></span><span v-if="NATIONAL_FIRSTS[card.node.id]" class="first-tag national">{{ NATIONAL_FIRSTS[card.node.id] }}<br></span>{{ card.node.mission.cardSummary }}</p>
        <div class="card-links">
        <a v-if="missionVideo(card.node.mission)" class="card-video" :href="missionVideo(card.node.mission).href" :title="missionVideo(card.node.mission).title" target="_blank" rel="noopener noreferrer"><i aria-hidden="true" />영상</a>
        <button v-if="launchSky(card.node.mission)" type="button" class="card-link" title="발사 시각·발사장에서 본 하늘을 플라네타리움으로 엽니다" @click.stop="openLaunchSky(card.node.mission)">✦ 그날의 하늘</button>
        <button v-if="canFlyMission(card.node.mission)" type="button" class="card-link" title="오디세이에서 이 임무의 경로를 직접 날아 봅니다" @click.stop="openMissionFlight(card.node.mission)">➚ 직접 날아보기</button>
        </div>
        <em>{{ card.node.ongoing ? "진행 중" : "" }} 클릭하여 3D로 재현</em>
      </div>
      </Transition>
        <dialog ref="viewerDialog" class="codex-image-dialog" :class="{ closing: viewerClosing }" @cancel.prevent="closeViewer()" aria-label="크로니클 사진 크게 보기" @close="viewer = null" @click.self="closeViewer()"
          @keydown.left.prevent="stepPhoto(-1)" @keydown.right.prevent="stepPhoto(1)">
          <template v-if="viewer">
            <button type="button" class="media-close" aria-label="사진 닫기" autofocus @click="closeViewer()">×</button>
            <div class="viewer-stage" :style="viewerStage">
              <button v-if="viewer.list.length > 1" type="button" class="viewer-arrow prev" aria-label="이전 사진" @click="stepPhoto(-1)">‹</button>
              <img :src="viewerPhoto.src" :alt="viewer.title" decoding="async">
              <button v-if="viewer.list.length > 1" type="button" class="viewer-arrow next" aria-label="다음 사진" @click="stepPhoto(1)">›</button>
            </div>
            <p class="viewer-desc">{{ viewerPhoto.caption }}</p>
            <p class="viewer-meta"><template v-if="viewer.list.length > 1">{{ viewer.index + 1 }} / {{ viewer.list.length }} · </template>{{ viewer.title }} · 사진 출처
              <a v-if="viewerPhoto.commons" :href="viewerPhoto.commons" target="_blank" rel="noopener noreferrer">위키미디어 공용</a>
              <template v-if="viewerPhoto.article"> · <a :href="viewerPhoto.article" target="_blank" rel="noopener noreferrer">위키백과 문서</a></template>
              <template v-if="viewerPhoto.credit"> · {{ viewerPhoto.credit }}</template>
              <template v-if="viewerPhoto.license"> · <a v-if="viewerPhoto.licenseUrl" :href="viewerPhoto.licenseUrl" target="_blank" rel="noopener noreferrer">{{ viewerPhoto.license }}</a><span v-else>{{ viewerPhoto.license }}</span></template>
              <template v-if="viewerPhoto.source"> · <a :href="viewerPhoto.source" target="_blank" rel="noopener noreferrer">이미지 원본 출처</a></template>
              <span v-if="!viewerPhoto.commons && !viewerPhoto.article && !viewerPhoto.source">위키미디어 공용</span>
            </p>
          </template>
        </dialog>
      </Teleport>
    </div>
    </div>
    </Transition>
  </section>
</template>

<style scoped>
.chronicle-home { position: absolute; inset: 0; display: flex; flex-direction: column; color: #edf3ff; }
.home-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; padding: max(16px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) 12px max(24px, env(safe-area-inset-left)); }
.home-title h1 { margin: 0; font-size: 26px; letter-spacing: 0.04em; font-weight: 650; }
.home-title p { margin: 2px 0 0; color: #9fb0cc; font-size: 13px; }
.home-tools { display: flex; gap: 10px; align-items: center; }
.axis-tabs { display: flex; padding: 3px; border-radius: 10px; background: #0d1626d9; border: 1px solid #ffffff1c; }
.axis-tabs button { border: 0; padding: 6px 14px; border-radius: 7px; background: transparent; color: #b8c6dd; font: inherit; cursor: pointer; }
.axis-tabs button.active { background: #2a4a7a; color: #fff; }
.home-search input { width: 190px; padding: 7px 11px; border-radius: 9px; border: 1px solid #ffffff24; background: #0d1626d9; color: #fff; font: inherit; }
.graph-area { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.swap-right-enter-active, .swap-left-enter-active { transition: opacity .32s ease, transform .42s cubic-bezier(.2, .8, .2, 1), filter .32s ease; }
/* 나가는 화면은 즉시 레이아웃에서 빠진다: 한 프레임이라도 두 화면이 높이를 나눠 가지면 레인 높이가 다시 계산되어 선이 튄다 */
.swap-right-leave-active, .swap-left-leave-active { display: none !important; }
.swap-right-enter-from { opacity: 0; transform: translateX(36px); filter: blur(4px); }
.swap-left-enter-from { opacity: 0; transform: translateX(-36px); filter: blur(4px); }
@media (prefers-reduced-motion: reduce) { .swap-right-enter-active, .swap-left-enter-active { transition: opacity .2s; } .swap-right-enter-from, .swap-left-enter-from { transform: none; filter: none; } }
.graph-scroll { position: absolute; inset: 0 0 0 124px; overflow: auto; scrollbar-color: #3a4d70 transparent; }
.graph-svg { display: block; }
.lane-labels { position: absolute; left: 0; top: 0; width: 124px; z-index: 2; pointer-events: none; }
.lane-label { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 3px; padding: 0 8px 0 max(8px, env(safe-area-inset-left)); font-size: 12.5px; color: #d6e0f2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: linear-gradient(90deg, #050911 75%, #05091100); }
.lane-label.inline { flex-direction: row; justify-content: flex-start; gap: 7px; padding-left: max(12px, env(safe-area-inset-left)); }
.lane-label .company { display: flex; align-items: center; gap: 5px; height: 20px; }
.lane-label .company .logo { height: 9px; filter: invert(1); }
.lane-label .company .mini-flag { width: 15px; height: 10px; object-fit: cover; box-shadow: 0 0 0 1px #ffffff26; }
.lane-label .flag { flex: none; width: 30px; height: 20px; border-radius: 2px; overflow: hidden; box-shadow: 0 0 0 1px #ffffff26; }
.lane-label.inline { flex-direction: row; justify-content: flex-start; gap: 7px; padding-left: max(12px, env(safe-area-inset-left)); }
.lane-label .company { display: flex; align-items: center; gap: 5px; height: 20px; }
.lane-label .company .logo { height: 9px; filter: invert(1); }
.lane-label .company .mini-flag { width: 15px; height: 10px; object-fit: cover; box-shadow: 0 0 0 1px #ffffff26; }
.lane-label .flag { display: flex; }
.lane-label .flag img { display: block; flex: 1; min-width: 0; height: 100%; object-fit: cover; }
.lane-label { pointer-events: auto; cursor: pointer; }
.lane-label:hover { color: #fff; }
.lane-label .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.lane-label i { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--lane); box-shadow: 0 0 8px var(--lane); }
.eras rect { fill: transparent; }
.eras text { fill: #c9a96a; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; }
.first-ring { fill: none; stroke: #ffcf5a; stroke-width: 1.6; stroke-dasharray: 3 2.5; }
.node .badge rect { fill: #ffcf5a; stroke: #050911; stroke-width: 1.5; }
.node .badge text { fill: #1b1405; font-size: 11px; font-weight: 700; text-anchor: middle; dominant-baseline: middle; }
.node .badge.national rect { fill: #cfd6e0; }
.node .badge.national text { fill: #111722; font-weight: 600; }
.node-card .first-tag { color: #ffcf5a; font-size: 12px; font-weight: 600; }
.node-card .first-tag.national { color: #d7dee8; }
.national-ring { fill: none; stroke: #cfd6e0; stroke-width: 1; }
.lane-label { transition: color .2s, filter .2s; }
.lane-label .flag, .lane-label .company { transition: transform .2s, box-shadow .2s; }
.lane-label.on { color: #fff; font-weight: 700; filter: drop-shadow(0 0 6px var(--lane)); }
.lane-label.on .flag { transform: scale(1.15); box-shadow: 0 0 0 1.5px var(--lane), 0 0 10px var(--lane); }
.tabs-label { align-self: center; padding: 0 8px 0 6px; color: #8193b3; font-size: 12px; }
.color-legend { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 max(24px, env(safe-area-inset-right)) 10px max(24px, env(safe-area-inset-left)); }
.color-legend button { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; border: 1px solid #ffffff1c; background: #0d1626d9; color: #d6e0f2; font: inherit; font-size: 11.5px; cursor: pointer; transition: opacity 0.15s; }
.color-legend button i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
.color-legend button small { color: #8193b3; font-size: 10.5px; }
.color-legend button.active { border-color: var(--c); background: #16233a; }
.color-legend button.off { opacity: 0.45; }
.milestone { cursor: default; outline: none; }
.milestone .hit-area { fill: transparent; }
.ms-diamond { fill: #050911; stroke-width: 2; transition: transform .15s; }
.ms-core { pointer-events: none; }
.ms-label { fill: #c3cee2; font-size: 11.5px; font-weight: 500; text-anchor: middle; dominant-baseline: middle; paint-order: stroke; stroke: #050911; stroke-width: 3px; }
.ms-year { fill: #6f80a0; font-size: 10.5px; text-anchor: middle; dominant-baseline: middle; paint-order: stroke; stroke: #050911; stroke-width: 3px; }
.milestone:hover .ms-diamond, .milestone:focus-visible .ms-diamond, .milestone.active .ms-diamond { transform: rotate(45deg) scale(1.25); }
.milestone:hover .ms-label, .milestone:focus-visible .ms-label, .milestone.active .ms-label { fill: #fff; }
.ms-card .ms-note { color: #8193b3; }
.years line { stroke: #ffffff10; }
.years line.major { stroke: #ffffff22; }
.years text { fill: #8193b3; font-size: 11px; text-anchor: middle; }
.lane-guide { stroke-width: 1; opacity: 0.12; stroke-dasharray: 2 6; }
.edge { fill: none; stroke-width: 3; stroke-linecap: round; transition: opacity 0.2s; }
.edge.merge { stroke-width: 2.4; }
.edge.heritage { stroke-width: 1.4; stroke-dasharray: 4 5; opacity: 0.55; }
.edge.heritage.active { stroke-width: 2.4; opacity: 1; }
.edge-hit { fill: none; stroke: transparent; stroke-width: 12; pointer-events: stroke; cursor: help; }
.edge-card strong { color: #fff; }
.edge.dim, .bar.dim, .ghost.dim { opacity: 0.08; }
.bar { opacity: 0.28; }
.bar.ongoing { opacity: 0.4; }
.ghost { stroke: #050911; stroke-width: 2; }
.joint { fill: #ffffff14; stroke: #ffffff55; stroke-width: 1; transition: opacity 0.2s; }
.joint.dim { opacity: 0.08; }
.node { cursor: pointer; outline: none; transition: opacity 0.2s; }
.node.dim { opacity: 0.18; }
.node .hit-area { fill: transparent; }
.node .dot { stroke: #050911; stroke-width: 2.5; transition: r 0.15s; }
.node .core { fill: #050911; }
.node:hover .dot, .node:focus-visible .dot { r: 10; }
.node:focus-visible .hit-area { stroke: #fff; stroke-width: 1.5; }
.node.hit .dot { stroke: #fff; }
.node.hit .dot { animation: spot-pulse 1.6s ease-in-out infinite; }
@keyframes spot-pulse { 50% { stroke-width: 4px; stroke: #ffe9b0; } }
.spotlight-chip { position: absolute; top: 74px; left: 50%; transform: translateX(-50%); z-index: 5; display: flex; align-items: center; gap: 8px; padding: 4px 6px 4px 12px; border: 1px solid #ffcf5a80; border-radius: 999px; background: #0b1220e6; color: #ffe3a1; font-size: 12.5px; }
.spotlight-chip button { border: 0; background: transparent; color: inherit; font-size: 16px; cursor: pointer; }
.node .title { fill: #f4f7ff; font-size: 12.5px; font-weight: 600; text-anchor: middle; paint-order: stroke; stroke: #050911; stroke-width: 1.5px; stroke-linejoin: round; }
.node .nation text { fill: #d6e0f2; font-size: 11.5px; font-weight: 500; text-anchor: start; paint-order: stroke; stroke: #050911; stroke-width: 1.5px; stroke-linejoin: round; }
.node .nation image { outline: 1px solid #ffffff30; }
.node .year { fill: #8193b3; font-size: 11px; text-anchor: middle; paint-order: stroke; stroke: #050911; stroke-width: 1.5px; stroke-linejoin: round; }
.node-card { position: fixed; z-index: 10000; color: #edf3ff; transform: translate(-50%, -100%); width: 270px; padding: 11px 13px; border-radius: 11px; background: #0c1424f2; border: 1px solid #ffffff24; box-shadow: 0 10px 30px #0008; pointer-events: none; display: flex; flex-direction: column; gap: 2px; }
.node-card.below { transform: translate(-50%, 0); }
.node-card.photo-card { transform: none; width: 400px; max-height: calc(100vh - 16px); overflow: hidden; padding: 14px 16px; gap: 3px; }
.node-card.photo-card strong { font-size: 16px; }
.node-card.photo-card .meta { font-size: 12px; }
.node-card.photo-card { pointer-events: auto; }
.photo-button { display: block; align-self: center; padding: 0; border: 0; background: transparent; cursor: zoom-in; border-radius: 8px; }
.photo-button:focus-visible { outline: 2px solid #ffad70; outline-offset: 2px; }
.photo-button:hover .card-photo { filter: brightness(1.12); }
.codex-image-dialog { position: fixed; width: max-content; max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); padding: 12px; border: 1px solid #ffffff50; border-radius: 12px; background: #080b11; color: #eef1f8; }
.codex-image-dialog::backdrop { background: #000c; }
.codex-image-dialog[open] { animation: viewer-in 0.22s ease-out; }
.codex-image-dialog[open]::backdrop { animation: viewer-fade 0.22s ease-out; }
.codex-image-dialog.closing, .codex-image-dialog.closing::backdrop { opacity: 0; transition: opacity 0.18s ease-in; }
@keyframes viewer-in { from { opacity: 0; scale: 0.97; } to { opacity: 1; scale: 1; } }
@keyframes viewer-fade { from { opacity: 0; } to { opacity: 1; } }
.card-fade-enter-active { transition: opacity 0.16s ease-out; }
.card-fade-leave-active { transition: opacity 0.12s ease-in; pointer-events: none !important; }
.card-fade-enter-from, .card-fade-leave-to { opacity: 0; }
/* 사진이 작아도 무대(가로 또는 세로)에 꽉 차게 키운다 */
.codex-image-dialog .viewer-stage img { display: block; width: 100%; height: 100%; max-width: none; max-height: none; margin-inline: auto; object-fit: contain; }
.codex-image-dialog p { margin: 0; padding: 7px 10px; font-size: 12px; color: #c5d1e4; }
/* 설명 길이와 상관없이 모달 높이가 같도록 설명 칸 높이를 고정한다 */
.codex-image-dialog .viewer-desc { box-sizing: border-box; height: calc(3 * 1.55em + 14px); overflow-y: auto; max-width: 72ch; margin: 10px auto 0; font-size: 14.5px; line-height: 1.55; color: #eef1f8; text-align: center; }
.codex-image-dialog .viewer-meta { text-align: center; color: #8fa0bb; }
.codex-image-dialog .viewer-desc, .codex-image-dialog .viewer-meta { width: 0; min-width: 100%; }
.codex-image-dialog a { color: #b8d4ff; }
.media-close { display: block; margin: 0 0 6px auto; background: transparent; color: inherit; border: 0; font-size: 22px; cursor: pointer; }
.photo-dots { display: flex; justify-content: center; gap: 7px; margin: 2px 0 4px; }
.photo-dots button { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 50%; background: #ffffff40; cursor: pointer; transition: background 0.15s, transform 0.15s; }
.photo-dots button:hover { background: #ffffff90; }
.photo-dots button.on { background: #fff; transform: scale(1.15); }
.photo-dots button:focus-visible { outline: 2px solid #ffad70; outline-offset: 2px; }
.viewer-stage { position: relative; display: flex; align-items: center; justify-content: center; }
.viewer-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 64px; border: 0; border-radius: 10px; background: #0008; color: #fff; font-size: 34px; line-height: 1; cursor: pointer; }
.viewer-arrow:hover { background: #000b; }
.viewer-arrow:focus-visible { outline: 2px solid #ffad70; }
.viewer-arrow.prev { left: 8px; }
.viewer-arrow.next { right: 8px; }
.card-photo { display: block; align-self: center; max-width: 100%; object-fit: contain; margin: 8px 0 2px; border-radius: 8px; background: #ffffff0d; }
.node-card.photo-card p { font-size: 13px; }
/* 한국어는 기본적으로 글자 단위로 줄을 바꿔 "니/다"처럼 잘린다: 어절 단위로 바꾸고, 마지막 줄이 너무 짧지 않게 고른다 */
.node-card strong, .node-card p, .node-card .meta { word-break: keep-all; overflow-wrap: anywhere; text-wrap: pretty; }
.node-card strong { font-size: 14.5px; }
.node-card .sub { color: #ffd7a8; font-size: 12.5px; }
.node-card .meta { color: #9fb0cc; font-size: 11.5px; }
.node-card p { margin: 6px 0 4px; font-size: 12.5px; line-height: 1.45; color: #d6e0f2; white-space: pre-line; }
.card-links { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 4px; }
.card-links .card-video { margin: 0; }
.card-link { display: inline-flex; align-items: center; padding: 4px 10px; border: 1px solid #ffb45a55; border-radius: 7px; background: #ffb45a12; color: #ffd9a8; font: inherit; font-size: 12px; cursor: pointer; }
.card-link:hover { background: #ffb45a26; color: #fff; }
.card-video { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; margin: 2px 0 4px; padding: 4px 10px; border: 1px solid #ffffff26; border-radius: 7px; background: #ffffff0d; color: #e6ecf8; font-size: 12px; text-decoration: none; }
.card-video:hover { background: #ffffff1f; border-color: #ffffff50; color: #fff; }
.card-video i { position: relative; width: 14px; height: 10px; border: 1.4px solid #ff6b6b; border-radius: 3px; }
.card-video i::after { content: ""; position: absolute; left: 50%; top: 50%; transform: translate(-40%, -50%); border-left: 4px solid #ff6b6b; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
.node-card em { color: #7fb4ff; font-size: 11.5px; font-style: normal; }
@media (max-width: 760px) {
  .home-head { flex-direction: column; align-items: flex-start; padding: 54px 14px 8px 14px; }
  .home-tools { flex-wrap: wrap; }
  .home-search input { width: 150px; }
  .lane-labels { width: 96px; }
  .graph-scroll { left: 96px; }
}
</style>
