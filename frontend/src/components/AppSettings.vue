<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import InfoPanel from "./InfoPanel.vue";
import { API_KEYS, ENV_KEY_IDS, apiKeys, defaultBindings, preferences, resetControls, setQualityPreset, settingsOpen, settingsRequests } from "../data/preferences";
import { chromeHidden, chromePeek, escapeInterceptors, viewMode } from "../data/viewMode";
import { pageCovered } from "../data/appRoute";
import { onAtlasKey } from "../scene/atlasSky";
import { store } from "../data/store";
import {
  TUTORIAL_MODE_LABELS,
  isTutorialSupportedMode,
  replayModeTutorial,
  resetTutorials,
  setTutorialsDisabled,
  tutorialState,
} from "../data/tutorials";

const tabs = ["일반", "오디오", "그래픽", "조작", "접근성", "서비스 연결", "정보 및 크레딧"];
const current = ref(tabs[0]);
const dialog = ref(null);
const closing = ref(false);
const rebinding = ref(null);
const conflict = ref("");
const drafts = ref(Object.fromEntries(API_KEYS.map(({ id }) => [id, ""])));
const validKey = id => /^[!-~]{1,512}$/.test(drafts.value[id].trim());
// 서버(.env)에 키가 있는지. 값은 받지 않는다. mapsJs는 빌드 환경변수로만 알 수 있다.
const serverKeys = ref({});
// 로컬 개발 서버면 저장한 키를 루트 .env에도 기록한다(서버가 DEBUG·localhost일 때만 true).
const envWritable = ref(false);
const envSaving = ref("");
const visibleKeys = computed(() => API_KEYS.filter(item => !item.envOnly || envWritable.value));
const toEnv = id => envWritable.value && ENV_KEY_IDS.includes(id);
const canClear = id => Boolean(apiKeys[id]) || (toEnv(id) && serverKeys.value[id]?.server);
const keyState = ({ id }) => envSaving.value === id ? ".env에 기록 중" : apiKeys[id] ? "이 탭에서 입력함"
  : (id === "mapsJs" ? Boolean(import.meta.env.VITE_GOOGLE_MAPS_JS_KEY) : serverKeys.value[id]?.server) ? "서버 설정 사용"
  : serverKeys.value[id] || id === "mapsJs" ? "없음" : "확인 전";
const status = ref({ atlas: "확인 전", planner: "확인 전", places: "확인 전", tts: "미연결" });
const bindings = {
  pause: "시간 재생·일시정지", forward: "전진", reverse: "후진", left: "왼쪽 이동", right: "오른쪽 이동",
  rise: "상승", descend: "하강", rollLeft: "왼쪽 롤", rollRight: "오른쪽 롤",
  pitchUp: "피치 위", pitchDown: "피치 아래", yawLeft: "요 왼쪽", yawRight: "요 오른쪽",
  boost: "부스터", warp: "락온 + 워프", catalog: "천체 카탈로그", freeLook: "둘러보기", view: "시점 전환", map: "지도", land: "VTOL 이착륙", photo: "사진 모드", brake: "제동", labels: "천체 라벨", precision: "정밀 조종(누르는 동안)",
};
const choices = (...items) => items;
const slider = (key, label, min = 0, max = 100, step = 1) => ({ key, label, type: "range", min, max, step });
const toggle = (key, label, source = null) => ({ key, label, type: "checkbox", source });
// 설정 값이 preferences가 아닌 곳(예: 유니버스 표시 설정 store.userSettings)에 있으면 source로 가리킨다
const sourceOf = field => field.source ?? preferences;
const select = (key, label, options) => ({ key, label, type: "select", options });
const fields = {
  일반: [
    select("language", "아틀라스 답변 언어", choices(["ko", "한국어"], ["en", "English"], ["ja", "日本語"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"])),
    toggle("automaticDistance", "거리 단위 자동 전환 (km → AU → ly)"),
    toggle("screenshotHints", "스크린샷 안내 표시"),
    toggle("tooltips", "툴팁 표시"),
    // 오른쪽 위 조작부에 있던 '기록' 버튼을 여기로 옮겼다(조작부는 라벨·궤도·실제 크기만)
    toggle("showRecords", "유니버스 이름표에 Constellation 기록 배지 표시", store.userSettings),
  ],
  오디오: [
    slider("masterVolume", "전체 음량"), slider("musicVolume", "배경음악"),
    slider("effectsVolume", "효과음"), slider("ambienceVolume", "엔진·환경음"),
    toggle("effectsMuted", "효과음 끄기"), toggle("uiSounds", "버튼·UI 효과음"), slider("voiceVolume", "비서 음성"),
  ],
  조작: [
    slider("universeDrag", "유니버스 드래그 감도", .25, 2, .05),
    slider("universeZoom", "유니버스 줌 감도", .25, 2, .05),
    slider("skySensitivity", "플라네타리움 시점 감도", .25, 2, .05),
    slider("gamepadSensitivity", "오디세이 게임패드 감도", .25, 2, .05),
    slider("gamepadDeadzone", "오디세이 게임패드 데드존", 0, .5, .01),
    toggle("boostToggle", "오디세이 부스터 토글(끄면 누르는 동안만)"),
    toggle("gamepadInvertPitch", "오디세이 게임패드 왼쪽 스틱 상하 반전(대기권 안에서만, 밀면 기수 내림)"),
    slider("odysseyMouseReturn", "오디세이 마우스 조준 복귀 세기 (0이면 그대로 유지)", 0, 1.5, .05),
    select("odysseyThrottle", "오디세이 스로틀", choices(["press", "누르는 동안만 추력"], ["hold", "유지형 · 전진·후진 키로 올리고 내린 값을 유지(제동하면 0)"])),
    select("gamepadLayout", "오디세이 게임패드 배치", choices(["flight", "비행 게임식 · 대기권 안: 왼쪽 스틱 피치·롤, LB/RB 요 / 우주: 조향식"], ["steer", "조향식 · 왼쪽 스틱 피치·요, LB/RB 롤"])),
  ],
  접근성: [
    slider("labelSize", "라벨 크기", .75, 1.5, .05), toggle("labelContrast", "라벨 대비 높이기"),
    slider("labelDensity", "라벨 밀도", 25, 100), toggle("reduceMotion", "화면 전환 효과 줄이기"),
    slider("cockpitShake", "콕핏 흔들림"), slider("warpStreaks", "워프 집중선 강도"), toggle("subtitles", "비서 자막"),
  ],
};
const graphics = [
  slider("resolution", "렌더 해상도 배율", .5, 1.5, .05),
  select("fps", "FPS 제한", choices([0, "제한 없음"], [30, "30 FPS"], [45, "45 FPS"], [60, "60 FPS"], [120, "120 FPS"])),
  select("nebula", "성운 볼륨 품질", choices(["super-low", "초저사양"], ["low", "낮음"], ["medium", "균형"], ["high", "높음"])),
  slider("clusterDensity", "성단 별 밀도", 25, 100), slider("bloom", "블룸 강도", 0, 150),
];
const visibleFields = computed(() => fields[current.value] ?? []);
// 전체화면: F11과 같은 효과를 버튼으로(브라우저 Fullscreen API)
const fullscreen = ref(!!document.fullscreenElement);
const onFullscreen = () => { fullscreen.value = !!document.fullscreenElement; };
document.addEventListener("fullscreenchange", onFullscreen);
onBeforeUnmount(() => document.removeEventListener("fullscreenchange", onFullscreen));
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
const activeTutorialMode = computed(() => (pageCovered.value ? "community" : viewMode.value));

function currentTutorialContext() {
  return {
    universe: store.universe,
    observerBody: store.planner.observerBody,
    plannerTab: store.planner.tab || "tonight",
    genesisStageOpen: Boolean(document.querySelector(".genesis-view .gx-back")),
    chronicleStageOpen: Boolean(document.querySelector(".mission-stage")),
    communityPostOpen: Boolean(document.querySelector(".c-shell article.detail")),
  };
}

let stopAtlasKeys;
let statusRequest;
function open() {
  if (!dialog.value || settingsOpen.value) return;
  if (document.pointerLockElement) document.exitPointerLock();
  // 모달(showModal)은 최상위 층에 떠서 공통 UI까지 블러 뒤로 가리고 조작을 막는다.
  // 공통 UI(모드 전환·음악·도감)를 설정 창과 같은 층에서 쓸 수 있도록 일반 dialog로 열고 배경은 직접 깐다.
  dialog.value.show();
  settingsOpen.value = true;
  document.body.classList.add("settings-open");
  if (current.value === "서비스 연결") refreshStatus();
}
async function close() {
  const modal = dialog.value;
  if (!modal?.open || closing.value) return;
  closing.value = true;
  // 꺼내 보인 공통 UI도 설정 창과 같은 시간(200ms)에 함께 사라진다
  if (chromePeek.value) document.body.classList.add("chrome-peek-leaving");
  await nextTick();
  // Keep the native modal and backdrop in place until the fade finishes.
  const fade = modal.getAnimations().find(animation => animation.transitionProperty === "opacity");
  await fade?.finished.catch(() => {});
  if (modal.open) modal.close();
}
function resetDialog() {
  closing.value = false;
  document.body.classList.remove("settings-open");
  chromePeek.value = false;
  document.body.classList.remove("chrome-peek-leaving");
  settingsOpen.value = false;
  rebinding.value = null;
  conflict.value = "";
  for (const id in drafts.value) drafts.value[id] = "";
}
function onEscape(event) {
  if (event.key !== "Escape" || event.repeat || event.isComposing || event.defaultPrevented) return;
  // 오디세이는 Esc로 자체 비행 메뉴를 연다. 설정 창이 열려 있을 때만 여기서 닫는다.
  if (viewMode.value === "odyssey" && !settingsOpen.value) return;
  if (document.querySelector("dialog[open]") && !settingsOpen.value) return;
  if (rebinding.value) return;
  // 화면 쪽에 취소할 것(배치·선택 등)이 남아 있으면 그쪽이 먼저 Esc를 쓴다
  if (!settingsOpen.value) {
    for (const intercept of escapeInterceptors) {
      if (intercept()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
    }
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  // 공통 UI가 숨은 화면(크로니클 3D 재현 등): Esc -> 설정 + 공통 UI가 함께 나타나고, 다시 Esc -> 함께 페이드로 사라진다
  if (settingsOpen.value) close();
  else {
    if (chromeHidden.value) chromePeek.value = true;
    open();
  }
}
watch(settingsRequests, () => open());
function onBind(event) {
  if (!rebinding.value || event.repeat || event.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  const action = rebinding.value;
  if (event.code === "Escape") {
    rebinding.value = null;
    return;
  }
  if (!event.code || event.metaKey || event.ctrlKey || event.altKey || ["Tab", "F8"].includes(event.code) ||
      (action === "pause" && ["ShiftLeft", "ShiftRight", "CapsLock"].includes(event.code))) {
    conflict.value = "다른 키를 눌러 주세요.";
    return;
  }
  const clash = Object.keys(defaultBindings).find(key =>
    key !== action && key !== "pause" && action !== "pause" && preferences.bindings[key] === event.code);
  if (clash) {
    conflict.value = `${bindings[clash]}에 이미 지정된 키입니다.`;
    return;
  }
  preferences.bindings[action] = event.code;
  rebinding.value = null;
  conflict.value = "";
}
function update(field, target, custom = false) {
  sourceOf(field)[field.key] = field.type === "checkbox" ? target.checked
    : field.type === "range" || typeof field.options?.[0]?.[0] === "number" ? Number(target.value) : target.value;
  if (custom) preferences.quality = "custom";
}
async function refreshStatus() {
  statusRequest?.abort();
  const request = new AbortController();
  statusRequest = request;
  status.value = { atlas: "확인 중", planner: "확인 중", places: "확인 중", tts: "미연결" };
  const atlas = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(4500)]);
  const probe = async (url) => {
    try {
      const response = await fetch(url, { signal });
      return response.ok ? await response.json() : null;
    } catch { return null; }
  };
  const [a, p] = await Promise.all([probe(atlas + "/api/health/"), probe(atlas + "/api/planner/health/")]);
  if (request.signal.aborted) return;
  serverKeys.value = a?.keys || {};
  envWritable.value = a?.env_writable === true;
  status.value = { atlas: a ? "서버 연결됨" : "연결되지 않음", planner: p ? "서버 연결됨" : "연결되지 않음",
    places: p?.places_configured === true ? "키 설정됨" : p?.places_configured === false ? "웹 검색 대체" : p ? "연결 상태 미확인" : "연결되지 않음", tts: "미연결" };
}
async function writeEnvKey(id, value) {
  const atlas = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  envSaving.value = id;
  try {
    const response = await fetch(atlas + "/api/dev/env-key/", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: id, value }),
    });
    return response.ok;
  } catch { return false; } finally { envSaving.value = ""; }
}
async function saveKey(id) {
  if (!validKey(id)) return;
  const value = drafts.value[id].trim();
  drafts.value[id] = "";
  // .env 기록에 성공하면 서버 키로 쓰므로 탭에 따로 두지 않는다. 실패하면 이전처럼 이 탭에만 둔다.
  if (toEnv(id) && await writeEnvKey(id, value)) apiKeys[id] = "";
  else if (!API_KEYS.find(item => item.id === id)?.envOnly) apiKeys[id] = value;
  if (id !== "mapsJs") refreshStatus();
}
async function clearKey(id) {
  apiKeys[id] = "";
  drafts.value[id] = "";
  if (toEnv(id) && serverKeys.value[id]?.server) await writeEnvKey(id, "");
  if (id !== "mapsJs") refreshStatus();
}
watch(current, tab => {
  rebinding.value = null;
  conflict.value = "";
  if (tab === "서비스 연결") refreshStatus();
  else statusRequest?.abort();
});
onMounted(() => {
  window.addEventListener("keydown", onEscape, true);
  stopAtlasKeys = onAtlasKey(({ code }) => { if (code === "Escape" && viewMode.value === "ground") open(); });
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onEscape, true);
  stopAtlasKeys?.();
  statusRequest?.abort();
  dialog.value?.close();
  resetDialog();
});
</script>

<template>
  <Transition name="atlas-controls-intro" appear>
    <button class="settings-trigger" type="button" aria-label="설정 열기" aria-haspopup="dialog" @click="open">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M10 3h4l.6 2.5 2 .9 2.2-1.2 2 3.5-1.8 1.7v2.4l1.8 1.7-2 3.5-2.2-1.2-2 .9-.6 2.3h-4l-.6-2.3-2-.9-2.2 1.2-2-3.5L5 12.8v-2.4L3.2 8.7l2-3.5 2.2 1.2 2-.9z" />
        <circle cx="12" cy="11.6" r="3" />
      </svg>
      <span class="atlas-control-label" aria-hidden="true">설정</span>
    </button>
  </Transition>
  <Teleport to="body">
    <div v-if="settingsOpen" class="app-settings-backdrop" :class="{ 'is-closing': closing, 'reduce-motion': preferences.reduceMotion }" aria-hidden="true" @click="close" />
    <dialog ref="dialog" class="app-settings atlas-modal" :class="{ 'reduce-motion': preferences.reduceMotion, 'is-closing': closing }" aria-labelledby="app-settings-title"
            @close="resetDialog" @cancel.prevent="close" @click.self="close" @keydown="onBind">
      <div class="settings-shell">
        <header><h2 id="app-settings-title">설정</h2><button type="button" aria-label="설정 닫기" autofocus @click="close">×</button></header>
        <nav class="atlas-modal-nav" aria-label="설정 섹션">
          <button v-for="tab in tabs" :key="tab" type="button" :aria-pressed="current === tab" @click="current = tab">{{ tab }}</button>
        </nav>
        <section class="settings-content" :aria-label="current">
          <template v-for="field in visibleFields" :key="field.key">
            <label class="settings-field">
              <span>{{ field.label }}</span>
              <select v-if="field.type === 'select'" :value="preferences[field.key]" @change="update(field, $event.target)">
                <option v-for="[value, name] in field.options" :key="value" :value="value">{{ name }}</option>
              </select>
              <input v-else-if="field.type === 'checkbox'" type="checkbox" :checked="sourceOf(field)[field.key]" @change="update(field, $event.target)" />
              <span v-else class="settings-range">
                <input type="range" :min="field.min" :max="field.max" :step="field.step" :value="preferences[field.key]" @input="update(field, $event.target)" />
                <output>{{ preferences[field.key] }}</output>
              </span>
            </label>
          </template>
          <div v-if="current === '일반'" class="settings-field">
            <span>전체화면 <kbd class="fs-key">F11</kbd></span>
            <button type="button" @click="toggleFullscreen">{{ fullscreen ? '전체화면 끝내기' : '전체화면으로 보기' }}</button>
          </div>
          <template v-if="current === '일반'">
            <label class="settings-field">
              <span>처음 여는 화면에서 아틀라스가 안내</span>
              <input type="checkbox" :checked="!tutorialState.disabled" @change="setTutorialsDisabled(!$event.target.checked)" />
            </label>
            <div v-if="isTutorialSupportedMode(activeTutorialMode)" class="settings-field">
              <span>{{ TUTORIAL_MODE_LABELS[activeTutorialMode] }} 안내</span>
              <button type="button" @click="close(); replayModeTutorial(activeTutorialMode, currentTutorialContext())">다시 보기</button>
            </div>
            <div class="settings-field">
              <span>모든 안내</span>
              <button type="button" @click="resetTutorials(); close()">처음부터 다시 보기</button>
            </div>
          </template>
          <p v-if="current === '오디오'" class="settings-note">배경음악, 효과음, 비서 음성이 연결되면 저장된 음량이 적용됩니다.</p>
          <template v-if="current === '그래픽'">
            <label class="settings-field"><span>품질 프리셋</span>
              <select :value="preferences.quality" @change="setQualityPreset($event.target.value)">
                <option value="super-low">초저사양 (PC 병행 · 저사양)</option>
                <option value="low">낮음</option><option value="balanced">균형</option>
                <option value="high">높음</option><option value="custom">사용자 지정</option>
              </select>
            </label>
            <label class="settings-field"><span>크로니클 재현</span>
              <select v-model="preferences.chronicleStage">
                <option value="auto">자동 (초저사양·낮음이면 사진)</option><option value="3d">3D 무대</option><option value="photo">사진 슬라이드</option>
              </select>
            </label>
            <label class="settings-field"><span>오디세이 1인칭 콕핏</span>
              <select v-model="preferences.odysseyCockpit">
                <option value="3d">3D 조종석 (고선명)</option><option value="css">CSS HUD 오버레이 (넓은 시야)</option>
              </select>
            </label>
            <details><summary>고급 설정</summary>
              <label v-for="field in graphics" :key="field.key" class="settings-field">
                <span>{{ field.label }}</span>
                <select v-if="field.type === 'select'" :value="preferences[field.key]" @change="update(field, $event.target, true)">
                  <option v-for="[value, name] in field.options" :key="value" :value="value">{{ name }}</option>
                </select>
                <span v-else class="settings-range">
                  <input type="range" :min="field.min" :max="field.max" :step="field.step" :value="preferences[field.key]" @input="update(field, $event.target, true)" />
                  <output>{{ preferences[field.key] }}</output>
                </span>
              </label>
            </details>
          </template>
          <template v-if="current === '조작'">
            <details><summary>키 바인딩</summary>
              <div v-for="(label, action) in bindings" :key="action" class="settings-field">
                <span>{{ action === 'pause' ? '공통 · ' : '오디세이 · ' }}{{ label }}</span>
                <button type="button" @click="rebinding = action; conflict = ''">{{ rebinding === action ? '키 입력 대기' : preferences.bindings[action] }}</button>
              </div>
              <p v-if="conflict" role="alert">{{ conflict }}</p>
            </details>
            <button type="button" @click="resetControls(); rebinding = null; conflict = ''">조작 기본값 복원</button>
          </template>
          <template v-if="current === '서비스 연결'">
            <dl class="service-status">
              <div v-for="[key, name] in [['atlas','아틀라스'],['planner','아스테리아'],['places','장소 검색'],['tts','TTS']]" :key="key">
                <dt>{{ name }}</dt><dd>{{ status[key] }}</dd>
              </div>
            </dl>
            <button type="button" @click="refreshStatus">상태 새로고침</button>
            <h3 class="service-keys-title">API 키</h3>
            <form v-for="item in visibleKeys" :key="item.id" class="service-key" @submit.prevent="saveKey(item.id)">
              <label :for="`atlas-key-${item.id}`">{{ item.label }}<small>{{ item.use }}</small></label>
              <span class="service-key-state" :data-state="keyState(item)">{{ keyState(item) }}</span>
              <input :id="`atlas-key-${item.id}`" v-model="drafts[item.id]" type="password" autocomplete="off" maxlength="512" spellcheck="false" :placeholder="apiKeys[item.id] ? '키 설정됨' : '키 입력'" />
              <button type="submit" :disabled="!validKey(item.id)">저장</button>
              <button type="button" :disabled="!canClear(item.id)" @click="clearKey(item.id)">삭제</button>
            </form>
            <p v-if="envWritable" class="settings-note">로컬 개발 서버에 연결돼 있어서, 저장한 키(지도 키 제외)는 저장소 루트 .env에 기록되고 바로 적용돼요. 삭제하면 .env의 값도 비워요.</p>
            <p class="settings-note">입력한 키는 이 탭에만 저장되고(탭을 닫으면 사라져요) 서버에는 요청할 때만 보내요. 비워 두면 서버 .env의 키를 써요. 지도 키는 브라우저에서 Google 지도를 직접 불러올 때 써서 페이지에 노출돼요.</p>
          </template>
          <InfoPanel v-if="current === '정보 및 크레딧'" />
        </section>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.settings-trigger {
  position: fixed;
  right: var(--atlas-controls-right);
  bottom: var(--atlas-controls-bottom);
  z-index: 311;
  display: grid;
  place-items: center;
  width: var(--atlas-control-size);
  height: var(--atlas-control-size);
  padding: 0;
  border: 1px solid #ffffff38;
  border-radius: 50%;
  background: transparent;
  color: #fff;
}
.settings-trigger svg { width: min(46px, 62%); height: auto; }
.settings-trigger:hover, .settings-trigger:focus-visible { border-color: #ffffffa6; }
.app-settings { padding: 0; overflow: hidden; border: 1px solid #ffffff2c; border-radius: var(--atlas-radius-l); background: var(--atlas-panel); color: #e7eaf2; box-shadow: 0 20px 85px #000a; }
.app-settings, .app-settings::backdrop {
  opacity: 0;
  transition: opacity 200ms ease-in-out;
}
.app-settings[open], .app-settings[open]::backdrop { opacity: 1; }
.app-settings[open].is-closing, .app-settings[open].is-closing::backdrop { opacity: 0; }
.app-settings.is-closing { pointer-events: none; }
.app-settings::backdrop {
  background: #03060b66;
  backdrop-filter: blur(15px);
}
/* 일반 dialog로 띄우므로 화면 가운데 고정·배경을 직접 둔다. 공통 UI(z 450)는 이 배경 위, 설정 창과 같은 층 */
.app-settings[open] { position: fixed; inset: 0; z-index: 446; margin: auto; width: 80dvw; height: 80dvh; }
.app-settings-backdrop {
  position: fixed; inset: 0; z-index: 440;
  background: #03060b66; backdrop-filter: blur(15px);
  opacity: 1; transition: opacity 200ms ease-in-out;
}
.app-settings-backdrop.is-closing { opacity: 0; pointer-events: none; }
@starting-style { .app-settings-backdrop { opacity: 0; } }
.app-settings-backdrop.reduce-motion { transition: none; }
:global(body.settings-open :is(.mode-switch, .common-chrome > *, .codex-trigger, .return-chip)) { z-index: 450 !important; }
/* Constellation 같은 페이지(z-index 1000) 위에서도 설정 창이 보이게 한 층 위로 올린다 */
:global(body.page-covered .app-settings-backdrop) { z-index: 1040; }
:global(body.page-covered .app-settings[open]) { z-index: 1046; }
:global(body.page-covered.settings-open :is(.common-chrome > *, .codex-trigger)) { z-index: 1050 !important; }
@starting-style {
  .app-settings[open], .app-settings[open]::backdrop { opacity: 0; }
}
.app-settings.reduce-motion, .app-settings.reduce-motion::backdrop { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .app-settings, .app-settings::backdrop { transition: none; }
}
.settings-shell {
  display: grid;
  grid-template: auto minmax(0, 1fr) / clamp(112px, 27%, 176px) minmax(0, 1fr);
  height: 100%;
}
.settings-shell header { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; }
.settings-shell h2 { margin: 0; font-size: 22px; font-weight: 700; }
.settings-shell header button { font-size: 22px; line-height: 1; }
.settings-shell nav {
  display: flex;
  flex-direction: column;
  overflow: auto;
  padding: 0 0 16px;
  border-inline-end: 1px solid #ffffff19;
}
.settings-shell button, .settings-shell select, .settings-shell input[type=password] {
  border-radius: var(--atlas-radius-s);
  color: inherit;
  padding: 6px 9px;
}
.settings-shell select, .settings-shell input[type=password] { background: #242b37; border: 1px solid #ffffff22; }
.settings-shell button { background: transparent; border: 1px solid transparent; font-weight: 700; }
.settings-shell nav button { flex: none; width: 100%; box-sizing: border-box; border-radius: 0; padding: 10px 12px; text-align: start; }
.settings-shell nav button:hover { background: rgb(255 255 255 / 10%); color: #fff; }
.settings-shell nav button[aria-pressed="true"] { background: #fff; color: #000; }
.settings-content { min-width: 0; min-height: 0; overflow: auto; padding: 12px clamp(10px, 3vw, 20px) 20px; }
.settings-shell button:enabled { cursor: pointer; }
.settings-shell button:disabled { opacity: .45; }
.settings-shell :focus-visible { outline: 2px solid #ffad70; outline-offset: 3px; }
.settings-field { min-height: 41px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.settings-range { display: inline-grid; grid-template-columns: minmax(70px, 150px) 3.5ch; align-items: center; gap: 8px; text-align: right; }
.settings-range input { min-width: 0; }
.settings-content input { accent-color: #fb9c59; }
.settings-content details { margin: 10px 0; padding: 10px; border: 1px solid #ffffff19; border-radius: var(--atlas-radius-m); }
.settings-content summary { cursor: pointer; }
.fs-key { margin-left: 6px; padding: 1px 6px; border: 1px solid #ffffff38; border-radius: var(--atlas-radius-s); font: 600 11px/1.4 inherit; color: #d7dee8; }
.settings-note { color: #b9c2d2; font-size: 13px; }
.service-status div { display: flex; justify-content: space-between; padding: 6px 0; gap: 8px; }
.service-keys-title { margin: 22px 0 4px; font-size: 14px; color: #e9edf5; }
.service-key { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.08); }
.service-key label { flex: 1 1 100%; display: flex; flex-direction: column; gap: 2px; color: #e9edf5; }
.service-key label small { color: #9aa4b6; font-size: 12px; }
.service-key-state { flex: 1 1 100%; font-size: 12px; color: #9aa4b6; }
.service-key-state[data-state="이 탭에서 입력함"], .service-key-state[data-state="서버 설정 사용"] { color: #8fd6a8; }
.service-key-state[data-state="없음"] { color: #ffd27a; }
.service-key input { flex: 1; min-width: 120px; }
</style>
