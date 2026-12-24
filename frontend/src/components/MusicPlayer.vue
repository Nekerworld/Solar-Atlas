<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from "vue";
import { nowPlaying } from "../data/nowPlaying";
import { assetUrl } from "../assetUrl";
import { preferences } from "../data/preferences";
import { musicDuckLevel } from "../data/musicDuck";
import { musicFadeLevel, scheduleMusicFade } from "../utils/musicFade";
import { musicTracks } from "../data/musicTracks";

// 곡 목록과 출처·라이선스는 data/musicTracks.js에 둔다.
const tracks = musicTracks;
const creditsUrl = assetUrl("assets/music/CREDITS.txt");
const actions = [
  { id: "shuffle", label: "셔플", icon: "M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c1.4 0 2.5-1 3.5-2.5M14.5 8.5C15.5 7 16.5 6 18 6h3m-4-4 4 4-4 4" },
  { id: "next", label: "다음 곡", icon: "m5 5 10 7-10 7zM19 5v14" },
  { id: "library", label: "전체 곡 목록", icon: "M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1" },
  { id: "favorite", label: "즐겨찾기", icon: "M12 20 4.5 12.5C-1 7 6 1 12 7c6-6 13 0 7.5 5.5Z" },
  { id: "previous", label: "이전 곡", icon: "m19 5-10 7 10 7zM5 5v14" },
  { id: "repeat", label: "한 곡 반복", icon: "M19 7H7a4 4 0 0 0-4 4m13-7 3 3-3 3M5 17h12a4 4 0 0 0 4-4M8 14l-3 3 3 3" },
];
const previousAction = actions.find(action => action.id === "previous");
const nextAction = actions.find(action => action.id === "next");
const quickHovered = ref(false);
const quickFocused = ref(false);
const quickPointer = ref(null);
const quickOpen = computed(() => !open.value && (quickHovered.value || quickFocused.value || quickPointer.value !== null));

function focusQuickControls(event) {
  if (event.target === trigger.value && event.target.matches(":focus-visible")) quickFocused.value = true;
}
function blurQuickControls(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) quickFocused.value = false;
}
function startQuickSeek(event) {
  if (!event.isPrimary || event.button !== 0) return;
  quickPointer.value = event.pointerId;
  event.currentTarget.setPointerCapture(event.pointerId);
}
function endQuickSeek(event) {
  if (event.pointerId === quickPointer.value) quickPointer.value = null;
}
function togglePlayback() {
  if (audio.value.paused) play();
  else audio.value.pause();
}
const audio = ref(null);
const library = ref(null);
const trigger = ref(null);
let playerObserver;
let observedPanel;
function observePlayer(panel) {
  if (!panel || panel === observedPanel) return;
  observedPanel = panel;
  playerObserver?.disconnect();
  const measure = () => document.documentElement.style.setProperty(
    "--atlas-music-panel-space", `${panel.offsetHeight + 12}px`);
  measure();
  playerObserver = new ResizeObserver(measure);
  playerObserver.observe(panel);
}
function releasePlayerSpace() {
  if (open.value) return;
  playerObserver?.disconnect();
  observedPanel = null;
  document.documentElement.style.removeProperty("--atlas-music-panel-space");
}
const open = ref(false);
const volumeOpen = ref(false);
const closing = ref(false);
const historyKey = "solarAtlas.musicHistory";
const historyLimit = 10;
let history = [];
try {
  const saved = JSON.parse(localStorage.getItem(historyKey));
  if (Array.isArray(saved)) history = saved.filter(id => tracks.some(track => track.id === id)).slice(-historyLimit);
} catch {}
let historyCursor = history.length - 1;
let hasHistoryEntry = false;
let waitingForGesture = false;
const index = ref(Math.floor(Math.random() * tracks.length));
const time = ref(0);
const measuredDuration = ref(0);
const playing = ref(false);
const shuffle = ref(true);
const repeat = ref(false);
const query = ref("");
const onlyFavorites = ref(false);
let playOnlyFavorites = false;
const error = ref("");
let savedFavorites = [];
try {
  const saved = JSON.parse(localStorage.getItem("solarAtlas.musicFavorites"));
  if (Array.isArray(saved)) savedFavorites = saved;
} catch {}
const favorites = ref(savedFavorites);
const track = computed(() => tracks[index.value]);
const duration = computed(() => measuredDuration.value || track.value.duration);
const progress = computed(() => Math.min(100, time.value / duration.value * 100));
const isFavorite = computed(() => favorites.value.includes(track.value.id));
const results = computed(() => {
  const term = query.value.trim().toLowerCase();
  return tracks.filter(item => (!onlyFavorites.value || favorites.value.includes(item.id)) &&
    (item.title.toLowerCase().includes(term) || (item.details ?? "").toLowerCase().includes(term)));
});
const satellitePhase = ref(0);
const satelliteFront = computed(() => Math.sin(satellitePhase.value) >= 0);
let frame = 0;
let lastFrame = null;
let audioContext;
let gainNode;
let unmounted = false;
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
function syncGain() {
  const media = audio.value;
  if (!media) return;
  const length = Number.isFinite(media.duration) ? media.duration : duration.value;
  const volume = preferences.masterVolume * preferences.musicVolume / 10000 * musicDuckLevel.value;
  if (gainNode) {
    scheduleMusicFade(gainNode.gain, audioContext.currentTime, media.currentTime, length, media.playbackRate,
      volume, playing.value && !media.paused && !media.seeking && !media.ended);
  } else {
    media.volume = volume * musicFadeLevel(media.currentTime, length);
  }
}

async function enableAudioFade() {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== "running") await audioContext.resume();
    if (unmounted || gainNode || audioContext.state !== "running") return;
    const output = audioContext.createGain();
    const source = audioContext.createMediaElementSource(audio.value);
    source.connect(output).connect(audioContext.destination);
    gainNode = output;
    syncGain();
    audio.value.volume = 1;
  } catch {
    // Keep native playback available when Web Audio is unavailable or denied.
  }
}
function syncFallbackGain() {
  if (!gainNode) syncGain();
}
watch([() => preferences.masterVolume, () => preferences.musicVolume, duration, musicDuckLevel], syncGain, { flush: "sync" });
watchEffect(() => {
  nowPlaying.title = track.value.title;
  nowPlaying.artist = track.value.details;
  nowPlaying.progress = progress.value / 100;
  nowPlaying.playing = playing.value;
});
function syncTime() {
  time.value = audio.value.currentTime;
  syncFallbackGain();
}
function animate(now) {
  if (!playing.value) return;
  if (lastFrame !== null && !preferences.reduceMotion && !motionPreference.matches) {
    satellitePhase.value = (satellitePhase.value + (now - lastFrame) * Math.PI / 4000) % (2 * Math.PI);
  }
  lastFrame = now;
  syncFallbackGain();
  frame = requestAnimationFrame(animate);
}
watch(playing, active => {
  cancelAnimationFrame(frame);
  lastFrame = null;
  if (active) frame = requestAnimationFrame(animate);
});

const clamp = (n, max) => Math.min(max, Math.max(0, n));
const format = seconds => {
  const t = Math.floor(seconds);
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};
function point(radius, value) {
  const angle = (-34 - clamp(value, 100) * 2.92) * Math.PI / 180;
  return { x: 128 + radius * Math.sin(angle), y: 128 - radius * Math.cos(angle) };
}
function arc(radius) {
  const a = point(radius, 0);
  const b = point(radius, 100);
  return `M${a.x},${a.y} A${radius},${radius} 0 1 0 ${b.x},${b.y}`;
}
function scrub(event, kind) {
  if (event.type === "pointerdown") {
    if (event.button !== 0) return;
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
  } else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
  const svg = event.currentTarget.ownerSVGElement;
  const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const angle = (Math.atan2(128 - cursor.x, 128 - cursor.y) * 180 / Math.PI + 360) % 360;
  const percent = angle < 34 ? 0 : angle > 326 ? 100 : (angle - 34) / 2.92;
  if (kind === "volume") preferences.musicVolume = Math.round(percent);
  else seek(percent / 100 * duration.value);
}
function ringKey(event, kind) {
  const volume = kind === "volume";
  const max = volume ? 100 : duration.value;
  const current = volume ? preferences.musicVolume : time.value;
  const step = 5;
  const values = { ArrowLeft: current - step, ArrowDown: current - step,
    ArrowRight: current + step, ArrowUp: current + step, Home: 0, End: max };
  if (!Object.hasOwn(values, event.key)) return;
  event.preventDefault();
  if (volume) preferences.musicVolume = clamp(values[event.key], max);
  else seek(values[event.key]);
}
function seek(seconds) {
  time.value = clamp(seconds, duration.value);
  if (audio.value.src) audio.value.currentTime = time.value;
  syncGain();
}
function setSource() {
  audio.value.src = assetUrl(`assets/music/${track.value.file}`);
  measuredDuration.value = 0;
  syncGain();
}
function retryAutoplay(event) {
  if (!event.isTrusted || event.target.closest?.(".music-play, .music-quick button, .action-next, .action-previous, .library-shell li button")) return;
  clearAutoplayRetry();
  play();
}
function clearAutoplayRetry() {
  if (!waitingForGesture) return;
  waitingForGesture = false;
  document.removeEventListener("click", retryAutoplay, true);
}
function play(autoplay = false) {
  clearAutoplayRetry();
  const media = audio.value;
  error.value = "";
  if (!media.src) {
    setSource();
    media.currentTime = time.value;
  }
  syncGain();
  void enableAudioFade();
  const source = media.src;
  media.play().catch(reason => {
    if (audio.value !== media || media.src !== source) return;
    if (autoplay && reason.name === "NotAllowedError") {
      waitingForGesture = true;
      document.addEventListener("click", retryAutoplay, true);
    } else if (reason.name !== "AbortError") {
      error.value = "곡을 재생할 수 없습니다.";
    }
  });
}
function setPlaying(active) {
  playing.value = active;
  syncGain();
}
function recordPlayback() {
  setPlaying(true);
  if (hasHistoryEntry) return;
  history = history.slice(0, historyCursor + 1);
  if (history.at(-1) !== track.value.id) history.push(track.value.id);
  history = history.slice(-historyLimit);
  historyCursor = history.length - 1;
  hasHistoryEntry = true;
  try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch {}
}
function select(next, start = !audio.value.paused || waitingForGesture, historyPosition = null) {
  clearAutoplayRetry();
  audio.value.pause();
  index.value = next;
  hasHistoryEntry = historyPosition !== null;
  if (hasHistoryEntry) historyCursor = historyPosition;
  time.value = 0;
  error.value = "";
  setSource();
  if (start) play();
}
function playFromLibrary(item) {
  playOnlyFavorites = favorites.value.includes(item.id);
  select(tracks.indexOf(item), true);
  closeLibrary();
}
function advance(direction, start = !audio.value.paused || waitingForGesture) {
  const first = direction < 0 && !hasHistoryEntry ? historyCursor : historyCursor + direction;
  if (direction < 0 || hasHistoryEntry) {
    for (let cursor = first; cursor >= 0 && cursor < history.length; cursor += direction) {
      const id = history[cursor];
      if (playOnlyFavorites && !favorites.value.includes(id)) continue;
      select(tracks.findIndex(item => item.id === id), start, cursor);
      return;
    }
  }
  if (direction < 0) return;
  const queue = playOnlyFavorites ? tracks.filter(item => favorites.value.includes(item.id)) : tracks;
  if (!queue.length) return;
  const candidates = queue.filter(item => item !== track.value);
  const next = shuffle.value && candidates.length
    ? candidates[Math.floor(Math.random() * candidates.length)]
    : queue.find(item => tracks.indexOf(item) > index.value) ?? queue[0];
  select(tracks.indexOf(next), start);
}
function ended() {
  setPlaying(false);
  if (repeat.value && (!playOnlyFavorites || isFavorite.value)) {
    seek(0);
    play();
  } else advance(1, true);
}
function toggleFavorite() {
  const id = track.value.id;
  favorites.value = isFavorite.value ? favorites.value.filter(item => item !== id) : [...favorites.value, id];
  try { localStorage.setItem("solarAtlas.musicFavorites", JSON.stringify(favorites.value)); } catch {}
}
function openLibrary() {
  if (!library.value.open) {
    query.value = "";
    library.value.showModal();
  }
}
async function closeLibrary() {
  const dialog = library.value;
  if (!dialog?.open || closing.value) return;
  closing.value = true;
  await nextTick();
  const fade = dialog.getAnimations().find(animation => animation.transitionProperty === "opacity");
  await fade?.finished.catch(() => {});
  dialog.close();
  closing.value = false;
}
function action(id) {
  switch (id) {
    case "shuffle": shuffle.value = !shuffle.value; break;
    case "next": advance(1); break;
    case "library": openLibrary(); break;
    case "favorite": toggleFavorite(); break;
    case "previous":
      if (audio.value.currentTime >= 5) seek(0);
      else advance(-1);
      break;
    case "repeat": repeat.value = !repeat.value; break;
  }
}
const pressed = id => ({ shuffle: shuffle.value, repeat: repeat.value, favorite: isFavorite.value })[id];
function hidePlayer() {
  open.value = false;
  volumeOpen.value = false;
  trigger.value?.focus();
}
onMounted(() => play(true));
onBeforeUnmount(() => {
  unmounted = true;
  clearAutoplayRetry();
  playerObserver?.disconnect();
  document.documentElement.style.removeProperty("--atlas-music-panel-space");
  cancelAnimationFrame(frame);
  audio.value?.pause();
  if (audioContext && audioContext.state !== "closed") void audioContext.close().catch(() => {});
});
</script>

<template>
  <audio ref="audio" preload="none" @playing="recordPlayback" @waiting="setPlaying(false)"
    @pause="setPlaying(false)" @ended="ended" @timeupdate="syncTime"
    @seeking="syncGain" @seeked="syncGain" @ratechange="syncGain"
    @loadedmetadata="measuredDuration = audio.duration" @error="error = '곡을 불러올 수 없습니다.'" />
  <Transition name="atlas-controls-intro" appear>
    <div class="music-anchor" :class="{ 'reduce-motion': preferences.reduceMotion }"
      @pointerenter="$event.pointerType !== 'touch' && (quickHovered = true)"
      @pointerleave="quickHovered = false" @focusin="focusQuickControls" @focusout="blurQuickControls">
      <button ref="trigger" type="button" class="music-trigger" :class="{ playing }" aria-label="음악 플레이어"
        aria-controls="atlas-music-player" :aria-expanded="open" @click="open ? hidePlayer() : open = true">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></svg>
        <span class="atlas-control-label" aria-hidden="true">음악</span>
      </button>
      <Transition name="music-quick-fade">
        <section v-if="quickOpen" class="music-quick" aria-label="빠른 음악 조작">
          <div class="quick-caption">
            <strong>{{ track.title }}</strong>
            <small v-if="track.details">{{ track.details }}</small>
          </div>
          <div class="quick-transport">
            <button type="button" :aria-label="previousAction.label" @click="action('previous')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="previousAction.icon" /></svg>
            </button>
            <button type="button" class="quick-play" :aria-label="playing ? '일시정지' : '재생'" @click="togglePlayback">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="playing ? 'M9 5v14m6-14v14' : 'm8 5 11 7-11 7z'" /></svg>
            </button>
            <button type="button" :aria-label="nextAction.label" @click="action('next')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="nextAction.icon" /></svg>
            </button>
          </div>
          <div class="quick-progress">
            <input type="range" min="0" :max="duration" step="any" :value="time" aria-label="재생 위치"
              :aria-valuetext="format(time)" :style="{ '--music-progress': progress + '%' }"
              @input="seek(Number($event.target.value))" @pointerdown="startQuickSeek" @pointerup="endQuickSeek"
              @pointercancel="endQuickSeek" @lostpointercapture="endQuickSeek" />
            <span>{{ format(time) }} / {{ format(duration) }}</span>
          </div>
        </section>
      </Transition>
    </div>
  </Transition>
  <Transition name="music-fade" @after-leave="releasePlayerSpace">
    <section v-if="open" :ref="observePlayer" id="atlas-music-player" class="music-player"
      :class="{ 'reduce-motion': preferences.reduceMotion }"
      aria-label="음악 플레이어">
      <div class="music-dial">
        <svg class="music-rings" viewBox="0 0 256 256" aria-label="재생 위치와 음량">
          <Transition v-for="ring in ['progress', 'volume']" :key="ring" name="volume-ring-fade">
            <g v-show="ring === 'progress' || volumeOpen" :aria-hidden="ring === 'volume' && !volumeOpen ? 'true' : undefined">
              <path class="ring-track" :d="arc(ring === 'progress' ? 117 : 95)" />
              <path class="ring-fill" :class="ring" :d="arc(ring === 'progress' ? 117 : 95)"
                pathLength="100" :stroke-dasharray="`${ring === 'progress' ? progress : preferences.musicVolume} 100`" />
              <circle class="ring-dot" :class="ring"
                :cx="point(ring === 'progress' ? 117 : 95, ring === 'progress' ? progress : preferences.musicVolume).x"
                :cy="point(ring === 'progress' ? 117 : 95, ring === 'progress' ? progress : preferences.musicVolume).y" r="3.5" />
              <path class="ring-hit" :d="arc(ring === 'progress' ? 117 : 95)" role="slider" :tabindex="ring === 'volume' && !volumeOpen ? -1 : 0"
                :aria-label="ring === 'progress' ? '재생 위치' : '배경음악 음량'"
                aria-valuemin="0" :aria-valuemax="ring === 'progress' ? duration : 100"
                :aria-valuenow="Math.round(ring === 'progress' ? time : preferences.musicVolume)"
                :aria-valuetext="ring === 'progress' ? format(time) : preferences.musicVolume + '%'"
                @pointerdown="scrub($event, ring)" @pointermove="scrub($event, ring)" @keydown="ringKey($event, ring)" />
            </g>
          </Transition>
        </svg>
        <span class="music-time">{{ format(time) }} / {{ format(duration) }}</span>
        <button type="button" class="music-volume" :aria-label="'배경음악 음량 ' + preferences.musicVolume + '%'"
          :aria-expanded="volumeOpen" @click="volumeOpen = !volumeOpen">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM15 9c2 1 2 5 0 6m3-9c4 3 4 9 0 12"/></svg>
        </button>
        <button type="button" class="music-play" :aria-label="playing ? '일시정지' : '재생'"
          @click="togglePlayback">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="playing ? 'M9 5v14m6-14v14' : 'm8 5 11 7-11 7z'" /></svg>
        </button>
        <svg class="satellite-orbit" viewBox="0 0 256 256" aria-hidden="true">
          <defs>
            <mask id="music-orbit-behind" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
              <rect width="256" height="256" fill="white"/>
              <circle cx="128" cy="128" r="28.16" fill="black"/>
            </mask>
          </defs>
          <g mask="url(#music-orbit-behind)">
            <path d="M88 128a40 19 0 0 1 80 0" transform="rotate(-28 128 128)"/>
          </g>
          <path d="M168 128a40 19 0 0 1-80 0" transform="rotate(-28 128 128)"/>
          <g :mask="satelliteFront ? undefined : 'url(#music-orbit-behind)'">
            <circle class="orbit-satellite" :cx="128 + 40 * Math.cos(satellitePhase)"
              :cy="128 + 19 * Math.sin(satellitePhase)" r="3.2" transform="rotate(-28 128 128)"/>
          </g>
        </svg>
        <button v-for="item in actions" :key="item.id" type="button" class="dial-action" :class="'action-' + item.id"
          :aria-label="item.label" :aria-pressed="pressed(item.id)" :title="item.label" @click="action(item.id)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="item.icon"/></svg>
        </button>
      </div>
      <div class="track-info">
        <Transition name="track-change">
          <div :key="track.id" class="track-caption"><strong>{{ track.title }}</strong><small v-if="track.details">{{ track.details }}</small></div>
        </Transition>
      </div>
      <p v-if="error" class="music-error" role="status">{{ error }}</p>
    </section>
  </Transition>
  <Teleport to="body">
    <dialog ref="library" class="music-library atlas-modal" :class="{ closing, 'reduce-motion': preferences.reduceMotion }"
      aria-labelledby="music-library-title" @cancel.prevent="closeLibrary" @click.self="closeLibrary" @keydown.f8.prevent>
      <div class="library-shell">
        <header><h2 id="music-library-title">전체 곡</h2><button type="button" aria-label="목록 닫기" @click="closeLibrary">×</button></header>
        <div class="library-filter">
          <input v-model="query" type="search" placeholder="음악 검색" aria-label="음악 검색" autofocus>
          <button type="button" :aria-pressed="onlyFavorites" @click="onlyFavorites = !onlyFavorites">즐겨찾기</button>
        </div>
        <ul>
          <li v-for="item in results" :key="item.id">
            <button type="button" :aria-current="track.id === item.id ? 'true' : undefined"
              @click="playFromLibrary(item)">
              <span class="library-track-caption">
                <span>{{ item.title }} <span v-if="favorites.includes(item.id)" aria-label="즐겨찾기">♥</span></span>
                <small v-if="item.details">{{ item.details }} · {{ item.license }}</small>
              </span>
              <small>{{ format(item.duration) }}</small>
            </button>
          </li>
          <li v-if="!results.length" class="empty-tracks">표시할 곡이 없습니다.</li>
        </ul>
        <p class="library-credits">음원은 퍼블릭 도메인, CC0, CC BY, CC BY-SA 곡입니다.
          <a :href="creditsUrl" target="_blank" rel="noopener">곡별 저작자·출처·라이선스 보기</a></p>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.music-anchor {
  position: fixed;
  z-index: 311;
  right: var(--atlas-music-control-right);
  bottom: var(--atlas-controls-bottom);
}
.music-trigger {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--atlas-control-size);
  height: var(--atlas-control-size);
  border: 1px solid #ffffff38;
  border-radius: 50%;
  padding: 0;
  color: #fff;
  background: transparent;
}
.music-trigger:hover, .music-trigger:focus-visible { border-color: #ffffffa6; }
.music-trigger.playing { color: #ffad70; }
.music-trigger svg { width: min(34px, 55%); height: auto; }
.music-trigger svg, .music-dial button svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.music-quick {
  --quick-width: min(328px, calc(100vw - 24px));
  --quick-right: calc(var(--atlas-music-control-right) + var(--atlas-control-size) / 2 - var(--quick-width) / 2);
  position: fixed;
  right: clamp(12px, var(--quick-right), calc(100vw - var(--quick-width) - 12px));
  bottom: calc(var(--atlas-controls-bottom) + var(--atlas-control-size) + 8px);
  width: var(--quick-width);
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 9px 12px;
  padding: 11px 12px;
  border: 1px solid #ffffff75;
  border-radius: var(--atlas-radius-l);
  background: transparent;
  backdrop-filter: blur(5px);
  color: #eff3ff;
}
.music-quick::after { content: ""; position: absolute; inset: 100% 0 auto; height: 9px; }
.quick-caption { min-width: 0; display: grid; gap: 3px; }
.quick-caption strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.quick-caption small { color: #b5c2d8; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 11px; }
.quick-transport { display: flex; align-items: center; gap: 3px; }
.quick-transport button {

  display: grid; place-items: center;
  width: 27px; height: 27px; padding: 0; border: 0; border-radius: var(--atlas-radius-s);
  background: transparent; color: inherit; cursor: pointer;
}
.quick-transport button:hover { background: #ffffff19; }
.quick-transport svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.quick-progress { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; }
.quick-progress input {
  appearance: none; flex: 1; min-width: 0; height: 4px; margin: 5px 0; border-radius: 99px;
  background: linear-gradient(90deg, #ffad70 var(--music-progress), #49546a var(--music-progress));
  cursor: pointer; touch-action: none;
}
.quick-progress input::-webkit-slider-thumb { appearance: none; width: 11px; height: 11px; border-radius: 50%; background: #ffad70; }
.quick-progress input::-moz-range-thumb { width: 11px; height: 11px; border: 0; border-radius: 50%; background: #ffad70; }
.quick-progress span { color: #b5c2d8; white-space: nowrap; font-size: 11px; font-variant-numeric: tabular-nums; user-select: none; }
.music-quick-fade-enter-active, .music-quick-fade-leave-active { transition: opacity 150ms ease; }
.music-quick-fade-enter-from, .music-quick-fade-leave-to { opacity: 0; }
.music-quick-fade-leave-active { pointer-events: none; }
.music-anchor.reduce-motion .music-quick { transition: none; }
.music-player {
  --player-width: min(292px, calc(100vw - 24px));
  --player-right: max(12px, calc(var(--atlas-music-control-right) + (var(--atlas-control-size) - var(--player-width)) / 2));
  position: fixed;
  z-index: 311;
  right: min(var(--player-right), calc(100vw - var(--player-width) - 12px));
  bottom: var(--atlas-music-panel-bottom);
  width: var(--player-width);
  max-height: calc(100dvh - var(--atlas-controls-bottom) - var(--atlas-control-size) - 24px);
  overflow: auto;
  padding: 12px 16px 16px;
  border: 1px solid transparent;
  background: transparent;
  color: #eff3ff;
}
.music-dial { position: relative; aspect-ratio: 1; }
.music-rings { display: block; width: 100%; }
.ring-track, .ring-fill, .ring-hit { fill: none; stroke-linecap: round; }
.ring-track { stroke: #344359; stroke-width: 3; }
.ring-fill { stroke: #ff892d; stroke-width: 4; }
.ring-dot { fill: #ffb475; pointer-events: none; }
.ring-fill.volume { stroke: #a6b8ff; stroke-width: 3; }
.ring-dot.volume { fill: #c4d0ff; }
.ring-hit { stroke: transparent; stroke-width: 20; cursor: pointer; touch-action: none; }
.ring-hit:focus-visible { stroke: #ffffff24; outline: none; }
.volume-ring-fade-enter-active, .volume-ring-fade-leave-active { transition: opacity 200ms ease-in-out; }
.volume-ring-fade-enter-from, .volume-ring-fade-leave-to { opacity: 0; }
.volume-ring-fade-leave-active .ring-hit { pointer-events: none; }
.music-player.reduce-motion :is(.volume-ring-fade-enter-active, .volume-ring-fade-leave-active) { transition: none; }
.music-time {
  position: absolute;
  top: 8%;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font: 600 13px ui-monospace, monospace;
  color: #d8e2f5;
}
.music-dial button {
  position: absolute;
  display: grid;
  place-items: center;
  transform: translate(-50%, -50%);
  width: 14%;
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  color: inherit;
}
.music-dial button:hover { background: #ffffff17; }
.music-dial button[aria-pressed="true"], .music-dial button[aria-expanded="true"] { color: #ffac70; }
.music-dial button svg { width: 60%; }
.music-dial .music-volume { left: 50%; top: 20%; }
.music-dial .music-play {
  left: 50%;
  top: 50%;
  width: 22%;
  font-size: 20px;
  background: #eef3ff;
  color: #111927;
}
.music-dial .music-play:hover { background: #fff; }
.music-play svg { max-width: 30px; }
.action-shuffle { left: 62.5%; top: 31%; }
.action-next { left: 73%; top: 50%; }
.action-library { left: 62.5%; top: 69%; }
.action-favorite { left: 37.5%; top: 69%; }
.action-favorite[aria-pressed="true"] svg { fill: currentColor; }
.action-previous { left: 27%; top: 50%; }
.action-repeat { left: 37.5%; top: 31%; }
.satellite-orbit {
  position: absolute;
  inset: 0;
  width: 100%;
  pointer-events: none;
}
.satellite-orbit path { fill: none; stroke: #9eb5dc; stroke-width: 1.3; }
.orbit-satellite { fill: #c3d8f9; }
.track-info { display: grid; overflow: hidden; text-align: center; overflow-wrap: anywhere; }
.track-caption { grid-area: 1 / 1; display: grid; gap: 4px; min-width: 0; }
.track-caption small,
.library-track-caption small {
  white-space: pre-line;
}
.track-change-enter-active, .track-change-leave-active { transition: transform 420ms ease-in-out, opacity 420ms ease-in-out; }
.track-change-enter-from { opacity: 0; transform: translateX(-75%); }
.track-change-leave-to { opacity: 0; transform: translateX(75%); }
.track-info small, .music-error { color: #aebbd1; }
.music-error { text-align: center; margin: 6px 0 0; font-size: 12px; }
.music-fade-enter-active, .music-fade-leave-active,
.music-library, .music-library::backdrop { transition: opacity 200ms ease-in-out; }
.music-fade-enter-from, .music-fade-leave-to, .music-library { opacity: 0; }
.music-library {
  padding: 0;
  border: 1px solid #ffffff2c;
  border-radius: var(--atlas-radius-l);
  background: var(--atlas-panel);
  color: #eff3ff;
}
.music-library::backdrop { background: #03060b66; backdrop-filter: blur(15px); opacity: 0; }
.music-library[open], .music-library[open]::backdrop { opacity: 1; }
.music-library.closing, .music-library.closing::backdrop { opacity: 0; }
@starting-style {
  .music-library[open], .music-library[open]::backdrop { opacity: 0; }
}
.library-shell { padding: 18px; }
.library-shell header, .library-filter, .library-shell li button { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.library-shell h2 { margin: 0 0 10px; font-size: 21px; }
.library-shell input {
  flex: 1;
  min-width: 0;
  padding: 9px 12px;
  border: 1px solid #ffffff38;
  border-radius: var(--atlas-radius-m);
  color: inherit;
  background: #202a39;
}
.library-shell ul { list-style: none; padding: 0; margin: 15px 0 0; }
.library-shell button { border: 0; border-radius: var(--atlas-radius-s); padding: 8px; color: inherit; background: transparent; }
.library-shell li button { width: 100%; text-align: start; border-radius: 0; border-bottom: 1px solid #ffffff18; }
.library-track-caption { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.library-shell button:hover { background: #ffffff14; }
.library-shell button[aria-current], .library-shell button[aria-pressed="true"] { color: #ffad70; }
.library-shell small, .empty-tracks { color: #aebbd1; }
.library-credits { margin: 12px 0 0; font-size: 12px; color: #aebbd1; }
.library-credits a { color: #ffad70; }
.music-player.reduce-motion, .music-library.reduce-motion, .music-library.reduce-motion::backdrop { transition: none; }
.music-player.reduce-motion .track-caption { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .music-fade-enter-active, .music-fade-leave-active, .music-library, .music-library::backdrop { transition: none; }
  .track-caption, .music-quick, .volume-ring-fade-enter-active, .volume-ring-fade-leave-active { transition: none; }
}
</style>
