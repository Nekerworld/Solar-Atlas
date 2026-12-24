<script setup>
import { shotAt, shotsOf } from "../../scene/chronicle/director";
import { confirmExternalLink } from "../../data/externalLink";
import CommunityReviews from "../CommunityReviews.vue";
import { communityRequest } from "../../api/communityApi";

const communityEnabled = import.meta.env.MODE !== "static";
// 임무 하나의 전체 화면 3D 재현: 챕터 가중 타임라인 + 자동/자유 카메라.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { legacyEventChapters } from "../../data/chronicle/events";
import { registerModeDiagnostics } from "../../data/debugMetrics";
import { createStageAudio, hasInventedRadio, hasLaunchRecording, launchLanguage, launchLead } from "../../data/chronicle/stageAudio";
import { visitLaunchOf } from "../../data/chronicle/visits";
import { entryCounter } from "../../data/chronicle/entries";
import { flightHardware } from "../../data/chronicle/flightHardware";
import { archiveRadio, radioSource } from "../../data/chronicle/radioArchive";
import { RADIO_CLIPS } from "../../data/chronicle/radioClips";
import { viewMode } from "../../data/viewMode";
import { chronicleStageMode, settingsOpen } from "../../data/preferences";
import { createChapterClock, elapsedText, jdOf, utcText } from "../../utils/missionClock";
import { constantPace, followVoice, sampledPace, skipTo } from "../../utils/playPace";
import { chapterPace } from "../../data/chronicle/pace";
import { ENCOUNTER_SPEED, encounterSpeedCap, isSmallFlyby } from "../../scene/chronicle/encounterSpeed";
import { accidentBlasts, accidentSlow } from "../../data/chronicle/accidents";

const props = defineProps({
  mission: { type: Object, required: true },
  chapterId: { type: String, default: null },
  // 투어에서 이어 볼 다음 임무: { title, bridge, tourTitle, step, total }
  next: { type: Object, default: null },
});
const emit = defineEmits(["close", "ready", "next", "recommend"]);

const host = ref(null);
// 사진 무대(저사양): 3D 대신 임무 사진을 챕터마다 넘긴다. 무대를 여는 순간의 설정으로 정한다
const photoStage = chronicleStageMode() === "photo";
const loading = ref(true);
const loadingText = ref("궤적을 불러오는 중…");
const error = ref("");
const u = ref(0);
// 재생 중 매 프레임 흐르는 실제 시각(u). 반응형 u는 UI용으로 덜 자주 따라간다(tick 참고)
let liveU = 0;
let pushedU = 0;
let uiAt = 0;
// 바깥에서 u를 옮기면(건너뛰기·챕터 이동·슬라이더) 실제 시각도 그 자리로 옮긴다
watch(u, value => { if (value !== pushedU) liveU = value; }, { flush: "sync" });
const playing = ref(false);
const speed = ref(1);
const camera = ref("auto");
const labels = ref(true);
const readout = ref([]);
// 오디세이식 세로 고도계(발사·착륙 중에만, 멀어지면 페이드아웃)
const altitude = shallowRef(null);
const altShown = ref(false);
const altScale = (km, reach) => Math.log10(1 + km) / Math.log10(1 + reach);
const altMarks = computed(() => {
  const a = altitude.value;
  return a ? [1, 10, 100, 1000].filter(m => m < a.reach).map(m => ({ m, y: altScale(m, a.reach) })) : [];
});
const altText = km => (km < 1 ? `${Math.round(km * 1000)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`);
const clock = shallowRef(null);
// 마지막 챕터 끝에 닿았는가(투어의 다음 임무 카드를 띄운다)
const ended = computed(() => !!clock.value && u.value >= clock.value.total - 1e-6);
const reviewOpen = ref(false);
const reviewSummary = shallowRef(null);
const relatedMission = shallowRef(null);
// 이 임무의 장면으로 올린 Constellation 글. 서버에 임무로 거르는 기능이 없어 임무 이름 태그로 찾고, 장면의 임무를 한 번 더 확인한다
const missionPosts = shallowRef([]);
const missionTag = props.mission.title.replace(/\s+/g, "");
if (communityEnabled) communityRequest(`sky-shots/?tag=${encodeURIComponent(missionTag)}`)
  .then(data => { missionPosts.value = data.results.filter(post => post.scene?.missionId === props.mission.id); })
  .catch(() => {}); // 글을 불러오지 못하면 단추만 나오지 않는다
async function openMissionPosts() {
  const posts = missionPosts.value;
  const { router } = await import("../../router"); // 정적으로 가져오면 순환 참조가 생긴다
  router.push(posts.length === 1 ? { name: "post", params: { id: posts[0].id } } : { name: "search", query: { tag: missionTag } });
}
let relatedRequested = false;
watch(ended, async finished => {
  if (!finished || props.next || !communityEnabled || relatedRequested) return;
  relatedRequested = true;
  try {
    const matches = await communityRequest(`recommendations/?mission=${encodeURIComponent(props.mission.id)}`);
    relatedMission.value = matches[0] ?? null;
  } catch {
    relatedRequested = false;
  }
});
// 1× = 실시간. 그 위는 KSP식 시간 가속
const SPEEDS = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7];
// 챕터의 기본 배속이 위 목록에 없으면(대기권 진입 5배, 25배 등) 그 배속 버튼도 끼워 넣는다
const defaultSpeed = ref(1);
const speeds = computed(() => (autoPace.value || SPEEDS.includes(defaultSpeed.value) ? SPEEDS : [...SPEEDS, defaultSpeed.value].sort((a, b) => a - b)));
function useDefaultSpeed(c) {
  speed.value = defaultSpeed.value = recommendedSpeed(c);
  autoPace.value = !!chapterPace(props.mission.id, c);
  if (autoPace.value) shownRate.value = paceOf(c).rateAt(clock.value.uToJd(liveU));
}
// 장면에 맞춰 배속이 스스로 바뀌는 챕터인가(data/chronicle/pace.js), 그때 화면에 적을 지금 배속
const autoPace = ref(false);
const shownRate = ref(1);
const speedLabel = s => (s >= 1e4 ? `${s / 1e4}만` : s >= 1e3 ? `${s / 1e3}천` : `${s}`);
// 근접 통과 중 저절로 느려진 배속(없으면 null). 사용자가 배속을 고르면 그 챕터에서는 끈다
const slowRate = ref(null);
let slowOff = false;
let manualChapter = null; // 사용자가 배속을 직접 고른 챕터
const manual = ref(false);
let windows = null;
const blasts = accidentBlasts(props.mission.id);
let blastLastJd = null;
const encounterOf = c => (c?.view?.startsWith("window:") ? windows?.get(c.view.slice(7)) : accidentSlow(props.mission.id, c));
// 챕터마다 임무 시각과 화면 시간의 대응(배속 곡선). 사용자가 배속을 고른 챕터는 그 배속 하나로 흐른다
const paces = new Map();
function paceOf(c) {
  if (manualChapter === c) return constantPace(c.startJd, c.endJd, speed.value);
  if (!paces.has(c)) {
    const slow = encounterOf(c), usual = recommendedSpeed(c);
    paces.set(c, chapterPace(props.mission.id, c)
      ?? (slow ? sampledPace(c.startJd, c.endJd, at => Math.min(usual, encounterSpeedCap(slow, at))) : constantPace(c.startJd, c.endJd, usual)));
  }
  return paces.get(c);
}
let rateNow = 1; // 지금 흐르는 배속
const rateLabel = s => (s < 1 ? s.toFixed(1) : s >= 1e3 ? speedLabel(Math.round(s / 100) * 100) : `${Math.round(s >= 100 ? s / 10 : s) * (s >= 100 ? 10 : 1)}`);
function setSpeed(value) {
  slowOff = true;
  manualChapter = chapter.value;
  manual.value = true;
  slowRate.value = null;
  speed.value = value;
}
// 고른 배속을 버리고 장면에 맞춘 배속으로 돌아간다
function setAutoSpeed() {
  slowOff = false;
  manualChapter = null; manual.value = false;
  useDefaultSpeed(chapter.value);
}
function stepSpeed(delta) {
  const shown = autoPace.value && !manual.value ? shownRate.value : slowRate.value ?? speed.value;
  const list = speeds.value;
  const i = list.findLastIndex(s => s <= shown);
  setSpeed(list[Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + delta))]);
}
// 챕터마다 권장 배속: 챕터를 약 40초에 보도록 잡되, 발사 장면은 실시간, 착륙은 10배 이하
const LANDING = /landing|land|touchdown|edl|descent|착륙|하강|착수|splash/i;
function recommendedSpeed(c) {
  if (archiveRadio[props.mission.id]?.chapter === c.id) return 1;
  // 근접 착륙 장면은 실시간으로
  if (c.view === "touchdown") return 1;
  // 대기권 진입: 우주에서 불꽃이 꺼질 때까지 1분 안팎으로 보는 배속(data/chronicle/entries.js)
  if (c.view === "entry") return c.rate ?? 10;
  // 방문선 발사대·발사 챕터도 실시간으로
  if (c.launchOf) return 1;
  // 작은 천체 근접 통과: 멀리서는 빠르게, 최근접에서는 저절로 느려진다(slowRate)
  if (isSmallFlyby(encounterOf(c))) return ENCOUNTER_SPEED;
  const span = (c.endJd - c.startJd) * 86400;
  // 교신 녹음이 40초보다 길면 녹음이 끝날 때까지 챕터가 이어지게 한다
  const seconds = Math.max(40, (RADIO_CLIPS[props.mission.id]?.[c.id]?.length ?? 0) + 5);
  let s = SPEEDS.findLast(v => v <= span / seconds) ?? 1;
  // 발사 장면(발사대·상승)은 언제나 실시간으로 본다
  if (c.id === "pad" || c.engine === "launch" && ["pad", "ascent"].includes(c.view)) s = 1;
  else if (c.id === "ascent" || c.engine === "launch" && c.prelude) s = Math.min(s, 10);
  if (LANDING.test(`${c.id} ${c.title}`)) s = Math.min(s, 10);
  return s;
}

let controller = null;
let audio = null;
let raf = 0;
let last = 0;
let readoutKey = "";
let cdLastJd = null;
let sepLastJd = null;
let disposed = false;
let holdUntil = 0;
const gapCard = ref(null);
// 설명이 두 줄을 넘는지(넘으면 '더 보기')
let gapTimer = 0;

const stage = computed(() => props.mission.stage);
const chapters = computed(() => clock.value?.chapters ?? []);
const chapter = computed(() => clock.value?.chapterAtU(u.value) ?? null);
const jd = computed(() => clock.value?.uToJd(u.value) ?? 0);
// 경과 시간(T±)의 기준: 실제 발사 시각이 있으면 그것
const epochJd = computed(() => jdOf(stage.value.launch?.at ?? stage.value.epoch));
const dateText = computed(() => {
  if (!clock.value) return "";
  const span = clock.value.chapters.find(c => c === chapter.value);
  const short = span && span.endJd - span.startJd < 0.2;
  return utcText(jd.value, short ? "second" : "minute");
});
// 방문선 발사 챕터(발사대·발사)에서는 그 발사체의 이륙 시각이 기준(T−20초부터 센다)
const visitLaunch = computed(() => visitLaunchOf(props.mission.id, chapter.value));
const liftoffJd = computed(() => (visitLaunch.value ? jdOf(visitLaunch.value.at) : epochJd.value));
// 방문선 카운트다운 언어: 발사장 기준(미국 동부 · 중국 · 그 밖은 러시아)
const visitLanguage = spec => (spec.site[1] < 0 ? "en" : spec.site[1] > 100 ? "zh" : "ru");
const elapsed = computed(() => (clock.value ? elapsedText(jd.value - liftoffJd.value) : ""));
const sinceEntry = computed(() => entryCounter(props.mission.id, chapter.value, jd.value));
const chapterIndex = computed(() => chapters.value.indexOf(chapter.value));
const chapterProgress = computed(() => {
  const c = chapter.value;
  return c ? Math.min(1, Math.max(0, (u.value - c.u0) / c.weight)) : 0;
});

function tick(now) {
  if (disposed) return;
  raf = requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!clock.value || !controller) return;
  // 화면 UI는 한 프레임에 몰아서 초당 약 15번 갱신한다(시각·정보창·내비볼이 따로 바뀌면 그때마다 전체를 다시 그린다)
  const uiFrame = now - uiAt > 66;
  if (uiFrame) uiAt = now;
  if (playing.value && now >= holdUntil) {
    // 챕터 안에서는 실제 시간을 speed배로 흘리고, 챕터 끝에 닿으면 다음 챕터로 넘어간다
    const c = clock.value.chapterAtU(liveU);
    const nowJd = clock.value.uToJd(liveU);
    const pace = paceOf(c);
    // 실제 속도로 흐르는 동안 진짜 교신 녹음이 나오면 그 녹음의 자리를 따라간다
    let flow = dt;
    if (pace.rateAt(nowJd) === 1) {
      const launchAt = visitLaunch.value ? null : audio?.launchSeconds?.() ?? null;
      const voiceAt = launchAt === null && chapterPace(props.mission.id, c) ? audio?.voiceSeconds?.(c.id) ?? null : null;
      const ahead = launchAt !== null ? launchAt - (nowJd - liftoffJd.value) * 86400 : voiceAt !== null ? voiceAt - (nowJd - c.startJd) * 86400 : null;
      if (ahead !== null) {
        flow = followVoice(dt, ahead) ?? dt;
        if (launchAt !== null && (ahead > 4 || ahead < -3)) resyncLaunch = true; // 다른 탭에 다녀온 뒤처럼 크게 벌어지면 녹음을 화면에 맞춘다
      }
    }
    const nextJd = pace.jdAt(pace.screenAt(nowJd) + flow);
    if (uiFrame) {
      const rate = pace.rateAt(nowJd);
      slowRate.value = !autoPace.value && rate < speed.value ? rate : null;
    }
    liveU = Math.min(clock.value.total, nextJd >= c.endJd ? c.u1 : c.u0 + (nextJd - c.startJd) / (c.endJd - c.startJd) * c.weight);
    // 화면 UI(시각·진행 막대·챕터 탭 등)는 초당 약 15번만 갱신한다. 매 프레임 u를 바꾸면 이 컴포넌트 전체가
    // 매 프레임 다시 그려져 쓰레기가 쌓이고, 주기적인 GC로 프레임이 끊겼다. 챕터가 바뀌는 순간은 바로 반영한다
    if (uiFrame || clock.value.chapterAtU(liveU) !== chapter.value || liveU >= clock.value.total) {
      pushedU = liveU;
      u.value = liveU;
    }
    if (liveU >= clock.value.total) playing.value = false;
  }
  const liveJd = clock.value.uToJd(liveU);
  const liveChapter = clock.value.chapterAtU(liveU);
  rateNow = paceOf(liveChapter).rateAt(liveJd);
  if (uiFrame) shownRate.value = rateNow;
  controller.setTime(liveJd, liveChapter);
  mapShown.value = controller.mapShown?.() ?? false;
  // 재생 중 분리 이벤트를 지나가면 "덜컹" (건너뛰거나 되감을 때는 울리지 않는다)
  {
    const prevJd = sepLastJd;
    sepLastJd = liveJd;
    const step = (liveJd - (prevJd ?? liveJd)) * 86400;
    if (playing.value && prevJd != null && step > 0 && step < Math.max(1, rateNow * 0.5)) {
      // 이벤트 목록에 없는 페어링 분리(격납고 발사체 모형)도 실제 분리 순간에 울린다
      const fairingJd = flightHardware[props.mission.id] ? null : controller.fairingJd?.();
      if (fairingJd != null && fairingJd > prevJd && fairingJd <= liveJd) audio?.separation?.(1, "fairing");
      for (const e of events.value) if (/분리/.test(e.title) && e.jd > prevJd && e.jd <= liveJd) {
        const kind = /페어링/.test(e.title) ? "fairing" : /부스터/.test(e.title) ? "booster" : /탑재체/.test(e.title) ? "payload" : "stage";
        audio?.separation?.(1, kind);
        break;
      }
    }
  }
  // 사고 순간을 재생으로 지나가면 폭발음을 울리고, 건너뛰면 끊는다
  if (blasts.length) {
    const step = (liveJd - (blastLastJd ?? liveJd)) * 86400;
    if (step < 0 || step > 5) audio?.hushBlast?.();
    else if (playing.value) for (const { jd: at, file, far } of blasts) if (blastLastJd < at && liveJd >= at) audio?.blast?.(file, far);
    blastLastJd = liveJd;
  }
  // 발사 12초 전을 1~2배속으로 지나가면: 실제 녹음이 없는 발사는 합성한 카운트다운 교신
  {
    const prevJd = cdLastJd;
    cdLastJd = liveJd;
    const visitSpec = visitLaunch.value;
    const lead = visitSpec ? null : launchLead(props.mission.id);
    const recorded = !visitSpec && hasLaunchRecording(props.mission.id);
    const liftJd = liftoffJd.value;
    const launchYear = new Date((liftJd - 2440587.5) * 86400e3).getUTCFullYear();
    const cue = liftJd - (lead ?? (visitSpec ? 20 : 12)) / 86400;
    const step = (liveJd - (prevJd ?? liveJd)) * 86400;
    const toLiftoff = (liftJd - liveJd) * 86400;
    if (step < 0 || step > 5 || resyncLaunch) {
      // 건너뛰기·되감기·다시 재생: 끊고, 녹음 구간 안이면 그 지점부터 다시 튼다(유튜브처럼)
      audio?.cancelCountdown?.();
      if (launchCueOn) showLaunchCue(null);
      // 발사 녹음 구간(시작 ~ 이륙 10분 뒤) 밖에서는 챕터 교신을 건드리지 않는다
      const inClip = lead != null && liveJd >= cue && toLiftoff > -600;
      if (inClip && playing.value && rateNow <= 2) audio?.liftoff?.(toLiftoff, showLaunchCue);
      // 녹음이 없는 발사(팰컨 등): 합성 카운트다운 교신을 건너뛴 지점부터 다시 이어 간다(-12초 ~ 이륙 12초 뒤)
      else if (lead == null && !recorded && liveJd >= cue && toLiftoff > -12 && playing.value && rateNow <= 2) {
        commCue.value = null;
        audio?.countdown?.(toLiftoff, showLaunchCue, visitSpec ? visitLanguage(visitSpec) : launchLanguage(props.mission), !!visitSpec, launchYear);
      } else if (lead == null && toLiftoff > -15 && toLiftoff < 20) commCue.value = null;
      else if (lead != null && toLiftoff > -600 && toLiftoff < lead + 30) commCue.value = null;
      resyncLaunch = false;
    } else if (playing.value && rateNow <= 2 && prevJd != null && prevJd < cue && liveJd >= cue) {
      // 실제 발사 녹음이 있으면 이륙 시점에 맞춰 재생, 없으면 합성한 카운트다운
      if (lead != null) audio?.liftoff?.(toLiftoff, showLaunchCue);
      else if (!recorded) audio?.countdown?.(toLiftoff, showLaunchCue, visitSpec ? visitLanguage(visitSpec) : launchLanguage(props.mission), !!visitSpec, launchYear);
    }
  }
  audio?.setEngine(playing.value ? controller.engineLevel?.() ?? 0 : 0, controller.engineAir?.() ?? 1);
  {
    const a = controller.altitude?.();
    altShown.value = !!a;
    if (a) altitude.value = a;
  }
  // 정보창 숫자·내비볼은 위의 UI 갱신 프레임(초당 약 15번)에 함께 갱신한다
  if (uiFrame) {
    // 값이 바뀐 줄이 있을 때만 교체: 같은 내용이면 계기판·정보창을 다시 그리지 않는다
    const rows = controller.readout();
    const key = rows.map(r => r.join("=")).join(";");
    if (key !== readoutKey) { readoutKey = key; readout.value = rows; }
  }
  if (uiFrame) {
    drawNavball(controller.attitude?.() ?? null);
  }
}

// 건너뛴 기간: "3일 4시간", "2.6년"
function spanText(days) {
  return elapsedText(days).replace(/^T[+−]/, "");
}
const gapTitle = c => `${spanText(c.gapTo - c.gapFrom)} 건너뜀${c.skipped.length ? ` · ${c.skipped.map(x => x.title).join(", ")}` : ""}`;
// 다음 사건으로 넘어갈 때 건너뛴 기간을 잠깐 알린다(재생 중이면 그동안 멈춘다)
watch(() => chapter.value, (next, previous) => {
  // 되감기: 다른 기체를 따라가려고 시각을 되돌릴 때 알린다
  if (next && previous && next.rewind && chapters.value.indexOf(next) === chapters.value.indexOf(previous) + 1) {
    gapCard.value = { span: spanText(previous.endJd - next.startJd), rewind: true, notes: [next.text].filter(Boolean) };
    holdUntil = performance.now() + 1800;
    clearTimeout(gapTimer);
    gapTimer = setTimeout(() => { gapCard.value = null; }, 2600);
    return;
  }
  if (!next || !previous || next === previous || !next.gapTo) return;
  if (chapters.value.indexOf(next) !== chapters.value.indexOf(previous) + 1) return;
  gapCard.value = { span: spanText(next.gapTo - next.gapFrom), notes: next.skipped.map(x => x.text || x.title).filter(Boolean) };
  holdUntil = performance.now() + 1600;
  clearTimeout(gapTimer);
  gapTimer = setTimeout(() => { gapCard.value = null; }, 2200);
});

// 점화 챕터의 컷(목표 → 점화 → 변화 → 결과). 무대와 같은 함수로 고르므로 화면과 글이 어긋나지 않는다
const shot = computed(() => (chapter.value ? shotAt(props.mission.id, chapter.value.id, jd.value) : null));
const shotSteps = computed(() => [...new Set((shotsOf(props.mission.id, chapter.value?.id)?.shots ?? []).map(s => s.title))]);
// 궤도 지도를 보는 동안에는 계기판과 고도계를 숨긴다: 지도의 선에 눈이 가야 한다
const mapShown = ref(false);
watch(() => chapter.value, (next, previous) => {
  if (next && next !== previous) { slowOff = false; manualChapter = null; manual.value = false; slowRate.value = null; useDefaultSpeed(next); }
});
let resyncLaunch = false;
// Esc(설정 창 열기)를 누르면 재현을 멈춘다. 설정을 닫아도 다시 재생하지 않는다(스페이스·재생 버튼으로 이어 본다)
watch(settingsOpen, open => { if (open) playing.value = false; });
watch(playing, value => {
  // 멈출 때는 화면 시각을 실제 시각에 바로 맞춘다
  if (!value && u.value !== liveU) { pushedU = liveU; u.value = liveU; } controller?.setPaused?.(!value); audio?.pause(!value); if (value) resyncLaunch = true; });
// 교신 자막(원문 노랑 + 한국어). 녹음 재생 시간에 맞춰 stageAudio가 큐를 넘겨준다.
const commCue = ref(null);
// 발사 교신이 띄운 자막인지: 발사 장면에서 멀리 건너뛰면 교신과 함께 지운다
let launchCueOn = false;
function showLaunchCue(cue) { commCue.value = cue; launchCueOn = !!cue; }
function showChapterCue(cue) { commCue.value = cue; launchCueOn = false; }
const archiveCredit = computed(() => radioSource(props.mission.id, chapter.value));
const inventedRadio = computed(() => !archiveCredit.value && hasInventedRadio(props.mission, chapter.value, liftoffJd.value));
// 건너뛰기로 챕터에 들어오면 그 챕터 녹음을 들어온 지점(화면 시간 기준 초)부터 튼다
let skipEntry = null;
watch(() => chapter.value?.id, id => {
  const offset = skipEntry && chapter.value ? paceOf(chapter.value).screenAt(jd.value) : 0;
  skipEntry = null;
  audio?.chapter(id, playing.value, showChapterCue, offset);
});
// 유튜브식 10초 건너뛰기: 화면에서 흐른 시간으로 10초를 센다. 챕터 경계를 넘으면 남은 초를 옆 챕터의 배속으로 이어 센다
function skip(seconds) {
  if (!clock.value) return;
  const from = chapter.value;
  const { index, jd: at } = skipTo(chapters.value, chapterIndex.value, clock.value.uToJd(liveU), seconds, paceOf);
  const c = chapters.value[index];
  const f = (at - c.startJd) / (c.endJd - c.startJd);
  // 끝에 닿으면 재현의 끝. 그 밖에는 고른 챕터 안에 머문다
  const last = index === chapters.value.length - 1 && f >= 1;
  u.value = last ? clock.value.total : c.u0 + Math.min(1 - 1e-6, Math.max(1e-6, f)) * c.weight;
  if (c === from) audio?.seekVoice?.(seconds);
  else skipEntry = true;
}
// ── 컨트롤 오른쪽 칸: 내비볼(기수 방향을 가운데 두고 하늘/땅·방위·피치를 그린다) ──
const navball = ref(null);
const navInfo = ref(null);
let navKey = "";
let navImg = null;
function drawNavball(att) {
  const cv = navball.value;
  if (!cv) return;
  const g2 = cv.getContext("2d");
  const N = cv.width;
  if (!att) { if (navKey) { g2.clearRect(0, 0, N, N); navInfo.value = null; navKey = ""; } return; }
  // 자세가 거의 그대로면(일시 정지·순항) 다시 그리지 않는다
  const key = [att.nose, att.up, att.pro ?? [0, 0, 0]].flat().map(v => Math.round(v * 2000)).join(",");
  if (key === navKey) return;
  navKey = key;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const { up, north, east, nose: f } = att;
  // 화면 위쪽이 하늘을 향하게: 기수가 거의 수직이면 북쪽을 기준으로
  let rr = cross(f, up);
  if (Math.hypot(...rr) < 1e-3) rr = cross(f, north);
  rr = norm(rr);
  const uu = cross(rr, f);
  // 픽셀 루프: 배열을 만들지 않고 스칼라로만 계산하고, ImageData는 재사용한다
  if (!navImg || navImg.width !== N) navImg = g2.createImageData(N, N);
  const img = navImg;
  const data = img.data;
  const R = N / 2 - 1;
  const DEG = 180 / Math.PI;
  const lw = 150 / N; // 화면 1px 정도의 선 굵기(도 단위 보정용)
  const [rx, ry, rz] = rr, [ux, uy, uz] = uu, [fx, fy, fz] = f;
  const [upx, upy, upz] = up, [ex, ey, ez] = east, [nx, ny, nz] = north;
  const major = 0.8 * lw, minor = 0.35 * lw;
  for (let py = 0; py < N; py += 1) {
    const y = (N / 2 - py - 0.5) / R;
    for (let px = 0; px < N; px += 1) {
      const x = (px + 0.5 - N / 2) / R;
      const d2 = x * x + y * y;
      const i = (py * N + px) * 4;
      if (d2 > 1) { data[i + 3] = 0; continue; }
      const z = Math.sqrt(1 - d2);
      const vx = x * rx + y * ux + z * fx, vy = x * ry + y * uy + z * fy, vz = x * rz + y * uz + z * fz;
      const sinP = vx * upx + vy * upy + vz * upz;
      const pitch = Math.asin(sinP > 1 ? 1 : sinP < -1 ? -1 : sinP) * DEG;
      const ap = pitch < 0 ? -pitch : pitch;
      let r, g, b;
      if (pitch >= 0) { r = 52; g = 120; b = 196; } else { r = 150; g = 96; b = 52; }
      if (ap < major) { r = 245; g = 245; b = 245; } else {
        const pm = ap % 10;
        let line = Math.abs(ap - Math.round(ap / 30) * 30) < major || pm < minor || pm > 10 - minor;
        if (!line && ap < 80) {
          const hdg = (Math.atan2(vx * ex + vy * ey + vz * ez, vx * nx + vy * ny + vz * nz) * DEG + 360) % 30;
          const hw = major / Math.max(0.15, Math.cos(pitch / DEG));
          line = hdg < hw || hdg > 30 - hw;
        }
        if (line) { r = r * 0.55 + 114.75; g = g * 0.55 + 114.75; b = b * 0.55 + 114.75; }
      }
      const shade = 0.5 + 0.5 * z;
      data[i] = r * shade; data[i + 1] = g * shade; data[i + 2] = b * shade; data[i + 3] = 255;
    }
  }
  g2.putImageData(img, 0, 0);
  const proj = v => { const z = dot(v, f); return z <= 0.05 ? null : [N / 2 + dot(v, rr) * R, N / 2 - dot(v, uu) * R]; };
  // 방위 글자: 지평선 바로 위
  g2.font = `bold ${Math.round(N / 12)}px sans-serif`;
  g2.textAlign = "center";
  g2.textBaseline = "middle";
  for (const [label, h] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]]) {
    const a = h / DEG;
    const dir = north.map((k, j) => k * Math.cos(a) + east[j] * Math.sin(a));
    const p = proj(norm(dir.map((k, j) => k + up[j] * 0.09)));
    if (!p) continue;
    g2.lineWidth = N / 50;
    g2.strokeStyle = "#000a";
    g2.strokeText(label, p[0], p[1]);
    g2.fillStyle = "#fff";
    g2.fillText(label, p[0], p[1]);
  }
  // 진행 방향(프로그레이드) 표시
  if (att.pro) {
    const p = proj(att.pro);
    if (p) {
      const k = N * 0.055;
      g2.strokeStyle = "#ffe14d";
      g2.lineWidth = N / 75;
      g2.beginPath(); g2.arc(p[0], p[1], k, 0, Math.PI * 2); g2.stroke();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) { g2.beginPath(); g2.moveTo(p[0] + dx * k, p[1] + dy * k); g2.lineTo(p[0] + dx * k * 1.9, p[1] + dy * k * 1.9); g2.stroke(); }
      g2.fillStyle = "#ffe14d"; g2.beginPath(); g2.arc(p[0], p[1], N / 100, 0, Math.PI * 2); g2.fill();
    }
  }
  // 가운데 기수 표시
  g2.strokeStyle = "#ff9a2e";
  g2.lineWidth = N / 55;
  g2.lineJoin = "round";
  g2.beginPath();
  g2.moveTo(N * 0.3, N / 2); g2.lineTo(N * 0.43, N / 2); g2.lineTo(N / 2, N * 0.56); g2.lineTo(N * 0.57, N / 2); g2.lineTo(N * 0.7, N / 2);
  g2.stroke();
  const pitchNose = Math.asin(Math.max(-1, Math.min(1, dot(f, up)))) * DEG;
  const hdgNose = (Math.atan2(dot(f, east), dot(f, north)) * DEG + 360) % 360;
  navInfo.value = { pitch: pitchNose.toFixed(1), hdg: Math.abs(pitchNose) > 89.5 ? "—" : hdgNose.toFixed(0).padStart(3, "0"), hdgNum: Math.abs(pitchNose) > 89.5 ? null : hdgNose };
}
// ── 계기판: 정보창 줄(readout)을 속도 테이프·수직 속도·나침반 띠·칩으로 나눠 보여 준다 ──
const rowOf = key => readout.value.find(r => r[0] === key)?.[1] ?? null;
// "3,420 m/s" / "7.66 km/s" → m/s
const msOf = text => {
  if (!text) return null;
  const n = parseFloat(text.replace(/,/g, ""));
  return Number.isFinite(n) ? (/km\/s/.test(text) ? n * 1000 : n) : null;
};
const gauge = computed(() => {
  const ground = rowOf("속도(지면)");
  const inertial = rowOf("속도(관성계)");
  // 기준 천체가 있는 속도("속도(화성 기준)", "속도(태양 기준)")
  const refRow = readout.value.find(r => /^속도\((.+) 기준\)$/.test(r[0]));
  const refBody = refRow ? refRow[0].match(/^속도\((.+) 기준\)$/)[1] : null;
  const main = ground ?? inertial ?? refRow?.[1] ?? null;
  const vs = rowOf("수직 속도");
  const chips = [];
  const add = (key, label = key) => { const v = rowOf(key); if (v) chips.push([label, v]); };
  if (!altShown.value) { add("고도(해발)", "고도"); add("고도"); add("지구까지"); }
  add("달까지");
  add("착륙 지점까지");
  add("가장 낮은 곳");
  add("가장 높은 곳");
  add("발사장에서");
  add("근지점");
  add("원지점");
  add("공전 주기", "주기");
  add("궤도");
  add("궤도 경사", "경사");
  return {
    who: rowOf("보는 기체"),
    mainLabel: ground ? "지면 속도" : !inertial && refBody ? `속도 · ${refBody} 기준` : "속도",
    main, mainMs: msOf(main),
    sub: ground && inertial ? inertial : null,
    vs, vsMs: msOf(vs),
    chips,
  };
});
// 속도 테이프: 현재 값을 가운데 두고 눈금이 위아래로 흐른다
const tape = computed(() => {
  const v = gauge.value.mainMs;
  if (v == null) return null;
  const step = v < 1000 ? 50 : v < 5000 ? 250 : 1000;
  const span = step * 4; // 테이프 높이에 담기는 범위
  const ticks = [];
  for (let k = Math.floor((v - span / 2) / step) * step; k <= v + span / 2; k += step) {
    if (k < 0) continue;
    ticks.push({ y: 50 - (k - v) / span * 100, label: k >= 1000 ? `${(k / 1000).toFixed(k % 1000 ? 2 : 0)}k` : String(k) });
  }
  return ticks;
});
// 수직 속도: 가운데가 0, 위/아래로 로그 눈금(±10 km/s까지)
const vsBar = computed(() => {
  const v = gauge.value.vsMs;
  if (v == null) return null;
  const f = Math.min(1, Math.log10(1 + Math.abs(v)) / 4);
  return { up: v >= 0, h: f * 50 };
});
// 나침반 띠: 기수 방위 ±45°
const compass = computed(() => {
  const h = navInfo.value?.hdgNum;
  if (h == null) return null;
  const out = [];
  for (let d = Math.ceil((h - 45) / 10) * 10; d <= h + 45; d += 10) {
    const n = ((d % 360) + 360) % 360;
    out.push({ x: 50 + (d - h) / 90 * 100, label: n % 30 ? "" : ({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] ?? String(n / 10)) });
  }
  return out;
});
const LEAD = 3 / 86400; // 이벤트 3초 전으로 간다
const LAUNCH_LEAD = 5 / 86400; // 발사는 T-5초로: 카메라가 발사체를 잡을 틈
// 세부 이벤트: 챕터 시작 + 발사 데이터의 단 분리·궤도 진입·재진입·착륙 등
const events = computed(() => {
  if (!clock.value) return [];
  const spec = stage.value.launch;
  const list = [];
  // 챕터 시작은 그 챕터 자리에만 둔다(되감기 챕터의 시각이 앞 챕터 안에도 들어 있으므로)
  const starts = chapters.value.filter(c => !c.transit).map(c => ({ jd: c.startJd, title: c.title, u: c.u0 + 1e-4, uReal: c.u0 + 1e-4 }));
  // 발사 순간과 겹치는 챕터 시작은 T-5초로(앞 챕터가 그 시각을 덮고 있을 때만): 카메라가 기체를 잡을 틈
  const tLaunch = spec ? jdOf(spec.at ?? stage.value.epoch) : null;
  if (tLaunch != null) for (const s of starts) {
    if (Math.abs(s.jd - tLaunch) > 1 / 86400) continue;
    const prev = chapters.value.find(c => !c.transit && c.startJd <= tLaunch - LAUNCH_LEAD && c.endJd > tLaunch - LAUNCH_LEAD && c.u0 < s.u);
    if (prev) s.u = prev.u0 + (tLaunch - LAUNCH_LEAD - prev.startJd) / (prev.endJd - prev.startJd) * prev.weight;
  }
  if (spec) {
    const t0 = jdOf(spec.at ?? stage.value.epoch);
    const at = (sec, title, booster = false, lead = LEAD) => { if (Number.isFinite(sec)) list.push({ jd: t0 + sec / 86400, title, booster, lead }); };
    const hw = flightHardware[props.mission.id];
    const stages = spec.stages ?? [];
    at(0, "발사", false, LAUNCH_LEAD);
    if (hw) {
      if (hw.boosterCount) at(hw.boosterSec, "부스터 분리");
      at(hw.fairingSec, "페어링 분리");
      at(hw.upperIgnitionSec, "상단 점화");
      at(hw.upperCoast?.[1], "상단 재점화");
      at(hw.upperCutoffSec, "상단 엔진 정지");
    }
    stages.forEach((s, i) => {
      const label = stages.length === 1 ? "엔진 정지" : i === stages.length - 1 ? "탑재체 분리" : `${i + 1}단 분리`;
      if (i < stages.length - 1 || spec.showUpperStageSeparation) at(s.separateSec, label);
      at(s.returnSec, `${i + 1}단 착륙`, true);
    });
    // 우주왕복선: 궤도 진입 직전 외부 연료탱크를 버린다
    if (stages[0]?.shuttle && stages.length > 1 && !spec.showUpperStageSeparation) at(stages.at(-1).separateSec, "외부 연료탱크 분리");
    if (spec.kind === "orbit") at(spec.insertSec ?? 540, "궤도 진입");
    else at(spec.flightSec, "착지");
    at(spec.reentry?.startSec, "재진입 시작");
    at(spec.reentry?.landSec, "귀환 착륙");
    if (spec.dock) list.push({ jd: jdOf(spec.dock), title: "도킹" });
    if (spec.undock) list.push({ jd: jdOf(spec.undock), title: "도킹 해제" });
  }
  // 재생되는 구간 안의 것만 타임라인 위치(u)로 바꾼다(이벤트 3초 전). 되감기 챕터가 있으면 같은 시각이 두 번 나올 수 있다
  const placed = [];
  for (const e of list) {
    for (const c of chapters.value) {
      if (c.transit || e.jd < c.startJd || e.jd >= c.endJd) continue;
      // 부스터 귀환 사건은 부스터를 보는 챕터에서만(되감아 상단을 볼 때는 빼고)
      if (e.booster && c.rewind) continue;
      const at = Math.max(c.startJd, e.jd - (e.lead ?? LEAD));
      // 챕터 시작과 겹치는 사건은 챕터 시작 하나로 충분하다
      if (at === c.startJd) continue;
      const toU = j => c.u0 + (j - c.startJd) / (c.endJd - c.startJd) * c.weight;
      // u: 버튼이 데려가는 자리(이벤트 몇 초 전), uReal: 이벤트가 실제로 일어나는 자리
      placed.push({ ...e, u: toU(at), uReal: toU(e.jd) });
    }
  }
  placed.push(...starts);
  placed.sort((x, y) => x.u - y.u);
  // 같은 이름이 가까이 겹치면(챕터 시작과 발사 데이터의 같은 사건) 하나만, 아주 가까운 것도 하나로
  return placed.filter((e, i) => !i || (e.u - placed[i - 1].u > 1e-3 && !(e.title === placed[i - 1].title && Math.abs(e.jd - placed[i - 1].jd) < 15 / 86400)));
});
// 다음 이벤트는 실제 시각 기준: 이동 지점(몇 초 전)을 지나도 이벤트가 일어나기 전까지는 그대로 남아 카운트다운이 끝까지 맞는다
const nextEvent = computed(() => events.value.find(e => (e.uReal ?? e.u) > u.value + 1e-3) ?? null);
// 이전 이벤트: 방금 지난 이벤트에서 조금 벗어나 있어야 그 이벤트로, 아니면 그 앞의 이벤트로(유튜브식)
const prevEvent = computed(() => {
  const list = events.value;
  let i = list.findLastIndex(e => e.u < u.value - 1e-3);
  // 방금 그 이벤트로 왔으면(이벤트 시각 2초 뒤까지) 그 앞의 것으로: 재생 중에 눌러도 같은 자리에 머물지 않게
  if (i >= 0 && (jd.value - list[i].jd) * 86400 < Math.max(2, 2.5 * rateNow)) i -= 1;
  return list[i] ?? null;
});
// 다음 이벤트까지 남은 임무 시간. 뒤에 이벤트가 없으면 재현이 끝날 때까지 남은 시간
const nextIn = computed(() => {
  const e = nextEvent.value;
  if (!e) {
    const left = (chapters.value.at(-1)?.endJd ?? jd.value) - jd.value;
    return left * 86400 < 1 ? "끝" : `끝까지 ${spanText(left)}`;
  }
  const days = e.jd - jd.value;
  if (days < -1 / 86400) return "⏪ 되감기";
  return days * 86400 < 1 ? "곧" : `${spanText(days)} 뒤`;
});
function goPrevEvent() {
  const e = prevEvent.value;
  if (!e) return;
  u.value = Math.max(0, e.u);
  eventCard.value = e.title;
  clearTimeout(eventTimer);
  eventTimer = setTimeout(() => { eventCard.value = ""; }, 1800);
}
const eventCard = ref("");
let eventTimer = 0;
function goNextEvent() {
  const e = nextEvent.value;
  if (!e || !clock.value) return;
  // 이동 지점을 이미 지났으면(이벤트 직전) 이벤트 순간으로
  u.value = Math.min(clock.value.total, e.u > u.value + 1e-3 ? e.u : e.uReal ?? e.u);
  eventCard.value = e.title;
  clearTimeout(eventTimer);
  eventTimer = setTimeout(() => { eventCard.value = ""; }, 1800);
}
// 챕터 칸은 모두 같은 너비: 가장 긴 챕터 이름 + 좌우 여백, 최소 120px
const labelWidth = title => [...title].reduce((w, ch) => w + (/[ㄱ-힝]/.test(ch) ? 11.5 : 6.6), 0);
const chapterWidth = computed(() => Math.max(120, ...chapters.value.map(c => (c.transit ? 0 : labelWidth(c.title) + 32))));
// 챕터 띠: 이름을 줄이지 않고, 넘치면 현재 챕터가 보이도록 옆으로 밀어 준다
const strip = ref(null);
watch(() => chapterIndex.value, index => {
  const el = strip.value?.querySelectorAll("button[role=tab]")[index];
  const box = strip.value;
  if (!el || !box) return;
  box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
});
function goChapter(index) {
  const c = chapters.value[Math.max(0, Math.min(chapters.value.length - 1, index))];
  if (c) u.value = c.u0 + 0.0001;
}
function togglePlay() {
  if (!clock.value) return;
  if (u.value >= clock.value.total - 1e-6) u.value = 0;
  playing.value = !playing.value;
}
function setCamera(value) {
  camera.value = value;
  controller?.setMode(value);
}
function toggleLabels() {
  labels.value = !labels.value;
  controller?.setLabels(labels.value);
}
function keydown(event) {
  if (event.target instanceof Element && event.target.closest("input:not([type=range]), textarea, select, .mission-review-drawer, .community-dialog")) return;
  // Esc는 앱 공통 UI·설정을 연다(AppSettings, 그때 재현도 일시정지된다). 재현을 닫는 건 닫기 버튼으로
  if (event.key === "Escape") return;
  else if (event.key === " ") { event.preventDefault(); togglePlay(); }
  else if (event.key === "+" || event.key === "=") { event.preventDefault(); stepSpeed(1); }
  else if (event.key === "-" || event.key === "_") { event.preventDefault(); stepSpeed(-1); }
  else if (event.key === "ArrowRight" && event.shiftKey) { event.preventDefault(); skip(10); }
  else if (event.key === "ArrowLeft" && event.shiftKey) { event.preventDefault(); skip(-10); }
  else if (event.key === "n" || event.key === "N") { event.preventDefault(); goNextEvent(); }
  else if (event.key === "b" || event.key === "B") { event.preventDefault(); goPrevEvent(); }
  else if (event.key === "ArrowRight") { event.preventDefault(); goChapter(chapterIndex.value + 1); }
  else if (event.key === "ArrowLeft") {
    event.preventDefault();
    const c = chapter.value;
    goChapter(c && u.value - c.u0 > c.weight * 0.08 ? chapterIndex.value : chapterIndex.value - 1);
  } else if (event.key === "c") setCamera(camera.value === "auto" ? "free" : "auto");
  else if (event.key === "l") toggleLabels();
}

onMounted(async () => {
  // 3D 재현 중에는 앱 공통 UI(모드 휠·음악·설정·챗봇 등)를 확실히 숨긴다.
  // 바깥 상태(chromeHidden)가 어긋나도(개발 중 HMR 등) 이 화면이 열려 있는 동안은 보이지 않게
  document.body.classList.add("mission-stage-open");
  window.addEventListener("keydown", keydown);
  last = performance.now();
  raf = requestAnimationFrame(tick);
  try {
    // 사진 무대는 3D 무대 코드(WebGL)를 아예 불러오지 않는다
    const [{ createMissionStage, loadStageData }] = await Promise.all([photoStage
      ? Promise.all([import("../../scene/chronicle/slideStage"), import("../../scene/chronicle/stageData")])
        .then(([slides, stageData]) => ({ createMissionStage: slides.createSlideStage, loadStageData: stageData.loadStageData }))
      : import("../../scene/chronicle/stageScene")]);
    const data = await loadStageData(props.mission);
    if (disposed) return;
    windows = data.windows ?? null;
    // 발사 전 교신 녹음이 1분을 넘으면 첫 챕터를 녹음 길이 + 10초만큼 앞에서 시작한다
    const launchComm = launchLead(props.mission.id) ?? 0;
    clock.value = createChapterClock(legacyEventChapters(stage.value, data.endJd), data.endJd, { firstSpan: (launchComm > 60 ? launchComm + 10 : 60) / 86400 });
    const start = clock.value.chapters.find(c => c.id === props.chapterId);
    // 처음부터 볼 때는 발사 1분 전부터(발사 전 교신이 더 길면 교신 + 10초 전부터)
    const preLaunch = epochJd.value - (launchComm > 60 ? launchComm + 10 : 60) / 86400;
    u.value = start ? start.u0 + 0.0001 : preLaunch > clock.value.startJd && preLaunch < clock.value.chapters[0].endJd ? clock.value.jdToU(preLaunch) : 0;
    useDefaultSpeed(clock.value.chapterAtU(u.value));
    controller = createMissionStage(host.value, props.mission, data);
    controller.setTime(jd.value, chapter.value);
    // 발사체·우주선 모형을 모두 받은 뒤에 무대를 보여 주고 재생한다(기본 모형이 먼저 보였다 바뀌지 않게)
    loadingText.value = "모형을 불러오는 중…";
    await controller.ready;
    if (disposed) return;
    audio = createStageAudio(props.mission);
    playing.value = true;
    // 처음 열린 챕터는 오디오를 만들기 전에 정해져 챕터 감시가 놓친다: 여기서 튼다
    audio.chapter(chapter.value?.id, true, showChapterCue);
  } catch (failure) {
    console.error(failure);
    error.value = failure?.message ?? String(failure);
  } finally {
    loading.value = false;
    // 첫 프레임이 그려진 뒤에 알려야 열리는 순간 빈 화면이 보이지 않는다
    if (!disposed) requestAnimationFrame(() => requestAnimationFrame(() => { if (!disposed) emit("ready"); }));
  }
});
// 나가는 순간 3D 재현의 소리를 페이드아웃한다(닫기 버튼·다른 모드로 이동·언마운트 모두)
function leave() { audio?.fadeOut(); emit("close"); }
watch(viewMode, mode => { if (mode !== "chronicle") audio?.fadeOut(); });
onBeforeUnmount(() => {
  audio?.fadeOut();
  document.body.classList.remove("mission-stage-open");
  disposed = true;
  cancelAnimationFrame(raf);
  window.removeEventListener("keydown", keydown);
  clearTimeout(gapTimer);
  clearTimeout(eventTimer);
  controller?.dispose();
  audio?.dispose();
});
onBeforeUnmount(registerModeDiagnostics("chronicle-stage", () => ({
  "임무": props.mission.id, "챕터": chapter.value?.id, "u": u.value.toFixed(3), "세계": controller?.worldName?.() ?? "-",
  "카메라": camera.value, "재생": playing.value ? `${rateLabel(rateNow)}×` : "정지",
})));
</script>

<template>
  <section class="mission-stage" :aria-label="`${mission.title} 3D 재현`">
    <div ref="host" class="stage-host" />
    <header class="stage-head">
      <button type="button" class="back" aria-label="임무 계보로 돌아가기" @click="leave">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <div class="title">
        <h2>{{ mission.title }} <span v-if="reviewSummary?.count" class="mission-rating">★ {{ reviewSummary.average.toFixed(1) }} · {{ reviewSummary.count }}개</span></h2>
        <p>{{ mission.subtitle }} · {{ mission.lineage?.launcher }}</p>
      </div>
    </header>
    <div class="stage-tools">
      <button v-if="communityEnabled && !loading && !error" type="button" class="chip" :aria-expanded="reviewOpen" @click="reviewOpen = !reviewOpen">임무 기록</button>
      <div v-if="!photoStage" class="seg" role="group" aria-label="카메라">
        <button type="button" :class="{ active: camera === 'auto' }" @click="setCamera('auto')">자동 카메라</button>
        <button type="button" :class="{ active: camera === 'free' }" @click="setCamera('free')">자유 시점</button>
      </div>
      <button v-if="!photoStage" type="button" class="chip" :aria-pressed="labels" @click="toggleLabels">라벨</button>
      <a v-if="archiveCredit" class="chip" :href="archiveCredit.source" target="_blank" rel="noopener" @click="confirmExternalLink($event, '교신 녹음 출처 · ' + archiveCredit.credit)"
        :title="'교신 녹음 출처 · ' + archiveCredit.credit">{{ archiveCredit.credit }}</a>
      <span v-if="inventedRadio" class="chip note" title="실제 녹음이 없어 합성한 소리입니다. 실존하는 언어가 아닙니다.">연출된 교신음</span>
      <a class="chip" :href="mission.source" target="_blank" rel="noopener" @click="confirmExternalLink($event, mission.title + ' 출처')">출처</a>
    </div>
    <aside v-if="readout.length && !mapShown" class="readout" aria-live="off">
      <div v-for="[key, value] in readout" :key="key"><span>{{ key }}</span><b>{{ value }}</b></div>
    </aside>
    <Transition name="alt">
      <div v-if="altShown && altitude && !mapShown" class="altimeter" role="img" :aria-label="`${altitude.body} 고도 ${altText(altitude.km)}`">
        <span class="alt-title">고도</span>
        <div class="alt-bar">
          <div v-if="altitude.air" class="alt-air" :style="{ height: `${altScale(altitude.air, altitude.reach) * 100}%` }"><small>대기</small></div>
          <i v-for="mark in altMarks" :key="mark.m" class="alt-mark" :style="{ bottom: `${mark.y * 100}%` }"><small>{{ mark.m >= 1000 ? `${mark.m / 1000}천` : mark.m }}</small></i>
          <div class="alt-needle" :style="{ bottom: `${Math.min(1, altScale(altitude.km, altitude.reach)) * 100}%` }">
            <b>{{ altText(altitude.km) }}</b>
          </div>
          <div class="alt-ground" />
        </div>
        <span class="alt-body">{{ altitude.body }}</span>
      </div>
    </Transition>
    <Transition name="gap">
      <div v-if="gapCard" class="gap-card" role="status">
        <b>{{ gapCard.rewind ? `⏪ ${gapCard.span} 되감기` : `⏩ ${gapCard.span} 경과` }}</b>
        <span v-for="note in gapCard.notes" :key="note">{{ note }}</span>
      </div>
    </Transition>
    <Transition name="gap">
      <div v-if="eventCard && !gapCard" class="gap-card" role="status"><b>⏭ {{ eventCard }}</b></div>
    </Transition>
    <aside v-if="communityEnabled" v-show="reviewOpen" class="mission-review-drawer" aria-label="임무 기록">
      <button type="button" class="community-action" @click="reviewOpen = false">닫기</button>
      <CommunityReviews kind="mission" :target="mission.id" @summary="reviewSummary = $event" />
    </aside>
    <Transition name="gap">
      <div v-if="ended && (next || communityEnabled)" class="next-card" aria-label="임무 종료">
        <template v-if="next">
          <small>{{ next.tourTitle }} · {{ next.step }} / {{ next.total }}</small>
          <p>{{ next.bridge }}</p>
          <button type="button" @click="emit('next')">다음: {{ next.title }} ▶</button>
        </template>
        <template v-else-if="relatedMission">
          <small>{{ relatedMission.reason }}</small>
          <button type="button" @click="emit('recommend', relatedMission.id)">관련 임무: {{ relatedMission.title }} ▶</button>
        </template>
        <button v-if="missionPosts.length" type="button" @click="openMissionPosts">컨스텔레이션에서 이 임무 글 보기 {{ missionPosts.length }}개</button>
        <button v-if="communityEnabled" type="button" @click="reviewOpen = true">임무 리뷰 보기</button>
      </div>
    </Transition>
    <div v-if="loading" class="stage-status">{{ loadingText }}</div>
    <div v-else-if="error" class="stage-status error">이 임무를 재현하지 못했습니다. {{ error }}</div>
    <footer v-if="clock" class="stage-foot">
      <!-- 챕터 설명: 왼쪽 위 임무 제목 아래에 배경 없이 글만 띄운다(휴대폰은 컨트롤 패널 위). 글은 자르지 않는다 -->
      <div class="caption-slot" aria-live="polite">
        <Transition name="caption" mode="out-in">
        <div :key="chapter?.id" class="caption">
          <div class="caption-head">
            <span class="index">{{ chapterIndex + 1 }} / {{ chapters.length }}</span>
            <h3>{{ chapter?.title }}</h3>
          </div>
          <template v-if="shot">
            <ol class="shot-steps" aria-label="점화 단계">
              <li v-for="(title, i) in shotSteps" :key="title" :class="{ active: title === shot.title, done: i < shotSteps.indexOf(shot.title) }" :aria-current="title === shot.title ? 'step' : undefined">{{ title }}</li>
            </ol>
            <p>{{ shot.line }}</p>
          </template>
          <p v-else>{{ chapter?.text }}</p>
        </div>
        </Transition>
        <!-- 매초 바뀌므로 화면 낭독기가 따라 읽지 않게 한다 -->
        <div v-if="sinceEntry" class="entry-counter" role="timer" aria-live="off">
          <span>대기권 진입 {{ sinceEntry.before ? "전" : "후" }}</span><b>{{ sinceEntry.text }}</b>
        </div>
      </div>
      <div class="side-slot" :class="{ away: mapShown }" aria-hidden="true">
        <div class="side-card cockpit">
          <div class="ck-top">
            <span class="ck-who">{{ gauge.who ?? "" }}</span>
            <svg class="compass" viewBox="0 0 100 16" preserveAspectRatio="none">
              <template v-if="compass">
                <g v-for="t in compass" :key="t.x">
                  <line :x1="t.x" :x2="t.x" :y1="t.label ? 9 : 11" y2="16" />
                  <text v-if="t.label" :x="t.x" y="7">{{ t.label }}</text>
                </g>
              </template>
              <path d="M47 16 L50 12 L53 16 Z" class="ck-ptr" />
            </svg>
            <span class="ck-hdg">{{ navInfo?.hdg && navInfo.hdg !== "—" ? `${navInfo.hdg}°` : "수직" }}</span>
          </div>
          <div class="ck-mid">
            <div class="ck-tape">
              <span class="ck-cap">{{ gauge.mainLabel }}</span>
              <div class="tape">
                <i v-for="t in tape ?? []" :key="t.label" :style="{ top: `${t.y}%` }"><small>{{ t.label }}</small></i>
                <b class="tape-box">{{ gauge.main ?? "—" }}</b>
              </div>
              <span v-if="gauge.sub" class="ck-sub">관성 {{ gauge.sub }}</span>
            </div>
            <div class="ck-ball">
              <canvas ref="navball" width="200" height="200" />
              <span class="ck-pitch">피치 {{ navInfo ? `${navInfo.pitch}°` : "—" }}</span>
            </div>
            <div class="ck-vsi">
              <span class="ck-cap">수직</span>
              <div class="vsi">
                <i class="vsi-zero" />
                <div v-if="vsBar" class="vsi-fill" :class="{ down: !vsBar.up }" :style="vsBar.up ? { bottom: '50%', height: `${vsBar.h}%` } : { top: '50%', height: `${vsBar.h}%` }" />
              </div>
              <span class="ck-sub">{{ gauge.vs ?? "—" }}</span>
            </div>
          </div>
          <div v-if="gauge.chips.length" class="ck-chips">
            <span v-for="[k, v] in gauge.chips" :key="k"><em>{{ k }}</em> {{ v }}</span>
          </div>
        </div>
      </div>
      <div class="transport">
        <Transition name="comm">
          <div v-if="commCue" :key="commCue.en" class="comm-sub" aria-live="polite">
            <div v-for="c in commCue.stack ?? []" :key="c.t" class="comm-stacked">
              <p class="comm-en" dir="auto"><b :class="`who-${c.who}`">{{ { G: "관제", S: "승무원", X: "신호", A: "현장" }[c.who] }}</b>{{ c.en }}</p>
              <p v-if="c.ko" class="comm-ko">{{ c.ko }}</p>
            </div>
            <p class="comm-en" dir="auto"><b :class="`who-${commCue.who}`">{{ { G: "관제", S: "승무원", X: "신호", A: "현장" }[commCue.who] }}</b>{{ commCue.en }}</p>
            <p v-if="commCue.ko" class="comm-ko">{{ commCue.ko }}</p>
          </div>
        </Transition>
        <!-- 윗줄: [이전 이벤트 이름][이전][다음까지 남은 시간][다음][다음 이벤트 이름] -->
        <div class="event-row">
          <span class="event-name prev" :title="prevEvent?.title">{{ prevEvent?.title ?? "" }}</span>
          <button type="button" class="skip" :disabled="!prevEvent" :aria-label="prevEvent ? `이전 이벤트: ${prevEvent.title}` : '이전 이벤트 없음'" title="이전 이벤트 (B)" @click="goPrevEvent">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M19 5l-9 7 9 7z" fill="currentColor" /><path d="M7 5v14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          </button>
          <span class="event-in" aria-live="off">{{ nextIn }}</span>
          <button type="button" class="skip" :disabled="!nextEvent" :aria-label="nextEvent ? `다음 이벤트: ${nextEvent.title}` : '다음 이벤트 없음'" title="다음 이벤트 (N)" @click="goNextEvent">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 5l9 7-9 7z" fill="currentColor" /><path d="M17 5v14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          </button>
          <span class="event-name next" :title="nextEvent?.title">{{ nextEvent?.title ?? "" }}</span>
        </div>
        <div class="control-row">
        <button type="button" class="skip" aria-label="10초 뒤로" title="10초 뒤로 (Shift+←)" @click="skip(-10)">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><path d="M4.5 4.5v5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /><text x="12" y="15.2" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor">10</text></svg>
        </button>
        <button type="button" class="play" :aria-label="playing ? '일시 정지' : '재생'" @click="togglePlay">
          <svg v-if="playing" viewBox="0 0 24 24" width="18" height="18"><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg>
          <svg v-else viewBox="0 0 24 24" width="18" height="18"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
        </button>
        <button type="button" class="skip" aria-label="10초 앞으로" title="10초 앞으로 (Shift+→)" @click="skip(10)">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5a7 7 0 1 0 6.6 4.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><path d="M19.5 4.5v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /><text x="12" y="15.2" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor">10</text></svg>
        </button>
        <div class="time">
          <b>{{ dateText }}</b>
          <span>{{ elapsed }}</span>
        </div>
        <div class="seg speed" role="group" aria-label="재생 속도 (+/− 키)">
          <button v-if="autoPace" type="button" class="auto" :class="{ active: !manual }" :aria-pressed="!manual" title="장면에 맞춰 배속이 저절로 바뀝니다" @click="setAutoSpeed">자동<i v-if="!manual">{{ rateLabel(shownRate) }}×</i></button>
          <button v-for="s in speeds" :key="s" type="button" :class="{ active: speed === s && (manual || !autoPace) }" :aria-pressed="speed === s && (manual || !autoPace)" @click="setSpeed(s)">{{ speedLabel(s) }}×</button>
          <span v-if="slowRate" class="slow-rate">{{ chapter?.view === "ascent" ? "사고 순간" : encounterOf(chapter)?.slow ? "진입" : "근접" }} 감속 {{ rateLabel(slowRate) }}×</span>
        </div>
        </div>
      </div>
      <div ref="strip" class="chapters" role="tablist" aria-label="챕터">
        <template v-for="(c, i) in chapters" :key="c.id">
          <span v-if="c.gapTo" class="gap-mark" :title="gapTitle(c)" aria-hidden="true">⋯</span>
          <button type="button" role="tab" :aria-selected="c === chapter" :title="c.title"
            :class="{ active: c === chapter, done: i < chapterIndex, transit: c.transit }" :style="{ minWidth: `${chapterWidth}px` }" @click="goChapter(i)">
            <span class="fill" :style="{ width: c === chapter ? `${chapterProgress * 100}%` : i < chapterIndex ? '100%' : '0%' }" />
            <span v-if="!c.transit" class="label">{{ c.title }}</span>
          </button>
        </template>
      </div>
      <div class="scrub-wrap">
        <input v-model.number="u" class="scrub" type="range" min="0" :max="clock.total" step="0.0005" aria-label="임무 시간" @pointerdown="playing = false">
        <!-- 챕터 경계: 눈금과 이름(누르면 그 챕터로) -->
        <template v-for="(c, i) in chapters" :key="`tick-${c.id}`">
          <button v-if="i > 0" type="button" class="scrub-tick" :class="{ passed: i <= chapterIndex }" :style="{ left: `${c.u0 / clock.total * 100}%` }"
            :title="c.title" :aria-label="`${c.title} 챕터로`" tabindex="-1" @click="goChapter(i)" />
        </template>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.mission-stage { position: fixed; inset: 0; z-index: 400; background: #02040a; color: #edf3ff; font: 14px/1.45 system-ui, sans-serif; }
.stage-host { position: absolute; inset: 0; }
/* 사진 무대: 두 장을 겹쳐 두고 챕터가 바뀌면 교차 페이드, 챕터 진행률만큼 천천히 확대 */
.stage-host :deep(.slide-stage) { position: absolute; inset: 0; overflow: hidden; background: #05070c; }
.stage-host :deep(.slide-layer) { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease; }
.stage-host :deep(.slide-layer.on) { opacity: 1; }
/* transform은 slideStage.js가 직접 넣는다. will-change로 GPU 레이어에 올려 확대·이동 때 다시 그리지 않게 한다 */
.stage-host :deep(.slide-layer img) { width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 45%;
  transform: scale(1.03); will-change: transform; backface-visibility: hidden; }
.stage-host :deep(.slide-layer)::after { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, #000a 0%, transparent 22%, transparent 62%, #000c 100%); }
.stage-host :deep(.slide-credit) { position: absolute; right: 14px; top: 64px; z-index: 1; max-width: 46%; font-size: 11px; color: #c8d2e4b0;
  text-decoration: none; text-shadow: 0 1px 3px #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stage-host :deep(.slide-credit[href]:hover) { color: #fff; }
.stage-host :deep(.stage-canvas) { display: block; width: 100%; height: 100%; touch-action: none; }
.stage-host :deep(.stage-labels) { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.stage-host :deep(.stage-label) { position: absolute; left: 0; top: 0; margin: -8px 0 0 9px; white-space: nowrap; font-size: 12px; color: #dce6f8; text-shadow: 0 1px 3px #000, 0 0 6px #000; }
.stage-host :deep(.stage-label--craft) { color: #ffe0b0; font-weight: 600; }
.stage-host :deep(.stage-label--soi) { margin: -9px 0 0 -6px; color: #ffd27a; font-size: 15px; font-weight: 700; pointer-events: auto; cursor: help; }
.stage-host :deep(.stage-label--icon) { margin: -11px 0 0 -11px; color: #ffe0b0; filter: drop-shadow(0 0 4px #000) drop-shadow(0 0 2px #ffb35c88); }
.stage-host :deep(.stage-label--icon svg) { display: block; }
.stage-host :deep(.stage-label--moon-now) { margin: -10px 0 0 -5px; display: flex; align-items: center; gap: 8px; color: #fff; font-size: 16px; font-weight: 700; }
.stage-host :deep(.stage-label--moon-now i) { width: 10px; height: 10px; border-radius: 50%; background: #dfe6f2; }
.stage-host :deep(.stage-label--ghost) { margin: -11px 0 0 -11px; display: flex; align-items: center; gap: 7px; color: #fff; font-size: 16px; font-weight: 700; }
.stage-host :deep(.stage-label--ghost i) { width: 22px; height: 22px; box-sizing: border-box; border: 2px dashed #cfd8ea; border-radius: 50%; }
.stage-host :deep(.stage-label--scout), .stage-host :deep(.stage-label--scout-moon) { margin: 0; }
.stage-host :deep(.stage-label--scout i), .stage-host :deep(.stage-label--scout-moon i) { position: absolute; border-radius: 50%; translate: -50% -50%; }
.stage-host :deep(.stage-label--scout i) { width: 9px; height: 9px; background: #ffd28f; box-shadow: 0 0 10px 3px #ffb35caa; }
.stage-host :deep(.stage-label--scout-moon i) { width: 13px; height: 13px; background: #dfe6f2; box-shadow: 0 0 9px 1px #dfe6f288; }
.stage-host :deep(.stage-label--mapcraft) { margin: 14px 0 0 -34px; color: #ffe0b0; font-size: 15px; font-weight: 700; }
.stage-host :deep(.stage-label--body-over), .stage-host :deep(.stage-label--body-under) { margin: -22px 0 0; color: #fff; font-size: 16px; font-weight: 700; translate: -50% 0; }
.stage-host :deep(.stage-label--body-under) { margin-top: 4px; }
.stage-host :deep(.stage-label--map-height) { margin: -34px 0 0 -34px; color: #ffd28f; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.stage-host :deep(.stage-label--map-impact) { margin: 0; }
.stage-host :deep(.stage-label--map-impact i) { position: absolute; width: 20px; height: 20px; translate: -50% -50%; rotate: 45deg;
  background: linear-gradient(#ff6b57, #ff6b57) center / 100% 3px no-repeat, linear-gradient(#ff6b57, #ff6b57) center / 3px 100% no-repeat; }
.stage-host :deep(.stage-label--map-impact i)::after { content: ""; position: absolute; inset: 0; border: 2px solid #ff6b57; border-radius: 50%; animation: map-impact 1.4s ease-out infinite; }
@keyframes map-impact { from { scale: .5; opacity: 1; } to { scale: 2.2; opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .stage-host :deep(.stage-label--map-impact i)::after { animation: none; opacity: 0; } }
.stage-host :deep(.stage-label--apogee) { margin: -14px 0 0 14px; display: grid; color: #ffd28f; font-variant-numeric: tabular-nums; }
.stage-host :deep(.stage-label--apogee b) { font-size: 24px; line-height: 1.15; }
.stage-host :deep(.stage-label--region) { color: #b9a4ff; font-style: italic; }
/* 배경 없이 3D 화면 위에 바로 얹는 글자: 흰 글씨에 검은 윤곽. 윤곽을 먼저 그려 획이 가늘어지지 않게 한다 */
.title, .caption { color: #fff; }
.title > * { text-shadow: 0 1px 2px #000d, 0 0 6px #000a, 0 0 16px #0007; } /* 배경이 없는 글자라 그림자로 띄운다 */
.stage-head { position: absolute; top: max(14px, env(safe-area-inset-top)); left: max(14px, env(safe-area-inset-left)); display: flex; align-items: center; gap: 12px; }
.back { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; border: 1px solid #ffffff30; background: #0b1220cc; color: #fff; cursor: pointer; }
.back:hover { background: #1b2a44; }
.title h2 { margin: 0; font-size: 19px; font-weight: 650; }
.title p { margin: 0; font-size: 12.5px; }
.stage-tools { position: absolute; top: max(16px, env(safe-area-inset-top)); right: max(14px, env(safe-area-inset-right)); display: flex; gap: 8px; align-items: center; }
.seg { display: flex; padding: 3px; border-radius: 9px; background: #0b1220cc; border: 1px solid #ffffff1f; }
.seg button { border: 0; padding: 5px 10px; border-radius: 6px; background: transparent; color: #b8c6dd; font: inherit; font-size: 12.5px; cursor: pointer; }
.seg button.active { background: #2a4a7a; color: #fff; }
.speed .auto i { display: inline-block; min-width: 3.4em; font-style: normal; font-variant-numeric: tabular-nums; text-align: right; }
.slow-rate { align-self: center; padding: 0 10px 0 8px; color: #ffd28f; font-size: 12.5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.chip { padding: 6px 11px; border-radius: 9px; border: 1px solid #ffffff1f; background: #0b1220cc; color: #b8c6dd; font: inherit; font-size: 12.5px; cursor: pointer; text-decoration: none; white-space: nowrap; }
.chip.note { cursor: default; color: #8f9db5; border-style: dashed; }
.chip[aria-pressed="true"] { color: #fff; border-color: #5d86c7; }
.readout { display: none !important; }
.readout { position: absolute; right: max(14px, env(safe-area-inset-right)); top: 64px; display: grid; gap: 3px; padding: 9px 12px; border-radius: 10px; background: #0b1220b3; border: 1px solid #ffffff14; min-width: 170px; }
.readout div { display: flex; justify-content: space-between; gap: 14px; font-size: 12px; }
.readout span { color: #8fa1c0; }
.readout b { font-weight: 600; font-variant-numeric: tabular-nums; }
.stage-status { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 12px 18px; border-radius: 10px; background: #0b1220e6; }
.stage-status.error { color: #ffb4a8; }
.stage-foot { position: absolute; left: max(14px, env(safe-area-inset-left)); right: max(14px, env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom)); display: grid; grid-template-columns: minmax(var(--side), 1fr) minmax(0, 880px) minmax(var(--side), 1fr); gap: 8px; pointer-events: none; --side: 356px; }
/* 윗줄: 컨트롤 패널(가운데 칸)과 계기판(오른쪽 칸). 그 아래 챕터 띠와 슬라이더는 전체 너비 */
.stage-foot > .chapters, .stage-foot > .scrub-wrap { grid-column: 1 / -1; }
.stage-foot > .transport { grid-column: 2; grid-row: 1; }
.stage-foot > * { pointer-events: auto; }
.stage-foot > .caption-slot { position: fixed; top: calc(max(14px, env(safe-area-inset-top)) + 60px); left: calc(max(14px, env(safe-area-inset-left)) + 37px); width: min(456px, calc(100vw - 330px)); pointer-events: none; }
.side-slot { grid-column: 3; grid-row: 1; position: relative; min-width: 0; margin-left: 14px; }
.side-slot { transition: opacity .5s; }
.side-slot.away { opacity: 0; pointer-events: none; }
.side-card.cockpit { position: absolute; right: 0; bottom: 0; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 14px; background: #0b1220d0; border: 1px solid #ffffff17; backdrop-filter: blur(6px); font-variant-numeric: tabular-nums; }
.ck-top { display: grid; grid-template-columns: 1fr 150px 1fr; align-items: center; gap: 8px; font-size: 11px; }
.ck-who { color: #ffb45c; white-space: nowrap; }
.ck-hdg { color: #e6edf8; text-align: left; }
.compass { width: 150px; height: 18px; overflow: hidden; }
.compass line { stroke: #9fb4d6; stroke-width: .5; vector-effect: non-scaling-stroke; }
.compass text { fill: #dbe6f7; font-size: 6.5px; text-anchor: middle; }
.ck-ptr { fill: #ff9a2e; }
.ck-mid { display: flex; align-items: stretch; gap: 8px; }
.ck-tape, .ck-vsi { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.ck-cap { font-size: 10.5px; color: #8fa1c0; white-space: nowrap; }
.ck-sub { font-size: 10.5px; color: #9fb4d6; white-space: nowrap; }
.tape { position: relative; flex: 1; width: 78px; border: 1px solid #ffffff22; border-radius: 6px; background: linear-gradient(#0000, #ffffff08, #0000); overflow: hidden; }
.tape i { position: absolute; right: 0; width: 8px; height: 1px; background: #9fb4d6; }
.tape i small { position: absolute; right: 11px; top: -7px; font-size: 10px; font-style: normal; color: #8fa1c0; }
.tape-box { position: absolute; left: 3px; right: 3px; top: 50%; transform: translateY(-50%); padding: 2px 0; border-radius: 4px; background: #0b1220; border: 1px solid #ff9a2e; color: #fff; font-size: 12px; text-align: center; white-space: nowrap; }
.ck-ball { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.ck-ball canvas { width: 150px; height: 150px; border-radius: 50%; box-shadow: inset 0 0 6px #000, 0 0 0 1px #ffffff30; }
.ck-pitch { font-size: 11px; color: #dbe6f7; }
.vsi { position: relative; flex: 1; width: 10px; border: 1px solid #ffffff22; border-radius: 5px; overflow: hidden; }
.vsi-zero { position: absolute; left: -2px; right: -2px; top: 50%; height: 1px; background: #ffffff66; }
.vsi-fill { position: absolute; left: 0; right: 0; background: #6fd08c; }
.vsi-fill.down { background: #ff7a6b; }
.ck-chips { display: flex; flex-wrap: wrap; gap: 4px; max-width: 290px; font-size: 11px; }
.ck-chips span { padding: 1px 7px; border-radius: 10px; background: #ffffff0d; border: 1px solid #ffffff14; color: #e6edf8; white-space: nowrap; }
.ck-chips em { font-style: normal; color: #8fa1c0; }
.caption { display: grid; gap: 5px; width: fit-content; max-width: 100%; padding: 9px 13px 10px; border-radius: 10px; background: #0b1220a6; backdrop-filter: blur(6px); }
.caption-head > * { color: #ffd84a; }
.entry-counter { display: flex; align-items: baseline; gap: 9px; width: fit-content; margin-top: 6px; padding: 6px 13px 7px; border-radius: 10px; background: #0b1220a6; backdrop-filter: blur(6px); color: #fff; font-size: 12.5px; white-space: nowrap; }
.entry-counter b { color: #ffd84a; font-size: 19px; line-height: 1.15; font-variant-numeric: tabular-nums; }
.caption-enter-active, .caption-leave-active { transition: opacity .25s; }
.caption-enter-from, .caption-leave-to { opacity: 0; }
.caption-head { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.caption .index { flex: none; font-size: 11.5px; }
.caption h3 { margin: 0; font-size: 15px; }
.caption :is(h3, p) { min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
.caption p { margin: 0; font-weight: 500; font-size: 13.5px; line-height: 1.55; text-wrap: pretty; }
.shot-steps { display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: #8fa0bd; }
.shot-steps li:not(:last-child)::after { content: "›"; margin-left: 6px; color: #62718c; }
.shot-steps .done { color: #b8c6dd; }
.shot-steps .active { color: #ffd84a; font-weight: 700; }
.comm-sub { position: absolute; left: 0; right: 0; bottom: 100%; margin-bottom: 12px; text-align: center; pointer-events: none; text-shadow: 0 1px 3px #000, 0 0 8px #000c; }
.comm-sub p { margin: 0; }
.comm-stacked { margin-bottom: 8px; opacity: .85; }
.comm-stacked .comm-ko { font-size: 16px; }
.comm-en { font-size: 13.5px; color: #ffd84a; margin-bottom: 3px !important; }
.comm-en b { font-weight: 700; margin-right: 6px; font-size: 11.5px; }
.who-G { color: #8fc8ff; } .who-S { color: #ffb86b; } .who-X { color: #b9f3c4; } .who-A { color: #c8c8c8; }
.comm-ko { font-size: 19px; color: #fff; font-weight: 600; }
.comm-enter-active, .comm-leave-active { transition: opacity .35s; }
.comm-enter-from, .comm-leave-to { opacity: 0; }
.transport { position: relative; justify-self: center; width: min(880px, 100%); box-sizing: border-box; display: grid; gap: 4px; padding: 6px 10px; border-radius: 12px; background: #0b1220d0; border: 1px solid #ffffff17; }
.play { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; border: 0; background: #e9f0ff; color: #0b1220; cursor: pointer; }
.control-row { display: flex; align-items: center; gap: 12px; }
/* 이벤트 줄: 버튼 묶음은 가운데, 이름은 양옆(이전은 오른쪽 정렬, 다음은 왼쪽 정렬) */
.event-row { display: grid; grid-template-columns: 1fr auto minmax(72px, auto) auto 1fr; align-items: center; gap: 6px; padding-bottom: 4px; border-bottom: 1px solid #ffffff12; }
.event-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; color: #c8d5ea; }
.event-name.prev { text-align: right; color: #8fa2c2; }
.event-in { text-align: center; font-size: 12px; color: #ffd9a8; font-variant-numeric: tabular-nums; white-space: nowrap; }
.skip:disabled { opacity: 0.3; cursor: default; }
.time { display: flex; flex-direction: column; line-height: 1.2; flex: 1; min-width: 0; }
.time b { font-size: 13.5px; font-variant-numeric: tabular-nums; white-space: nowrap; }
/* 감속 표시가 붙으면 시각이 밀려 꺾이지 않게 간격을 줄인다 */
.control-row:has(.slow-rate) { gap: 7px; }
.control-row:has(.slow-rate) .speed button { padding-inline: 5px; }
.control-row:has(.slow-rate) .slow-rate { padding-inline: 5px; }
.time span { color: #9fb0cc; font-size: 12px; font-variant-numeric: tabular-nums; }
.chapters { display: flex; gap: 3px; overflow-x: auto; scrollbar-width: none; mask-image: linear-gradient(90deg, transparent, #000 18px, #000 calc(100% - 18px), transparent); padding: 0 6px; }
.chapters::-webkit-scrollbar { display: none; }
.chapters button { position: relative; flex: 1 0 auto; padding-inline: 16px !important; text-align: center !important; height: 26px; padding: 0 6px; border: 0; border-radius: 6px; background: #0b1220d9; box-shadow: inset 0 0 0 1px #ffffff14; backdrop-filter: blur(6px); color: #b9c6dc; font: inherit; font-size: 11px; cursor: pointer; overflow: hidden; text-align: left; }
.chapters button.active { color: #fff; background: #16233ae6; box-shadow: inset 0 0 0 1px #8fb8ff66; }
.chapters .fill { position: absolute; inset: 0 auto 0 0; background: #3f6fb48c; }
.chapters button.done .fill { background: #3f6fb455; }
.chapters .label { position: relative; display: block; white-space: nowrap; text-align: center; }

.skip { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: transparent; color: #dce6f8; cursor: pointer; }
.skip:hover { background: #ffffff1a; }
.chapters .gap-mark { flex: none; align-self: center; color: #c9d6ea; text-shadow: 0 0 3px #000, 0 0 2px #000; font-size: 12px; letter-spacing: -1px; cursor: help; }
.chapters button.transit { background: #0b1220b3; }
.mission-rating { color: #ffbf91; font-size: .75em; font-weight: 600; margin-inline-start: 6px; }
.mission-review-drawer { position: absolute; z-index: 8; top: 60px; right: 14px; width: min(345px, calc(100vw - 28px)); max-height: 55dvh; overflow: auto; padding: 12px; border: 1px solid #ffffff2c; border-radius: 14px; background: #101722e8; backdrop-filter: blur(12px); }
.next-card { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); display: grid; gap: 8px; justify-items: center; max-width: min(460px, 86vw); padding: 16px 22px; border-radius: 14px; background: #0b1220ee; border: 1px solid #f0a07055; box-shadow: 0 14px 40px #000b; text-align: center; z-index: 5; }
.next-card small { color: #f0a070; letter-spacing: .04em; }
.next-card p { margin: 0; color: #dfe8f7; }
.next-card button { padding: 8px 16px; border-radius: 999px; border: 1px solid #f0a070; background: #f0a07026; color: #fff; font: inherit; cursor: pointer; }
.next-card button:hover { background: #f0a07044; }
.gap-card { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); display: grid; gap: 3px; justify-items: center; padding: 12px 20px; border-radius: 12px; background: #0b1220d9; border: 1px solid #ffffff22; pointer-events: none; text-align: center; }
.gap-card b { font-size: 17px; }
.gap-card span { color: #b8c6dd; font-size: 12.5px; }
.gap-enter-active, .gap-leave-active { transition: opacity 0.3s; }
.gap-enter-from, .gap-leave-to { opacity: 0; }
.altimeter { position: absolute; right: max(18px, env(safe-area-inset-right)); top: 50%; height: 44vh; transform: translateY(-50%); width: 30px; display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none; }
.alt-title, .alt-body { font-size: 11px; color: #9fb4d6; white-space: nowrap; }
.alt-bar { position: relative; flex: 1; width: 14px; border: 1.5px solid #3a5068; border-radius: 3px; background: linear-gradient(#03060c, #0b1a2a); }
.alt-air { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(#2850964d, #82cdffcc); border-top: 2px solid #cfe9ff; }
.alt-air small { white-space: nowrap; position: absolute; right: 18px; top: -20px; font-size: 9.5px; color: #cfe9ff; }
.alt-mark { position: absolute; left: 0; width: 5px; height: 1.5px; background: #7fb6cc; }
.alt-mark small { white-space: nowrap; position: absolute; right: 18px; top: -7px; font-size: 9.5px; font-style: normal; color: #7f93b5; }
.alt-needle { position: absolute; left: -7px; right: -7px; height: 2px; margin-bottom: -1px; background: #ffb35c; box-shadow: 0 0 6px #ffb35c; transition: bottom 0.15s linear; }
.alt-needle b { position: absolute; right: 26px; top: -9px; padding: 1px 5px; border-radius: 4px; background: #0b1220d9; color: #ffd9a8; font-size: 11.5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.alt-ground { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: #5a3a22; }
.alt-enter-active, .alt-leave-active { transition: opacity 0.8s; }
.alt-enter-from, .alt-leave-to { opacity: 0; }
.scrub-wrap { position: relative; }
.scrub { display: block; width: 100%; accent-color: #8fb8ff; margin: 0; }
/* 챕터 경계 눈금: 막대 위에 얇은 세로선 */
.scrub-tick { position: absolute; top: 50%; width: 3px; height: 14px; margin: -7px 0 0 -1.5px; padding: 0; border: 0; border-radius: 2px; background: #c9d6ee; opacity: 0.75; cursor: pointer; }
.scrub-tick.passed { background: #8fb8ff; }
.scrub-tick:hover { opacity: 1; transform: scaleY(1.3); }
@media (max-width: 760px) {
  .stage-tools { top: calc(max(14px, env(safe-area-inset-top)) + 50px); left: max(14px, env(safe-area-inset-left)); gap: 6px; justify-content: flex-end; }
  .stage-tools :is(.chip, .seg button) { flex: none; padding-inline: 8px; white-space: nowrap; font-size: 12px; }
  .readout { top: calc(max(14px, env(safe-area-inset-top)) + 92px); min-width: 140px; }
  .readout div:nth-child(n + 5) { display: none; } /* 아래의 고도계와 겹치지 않게 */
  .chapters .label { display: none; }

  .speed { display: none; }
}
:global(body.mission-stage-open:not(.chrome-peek) :is(.mode-switch, .common-chrome, .mode-preparation, .chat-dock, .codex-trigger, .screenshot-hint)) { display: none !important; }
/* 옆 카드 폭을 지키느라 가운데가 좁아지면 재생 패널의 여백부터 줄인다 */
@media (min-width: 1401px) and (max-width: 1560px) {
  .stage-foot { --side: 340px; }
  .side-slot { margin-left: 4px; }
  .control-row { gap: 7px; }
  .speed button { padding-inline: 6px; }
  .time { white-space: nowrap; }
}
/* 좁은 화면: 계기판 대신 오른쪽 위 수치 표시 */
@media (max-width: 1400px) {
  .stage-foot { grid-template-columns: minmax(0, 1fr); }
  .stage-foot > .transport { grid-column: 1; justify-self: center; }
  .side-slot { display: none; }
  .readout { display: grid !important; }
}
/* 휴대폰: 위쪽은 버튼과 수치가 차지하므로 설명을 컨트롤 패널 위에 둔다. 교신 자막은 설명 위로 올린다 */
@media (max-width: 760px) {
  .stage-foot > .caption-slot { position: static; grid-row: 1; width: auto; padding-inline: 0 48px; }
  .stage-foot > .transport { position: static; grid-row: 2; }
}
</style>
