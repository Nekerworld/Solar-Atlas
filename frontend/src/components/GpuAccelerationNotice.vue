<script setup>
import { onBeforeUnmount, ref, watch } from "vue";
import { gpuContext } from "../data/gpuContext";
import { startup } from "../data/startup";
import { preferences, setQualityPreset } from "../data/preferences";

// 로딩이 끝난 뒤 첫 몇 초의 프레임이 낮으면 그래픽을 줄이라고 안내한다.
// - 로딩 중(카탈로그·텍스처·모드 준비)과 로그인 화면이 떠 있는 동안은 재지 않는다. 그때는 원래 끊길 수 있다.
// - Chrome·Edge·Firefox는 각 브라우저의 설정 주소와 그래픽 가속 옵션 이름으로 가속 확인을 안내한다.
//   (같은 PC에서 가속이 꺼진 Chrome이 Firefox의 10분의 1 프레임까지 떨어진 적이 있다)
// - 프레임이 충분하면 아무것도 띄우지 않는다.
// "다시 보지 않기"는 이 브라우저에 기억하고, 닫기는 이번 방문에만 숨긴다.
const DISMISS_KEY = "solar-atlas.gpu-acceleration-notice";
const SETTLE_MS = 2000; // 로딩 화면이 걷힌 직후의 첫 프레임 몰림은 빼고 잰다
const SAMPLE_MS = 5000;
const LOW_FPS = 24;

// 브라우저별 설정 주소와 따라 할 단계. 모르는 브라우저면 가속 안내 없이 품질 버튼만 보여 준다.
const GUIDES = {
  chrome: {
    url: "chrome://settings/system",
    steps: ["<b>가능한 경우 그래픽 가속 사용</b>이 켜져 있는지 확인해요.", "꺼져 있었다면 켜고 <b>다시 시작</b>을 눌러요."],
  },
  edge: {
    url: "edge://settings/system",
    steps: ["<b>가능한 경우 그래픽 가속 사용</b>이 켜져 있는지 확인해요.", "꺼져 있었다면 켜고 <b>다시 시작</b>을 눌러요."],
  },
  firefox: {
    url: "about:preferences#general",
    steps: [
      "<b>성능(Performance)</b>에서 <b>권장 성능 설정 사용(Use recommended performance settings)</b>을 꺼요.",
      "<b>가능한 경우 하드웨어 가속 사용(Use hardware acceleration when available)</b>이 켜져 있는지 확인하고, 바꿨다면 Firefox를 다시 열어요.",
    ],
  },
};
const guide = GUIDES[browserKind()];
const open = ref(false);
watch(open, value => { gpuContext.slowNotice = value; }, { flush: "sync" });
const fps = ref(0);
const copied = ref(false);
let settleTimer = 0;
let frame = 0;
let copiedTimer = 0;
let measured = false;

function browserKind() {
  const ua = navigator.userAgent;
  const brands = navigator.userAgentData?.brands?.map(({ brand }) => brand).join(" ") || "";
  if (/Firefox\/\d/.test(ua)) return "firefox";
  if (/Microsoft Edge/.test(brands) || /Edg\//.test(ua)) return "edge";
  if (/Google Chrome|Chromium/.test(brands) || /Chrome\/\d/.test(ua)) return "chrome";
  return "";
}

function dismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === "never"; } catch { return false; }
}

function measure() {
  let start = 0;
  let frames = 0;
  const tick = now => {
    // 탭이 가려지거나 로그인 화면·도감 같은 창이 떠 있으면 처음부터 다시 잰다. 알림은 <dialog> 뒤에 깔려 누를 수 없다
    if (document.hidden || document.querySelector(".login-screen, dialog[open]") || startup.loading) {
      start = 0;
      frames = 0;
    } else if (!start) {
      start = now;
    } else {
      frames++;
      if (now - start >= SAMPLE_MS) {
        const average = frames * 1000 / (now - start);
        if (average < LOW_FPS && gpuContext.status === "ok") {
          fps.value = Math.round(average);
          open.value = true;
        }
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

const stopWatch = watch(() => startup.loading, loading => {
  if (loading || measured || dismissed()) return;
  measured = true;
  settleTimer = setTimeout(measure, SETTLE_MS);
}, { immediate: true });

async function copySettings() {
  try {
    await navigator.clipboard.writeText(guide.url);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied.value = false; }, 2000);
  } catch { /* 복사가 막히면 화면의 주소를 직접 입력하면 된다 */ }
}

function choose(preset) {
  setQualityPreset(preset);
  open.value = false;
}

function close() {
  open.value = false;
}

function never() {
  try { localStorage.setItem(DISMISS_KEY, "never"); } catch { /* 이번 방문만 숨긴다 */ }
  open.value = false;
}

onBeforeUnmount(() => {
  stopWatch();
  clearTimeout(settleTimer);
  clearTimeout(copiedTimer);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div v-if="open" class="gpu-accel" role="dialog" aria-modal="true" aria-labelledby="gpu-accel-title" @keydown.esc="close">
    <div class="card">
      <strong id="gpu-accel-title">화면이 느리게 그려지고 있어요</strong>
      <p>지금 초당 {{ fps }}프레임 정도예요.</p>
      <template v-if="guide">
        <p>브라우저의 하드웨어(그래픽 카드) 가속이 꺼져 있으면 크게 느려질 수 있어요. 먼저 이 설정을 확인해 보세요.</p>
        <ol>
          <li>주소창에 <code>{{ guide.url }}</code> 주소를 입력해 열어요.</li>
          <li v-for="step in guide.steps" :key="step" v-html="step"></li>
        </ol>
      </template>
      <p>그래픽 품질을 낮추면 더 부드러워져요. 설정 → 그래픽에서 언제든 바꿀 수 있어요.</p>
      <div class="presets">
        <button type="button" :class="{ active: preferences.quality === 'low' }" @click="choose('low')">낮음</button>
        <button type="button" :class="{ active: preferences.quality === 'super-low' }" @click="choose('super-low')">초저사양</button>
      </div>
      <div class="actions">
        <button v-if="guide" type="button" @click="copySettings">{{ copied ? "복사했어요" : "설정 주소 복사" }}</button>
        <button type="button" @click="close">닫기</button>
        <button type="button" class="quiet" @click="never">다시 보지 않기</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gpu-accel {
  position: fixed; inset: 0; z-index: 1990; display: grid; place-items: center;
  background: #02040aa8; color: #fff; font-size: 14px;
}
.card {
  display: grid; gap: 14px; width: min(560px, calc(100vw - 32px));
  max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box;
  padding: 30px 34px; border: 1px solid #ffffff2e; border-radius: 14px; background: #0b1120f2;
}
.card strong { font-size: 19px; }
.card p { margin: 0; color: #ffffffbf; line-height: 1.55; }
.card .sub { font-size: 12px; color: #ffffff8c; }
ol { margin: 0; padding-left: 20px; color: #ffffffd9; line-height: 1.8; }
code { padding: 1px 6px; border-radius: var(--atlas-radius-s); background: #ffffff1a; font-size: 13px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.actions button {
  padding: 8px 16px; border: 1px solid #ffffff59; border-radius: 999px;
  background: #ffffff1a; color: #fff; font: inherit; cursor: pointer;
}
.presets { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.presets button {
  padding: 13px 16px; border: 1px solid #4d8dff; border-radius: var(--atlas-radius-m);
  background: #4d8dff26; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
}
.presets button.active { background: #4d8dff; }
.presets button:is(:hover, :focus-visible) { filter: brightness(1.15); }
.actions button.quiet { margin-left: auto; border-color: transparent; background: none; color: #ffffffa6; }
.actions button:is(:hover, :focus-visible) { filter: brightness(1.15); }
</style>
