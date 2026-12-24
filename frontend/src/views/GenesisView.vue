<script setup>
import { registerModeDiagnostics } from "../data/debugMetrics";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { playSound } from "../data/sound";
import { playGenesisStage, updateGenesisDrone } from "../data/genesisSounds";
import { preferences, renderPixelRatio, settingsOpen } from "../data/preferences";
import { acceptsPauseShortcut } from "../utils/simulationControls";
import { createGenesisScene } from "../scene/genesisScene";
import {
  MAX_MASS, MIN_MASS, PRESETS, R_SUN_AU, STAGE_INFO, Z_SUN, blackbodyHex, buildTrack, createTimeline, formatQuantity, formatYears,
  SOLAR_PLANETS, UNIVERSE_EXAMPLES, planetEvents, planetStates, presentAgeOf, sampleTrack, trackPath,
} from "../utils/stellarTrack";
import GenesisHrChart from "../components/genesis/GenesisHrChart.vue";
import GenesisTimeline from "../components/genesis/GenesisTimeline.vue";
import GenesisTerm from "../components/genesis/GenesisTerm.vue";
import GenesisInterior from "../components/genesis/GenesisInterior.vue";
import GenesisDestiny from "../components/genesis/GenesisDestiny.vue";
import GenesisElementsMini from "../components/genesis/GenesisElementsMini.vue";
import GenesisBinary from "../components/genesis/GenesisBinary.vue";
import GenesisRow from "../components/genesis/GenesisRow.vue";
import GenesisStoryPanels from "../components/genesis/GenesisStoryPanels.vue";
import { panelKeyFor } from "../data/genesis/panels";
import GenesisFuel from "../components/genesis/GenesisFuel.vue";
import GenesisLifeBars from "../components/genesis/GenesisLifeBars.vue";
import GenesisAtlas from "../components/genesis/GenesisAtlas.vue";
import GenesisAtlasNode from "../components/genesis/GenesisAtlasNode.vue";
import { storyNode } from "../data/genesis/atlasNodes";
import GenesisDocViz from "../components/genesis/GenesisDocViz.vue";
import GenesisBinaryViz from "../components/genesis/GenesisBinaryViz.vue";
import GenesisScrub from "../components/genesis/GenesisScrub.vue";
import { beatSeconds, buildChapters, chapterAt } from "../data/genesis/documentary";
import { beatCards, cardAt } from "../data/genesis/cards";
import { STAR_GROUPS, buildStoryChapters, nextStory, storyById } from "../data/genesis/stories";
import { SUPPORT, interiorOf } from "../utils/stellarInterior";
import { earthEvents, energyFlow, formatPeriod, habitableZone, lightCurve, neutrinoOf, planetClimate, pulsationOf, siblingTracks, siblingsAt, coreTemperature } from "../utils/stellarExtras";
import { BINARY_SCENARIOS, binaryFrame } from "../data/genesis/binaries";
import { STAGE_LESSONS, splitTerms } from "../data/genesis/lessons";
import { genesisTarget, openSandbox, openSolar } from "../data/viewMode";
import { registerScene } from "../data/sceneShare";
import { store } from "../data/store";

const SPEEDS = [
  { value: 0.25, label: "0.25×" }, { value: 0.5, label: "0.5×" }, { value: 1, label: "1×" },
  { value: 2, label: "2×" }, { value: 4, label: "4×" }, { value: 8, label: "8×" },
];

const host = ref(null);
const presetId = ref("sun");
// 크로니클처럼 첫 화면은 이야기 선택기(GenesisAtlas), 고르면 무대에서 재생한다. null = 선택기
const story = ref(null);
// 다음 이야기 카드로 이어 볼 때는 우주의 시작을 되풀이하지 않는다
const skipPrologue = ref(false);
const custom = reactive({ mass: 1, z: Z_SUN, name: null, estimated: false, fromMass: null });
const METALLICITY = [
  { z: 0.0014, label: "금속 부족", note: "초기 우주·구상성단" },
  { z: Z_SUN, label: "태양", note: "Z = 0.014" },
  { z: 0.03, label: "금속 풍부", note: "은하 중심부" },
];
const CLASS_NAMES = { "red-dwarf": "적색왜성", low: "태양형 별", intermediate: "중간 질량 별", massive: "무거운 별", "very-massive": "초대질량 별" };
const preset = computed(() => presetId.value === "custom"
  ? { id: "custom", name: custom.name && custom.fromMass === custom.mass ? custom.name : `${formatQuantity(custom.mass)} M☉ 별`, mass: custom.mass, z: custom.z, ageGyr: null,
    note: custom.name && custom.fromMass === custom.mass ? `넘겨받은 별 · 지금 나이 위치 · Z ${custom.z}` : `직접 설정 · Z ${custom.z}` }
  : PRESETS.find(p => p.id === presetId.value) ?? PRESETS[0]);
const track = computed(() => buildTrack(preset.value.mass, preset.value.z));
const timeMode = ref("stage"); // 단계별로 고르게 펼친 시간 축
const timeline = computed(() => createTimeline(track.value, timeMode.value));
const u = ref(0);
const playing = ref(false);
const speedStep = ref(2);
const manualView = ref(null); // 사용자가 직접 고른 보기(다음 단계에서 자동으로 돌아감)
const binaryOn = ref(false);
const unavailable = ref(false);
const announcement = ref("");
const leftOpen = ref(false); // 자료실: 처음엔 접어 둔다
const rightOpen = ref(false);
const detailOpen = ref(false); // 하단 상세 계기판(원소 · 타임라인 · H–R)

const age = computed(() => timeline.value.uToAge(u.value));
const state = computed(() => sampleTrack(track.value, age.value));
const stage = computed(() => state.value.stage);
const hasPlanets = computed(() => !!preset.value.planets);
const planetList = computed(() => preset.value.planets === true ? SOLAR_PLANETS : preset.value.planets || []);
const planets = computed(() => hasPlanets.value && age.value >= track.value.zamsAge ? planetStates(track.value, age.value, planetList.value) : null);
const presentAge = computed(() => presentAgeOf(track.value, preset.value));
const events = computed(() => hasPlanets.value ? [
  ...planetEvents(track.value, planetList.value),
  ...(preset.value.planets === true ? earthEvents(track.value) : []),
] : []);
const markers = computed(() => [
  ...(presentAge.value != null ? [{ name: "현재", u: timeline.value.ageToU(presentAge.value) }] : []),
  ...events.value.map(e => ({ name: e.name, u: timeline.value.ageToU(e.age) })),
]);
const path = computed(() => trackPath(track.value));
const zams = computed(() => sampleTrack(track.value, track.value.zamsAge));
const chartTracks = computed(() => [
  { points: path.value, current: stage.value.dark || stage.value.key === "cloud" ? null : state.value, color: "#fd7e14", label: preset.value.name, seekable: true },
]);
const lifeSummary = computed(() => {
  const t = track.value;
  return `${CLASS_NAMES[t.kind]} · 주계열 ${formatYears(t.msYears)} · 최후 ${STAGE_INFO[t.remnant.stage].name}`;
});

// 단계 해설: 무슨 일이 / 왜 / 관측 증거
const LESSON_PARTS = [{ key: "what", label: "무슨 일이" }, { key: "why", label: "왜 그럴까" }, { key: "evidence", label: "관측 증거" }];
const lesson = computed(() => {
  const l = STAGE_LESSONS[stage.value.key];
  return l ? LESSON_PARTS.filter(p => l[p.key]).map(p => ({ ...p, parts: splitTerms(l[p.key]) })) : [];
});
function seekAge(a) {
  playing.value = false;
  u.value = timeline.value.ageToU(a);
  syncChapterToAge(a);
  announcement.value = `${stage.value.name}, ${ageLabel.value}`;
  playSound("click");
}

// 스케일 실감: 이 별을 태양 자리에 두면 반경이 어느 궤도까지 닿는가
const ORBITS = [
  { name: "수성", a: 0.387 }, { name: "금성", a: 0.723 }, { name: "지구", a: 1 }, { name: "화성", a: 1.524 },
  { name: "목성", a: 5.2 }, { name: "토성", a: 9.58 },
];
const reach = computed(() => {
  if (stage.value.dark || stage.value.key === "cloud" || stage.value.explosion) return null;
  const au = state.value.r * R_SUN_AU;
  const inside = ORBITS.filter(o => o.a <= au);
  if (inside.length) {
    const next = ORBITS[inside.length];
    return { swallowed: inside.map(o => o.name), text: `${inside.at(-1).name} 궤도까지 삼킵니다`, sub: next ? `${next.name} 궤도의 ${Math.round(au / next.a * 100)}%` : "토성 궤도 너머" };
  }
  const earths = state.value.r * 109.1;
  return { swallowed: [], text: `수성 궤도의 ${formatQuantity(au / 0.387 * 100)}%`,
    sub: earths < 3 ? `지구 ${formatQuantity(earths)}개 크기` : `지구 지름의 ${formatQuantity(earths)}배` };
});
const interior = computed(() => interiorOf(track.value, state.value));
const energy = computed(() => energyFlow(track.value, state.value, interior.value));
const neutrino = computed(() => neutrinoOf(track.value, state.value, interior.value));
const pulsation = computed(() => pulsationOf(state.value));
// 화면의 생명 가능 영역 띠: 지금(프리셋 나이)부터 별이 부풀기 전까지는 지금 위치(태양이면 지구~화성)에 두고,
// 적색거성으로 부푸는 동안 반경이 커지는 만큼 실제 밝기의 위치로 넓혀 간다(로그 보간).
// 실제 밝기는 서서히 오르지만, 연출상 "별이 부풀면서 생명 가능 영역도 밀려난다"로 보이게 한다.
const shownLuminosity = computed(() => {
  const s = state.value;
  const now = presentAge.value;
  if (!planets.value || now == null || s.age <= now) return s.l;
  const giantIndex = track.value.stages.findIndex(st => st.key === "redGiant");
  if (giantIndex < 0 || s.index > giantIndex) return s.l;
  const held = sampleTrack(track.value, now).l;
  if (s.index < giantIndex) return Math.min(s.l, held);
  const giant = track.value.stages[giantIndex];
  const r0 = sampleTrack(track.value, giant.start).r;
  const r1 = giant.endState.r;
  const t = r1 > r0 ? Math.min(1, Math.max(0, Math.log(s.r / r0) / Math.log(r1 / r0))) : 1;
  return Math.exp(Math.log(held) + (Math.log(s.l) - Math.log(held)) * t);
});
const hz = computed(() => stage.value.dark || stage.value.key === "cloud" || stage.value.explosion ? null : habitableZone(shownLuminosity.value));
const climates = computed(() => planets.value ? planets.value.filter(p => p.engulfedAge == null).map(p => ({ ...p, climate: planetClimate(state.value.l, p.orbit) })) : []);
// 보기는 단계가 정한다: 핵융합 중이면 단면, 별이 행성 궤도로 부풀면 행성계, 그 밖엔 항성.
const autoView = computed(() => {
  const st = stage.value;
  if (st.explosion || st.dark || st.instant || st.key === "cloud" || st.key === "protostar") return "star";
  if (planets.value && state.value.r * R_SUN_AU > 0.3) return "system";
  return interior.value.reactions.length ? "interior" : "star";
});
// ── 다큐멘터리: 장(章)과 비트 ──
// 이야기(조각들)에서 장을 만든다. 선택기 화면이나 조각이 없는 이야기(쌍성)는 지금 별의 일생으로 채운다
const storyDef = computed(() => storyById(story.value) ?? storyById(presetId.value));
const chapters = computed(() => {
  const list = buildStoryChapters(storyDef.value, { track: track.value, preset: preset.value }, { skip: skipPrologue.value ? ["cosmicDawn"] : [] });
  return list.length ? list : buildChapters(track.value, preset.value);
});
const chIndex = ref(0);
const chT = ref(0); // 장 안에서 흐른 시간(초)
const HOLD_SECONDS = 3;
const chapter = computed(() => chapters.value[Math.min(chIndex.value, chapters.value.length - 1)]);
const beatIndex = computed(() => {
  let t = chT.value;
  const beats = chapter.value.beats;
  for (let i = 0; i < beats.length; i++) { t -= beatSeconds(beats[i].text); if (t < 0) return i; }
  return beats.length - 1;
});
const beat = computed(() => chapter.value.beats[beatIndex.value]);
// 비트 안 진행(0–1): 우주 장면처럼 한 비트 안에서 변하는 그림에 쓴다
const beatProgress = computed(() => {
  let t = chT.value;
  const beats = chapter.value.beats;
  for (let i = 0; i < beatIndex.value; i++) t -= beatSeconds(beats[i].text);
  return Math.min(1, Math.max(0, t / beatSeconds(beat.value.text)));
});
// 별 트랙 밖의 장(우주의 시작·태양계)은 조각이 정한 장면(cosmos·disk)을 그린다
// 패널의 체험 장치(암흑 에너지 슬라이더 등)가 장면을 잠시 넘겨받는다. 장이 바뀌면 다큐멘터리로 돌아온다
const sceneOverride = ref(null);
function setSceneOverride(s) { sceneOverride.value = s; if (s) playing.value = false; }
// 별이 아닌 장에서는 좌우 패널이 그 조각의 정보(신분증·자료)를 띄운다
const panelKey = computed(() => binaryOn.value || !chapter.value?.offTrack ? null : panelKeyFor(chapter.value.segment));
const freeScene = computed(() => {
  // 조각이 별 장면이어도, 자막 하나가 자기 장면(초신성 붕괴 등)을 고를 수 있다
  const kind = beat.value?.scene ?? chapter.value?.scene;
  if (binaryOn.value || !kind || kind === "star") return null;
  if (sceneOverride.value) return { kind, ...sceneOverride.value };
  return { kind, mode: beat.value?.sceneMode ?? beat.value?.vizMode, variant: beat.value?.sceneVariant, p: beat.value?.sceneHold ? 1 : beatProgress.value, cp: chapterProgress.value };
});
const chapterProgress = computed(() => Math.min(1, chT.value / chapter.value.seconds));
// 나이 0은 시간축에서 NaN이 되므로 최소 1년(프롤로그 장은 분자운 시작점에 머문다)
function chapterAge(c, t) { return Math.max(1, c.start + (c.end - c.start) * Math.min(1, Math.max(0, t / c.seconds))); }
function goChapter(i, { quiet = false } = {}) {
  sceneOverride.value = null;
  chIndex.value = Math.max(0, Math.min(chapters.value.length - 1, i));
  chT.value = 0;
  manualView.value = null;
  rightClosed.value = new Set();
  u.value = timeline.value.ageToU(chapterAge(chapter.value, 0) + (chapter.value.finale ? 0 : 1));
  if (!quiet) playSound("click");
}
// 사용자가 시간을 직접 옮기면 그 나이가 속한 장·지점으로 맞춘다
function syncChapterToAge(a) {
  const i = chapterAt(chapters.value, a);
  chIndex.value = i;
  const c = chapters.value[i];
  chT.value = c.end > c.start ? Math.min(1, Math.max(0, (a - c.start) / (c.end - c.start))) * c.seconds : 0;
}
// 재생 바: 장마다 길이(초)에 비례한 폭. 커서 위에 그 순간의 시각과 제목을 띄운다
const scrubHover = ref(false);
const scrubParts = computed(() => chapters.value.map(c => ({ key: c.id, title: c.title, seconds: c.seconds, beats: c.beats.map(b => beatSeconds(b.text)) })));
function beatAt(c, t) { for (const b of c.beats) { t -= beatSeconds(b.text); if (t < 0) return b; } return c.beats.at(-1); }
function scrubTime(i, t) {
  const c = chapters.value[i];
  if (c.offTrack) { const b = beatAt(c, t); return b.age ?? b.when ?? ""; }
  return c.finale ? "" : ageText(chapterAge(c, t));
}
let barResume = false;
function scrubStart() { if (barResume === false) barResume = playing.value; playing.value = false; }
function scrubTo(i, t) {
  if (i !== chIndex.value) goChapter(i, { quiet: true });
  const c = chapters.value[i];
  chT.value = Math.min(c.seconds - 0.05, Math.max(0, t));
  u.value = timeline.value.ageToU(chapterAge(c, chT.value) + (c.finale ? 0 : 1));
}
function scrubEnd() { if (barResume) playing.value = true; barResume = false; }
function docTick(dt) {
  chT.value += dt;
  const c = chapter.value;
  if (chT.value <= c.seconds) { u.value = timeline.value.ageToU(chapterAge(c, chT.value)); return; }
  if (chT.value < c.seconds + HOLD_SECONDS) return;
  if (chIndex.value >= chapters.value.length - 1) { playing.value = false; chT.value = c.seconds; return; }
  goChapter(chIndex.value + 1, { quiet: true });
}
watch(() => `${chIndex.value}:${beatIndex.value}`, () => { manualView.value = null; });
const view = computed(() => binaryOn.value ? "binary" : manualView.value ?? beat.value?.view ?? autoView.value);
const coreT = computed(() => coreTemperature(track.value, state.value));
const docViz = computed(() => {
  // 자막 하나에 카드가 여럿이면 시간 순서대로 하나씩만 띄운다. p는 그 카드 안의 진행(0–1)
  const c = cardAt(beatCards(beat.value), beatProgress.value);
  if (!c || (c.viz === "pulse" && !pulsation.value)) return null;
  return { kind: c.viz, mode: c.mode, p: c.p, key: `${chapter.value.id}-${beatIndex.value}-${c.index}` };
});
const VIEW_NAMES = { star: "항성", interior: "단면", system: "행성계" };
function setView(v) { manualView.value = manualView.value === v ? null : v; }

// 형제 별: 같은 구름에서 같은 날 태어난 별들(성단 등시선)
const sibTracks = shallowRef([]);
watch(() => preset.value.z, z => { sibTracks.value = siblingTracks(z); }, { immediate: true });
const sibAge = computed(() => Number(age.value.toPrecision(3)));
const siblings = computed(() => sibTracks.value.length ? siblingsAt(sibTracks.value, sibAge.value) : null);

// 접히는 줄: 한쪽에 하나만 펼친다. 오른쪽은 단계가 주인공 카드를 고르고, 사용자가 고르면 다음 단계까지 유지.
const autoRight = computed(() => {
  if (interior.value.collapse || stage.value.explosion) return neutrino.value.share ? "nu" : "lesson";
  if (pulsation.value) return "pulse";
  if (view.value === "system" && hz.value) return "hz";
  if (view.value === "interior" && !interior.value.cloud && !interior.value.horizon) return "interior";
  return "lesson";
});
// 여러 행을 함께 펼칠 수 있음. 오른쪽은 장면에 맞는 행이 자동으로 열리되, 사용자가 닫으면 닫힌 채로 둔다.
const rightOpened = ref(new Set());
const rightClosed = ref(new Set());
function isRight(id) { return rightOpened.value.has(id) || (id === autoRight.value && !rightClosed.value.has(id)); }
function toggleRight(id) {
  const open = isRight(id), o = new Set(rightOpened.value), c = new Set(rightClosed.value);
  if (open) { o.delete(id); c.add(id); } else { o.add(id); c.delete(id); }
  rightOpened.value = o; rightClosed.value = c;
}
const leftOpenRows = ref(new Set(["fate"]));
const isLeft = id => leftOpenRows.value.has(id);
function toggleLeft(id) { const n = new Set(leftOpenRows.value); n.has(id) ? n.delete(id) : n.add(id); leftOpenRows.value = n; }
const energyValue = computed(() => {
  const e = energy.value;
  if (e.radYears) return `빛이 새어 나오는 데 ${formatYears(e.radYears)}`;
  return { fusion: "대류로 운반", cooling: "남은 열로 식는 중", neutrino: "중성미자로 탈출", contraction: "중력 수축열", none: "없음" }[e.mode] ?? "";
});
const supportName = computed(() => SUPPORT[interior.value.support]?.name ?? "");
const radiusText = computed(() => state.value.r < 1e-3 ? `${formatQuantity(state.value.r * 696000)} km` : `${formatQuantity(state.value.r)} R☉`);
// 끝 장을 다 본 뒤 권할 다음 이야기(투어 순서)
const upNext = computed(() => story.value ? nextStory(story.value) : null);
// 쌍성은 장 대신 단계로 흐르므로 마지막 단계를 다 봤는지로 판단한다
const storyEnded = computed(() => !playing.value && (binaryOn.value
  ? binaryStep.value === binaryScenario.value.steps.length - 1 && binT.value >= binSeconds.value
  : chIndex.value >= chapters.value.length - 1 && chT.value >= (chapter.value?.seconds ?? 0)));
// 위쪽 가운데 제목의 영문 이름
const TITLE_EN = {
  "sun": "the sun", "proxima": "proxima centauri", "sirius": "sirius a", "rigel": "rigel", "betelgeuse": "betelgeuse",
  "eta-carinae": "eta carinae a", "cosmic-dawn": "cosmic dawn", "solar-system": "birth of the solar system",
  "galaxies": "galaxies and black holes", "cosmic-end": "end of the universe", "binary": "binary stars",
};
const storyTitleEn = computed(() => binaryOn.value ? TITLE_EN.binary : TITLE_EN[storyDef.value?.id] ?? "");
// 자막 마지막 줄은 챕터 줄과 같은 높이에 둔다. 다만 그 줄이 양옆 챕터 글자에 닿으면 자막을 한 줄 위로 올린다
const bottomEl = ref(null);
const binBottomEl = ref(null);
const capStacked = ref(false);
function checkCaptionFit() {
  const root = binaryOn.value ? binBottomEl.value : bottomEl.value;
  const now = root?.querySelector(".gx-ch-now"), next = root?.querySelector(".gx-ch-next");
  const caps = root?.querySelectorAll(".gx-caption p");
  const text = caps?.[caps.length - 1];
  if (!root || !now || !text) { capStacked.value = false; return; }
  const range = document.createRange(); range.selectNodeContents(text);
  const rects = [...range.getClientRects()].filter(r => r.width > 0);
  if (!rects.length) return;
  const lastBottom = Math.max(...rects.map(r => r.bottom));
  const line = rects.filter(r => r.bottom > lastBottom - 4);
  const left = Math.min(...line.map(r => r.left)), right = Math.max(...line.map(r => r.right));
  const gap = 16;
  capStacked.value = left < now.getBoundingClientRect().right + gap || (!!next && right > next.getBoundingClientRect().left - gap);
}
const refitCaption = () => nextTick(checkCaptionFit);
const storyTitle = computed(() => binaryOn.value ? "쌍성" : storyDef.value && storyDef.value.kind !== "star" ? storyDef.value.title : preset.value.name);
function openStory(id, { continued = false } = {}) {
  playSound("click");
  skipPrologue.value = continued;
  leftOpen.value = false;
  rightOpen.value = false;
  if (id === "binary") {
    binaryOn.value = true;
    binaryStep.value = 0; binaryFrom.value = 0; binT.value = 0; // 시리우스부터 네 쌍성계를 차례로
    playing.value = true;
    rightOpen.value = false; // 쌍성계는 오른쪽 패널을 접은 채로 시작
  } else {
    binaryOn.value = false;
    const def = storyById(id);
    presetId.value = def?.preset ?? id;
  }
  story.value = id;
  // 별이 바뀌면 track watch가 1장으로 돌린다. 같은 별을 다시 골라도 1장부터
  nextTick(() => {
    if (id === "binary") return;
    goChapter(0, { quiet: true });
    playing.value = true;
  });
}
function leaveStory() {
  playSound("click");
  playing.value = false;
  binaryOn.value = false;
  leftOpen.value = false;
  rightOpen.value = false;
  story.value = null;
}

// 하단 계기판: 모드 휠과 오른쪽 버튼 사이에 [원소 | 조작 | H–R]이 들어가는지 잰다
const consoleBox = ref({ left: 16, right: 16, fits: false });
watch(() => [consoleBox.value.left, consoleBox.value.right], refitCaption);
watch(binaryOn, refitCaption);
function measureConsole() {
  const wheel = document.querySelector(".mode-switch")?.getBoundingClientRect();
  const tools = [...document.querySelectorAll(".music-trigger")].map(e => e.getBoundingClientRect()).filter(r => r.width);
  const left = (wheel?.width ? wheel.right : 0) + 16;
  const right = innerWidth - (tools.length ? Math.min(...tools.map(r => r.left)) : innerWidth) + 16;
  consoleBox.value = { left, right, fits: innerWidth - left - right >= 2 * 170 + 440 + 24 };
}
const sci = n => {
  if (!Number.isFinite(n) || n <= 0) return "0";
  const e = Math.floor(Math.log10(n));
  const sup = String(e).replace(/-/g, "⁻").replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
  return `${(n / 10 ** e).toFixed(1)}×10${sup}`;
};
// 광도 곡선 미리보기(한 주기 반)
const curvePath = computed(() => {
  if (!pulsation.value) return "";
  let d = "";
  for (let i = 0; i <= 120; i++) {
    const ph = i / 80;
    d += `${i ? "L" : "M"}${(i / 120 * 200).toFixed(1)} ${(22 - lightCurve(pulsation.value.shape, ph) * 16).toFixed(1)}`;
  }
  return d;
});
const PULSE_VISUAL_SECONDS = 2.4;
const pulsePhase = ref(0);

// 쌍성 시나리오
const binaryId = ref(BINARY_SCENARIOS[0].id);
const binaryScenario = computed(() => BINARY_SCENARIOS.find(b => b.id === binaryId.value));
const binaryStep = ref(0);
const binarySystem = computed(() => binaryScenario.value.steps[binaryStep.value]?.sysName?.split(" — "));
const binaryFrom = ref(0);
let binaryK = 1;
let binaryBlast = 0;
let binaryAngle = 0;
// 쌍성도 항성 이야기처럼 단계(장)마다 자막 길이만큼 머문 뒤 다음 단계로 넘어간다
const binT = ref(0);
const binSeconds = computed(() => beatSeconds(binaryScenario.value.steps[binaryStep.value].text));
const binProgress = computed(() => Math.min(1, binT.value / binSeconds.value));
const binCard = computed(() => cardAt(beatCards(binaryScenario.value.steps[binaryStep.value]), binProgress.value));
function setBinaryStep(n, { quiet = false } = {}) {
  binT.value = 0;
  binaryFrom.value = binaryStep.value;
  binaryStep.value = Math.max(0, Math.min(binaryScenario.value.steps.length - 1, n));
  // 병합 단계로 곧바로 들어가면(슬라이더·단계 버튼) 앞 단계에서 이어지는 나선·병합 연출을 처음부터 보여 준다
  const st = binaryScenario.value.steps[binaryStep.value];
  if (st.merge && binaryFrom.value !== binaryStep.value - 1 && binaryStep.value > 0) binaryFrom.value = binaryStep.value - 1;
  binaryK = binaryFrom.value === binaryStep.value ? 1 : 0;
  binaryBlast = 0;
  if (!quiet) playSound("click");
}
// 재생 바: 쌍성계가 바뀌는 곳은 간격을 넓히고, 제목 위에 쌍성계 이름을 띄운다
const binParts = computed(() => binaryScenario.value.steps.map((st, i, all) => {
  const seconds = beatSeconds(st.text);
  return { key: i, title: st.title, seconds, beats: [seconds], group: st.sysName.split(" — ")[0], gap: i && all[i - 1].sys !== st.sys ? 11 : undefined };
}));
const binTime = i => binaryScenario.value.steps[i].when ?? "";
function binScrubTo(i, t) {
  binaryStep.value = i;
  binaryFrom.value = Math.max(0, i - 1);
  binT.value = Math.min(binSeconds.value - 0.05, Math.max(0, t));
  // 멈춘 채로 옮겨도 그 순간의 모습(앞 단계에서 넘어온 정도, 폭발이 번진 정도)이 그대로 보이게 맞춘다
  const trans = binTransition(i);
  binaryK = i === 0 ? 1 : Math.min(1, binT.value / trans);
  binaryBlast = i === 0 ? binT.value : Math.max(0, binT.value - trans);
}
// 앞 단계에서 이 단계로 넘어오는 데 걸리는 시간(초).
// 병합은 앞 나선 단계 길이에 맞춘다(처프를 60:40으로 나눠, 속도가 단계 경계에서 끊기지 않게)
function binTransition(i) {
  const st = binaryScenario.value.steps[i], prev = binaryScenario.value.steps[i - 1];
  return st.merge && prev?.inspiral ? (beatSeconds(prev.text) + 1.5) * (0.4 / 0.6) : st.transition ?? 3.2;
}
// 쌍성계 고르기: 통합 시나리오에서 그 쌍성계의 첫 단계로 건너뛴다
function selectBinary(id) {
  const sys = binaryScenario.value.systems.find(x => x.id === id);
  if (!sys) return;
  binaryStep.value = sys.start; binaryFrom.value = sys.start; binaryK = 1; binaryBlast = 0; binT.value = 0; playSound("click");
}
function openBinary() {
  binaryOn.value = !binaryOn.value;
  playing.value = false;
  rightOpen.value = true;
  playSound("click");
}
const cutLabels = ref([]);
const starCallouts = ref([]);
const STAR_KIND = { main: "주계열성", subgiant: "준거성", redGiant: "적색거성", agb: "AGB 거성", planetaryNebula: "행성상 성운 핵", whiteDwarf: "백색왜성", neutronStar: "중성자별", blackHole: "블랙홀" };
// 단면 이름표의 층: 쌍성에서는 그 단계에 정해 둔 단면, 그 밖에는 지금 별의 내부
const binaryCut = computed(() => binaryOn.value ? binaryScenario.value.steps[binaryStep.value]?.interior ?? null : null);
const cutLayers = computed(() => binaryCut.value ?? interior.value.layers);
const labelLayout = computed(() => {
  const anchors = cutLabels.value.filter(a => !a.behind);
  if (!anchors.length) return [];
  const names = Object.fromEntries(cutLayers.value.map(l => [l.id, l]));
  const col = Math.max(...anchors.map(a => a.x)) + 46;
  const sorted = [...anchors].sort((a, b) => a.y - b.y);
  let y = -Infinity;
  return sorted.map(a => {
    y = Math.max(a.y, y + 30);
    const l = names[a.id];
    return { ...a, tx: col, ty: y, label: l?.label ?? "", el: l?.el };
  });
});
function pickMass(m) {
  custom.mass = Math.min(MAX_MASS, Math.max(MIN_MASS, m));
  custom.name = null;
  custom.estimated = false;
  presetId.value = "custom";
  playSound("click");
}
const examples = computed(() => (UNIVERSE_EXAMPLES[stage.value.key] ?? []));
function openInUniverse(id) {
  playSound("click");
  openSolar();
  store.universe.focusRequest = { id, adjustZoom: true, afterModeReturn: true };
}
function openStarInSandbox() {
  playSound("click");
  openSandbox(null, { mass: preset.value.mass, z: preset.value.z, ageGyr: age.value / 1e9 });
}
let pendingAge = null;
function selectPreset(id) {
  presetId.value = id;
  binaryOn.value = false;
  playSound("click");
}
let lastTrackPreset = "sun";
watch(track, (t, old) => {
  const tweak = presetId.value === "custom" && lastTrackPreset === "custom";
  lastTrackPreset = presetId.value;
  if (tweak && old) {
    // 직접 설정에서 질량만 바꿀 때: 같은 진화 단계의 같은 비율 지점을 유지한다(없는 단계면 가장 가까운 앞 단계)
    const prev = sampleTrack(old, createTimeline(old, timeMode.value).uToAge(u.value));
    const was = { key: prev.stage.key, fraction: prev.fraction, index: old.stages.findIndex(x => x.key === prev.stage.key) };
    const same = t.stages.find(s => s.key === was.key);
    if (same) u.value = timeline.value.ageToU(same.start + same.duration * Math.min(0.999, was.fraction));
    else {
      const i = Math.min(t.stages.length - 1, Math.max(0, was.index));
      u.value = timeline.value.ageToU(t.stages[i].start + t.stages[i].duration * 0.5);
    }
    syncChapterToAge(age.value);
    return;
  }
  playing.value = false;
  if (pendingAge != null) {
    u.value = timeline.value.ageToU(pendingAge);
    syncChapterToAge(pendingAge);
    pendingAge = null;
    return;
  }
  goChapter(0, { quiet: true }); // 새 별은 탄생부터 이야기한다
});

const relativeAge = computed(() => {
  if (presentAge.value == null) return "";
  const d = age.value - presentAge.value;
  if (Math.abs(d) < Math.max(1e3, track.value.msYears * 5e-5)) return "현재";
  return d > 0 ? `현재 +${formatYears(d)}` : `현재 −${formatYears(-d)}`;
});
function ageText(a) {
  return a < track.value.zamsAge ? `주계열 도달 ${formatYears(track.value.zamsAge - a)} 전` : `탄생 후 ${formatYears(a)}`;
}
const ageLabel = computed(() => ageText(age.value));

const metrics = computed(() => {
  const s = state.value;
  const z = zams.value;
  const ratio = (a, b) => a / b;
  const dark = stage.value.dark || stage.value.key === "cloud";
  return [
    { name: "광도", value: dark ? "—" : `${formatQuantity(s.l)} L☉`, delta: dark ? null : ratio(s.l, z.l) },
    stage.value.key === "cloud" ? { name: "크기", value: "약 0.1 광년", delta: null } : { name: "반경", value: s.r < 1e-3 ? `${formatQuantity(s.r * 696000)} km` : `${formatQuantity(s.r)} R☉`, delta: ratio(s.r, z.r), extra: s.r * R_SUN_AU > 0.05 ? `${formatQuantity(s.r * R_SUN_AU)} AU` : "" },
    { name: "표면 온도", value: dark ? "—" : `${formatQuantity(Math.round(s.t))} K`, delta: dark ? null : ratio(s.t, z.t) },
    { name: "질량", value: `${formatQuantity(s.m)} M☉`, delta: ratio(s.m, z.m) },
  ];
});
function deltaText(d) {
  if (d == null || !Number.isFinite(d)) return "";
  if (Math.abs(d - 1) < 0.005) return "주계열 시작과 같음";
  return d >= 1 ? `×${formatQuantity(d)}` : `×${formatQuantity(d)}`;
}

const starColor = computed(() => stage.value.dark ? "#000" : blackbodyHex(state.value.t));
const speed = computed(() => SPEEDS[speedStep.value]);

// 크기 눈금: 로그 반경 1e-5 ~ 1e4 R☉
const SCALE_MIN = -5;
const SCALE_MAX = 4;
const scaleMarks = [
  { r: 1.7e-5, name: "중성자별" }, { r: 0.0092, name: "지구" }, { r: 0.1, name: "목성" },
  { r: 1, name: "태양" }, { r: 215, name: "1 AU" }, { r: 1118, name: "목성 궤도" },
];
const scalePos = r => (Math.log10(Math.max(r, 10 ** SCALE_MIN)) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN);

let scene;
let raf;
let lastTime;
let lastRender;
let scrubResume = null;
let clock = 0;

function setStep(step) {
  speedStep.value = Math.min(SPEEDS.length - 1, Math.max(0, step));
  playSound("click");
}
function togglePlayback() {
  if (binaryOn.value && !playing.value && binaryStep.value === binaryScenario.value.steps.length - 1 && binT.value >= binSeconds.value) setBinaryStep(0, { quiet: true });
  else if (!binaryOn.value && !playing.value && storyEnded.value) goChapter(0, { quiet: true });
  playing.value = !playing.value;
  playSound(playing.value ? "play" : "pause");
  announcement.value = playing.value ? "재생" : "일시정지";
}
function onScrub(active) {
  if (active) { scrubResume = playing.value; playing.value = false; }
  else { syncChapterToAge(age.value); playing.value = !!scrubResume && u.value < 1; scrubResume = null; announcement.value = `${stage.value.name}, ${ageLabel.value}`; }
}
function jumpStage(delta) {
  const segs = timeline.value.segments;
  const i = segs.findIndex(s => u.value >= s.u0 - 1e-9 && u.value < s.u1);
  const current = i < 0 ? segs.length - 1 : i;
  const atStart = Math.abs(u.value - segs[current].u0) < 0.002;
  const target = delta < 0 ? (atStart ? current - 1 : current) : current + 1;
  if (target < 0) { u.value = 0; return; }
  if (target >= segs.length) { u.value = 1; return; }
  u.value = segs[target].u0 + Math.min((segs[target].u1 - segs[target].u0) * 0.02, 0.001);
  announcement.value = segs[target].stage.name;
}
function toPresent() {
  playing.value = false;
  u.value = timeline.value.ageToU(presentAge.value ?? track.value.zamsAge);
  syncChapterToAge(age.value);
}
function cycleSpeed() {
  speedStep.value = (speedStep.value + 1) % SPEEDS.length;
  playSound("click");
}

const flash = ref(false);
let flashTimer;
watch(() => stage.value.key, (key, was) => {
  if (key === was) return;
  playGenesisStage(stage.value.name);
  manualView.value = null;
  rightClosed.value = new Set();
  if (key === "supernova" && playing.value) {
    flash.value = true;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash.value = false; }, 1400);
  }
});
// 행성 삼킴 소리는 뺐다(챕터 진행 중에 거슬림). 보기가 바뀔 때의 클릭음은 유지한다
watch(view, () => playSound("click"));
function visualSize() { return Math.max(0.05, Math.min(1, (Math.log10(Math.max(state.value.r, 1e-3)) + 2) / 5)); }


function keydown(event) {
  if (story.value && acceptsPauseShortcut(event) && !settingsOpen.value && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    togglePlayback();
  }
}
// 이야기를 열면 그 이야기에 나오는 장면을 먼저 다 만들어 둔다. 재생 중에 만들면 그 순간 화면이 멈춘다
const preparing = ref(false);
const prepared = ref(0);
let prepareId = 0;
async function prepareStory() {
  const id = ++prepareId;
  if (!scene || !story.value) { preparing.value = false; return; }
  const kinds = binaryOn.value ? ["star"] : [...new Set(chapters.value.flatMap(c => c.beats.map(b => b.scene ?? c.scene ?? "star")))];
  prepared.value = 0;
  preparing.value = true;
  // 어떤 까닭으로든 준비가 끝나지 않아도 이야기는 시작한다(그때는 나올 때 만든다)
  await Promise.race([scene.prepare(kinds, k => { if (id === prepareId) prepared.value = k; }).catch(() => {}), new Promise(done => setTimeout(done, 15000))]);
  if (id === prepareId) { preparing.value = false; resetClock(); }
}
watch([story, binaryOn], () => { prepareStory(); }, { flush: "post" });
function contextLost(event) { event.preventDefault(); unavailable.value = true; }
function contextRestored() { unavailable.value = false; }

function animate(now) {
  if (document.hidden || preparing.value) {
    lastTime = undefined;
  } else {
    const dt = lastTime === undefined ? 0 : Math.min(0.1, (now - lastTime) / 1000);
    clock += dt;
    if (playing.value && dt) {
      const before = chIndex.value;
      docTick(dt * speed.value.value);
      if (chIndex.value !== before) announcement.value = chapter.value.title;
    }
    lastTime = now;
    if (view.value === "binary" && dt && playing.value) {
      binT.value += dt * speed.value.value;
      if (binT.value >= binSeconds.value + 1.5) {
        if (binaryStep.value < binaryScenario.value.steps.length - 1) setBinaryStep(binaryStep.value + 1, { quiet: true });
        else { playing.value = false; binT.value = binSeconds.value; }
      }
    }
    if (view.value === "binary" && dt) {
      // 전환·폭발·공전도 재생 속도를 따른다(단계 진행 binT와 같은 시간 기준 → 배속을 바꿔도 처프가 경계에서 끊기지 않음)
      // 일시정지 중에는 전환·폭발이 진행되지 않는다(공전만 계속 돈다)
      const sdt = playing.value ? dt * speed.value.value : 0;
      binaryK = Math.min(1, binaryK + sdt / binTransition(binaryStep.value));
      if (binaryK >= 1) binaryBlast += sdt;
    }
    // 이야기 선택기(불투명한 지도)가 덮고 있는 동안에는 3D를 그리지 않는다
    if (scene && story.value && !unavailable.value && (!preferences.fps || lastRender === undefined || now - lastRender >= 1000 / preferences.fps - 1)) {
      let binary = null;
      if (view.value === "binary") {
        binary = binaryFrame(binaryScenario.value, binaryFrom.value, binaryStep.value, binaryK, clock, binaryBlast, Math.min(1, binT.value / (binSeconds.value + 1.5)));  // 다음 단계로 넘어가는 순간까지(머무는 1.5초 포함) 계속 진행
        binaryAngle += (dt || 0) * speed.value.value * binary.omega;
        binary.angle = binaryAngle;
      }
      pulsePhase.value = clock / PULSE_VISUAL_SECONDS;
      const result = scene.render({
        primary: state.value, compare: null, track: track.value, view: view.value, planets: planets.value,
        bloom: preferences.bloom, time: clock, interior: interior.value, binary,
        hz: hz.value,
        systemFrame: !manualView.value && view.value === "system" ? 1.8 : null,
        free: freeScene.value,
        cue: { star: presetId.value, chapter: chapter.value?.id, beat: beatIndex.value, viz: beat.value?.viz, p: beatProgress.value },
      });
      cutLabels.value = result?.labels ?? [];
      // 쌍성 별 이름 콜아웃: 이름 + 지금 모습(진화 단계)
      starCallouts.value = binary && result?.stars ? result.stars.filter(c => !c.behind).map(c => {
        const st = binaryScenario.value.steps[binaryStep.value];
        // 두 별이 합쳐지는 단계에서는 맞닿기 전에 이름표가 서서히 사라지고, 블랙홀이 된 뒤에는 다시 나오지 않는다
        const fade = st.merge ? 1 - Math.min(1, Math.max(0, (binaryK - 0.55) / 0.35)) : 1;
        return { ...c, fade, name: st.labels[c.id === "a" ? 0 : 1], kind: STAR_KIND[binary[c.id].stage.key] ?? "" };
      }) : [];
      lastRender = now;
    }
  }
  raf = requestAnimationFrame(animate);
}
function resetClock() { lastTime = undefined; }

// Constellation: 지금 별(질량·금속량·나이)로 장면을 공유한다. 받은 장면은 genesisTarget으로 열린다.
const releaseScene = registerScene("genesis", () => ({
  mass: preset.value.mass, z: preset.value.z, ageGyr: age.value / 1e9, name: preset.value.name ?? null,
}));
onBeforeUnmount(releaseScene);
onMounted(() => {
  goChapter(0, { quiet: true });
  // 샌드박스·공유 장면에서 넘어온 별: 같은 질량·금속량·나이로 연다
  const target = genesisTarget.value;
  genesisTarget.value = null;
  if (target) {
    custom.mass = Number(Math.min(MAX_MASS, Math.max(MIN_MASS, target.mass)).toPrecision(3));
    if (target.z) custom.z = target.z;
    custom.name = target.name ?? null;
    custom.estimated = Boolean(target.estimated);
    custom.fromMass = custom.mass;
    pendingAge = target.ageGyr != null ? target.ageGyr * 1e9 : null;
    presetId.value = "custom";
    // 넘겨받은 별은 질량이 가장 가까운 별 갈래 이야기(적색왜성·태양형·무거운 별·극대질량)로 연다
    story.value = STAR_GROUPS.reduce((a, b) => Math.abs(Math.log(PRESETS.find(p => p.id === b).mass / custom.mass)) < Math.abs(Math.log(PRESETS.find(p => p.id === a).mass / custom.mass)) ? b : a);
  }
  try {
    scene = createGenesisScene(host.value, () => renderPixelRatio(2));
    scene.canvas.addEventListener("webglcontextlost", contextLost);
    scene.canvas.addEventListener("webglcontextrestored", contextRestored);
    if (story.value) prepareStory();
  } catch {
    unavailable.value = true;
  }
  window.addEventListener("keydown", keydown);
  window.addEventListener("resize", measureConsole);
  window.addEventListener("resize", refitCaption);
  requestAnimationFrame(measureConsole);
  setTimeout(measureConsole, 600);
  document.addEventListener("visibilitychange", resetClock);
  raf = requestAnimationFrame(animate);
  if (import.meta.env.DEV) window.__genesis = { u, age, state, track, view, manualView, binaryOn, playing, presetId, custom, story, chIndex, chT, chapters, detailOpen, leftOpen, rightOpen, scrubTo, binScrubTo, binSeconds, binaryScenario, binaryStep, beatIndex, speedStep, preparing };
});

onBeforeUnmount(() => {
  updateGenesisDrone(false);
  clearTimeout(flashTimer);
  cancelAnimationFrame(raf);
  window.removeEventListener("keydown", keydown);
  window.removeEventListener("resize", measureConsole); window.removeEventListener("resize", refitCaption);
  document.removeEventListener("visibilitychange", resetClock);
  scene?.canvas.removeEventListener("webglcontextlost", contextLost);
  scene?.canvas.removeEventListener("webglcontextrestored", contextRestored);
  scene?.dispose();
  if (import.meta.env.DEV) delete window.__genesis;
});
onBeforeUnmount(registerModeDiagnostics("genesis", () => ({
  "항성": preset.value.name, "나이": ageLabel.value, "항성 진화 단계": stage.value.name,
  "재생": playing.value ? "재생 중" : "정지", "보기": view.value,
})));
</script>

<template>
  <main class="genesis-view" :class="{ 'is-flash': flash, 'is-atlas': !story }" aria-label="Genesis">
    <Transition name="gx-atlas">
      <GenesisAtlas v-if="!story" @open="openStory" />
    </Transition>
    <button v-if="story" type="button" class="gx-back" aria-label="이야기 목록으로" @click="leaveStory">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12H5m6-6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>우주의 역사</span>
    </button>
    <header v-if="story" class="gx-title" aria-label="이야기 제목">
      <h1>{{ storyTitle }}</h1>
      <p v-if="storyTitleEn">{{ storyTitleEn }}</p>
      <!-- 쌍성: 지금 보고 있는 쌍성계 -->
      <Transition name="gx-ch" mode="out-in">
        <p v-if="binaryOn && binarySystem" :key="binarySystem[0]" class="gx-title-sys">{{ binarySystem[0] }}</p>
      </Transition>
    </header>
    <Transition name="gx-rise">
      <div v-if="story && upNext && storyEnded" class="gx-next" :class="{ 'is-pick': upNext.choices }" role="dialog" aria-label="다음 이야기">
        <small>{{ upNext.tourTitle }}<template v-if="upNext.step"> · {{ upNext.step }} / {{ upNext.total }}</template></small>
        <p>{{ upNext.bridge }}</p>
        <!-- 갈래가 여럿이면 첫 화면과 같은 그림으로 늘어놓고 고르게 한다 -->
        <div v-if="upNext.choices" class="gx-next-pick">
          <GenesisAtlasNode v-for="n in upNext.choices.map(s => storyNode(s.id))" :key="n.story" :node="n" :title="n.title"
            :label="n.label" :sub="n.sub" :category="n.category" :thumb="n.thumb" @open="id => openStory(id, { continued: true })" />
        </div>
        <button v-else type="button" class="gx-next-go" @click="openStory(upNext.story.id, { continued: true })">다음: {{ upNext.story.title }} ▶</button>
        <button type="button" class="gx-next-again" @click="goChapter(0)">↺ 처음부터 다시 보기</button>
      </div>
    </Transition>
    <div ref="host" class="genesis-scene" aria-hidden="true"></div>
    <Transition name="gx-prepare">
      <div v-if="preparing" class="gx-prepare" role="status">
        <p>장면을 준비하고 있습니다</p>
        <i aria-hidden="true" :style="{ '--p': prepared }"></i>
      </div>
    </Transition>
    <div v-if="unavailable" class="genesis-fallback" aria-hidden="true">
      <span :style="{ '--star': starColor, '--size': `${8 + visualSize() * 23}vmin` }"></span>
    </div>


    <!-- 왼쪽 사이드패널: 이 별은 누구인가 -->
    <div class="gx-dockside gx-dockside-left" :class="{ 'is-closed': !leftOpen }">
      <aside class="gx-panel" aria-label="이 별은 누구인가" :inert="!leftOpen">
        <section class="gx-picker" aria-label="이 별">
          <h2 class="gx-story-name">{{ storyTitle }}</h2>
          <p v-if="panelKey" class="gx-sub">{{ storyDef?.note }}</p>
          <p v-else class="gx-sub">{{ binaryOn ? "별의 절반 이상은 짝이 있습니다" : `${formatQuantity(track.mass)} M☉ · ${lifeSummary}` }}</p>
        </section>
        <GenesisStoryPanels v-if="panelKey" side="left" :story-id="panelKey" :chapter="chapter" :beat="beat" :chapters="chapters" />
        <template v-else>
        <GenesisFuel class="gx-fuel" :track="track" :timeline="timeline" :u="u" @seek="v => { playing = false; u = v; }" />
        <section class="gx-life" aria-label="생애 연표">
          <div class="gx-life-head"><span>생애 연표</span><small>실제 기간 비율</small></div>
          <GenesisLifeBars :track="track" :stage-key="stage.key" @seek="seekAge" />
        </section>
        <div class="gx-rows">
          <GenesisRow label="운명" :value="STAGE_INFO[track.remnant.stage].name" :open="isLeft('fate')" @toggle="toggleLeft('fate')">
            <GenesisDestiny compact :mass="track.mass" @pick="pickMass" />
          </GenesisRow>
          <GenesisRow label="크기" :value="radiusText" :open="isLeft('size')" @toggle="toggleLeft('size')">
            <div class="gx-scale-rail">
              <span v-for="(mark, i) in scaleMarks" :key="mark.name" class="gx-scale-mark" :class="{ low: i % 2 }" :style="{ left: `${scalePos(mark.r) * 100}%` }">
                <i></i><em>{{ mark.name }}</em>
              </span>
              <span class="gx-scale-now" :style="{ left: `${scalePos(state.r) * 100}%`, '--c': starColor }"></span>
            </div>
            <p v-if="reach" class="gx-card-text">태양 자리에 두면 <b class="gx-hl">{{ reach.text }}</b> · {{ reach.sub }}</p>
          </GenesisRow>
          <GenesisRow label="형제 별" :value="siblings?.turnoff ? `전향점 ${formatQuantity(siblings.turnoff.mass)} M☉` : '모두 주계열을 떠남'" :open="isLeft('sib')" @toggle="toggleLeft('sib')">
            <p class="gx-card-text">같은 구름에서 같은 날 태어난 별 300여 개가 H–R 도표에 함께 찍힙니다. 주계열에 남은 가장 무거운 별(점선 원)이 꺾이는 곳 — 천문학자들은 이 전향점으로 성단의 나이를 잽니다.</p>
            <p v-if="siblings" class="gx-card-text">주계열 {{ siblings.counts.ms }} · 거성 {{ siblings.counts.giant }} · 죽은 별 {{ siblings.counts.dead }}<template v-if="siblings.counts.pre"> · 태어나는 중 {{ siblings.counts.pre }}</template></p>
          </GenesisRow>
          <GenesisRow label="원소의 기원" :open="isLeft('el')" @toggle="toggleLeft('el')">
            <GenesisElementsMini :stage-key="stage.key" :fraction="state.fraction" :mass="track.mass" />
          </GenesisRow>
          <GenesisRow label="H–R 도표" :open="isLeft('hr')" @toggle="toggleLeft('hr')">
            <GenesisHrChart plain :tracks="chartTracks" :siblings="siblings" @seek="seekAge" />
          </GenesisRow>
        </div>
        </template>
      </aside>
      <button type="button" class="gx-handle" :aria-expanded="leftOpen" :aria-label="leftOpen ? '왼쪽 패널 접기' : '왼쪽 패널 펴기'" @click="leftOpen = !leftOpen">
        <svg viewBox="0 0 10 13" aria-hidden="true"><path d="M7 1L2 6.5 7 12" /></svg>
      </button>
    </div>

    <!-- 쌍성: 별마다 이름 콜아웃(별 위로 짧은 선 + 이름표) -->
    <div v-if="binaryOn && starCallouts.length" class="gx-star-callouts" aria-hidden="true">
      <div v-for="c in starCallouts" :key="c.id" class="gx-star-callout" :style="{ left: `${c.x}px`, top: `${c.y}px`, opacity: c.fade }">
        <span class="gx-sc-tag"><b>{{ c.name }}</b><small v-if="c.kind">{{ c.kind }}</small></span>
      </div>
    </div>

    <!-- 단면 보기: 3D 절단면 위 층 이름표 -->
    <template v-if="view === 'interior' || binaryCut">
      <svg v-if="labelLayout.length" class="gx-cut-lines" aria-hidden="true">
        <g v-for="l in labelLayout" :key="l.id">
          <polyline :points="`${l.x},${l.y} ${l.tx - 8},${l.ty} ${l.tx - 2},${l.ty}`" />
          <circle :cx="l.x" :cy="l.y" r="2.4" />
        </g>
      </svg>
      <div class="gx-cut-labels" aria-hidden="true">
        <span v-for="l in labelLayout" :key="l.id" :style="{ left: `${l.tx}px`, top: `${l.ty}px` }">{{ l.label }}</span>
      </div>
    </template>

    <!-- 오른쪽 사이드패널: 지금 무슨 일이 일어나나 -->
    <div class="gx-dockside gx-dockside-right" :class="{ 'is-closed': !rightOpen }">
      <aside class="gx-panel" aria-label="지금 일어나는 일" :inert="!rightOpen">
        <GenesisBinary v-if="binaryOn" :scenario-id="binaryId" :step="binaryStep" @select="selectBinary" @step="setBinaryStep" @close="openBinary" />
        <section v-else-if="panelKey" class="gx-info" aria-label="자료">
          <GenesisStoryPanels side="right" :story-id="panelKey" :chapter="chapter" :beat="beat" :chapters="chapters.filter(c => c.segment === chapter.segment)" @jump="goChapter" @scene="setSceneOverride" />
        </section>
        <section v-else id="gx-info" class="gx-info" aria-label="항성 정보">
          <div class="gx-views" role="group" aria-label="보기">
            <span class="gx-views-auto" :class="{ on: !manualView }">{{ manualView ? "직접" : "자동" }}</span>
            <button v-for="(name, key) in VIEW_NAMES" :key="key" type="button" :aria-pressed="view === key" :class="{ held: manualView === key }" @click="setView(key)">{{ name }}</button>
          </div>
          <div class="gx-info-head">
            <span class="gx-eyebrow">{{ stage.instant ? "사건" : "진화 단계" }} · {{ stage.short }}</span>
            <h2>{{ stage.name }}</h2>
            <p class="gx-time"><strong>{{ ageLabel }}</strong><span v-if="age >= track.zamsAge && relativeAge"> · {{ relativeAge }}</span></p>
          </div>
          <p class="gx-lead">{{ stage.note }}</p>
          <dl class="gx-strip">
            <div v-for="metric in metrics.slice(0, 3)" :key="metric.name">
              <dt><GenesisTerm :term="metric.name" /></dt>
              <dd>{{ metric.value }}</dd>
              <dd class="gx-delta" :class="{ up: metric.delta > 1.005, down: metric.delta < 0.995 }">{{ deltaText(metric.delta) }}</dd>
            </div>
          </dl>
          <div class="gx-rows">
            <GenesisRow v-if="lesson.length" label="해설" :value="stage.short" :open="isRight('lesson')" @toggle="toggleRight('lesson')">
              <div class="gx-lesson">
                <p v-for="part in lesson.filter(p => p.key === 'what')" :key="part.key"><template v-for="(bit, i) in part.parts" :key="i"><GenesisTerm v-if="bit.term" :term="bit.term" /><template v-else>{{ bit.text }}</template></template></p>
                <details v-if="lesson.length > 1" class="gx-more">
                  <summary>왜 그럴까 · 관측 증거</summary>
                  <p v-for="part in lesson.filter(p => p.key !== 'what')" :key="part.key" :class="`gx-lesson-${part.key}`">
                    <span class="gx-lesson-k">{{ part.label }}</span>
                    <template v-for="(bit, i) in part.parts" :key="i"><GenesisTerm v-if="bit.term" :term="bit.term" /><template v-else>{{ bit.text }}</template></template>
                  </p>
                </details>
              </div>
            </GenesisRow>
            <GenesisRow label="내부" :value="interior.cloud ? '아직 별이 아님' : interior.horizon ? '볼 수 없음' : supportName" :open="isRight('interior')" @toggle="toggleRight('interior')">
              <GenesisInterior :interior="interior" :stage-name="stage.name" />
            </GenesisRow>
            <GenesisRow label="에너지 흐름" :value="energyValue" :open="isRight('energy')" @toggle="toggleRight('energy')">
              <p class="gx-card-text">{{ energy.text }}</p>
              <p v-if="energy.hook" class="gx-card-hook">{{ energy.hook }}</p>
              <p v-if="energy.mode === 'fusion' && view === 'interior'" class="gx-card-text gx-dim">단면의 흰 선은 광자의 무작위 행보, 노란 점은 대류 덩어리입니다.</p>
            </GenesisRow>
            <GenesisRow v-if="neutrino.share" :value="`에너지의 ${neutrino.share >= 0.985 ? '99' : neutrino.share >= 0.1 ? Math.round(neutrino.share * 100) : (neutrino.share * 100).toFixed(1)}%`" label="중성미자" :open="isRight('nu')" @toggle="toggleRight('nu')">
              <div class="gx-nu-bar" role="img" aria-label="빛 대 중성미자 에너지 비율"><i :style="{ width: `${Math.max(neutrino.share * 100, 1.5)}%` }"></i></div>
              <p class="gx-card-text">{{ neutrino.note }}<template v-if="neutrino.perSecond"> 초당 {{ sci(neutrino.perSecond) }}개.</template></p>
              <p v-if="neutrino.earth" class="gx-card-hook">{{ neutrino.earth }}</p>
            </GenesisRow>
            <GenesisRow v-if="pulsation" label="변광" :value="`${pulsation.name} · ${formatPeriod(pulsation.periodDays)}`" :open="isRight('pulse')" @toggle="toggleRight('pulse')">
              <svg viewBox="0 0 200 44" class="gx-curve" role="img" :aria-label="`광도 곡선, 주기 ${formatPeriod(pulsation.periodDays)}`">
                <path :d="curvePath" />
                <circle :cx="((pulsePhase % 1) * 80 / 120 * 200)" :cy="22 - lightCurve(pulsation.shape, pulsePhase) * 16" r="3.2" />
              </svg>
              <p class="gx-card-text">{{ pulsation.note }} ({{ pulsation.example }})</p>
              <p v-if="pulsation.ladder" class="gx-card-hook">주기로 진짜 밝기를 알고, 겉보기 밝기와 비교해 거리를 잽니다. 허블은 1923년 이 방법으로 안드로메다가 다른 은하임을 증명했습니다.</p>
            </GenesisRow>
            <GenesisRow v-if="hz" label="생명 가능 영역" :value="`${formatQuantity(hz.inner)}–${formatQuantity(hz.outer)} AU`" :open="isRight('hz')" @toggle="toggleRight('hz')">
              <ul v-if="climates.length" class="gx-climates">
                <li v-for="p in climates" :key="p.name" :class="p.climate.status"><b>{{ p.name }}</b><span>{{ p.climate.text }}</span><small>햇빛 지구의 {{ formatQuantity(p.climate.s) }}배 · {{ Math.round(p.climate.tEq - 273) }}°C(온실효과 제외)</small></li>
              </ul>
              <p v-else class="gx-card-text">별이 밝아질수록 바깥으로 옮겨갑니다. 행성계 보기에서 초록 띠로 보입니다.</p>
            </GenesisRow>
            <GenesisRow label="더 알아보기" :open="isRight('more')" @toggle="toggleRight('more')">
              <button type="button" class="gx-sandbox-link" @click="openStarInSandbox">이 별로 Sandbox 중력 실험 <i aria-hidden="true">↗</i></button>
              <div v-if="examples.length" class="gx-examples">
                <span>Universe에서 실제 모습 보기</span>
                <button v-for="ex in examples" :key="ex.id + ex.name" type="button" @click="openInUniverse(ex.id)">{{ ex.name }} <i aria-hidden="true">↗</i></button>
              </div>
              <p class="gx-card-text">질량–광도·질량–반경 관계와 단계별 수명 비율(Hurley 외 2000류)로 만든 해석적 근사입니다. 태양 경로는 MESA 기준점에 맞춰 보정했습니다. 배율은 주계열 시작(<GenesisTerm term="ZAMS" />) 대비이고, 항성 보기의 크기는 로그로 압축되며 점선 원이 태양 크기입니다.</p>
            </GenesisRow>
          </div>
          <p v-if="unavailable" role="status" class="gx-note">3D 렌더링을 사용할 수 없어 간이 장면을 표시합니다.</p>
        </section>
      </aside>
      <button type="button" class="gx-handle" :aria-expanded="rightOpen" :aria-label="rightOpen ? '오른쪽 패널 접기' : '오른쪽 패널 펴기'" @click="rightOpen = !rightOpen">
        <svg viewBox="0 0 10 13" aria-hidden="true"><path d="M3 1l5 5.5L3 12" /></svg>
      </button>
    </div>

    <!-- 다큐멘터리 시각화: 한 순간에 화면 왼쪽에 그림 하나(앞 카드가 다 사라진 뒤 다음 카드가 나온다) -->
    <Transition name="gx-viz" mode="out-in">
      <aside v-if="binaryOn && binCard" :key="`bin-${binaryId}-${binaryStep}-${binCard.index}`" class="gx-viz" :class="{ shifted: leftOpen }" aria-live="polite">
        <GenesisBinaryViz :kind="binCard.viz" :p="binCard.p" :step="binaryScenario.steps[binaryStep]" :labels="binaryScenario.steps[binaryStep].labels" :first="binaryScenario.steps[binaryStep].first" />
      </aside>
      <aside v-else-if="docViz && !binaryOn" :key="docViz.key" class="gx-viz" :class="{ shifted: leftOpen }" aria-live="polite">
        <GenesisDocViz :kind="docViz.kind" :mode="docViz.mode" :p="docViz.p"
          :d="{ name: preset.name, track, timeline, u, state, coreT, neutrino, pulsation, phase: pulsePhase, chartTracks }"
          @seek-u="v => { playing = false; u = v; syncChapterToAge(age); }" @seek-age="seekAge" @pick="pickMass" />
      </aside>
    </Transition>

    <!-- 아래: 자막 + 장 진행 막대 (자세히: 원소 · 타임라인 · H–R 계기판) -->
    <!-- 쌍성: 항성 이야기와 같은 자막 + 단계(장) 표시 + 진행 막대 -->
    <div v-if="binaryOn" ref="binBottomEl" class="gx-bottom" :class="{ 'is-stacked': capStacked, 'is-scrubbing': scrubHover }" :style="{ left: `${consoleBox.left}px`, right: `${consoleBox.right}px` }">
      <Transition name="gx-cap" mode="out-in" @enter="refitCaption">
        <div :key="`${binaryId}-${binaryStep}`" class="gx-caption">
          <span v-if="binaryScenario.steps[binaryStep].when" class="gx-cap-k"><em>{{ binaryScenario.steps[binaryStep].when }}</em></span>
          <p>{{ binaryScenario.steps[binaryStep].text }}</p>
        </div>
      </Transition>
      <div class="gx-chrow">
        <Transition name="gx-ch" mode="out-in" @enter="refitCaption">
          <span :key="`${binaryId}-${binaryStep}`" class="gx-ch-now"><b>{{ binaryStep + 1 }} / {{ binaryScenario.steps.length }}</b>{{ binaryScenario.steps[binaryStep].title }}</span>
        </Transition>
        <Transition name="gx-ch" mode="out-in" @enter="refitCaption">
          <button v-if="binaryScenario.steps[binaryStep + 1]" :key="`${binaryId}-${binaryStep}-n`" type="button" class="gx-ch-next" :aria-label="`다음 단계: ${binaryScenario.steps[binaryStep + 1].title}`" @click="setBinaryStep(binaryStep + 1)">{{ binaryScenario.steps[binaryStep + 1].title }} ›</button>
        </Transition>
      </div>
      <div class="gx-docbar" aria-label="쌍성 진행">
        <button type="button" class="gx-step" aria-label="이전 단계" @click="setBinaryStep(binaryStep - (binT > 2 ? 0 : 1))">‹</button>
        <button type="button" class="gx-play" :aria-label="playing ? '일시정지' : '재생'" @click="togglePlayback">
          <svg v-if="playing" viewBox="0 0 16 16"><path d="M5 3v10M11 3v10" /></svg>
          <svg v-else viewBox="0 0 16 16"><path d="M5 3l8 5-8 5z" /></svg>
        </button>
        <button type="button" class="gx-step" aria-label="다음 단계" @click="setBinaryStep(binaryStep + 1)">›</button>
        <GenesisScrub :parts="binParts" :index="binaryStep" :progress="binProgress" unit="단계" :time-at="binTime" @start="scrubStart" @scrub="binScrubTo" @end="scrubEnd" @jump="setBinaryStep" @hover="v => scrubHover = v" />
        <button type="button" class="gx-rate" :aria-label="`재생 속도 ${speed.label}, 눌러서 바꾸기`" @click="cycleSpeed">{{ speed.label }}</button>
      </div>
    </div>
    <div v-show="!binaryOn" ref="bottomEl" class="gx-bottom" :class="{ 'is-stacked': capStacked, 'is-scrubbing': scrubHover }" :style="{ left: `${consoleBox.left}px`, right: `${consoleBox.right}px` }">
      <Transition name="gx-cap" mode="out-in" @enter="refitCaption">
        <div :key="`${chapter.id}-${beatIndex}`" class="gx-caption">
          <span v-if="chapter.offTrack || !chapter.finale" class="gx-cap-k"><em v-if="chapter.offTrack">{{ beat.age ?? beat.when }}</em><em v-else>{{ ageLabel }}</em></span>
          <p>{{ beat.text }}</p>
        </div>
      </Transition>
      <!-- 챕터 표시(왼쪽)와 다음 챕터(오른쪽): 해설이 아니라 챕터가 바뀔 때만 바뀐다 -->
      <div v-if="!detailOpen" class="gx-chrow">
        <Transition name="gx-ch" mode="out-in" @enter="refitCaption">
          <span :key="chapter.id" class="gx-ch-now"><b>{{ chapter.index + 1 }} / {{ chapters.length }}</b>{{ chapter.title }}</span>
        </Transition>
        <Transition name="gx-ch" mode="out-in" @enter="refitCaption">
          <button v-if="chapters[chIndex + 1]" :key="chapters[chIndex + 1].id" type="button" class="gx-ch-next" :aria-label="`다음 장: ${chapters[chIndex + 1].title}`" @click="goChapter(chIndex + 1)">{{ chapters[chIndex + 1].title }} ›</button>
        </Transition>
      </div>
      <div v-if="!detailOpen" class="gx-docbar" aria-label="다큐멘터리 진행">
        <button type="button" class="gx-step" aria-label="이전 장" @click="goChapter(chIndex - (chT > 2 ? 0 : 1))">‹</button>
        <button type="button" class="gx-play" :aria-label="playing ? '일시정지' : '재생'" @click="togglePlayback">
          <svg v-if="playing" viewBox="0 0 16 16"><path d="M5 3v10M11 3v10" /></svg>
          <svg v-else viewBox="0 0 16 16"><path d="M5 3l8 5-8 5z" /></svg>
        </button>
        <button type="button" class="gx-step" aria-label="다음 장" @click="goChapter(chIndex + 1)">›</button>
        <GenesisScrub :parts="scrubParts" :index="chIndex" :progress="chapterProgress" :time-at="scrubTime" @start="scrubStart" @scrub="scrubTo" @end="scrubEnd" @jump="goChapter" @hover="v => scrubHover = v" />
        <button type="button" class="gx-rate" :aria-label="`재생 속도 ${speed.label}, 눌러서 바꾸기`" @click="cycleSpeed">{{ speed.label }}</button>
        <span class="gx-sr" aria-live="polite">{{ announcement }}</span>
      </div>
    </div>
  </main>
</template>

<style scoped>
/* Universe·Planetarium·Planner와 같은 유리 패널: 투명 + #ffffff75 테두리 + blur, 강조색 #fd7e14 */
.genesis-view { --glass-border: 1px solid #ffffff75; position: fixed; inset: 0; z-index: 60; color: #c1c6cf; background: radial-gradient(ellipse at center, #0d1220, #03050a 72%); font-size: 14px; line-height: 1.45; }
.genesis-scene, .genesis-fallback { position: absolute; inset: 0; }
.gx-prepare { position: absolute; z-index: 1; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px; background: #05070c; pointer-events: none; }
.gx-prepare p { margin: 0; font-size: 14px; letter-spacing: .08em; color: #aab2be; }
.gx-prepare i { width: 180px; height: 2px; background: #ffffff1f; overflow: hidden; }
.gx-prepare i::before { content: ""; display: block; height: 100%; background: #fd7e14; transform: scaleX(var(--p)); transform-origin: left; transition: transform .25s ease-out; }
.gx-prepare-leave-active { transition: opacity .5s ease; }
.gx-prepare-leave-to { opacity: 0; }
.genesis-view::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 45%, #fff8eb, #ffd9a6cc 30%, transparent 75%); opacity: 0; z-index: 1; }
.genesis-view.is-flash::after { animation: gx-flash 1.4s ease-out; }
@keyframes gx-flash { 0% { opacity: 0; } 8% { opacity: .9; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .genesis-view.is-flash::after { animation: none; } }
.genesis-scene :deep(canvas) { display: block; touch-action: none; }
.genesis-fallback { display: grid; place-items: center; pointer-events: none; }
.genesis-fallback span { width: var(--size); aspect-ratio: 1; border-radius: 50%; background: radial-gradient(circle at 42% 37%, #fff, var(--star)); box-shadow: 0 0 65px var(--star); }
button { font: inherit; color: inherit; cursor: pointer; }
button:disabled { cursor: default; opacity: .35; }
button:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid #fd7e14; outline-offset: 2px; }
.gx-eyebrow { margin: 0; font-size: 10px; letter-spacing: .2em; color: #fd9b4b; }



.gx-sub { margin: 0; color: #8d949f; font-size: 12px; }

.gx-picker { display: grid; gap: 6px; margin-bottom: 6px; }
/* 선택기가 떠 있는 동안 무대 UI는 숨기고 3D 장면만 뒤에 깔아 둔다 */
.genesis-view.is-atlas > :not(.genesis-scene):not(.genesis-fallback):not(.ga) { display: none !important; }
.gx-atlas-enter-active, .gx-atlas-leave-active { transition: opacity .35s ease; }
.gx-atlas-enter-from, .gx-atlas-leave-to { opacity: 0; }
.gx-back { position: absolute; z-index: 20; top: 14px; left: 14px; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 0; background: none; color: #9aa3b0; font: inherit; font-size: 14px; font-weight: 500; letter-spacing: .04em; cursor: pointer; transition: color .2s; }
.gx-back svg { transition: transform .2s; }
.gx-back:hover, .gx-back:focus-visible { color: #fff; outline: none; }
.gx-back:hover svg, .gx-back:focus-visible svg { transform: translateX(-3px); }
.gx-title { position: absolute; z-index: 15; top: 18px; left: 50%; transform: translateX(-50%); text-align: center; pointer-events: none; text-shadow: 0 1px 3px #000, 0 0 18px #000c; white-space: nowrap; }
.gx-title h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: .5em; margin-right: -.5em; color: #fd9b4b; }
.gx-title .gx-title-sys { margin-top: 10px; font-size: 13px; font-weight: 500; letter-spacing: .5em; margin-right: -.5em; text-transform: none; color: #ffc38f; }
.gx-title p { margin: 4px 0 0; font-size: 12px; font-weight: 300; letter-spacing: .6em; margin-right: -.6em; text-transform: uppercase; color: #fff; }
.gx-next { position: absolute; z-index: 18; top: 50%; left: 50%; transform: translate(-50%, -50%); display: grid; justify-items: center; gap: 10px; width: min(560px, 86vw); text-align: center; text-shadow: 0 1px 3px #000, 0 0 18px #000c; }
/* 밝은 장면(밀크드로메다의 흰 중심 등) 위에서도 읽히게: 가운데 약 75% 검정, 가장자리로 갈수록 강하게 사라지는 비네팅 */
.gx-next::before { content: ""; position: absolute; z-index: -1; inset: -90px -140px; pointer-events: none; background: radial-gradient(closest-side, #000000bf 0%, #000000bf 38%, #000000a0 55%, #00000055 74%, #00000018 88%, #0000 100%); }
.gx-next.is-pick { width: min(620px, 90vw); }
.gx-next-pick { display: grid; grid-template-columns: repeat(3, 1fr); justify-items: center; align-items: start; gap: 22px 12px; width: 100%; margin: 14px 0 8px; }
.gx-next small { color: #fd9b4b; font-size: 12px; letter-spacing: .3em; }
.gx-next p { margin: 0; color: #e7e9ee; font-size: 16px; line-height: 1.7; word-break: keep-all; }
.gx-next button { font: inherit; cursor: pointer; }
.gx-next-go { margin-top: 8px; padding: 9px 22px; border: 1px solid #fd7e14; border-radius: 999px; background: none; color: #fff; font-size: 15px !important; letter-spacing: .06em; transition: background .2s; }
.gx-next-go:hover, .gx-next-go:focus-visible { background: #fd7e1433; outline: none; }
.gx-next-again { padding: 4px 10px; border: 0; background: none; color: #9aa3b0; font-size: 13px !important; transition: color .2s; }
.gx-next-again:hover, .gx-next-again:focus-visible { color: #fff; outline: none; }
.gx-rise-enter-active { transition: opacity 1.6s ease, transform 1.6s cubic-bezier(.2,.7,.2,1); }
.gx-rise-leave-active { transition: opacity .4s ease; }
.gx-rise-enter-from { opacity: 0; transform: translate(-50%, calc(-50% + 28px)); }
.gx-rise-leave-to { opacity: 0; }
.gx-story-name { margin: 0; font-size: 18px; font-weight: 600; color: #f0f1f4; }
.gx-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.gx-chips button, .gx-seg-group button { height: 28px; padding: 0 10px; border: 1px solid #ffffff10; border-radius: 9px; background: #ffffff05; color: #a3a9b8; font-size: 11.5px; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.gx-chips button:hover, .gx-seg-group button:hover { color: #e4dfd8; border-color: #ffffff45; }
.gx-chips button[aria-pressed="true"], .gx-seg-group button[aria-pressed="true"] { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1460; }
.gx-field { display: grid; gap: 6px; font-size: 11.5px; color: #8d949f; }
.gx-field > span { display: flex; justify-content: space-between; }
.gx-field output { color: #ffc38f; font-weight: 600; font-variant-numeric: tabular-nums; }
.gx-range { appearance: none; width: 100%; height: 5px; margin: 4px 0 0; border-radius: 5px; background: linear-gradient(to right, #fd7e14 var(--range-progress), #373a40 var(--range-progress)); cursor: pointer; }
.gx-range::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; border: 2px solid #fd7e14; background: #f3e9df; border-radius: 50%; }
.gx-range::-moz-range-thumb { width: 11px; height: 11px; border: 2px solid #fd7e14; background: #f3e9df; border-radius: 50%; }
.gx-range-marks { position: relative; height: 12px; display: block !important; }
.gx-range-marks i { position: absolute; transform: translateX(-50%); font-style: normal; font-size: 9.5px; color: #6f7684; }
.gx-range-marks i:nth-child(1) { left: 0; transform: none; } .gx-range-marks i:nth-child(2) { left: 26.9%; } .gx-range-marks i:nth-child(3) { left: 50%; } .gx-range-marks i:nth-child(4) { left: 73.1%; } .gx-range-marks i:nth-child(5) { left: 92.2%; } .gx-range-marks i:nth-child(6) { right: 0; left: auto; transform: none; }
.gx-seg-group { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.gx-scale { user-select: none; }
.gx-scale-rail { position: relative; height: 46px; margin: 0 8px; }
.gx-scale-rail::before { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 3px; margin-top: -1.5px; border-radius: 3px; background: #373a40; }
.gx-scale-mark { position: absolute; top: 0; bottom: 50%; display: flex; flex-direction: column-reverse; align-items: center; justify-content: flex-start; transform: translateX(-50%); font-size: 9.5px; color: #8d949f; white-space: nowrap; }
.gx-scale-mark.low { top: 50%; bottom: 0; flex-direction: column; }
.gx-scale-mark i { width: 1px; height: 7px; background: #ffffff60; }
.gx-scale-mark em { font-style: normal; }
.gx-scale-now { position: absolute; top: 50%; width: 13px; height: 13px; border-radius: 50%; transform: translate(-50%, -50%); background: radial-gradient(circle at 40% 38%, #fff, var(--c) 65%); border: 2px solid #fd7e14; box-sizing: border-box; transition: left 120ms linear; }
.gx-examples { display: grid; gap: 5px; margin-top: 12px; font-size: 11.5px; color: #8d949f; }
.gx-examples button { display: flex; justify-content: space-between; padding: 9px 11px; border-radius: 10px; background: #ffffff05; border: 1px solid #ffffff09; color: #d1d5dd; font-size: 12.5px; text-align: left; }
.gx-examples button:hover { background: #ffffff0b; color: #ffb475; }
.gx-examples i { font-style: normal; color: #8d949f; }

.gx-views { display: flex; gap: 4px; align-items: center; margin-bottom: 12px; }
.gx-views button { flex: 1; height: 26px !important; font-size: 11.5px !important; }
.gx-views button.held { box-shadow: 0 0 0 1px #fd7e14; }
.gx-views-auto { width: 34px; font-size: 10px; color: #8d949f; text-align: center; }
.gx-views-auto.on { color: #5bd08a; }
.gx-views button, .gx-modes button { height: 30px; padding: 0 12px; border: 1px solid #ffffff10; border-radius: 10px; background: #ffffff05; color: #a3a9b8; font-size: 12px; transition: color 200ms ease, background 200ms ease, border-color 200ms ease; }
.gx-views button:hover:enabled, .gx-modes button:hover { color: #e4dfd8; border-color: #ffffff45; }
.gx-views button[aria-pressed="true"], .gx-modes button[aria-pressed="true"] { color: #171a22; background: #eeeff4; border-color: #eeeff4; }


.gx-info { display: block; }


.gx-info h2 { margin: 6px 0 2px; color: #f0f1f4; font-size: 20px; font-weight: 500; }
.gx-time { margin: 0; font-size: 12px; color: #8d949f; font-variant-numeric: tabular-nums; }
.gx-time strong { color: #ffc38f; font-weight: 600; }
.gx-note { margin: 12px 0 0; font-size: 12.5px; color: #969eaa; }
.gx-lesson { display: grid; gap: 6px; margin-top: 10px; }
.gx-lesson p { margin: 0; font-size: 12.5px; line-height: 1.65; color: #c1c6cf; }
.gx-lesson .gx-lesson-why, .gx-lesson .gx-lesson-evidence { font-size: 11.5px; color: #a3a9b8; }
.gx-lesson-k { margin-right: 6px; font-size: 10.5px; color: #fd9b4b; }
.gx-lesson-body-unused { margin: 0; padding: 10px 12px 12px; font-size: 12.5px; line-height: 1.65; color: #c1c6cf; }
.gx-metrics { display: grid; gap: 2px; margin: 14px 0 0; }
.gx-metrics div { display: grid; grid-template-columns: 64px 1fr auto; align-items: baseline; gap: 8px; padding: 7px 10px; border-radius: 10px; background: #ffffff05; border: 1px solid #ffffff09; }
.gx-metrics dt { color: #8d949f; font-size: 12px; }
.gx-metrics dd { margin: 0; color: #e4e6ea; font-variant-numeric: tabular-nums; font-size: 13px; }
.gx-metrics small { color: #8d949f; }
.gx-delta { font-size: 11px !important; color: #8d949f !important; }
.gx-delta.up { color: #ffb475 !important; }
.gx-delta.down { color: #8fc6ff !important; }
.gx-info h3 { margin: 16px 0 6px; font-size: 12.5px; color: #c1c6cf; font-weight: 500; }
.gx-info h3 small { color: #8d949f; font-weight: 400; }
.gx-source { margin-top: 10px; font-size: 11.5px; color: #8b93a0; line-height: 1.6; }
.gx-source summary { cursor: pointer; color: #a3a9b8; }

.gx-bottom { position: absolute; z-index: 2; bottom: max(18px, env(safe-area-inset-bottom), calc(var(--atlas-chat-clearance, 0px) + 8px)); display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
.gx-bottom > * { pointer-events: auto; }
.gx-console { display: flex; justify-content: center; align-items: stretch; gap: 12px; width: 100%; pointer-events: none; }
.gx-caption { max-width: 760px; padding: 0 12px; text-align: center; pointer-events: none; }
.gx-cap-k { display: inline-flex; align-items: baseline; gap: 10px; font-size: 11px; letter-spacing: .14em; color: #fd9b4b; }
.gx-cap-k em { font-style: normal; letter-spacing: 0; font-size: 15px; font-weight: 600; color: #c4cad3; }
.gx-caption p { margin: 6px 0 0; font-size: 17px; line-height: 1.7; color: #f0f1f4; text-shadow: 0 1px 3px #000, 0 0 18px #000c; word-break: keep-all; white-space: pre-line; text-wrap: balance; }
.gx-caption, .gx-chrow { transition: opacity .2s; }
.gx-cap-enter-active, .gx-cap-leave-active { transition: opacity 450ms ease, transform 450ms ease; }
.gx-cap-enter-from { opacity: 0; transform: translateY(6px); }
.gx-cap-leave-to { opacity: 0; }
.gx-chrow { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; width: 85%; height: 22px; margin-top: -30px; padding: 0 14px; align-items: flex-end; box-sizing: border-box; pointer-events: none; text-shadow: 0 1px 3px #000, 0 0 14px #000c; }
/* 자막이 챕터 글자에 닿으면(작은 화면) 챕터 줄을 자막 아래 따로 둔다 */
.gx-bottom.is-stacked .gx-chrow { margin-top: 0; }
.gx-ch-now { display: inline-flex; align-items: baseline; gap: 10px; color: #fd9b4b; font-size: 14px; font-weight: 600; letter-spacing: .12em; }
.gx-ch-now b { color: #8b93a0; font-size: 12px; font-weight: 500; letter-spacing: .08em; }
.gx-ch-next { padding: 2px 0; border: 0; background: none; color: #f0f1f4; font: inherit; font-size: 13px; letter-spacing: .08em; cursor: pointer; pointer-events: auto; transition: color .2s; }
.gx-ch-next:hover, .gx-ch-next:focus-visible { color: #ffc38f; outline: none; }
.gx-ch-enter-active, .gx-ch-leave-active { transition: opacity .35s ease; }
.gx-ch-enter-from, .gx-ch-leave-to { opacity: 0; }
.gx-docbar { display: flex; align-items: center; gap: 8px; width: 85%; padding: 8px 12px; box-sizing: border-box; border: var(--glass-border); border-radius: 18px; background: #0b0e16b0; backdrop-filter: blur(14px); }
/* 재생 바를 가리키는 동안 자막과 챕터 줄을 흐려, 커서 위 제목이 잘 읽히게 한다 */
.is-scrubbing .gx-chrow, .is-scrubbing .gx-caption:not(.gx-cap-enter-from):not(.gx-cap-leave-to) { opacity: .25; }
.gx-rate { width: 48px; height: 28px; flex: none; padding: 0; border: 0; background: none; color: #c1c6cf; font: inherit; font-size: 12px; font-variant-numeric: tabular-nums; text-align: center; cursor: pointer; }
.gx-rate:hover, .gx-rate:focus-visible { color: #ffc38f; outline: none; }
.gx-more-btn, .gx-less { height: 28px; padding: 0 11px; border: 1px solid #ffffff20; border-radius: 9px; background: #ffffff06; color: #c1c6cf; font-size: 11.5px; }
.gx-more-btn:hover, .gx-less:hover { color: #ffc38f; border-color: #fd7e1460; }
.gx-viz { position: absolute; z-index: 2; top: 50%; left: 40px; width: min(320px, 28vw); padding: 16px 18px; box-sizing: border-box; transform: translateY(-60%); border: var(--glass-border); border-radius: 18px; background: #0b0e16b8; backdrop-filter: blur(14px); transition: left 380ms cubic-bezier(.4, 0, .2, 1); }
.gx-viz.shifted { left: calc(var(--gx-side-w) + 40px); }
.gx-viz-enter-active { transition: opacity 450ms ease, transform 450ms ease; }
.gx-viz-leave-active { transition: opacity 300ms ease, transform 300ms ease; }
.gx-viz-enter-from, .gx-viz-leave-to { opacity: 0; transform: translateY(-56%); }
@media (max-width: 900px) { .gx-viz { display: none; } }
.gx-console > * { pointer-events: auto; }
.gx-dock { flex: 2 1 760px; max-width: 1040px; min-width: 0; display: grid; gap: 6px; padding: 10px 14px 12px; box-sizing: border-box; border: var(--glass-border); border-radius: 18px; background: #0b0e16b0; backdrop-filter: blur(14px); }
.gx-gauge { flex: 1 1 300px; max-width: 440px; min-width: 170px; display: grid; align-items: center; padding: 8px 10px; box-sizing: border-box; border: var(--glass-border); border-radius: 18px; background: #0b0e16b0; backdrop-filter: blur(14px); overflow: hidden; }
.gx-gauge-hr { padding: 4px 6px; }
.gx-gauge-hr :deep(.hr-chart) { max-height: 132px; }
.gx-select select { width: 100%; height: 34px; padding: 0 30px 0 12px; appearance: none; border: 1px solid #ffffff20; border-radius: 10px; background: #ffffff08 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23ffc38f' stroke-width='1.4'/%3E%3C/svg%3E") no-repeat right 12px center / 10px; color: #f0f1f4; font: inherit; font-size: 14px; cursor: pointer; }
.gx-select select option { background: #171b22; color: #d7d9e2; }
.gx-sub { font-size: 11.5px !important; }
.gx-rows { display: grid; }
.gx-fuel { margin: 4px 0 12px; }
.gx-life { display: grid; gap: 4px; margin-bottom: 12px; }
.gx-life-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; color: #a3a9b8; }
.gx-life-head small { font-size: 10px; color: #6f7684; }
.gx-rows > :last-child { border-bottom: 1px solid #ffffff0d; }
.gx-lead { margin: 10px 0 0; font-size: 12.5px; line-height: 1.6; color: #c1c6cf; }
.gx-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin: 12px 0 10px; }
.gx-strip div { display: grid; gap: 1px; padding: 6px 8px; border-radius: 9px; background: #ffffff05; border: 1px solid #ffffff09; }
.gx-strip dt { color: #8d949f; font-size: 10.5px; }
.gx-strip dd { margin: 0; color: #e4e6ea; font-size: 12.5px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gx-more summary { cursor: pointer; color: #8d949f; font-size: 11px; }
.gx-more summary:hover { color: #ffc38f; }
.gx-more p { margin-top: 6px !important; }
.gx-dock-top { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; }
.gx-transport { display: flex; gap: 6px; align-items: center; }
.gx-step { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 1px solid #ffffff16; border-radius: 7px; background: #ffffff06; color: #d7d9e2; font-size: 19px; line-height: 1; }
.gx-step:hover:enabled { color: #ffc38f; background: #fd7e1418; border-color: #fd7e1440; }
.gx-play { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 1px solid #fd7e1460; border-radius: 50%; background: #fd7e1418; color: #ffc38f; }
.gx-play:hover { background: #fd7e1430; }
.gx-play svg { width: 16px; height: 16px; fill: currentColor; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.gx-readout { display: grid; min-width: 0; }
.gx-readout strong { color: #f0f1f4; font-weight: 500; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gx-readout span { color: #8d949f; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.gx-modes { display: flex; gap: 4px; }
.gx-modes button { height: 26px; padding: 0 9px; font-size: 11px; }
.gx-sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

@media (max-width: 680px) {
  .gx-bottom { left: 12px !important; right: 12px !important; bottom: max(calc(var(--atlas-controls-bottom, 130px) + 12px + env(safe-area-inset-bottom)), calc(var(--atlas-chat-clearance, 0px) + 8px)); }
  .gx-modes button:last-child { display: none; }
}
/* 양 사이드패널: Sandbox와 같은 전체 높이 독 + 사다리꼴 손잡이 + 아래쪽 페이드 */
.genesis-view { --gx-side-w: clamp(280px, 17vw, 320px); --gx-side-veil: calc(var(--mode-switch-caption-top, 260px) + 12px); }
.gx-dockside { position: absolute; z-index: 3; top: 0; bottom: 0; width: var(--gx-side-w); transition: transform 380ms cubic-bezier(.4, 0, .2, 1); }
.gx-dockside-left { left: 0; }
.gx-dockside-right { right: 0; }
.gx-dockside-left.is-closed { transform: translateX(-100%); }
.gx-dockside-right.is-closed { transform: translateX(100%); }
.gx-panel { position: absolute; inset: 0 0 var(--gx-side-veil) 0; display: flex; flex-direction: column; gap: 10px; padding: 16px 16px 72px; box-sizing: border-box; overflow: auto; scrollbar-width: thin; background: #0b0e1661; backdrop-filter: blur(18px) saturate(1.2); -webkit-backdrop-filter: blur(18px) saturate(1.2);
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 72px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 72px), transparent); }
.gx-dockside-left .gx-panel { box-shadow: inset -1px 0 0 #ffffff0a; padding-top: 66px; } /* 왼쪽 위 '뒤로' 버튼 자리 */
.gx-dockside-right .gx-panel { box-shadow: inset 1px 0 0 #ffffff0a; }
.gx-handle { position: absolute; top: 50%; width: 22px; height: 76px; margin-top: -38px; display: grid; place-items: center; padding: 0; border: 0; background: #555965; color: #dadce5; cursor: pointer; transition: color 160ms ease, background-color 160ms ease; }
.gx-handle::before { content: ""; position: absolute; inset: 1px 1px 1px 0; background: #181a20; clip-path: inherit; }
.gx-dockside-left .gx-handle { right: -22px; clip-path: polygon(0 0, 100% 18%, 100% 82%, 0 100%); }
.gx-dockside-right .gx-handle { left: -22px; clip-path: polygon(0 18%, 100% 0, 100% 100%, 0 82%); }
.gx-dockside-right .gx-handle::before { inset: 1px 0 1px 1px; }
.gx-handle svg { position: relative; width: 10px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform 380ms cubic-bezier(.4, 0, .2, 1); }
.is-closed .gx-handle svg { transform: scaleX(-1); }
.gx-handle:hover, .gx-handle:focus-visible { color: #fff; background: #e6a96f; }
@media (prefers-reduced-motion: reduce) { .gx-dockside, .gx-handle svg { transition: none; } }
.gx-info .gx-card { margin-top: 10px; }
.gx-card { margin: 0; padding: 9px 11px; border-radius: 11px; background: #ffffff05; border: 1px solid #ffffff0c; font-size: 12px; }
.gx-card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.gx-card-head span { color: #8d949f; font-size: 11px; }
.gx-card-head strong { color: #e4e6ea; font-weight: 500; font-size: 12.5px; text-align: right; }
.gx-card-head { margin-bottom: 6px; }
.gx-card-head .gx-big { color: #ffc38f; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.gx-hl { color: #ffc38f; font-weight: 600; }
.gx-mini-toggle { height: 22px; padding: 0 8px; border: 1px solid #ffffff18; border-radius: 7px; background: #ffffff05; color: #8d949f; font-size: 10.5px; }
.gx-mini-toggle[aria-pressed="true"] { color: #ffc38f; border-color: #fd7e1460; background: #fd7e1418; }
.gx-chip-binary[aria-pressed="false"] { border-style: dashed !important; }
.gx-speed-btn { min-width: 44px; font-variant-numeric: tabular-nums; }
.gx-card-row { display: flex; gap: 8px; align-items: baseline; margin: 6px 0 0; }
.gx-card-row span { color: #8d949f; font-size: 11px; }
.gx-card-row b { color: #ffc38f; font-weight: 600; font-variant-numeric: tabular-nums; }
.gx-card-row small { margin-left: auto; color: #8d949f; font-size: 10.5px; }
.gx-card-text { margin: 6px 0 0; color: #a3a9b8; font-size: 11.5px; line-height: 1.55; }
.gx-dim { color: #7d8592 !important; font-size: 10.5px !important; }
.gx-card-hook { margin: 6px 0 0; color: #ffe3a8; font-size: 11.5px; line-height: 1.55; }
.gx-curve { display: block; width: 100%; height: 44px; margin-top: 4px; }
.gx-curve path { fill: none; stroke: #ffc38f; stroke-width: 1.6; }
.gx-curve circle { fill: #fff; }
.gx-nu-bar { height: 6px; margin-top: 6px; border-radius: 3px; background: #ffd16655; overflow: hidden; }
.gx-nu-bar i { display: block; height: 100%; background: #9fd0ff; transition: width 300ms ease; }
.gx-climates { display: grid; gap: 4px; margin: 6px 0 0; padding: 0; list-style: none; }
.gx-climates li { display: grid; grid-template-columns: auto 1fr; gap: 0 8px; padding: 5px 8px; border-radius: 8px; border-left: 3px solid #5bd08a; background: #ffffff04; }
.gx-climates li.hot { border-left-color: #ffb066; } .gx-climates li.runaway { border-left-color: #ff6b5a; } .gx-climates li.cold { border-left-color: #8fc6ff; }
.gx-climates b { color: #e4e6ea; font-weight: 500; }
.gx-climates span { color: #c1c6cf; font-size: 11.5px; }
.gx-climates small { grid-column: 2; color: #8d949f; font-size: 10.5px; }
.gx-cut-lines { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
.gx-cut-lines polyline { fill: none; stroke: #ffffffa0; stroke-width: 1; }
.gx-cut-lines circle { fill: #fff; }
.gx-star-callouts { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.gx-star-callout { position: absolute; width: 0; height: 0; }
.gx-star-callout::before { content: ""; position: absolute; left: 0; bottom: 0; width: 1px; height: 26px; background: linear-gradient(#ffc38f00, #ffc38fb0); }
.gx-sc-tag { position: absolute; left: 0; bottom: 26px; transform: translateX(-50%); display: grid; justify-items: center; gap: 1px; padding: 3px 9px; border: 1px solid #ffffff1c; border-radius: 7px; background: #0b0e16c8; white-space: nowrap; }
.gx-sc-tag b { font-size: 12px; font-weight: 600; color: #f0f1f4; }
.gx-sc-tag small { font-size: 10.5px; color: #ffc38f; }
.gx-cut-labels { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.gx-cut-labels span { position: absolute; transform: translateY(-50%); padding: 2px 7px; border-radius: 6px; background: #0b0e16c0; color: #f0f1f4; font-size: 11.5px; white-space: nowrap; }
.gx-sandbox-link { width: 100%; margin: 10px 0 4px; padding: 8px 12px; border-radius: 10px; border: 1px solid #fd7e1460; background: #fd7e1418; color: #ffc38f; font-size: 12.5px; text-align: left; cursor: pointer; transition: background 200ms ease; }
.gx-sandbox-link:hover { background: #fd7e1430; }
.gx-est { margin-left: 8px; padding: 1px 7px; border: 1px solid #ffb45a80; border-radius: 999px; color: #ffc98a; font-size: 11px; vertical-align: 1px; }
:global(.low-fx) .gx-panel { background: #0b0e16e8; }
</style>
