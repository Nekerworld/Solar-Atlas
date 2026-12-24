import { reactive, ref, watch } from "vue";
import { gpuSafeMode, setGpuDowngrade } from "./gpuContext";

const storageKey = "solarAtlas.preferences";
export const qualityPresets = {
  // super-low: 60Hz VSync와 45FPS 소프트웨어 제한 충돌 지터를 피하려 fps: 0(VSync 동기화)을 쓰고,
  // bloom: 0으로 후처리 EffectComposer를 완전히 생략한다.
  "super-low": { resolution: 0.55, fps: 0, nebula: "super-low", clusterDensity: 25, bloom: 0 },
  low: { resolution: 0.65, fps: 0, nebula: "low", clusterDensity: 50, bloom: 60 },
  balanced: { resolution: 1, fps: 0, nebula: "medium", clusterDensity: 100, bloom: 100 },
  high: { resolution: 1.25, fps: 0, nebula: "high", clusterDensity: 100, bloom: 115 },
};

// 저장된 설정이 없을 때 접속 PC 메모리에 맞춰 기본 품질 프리셋을 자동 결정한다.
// (4GB 이하 → super-low, 8GB 이하 → low, 그 외 → balanced)
function detectDefaultQuality() {
  if (typeof window === "undefined") return "balanced";
  const mem = Number(globalThis.navigator?.deviceMemory) || 0;
  if (mem > 0 && mem <= 4) return "super-low";
  if (mem > 0 && mem <= 8) return "low";
  return "balanced";
}
export const defaultBindings = {
  pause: "Space", forward: "KeyW", reverse: "KeyS", left: "KeyA", right: "KeyD",
  rise: "KeyR", descend: "KeyF", rollLeft: "KeyZ", rollRight: "KeyX",
  pitchUp: "ArrowUp", pitchDown: "ArrowDown", yawLeft: "ArrowLeft", yawRight: "ArrowRight",
  boost: "ShiftLeft", warp: "KeyQ", catalog: "KeyC", freeLook: "KeyV", view: "KeyB", map: "KeyM", land: "KeyG", photo: "KeyP", brake: "Space", labels: "CapsLock", precision: "KeyE",
};
const initialQuality = detectDefaultQuality();
const defaults = {
  language: "ko", automaticDistance: true, screenshotHints: true, tooltips: true,
  odysseyShip: "sparrow", masterVolume: 100, musicVolume: 70, effectsVolume: 80, ambienceVolume: 70, effectsMuted: false, uiSounds: true, voiceVolume: 90,
  quality: initialQuality, ...qualityPresets[initialQuality],
  universeDrag: 1, universeZoom: 1, skySensitivity: 1, gamepadSensitivity: 1, gamepadDeadzone: 0.16,
  // 왼쪽 스틱 상하 반전(비행기식: 밀면 기수 내림). 예전 invertY(기본 꺼짐)를 대신한다
  gamepadInvertPitch: true,
  // 부스터: 한 번 누르면 켜지고 다시 누르면 꺼진다(기본). 끄면 누르는 동안만
  boostToggle: true,
  labelSize: 1, labelContrast: false, labelDensity: 100, reduceMotion: false,
  cockpitShake: 100, warpStreaks: 100, subtitles: true,
  // 크로니클 재현 방식: auto(낮음 품질이면 사진, 아니면 3D) · 3d · photo
  chronicleStage: "auto",
  // 오디세이 1인칭 콕핏 표시 방식: 3d(3D 조종석 계기판) · css(고선명 HTML/CSS HUD 오버레이)
  odysseyCockpit: "3d",
  // 오디세이 마우스 가상 스틱이 가운데로 돌아오는 세기 배율(0 = 돌아오지 않음, 1 = 기본)
  odysseyMouseReturn: 1,
  // 오디세이 스로틀: press(누르는 동안만 추력) · hold(키로 올리고 내린 값을 유지)
  odysseyThrottle: "press",
  // 오디세이 게임패드 배치: default(왼쪽 스틱 = 피치·요) · flight(비행 게임식, 왼쪽 스틱 = 피치·롤, LB/RB = 요)
  gamepadLayout: "flight",
};
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Preferences are optional. */ }
export const preferences = reactive({ ...defaults, ...saved, bindings: { ...defaultBindings, ...saved?.bindings } });
// 프리셋을 고른 채로 저장된 값은 프리셋이 바뀌면 새 값을 따른다(예: 낮음의 30fps 제한 해제)
if (Object.hasOwn(qualityPresets, preferences.quality)) Object.assign(preferences, qualityPresets[preferences.quality]);
export const settingsOpen = ref(false);
// 다른 화면(오디세이 메뉴 등)이 설정 창을 열어 달라고 요청할 때 값을 올린다
export const settingsRequests = ref(0);
// 외부 서비스 키. 이 탭에서만 쓰도록 sessionStorage에 둔다(탭을 닫으면 사라진다). 서버로는 요청 헤더로만 보낸다.
export const API_KEYS = [
  { id: "gms", header: "X-Solar-LLM-Key", label: "GMS 키", use: "아틀라스·아스테리아 답변", required: true },
  { id: "maps", header: "X-Solar-Maps-Key", label: "Google Maps 서버 키", use: "플래너 장소 검색·이동 경로" },
  { id: "mapsJs", label: "Google Maps 지도 키", use: "플래너 지도 표시(브라우저에서 직접 불러옴)" },
  { id: "jev", header: "X-Solar-JEV-Key", label: "JEV 키", use: "질문 경로·되묻기 순서 판단(선택)" },
  // 헤더로 보내지 않는다. 로컬 서버에서만 .env(OPENAI_EMBEDDING_KEY)에 기록한다.
  { id: "embedding", label: "OpenAI 임베딩 키", use: "검색 색인 임베딩(로컬 서버 .env 전용)", envOnly: true },
];
// 로컬 개발 서버에서 저장하면 저장소 루트 .env에도 기록되는 키(mapsJs는 프런트 빌드 키라 제외).
export const ENV_KEY_IDS = ["gms", "maps", "jev", "embedding"];
const keyStorage = "solar-atlas.api-keys";
let savedKeys;
try { savedKeys = JSON.parse(sessionStorage.getItem(keyStorage)); } catch { /* Keys are optional. */ }
export const apiKeys = reactive(Object.fromEntries(API_KEYS.map(({ id }) => [id, typeof savedKeys?.[id] === "string" ? savedKeys[id] : ""])));
watch(apiKeys, value => {
  try { sessionStorage.setItem(keyStorage, JSON.stringify(value)); } catch { /* Keep the in-memory keys. */ }
}, { deep: true, flush: "sync" });
watch(preferences, value => {
  try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* Keep the in-memory settings. */ }
}, { deep: true, flush: "sync" });

export function setQualityPreset(preset) {
  preferences.quality = preset;
  if (Object.hasOwn(qualityPresets, preset)) Object.assign(preferences, qualityPresets[preset]);
}

export function resetControls() {
  for (const key of ["universeDrag", "universeZoom", "skySensitivity", "gamepadSensitivity", "gamepadDeadzone", "gamepadInvertPitch", "boostToggle", "odysseyMouseReturn", "odysseyThrottle", "gamepadLayout"]) {
    preferences[key] = defaults[key];
  }
  Object.assign(preferences.bindings, defaultBindings);
}

// 초저사양(super-low) 전용 경량화 분기 여부
export function isSuperLowQuality(quality = preferences.quality) {
  return quality === "super-low";
}

// low·super-low 모두 포함하는 공통 저사양 경량화 여부
export function isLowQuality(quality = preferences.quality) {
  return quality === "low" || quality === "super-low";
}

export function chronicleStageMode() {
  if (preferences.chronicleStage === "3d" || preferences.chronicleStage === "photo") return preferences.chronicleStage;
  return isLowQuality() ? "photo" : "3d";
}

// 행성·배경 텍스처를 GPU에 올릴 때의 최대 가로 크기. 8K 한 장은 밉맵 포함 약 170MB라 VRAM 2GB 기기에서 넘친다
export function textureMaxWidth() {
  // super-low는 사전 압축된 1K WebP(1024) 경로로 전환되고, GPU 안전 모드가 켜지면 512px까지 낮춘다.
  const width = { "super-low": 1024, low: 2048, balanced: 4096, high: 8192 }[preferences.quality] ?? 4096;
  if (!gpuSafeMode.value) return width;
  return isSuperLowQuality() ? 512 : Math.min(width, 1024);
}

// 초저사양(super-low)에서는 고배율 디스플레이의 픽셀 부하 폭증을 막기 위해 DPR 상한을 1.25로 둔다.
export function renderPixelRatio(maximum = Infinity) {
  const cap = Math.min(maximum, isSuperLowQuality() ? 1.25 : Infinity);
  return Math.min(globalThis.devicePixelRatio || 1, cap) * preferences.resolution * (gpuSafeMode.value ? 0.75 : 1);
}

// 그래픽 문맥이 끊기면(대개 VRAM 부족) 다시 올릴 자원을 줄인다: 품질을 낮음으로, 이미 낮음/초저사양이면 이번 세션만 절약 모드로
setGpuDowngrade(() => {
  if (preferences.quality === "balanced" || preferences.quality === "high") {
    setQualityPreset("low");
    return "그래픽 메모리가 부족해 품질을 낮음으로 바꿨어요.";
  }
  if (!gpuSafeMode.value) {
    gpuSafeMode.value = true;
    return "그래픽 메모리가 부족해 이번에는 텍스처와 해상도를 더 낮춰 표시해요.";
  }
  return "";
});

// 설정창에서 넣은 키를 백엔드 요청 헤더로 붙인다(빈 키는 보내지 않는다)
export function llmRequestHeaders() {
  return Object.fromEntries(API_KEYS.filter(({ header, id }) => header && apiKeys[id]).map(({ header, id }) => [header, apiKeys[id]]));
}
