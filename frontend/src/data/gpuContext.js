import { reactive, ref } from "vue";

// WebGL 문맥 끊김(대개 VRAM 부족)을 모든 렌더러에서 한곳으로 모아 처리한다.
// Three.js는 끊김 이벤트에서 preventDefault를 불러 복구를 허락하고, 복구되면 자원을 다시 올린다.
// 하지만 VRAM이 넘쳐 끊긴 경우 같은 자원을 다시 올리면 또 끊기고, 짧은 시간에 여러 번 끊기면
// Chrome이 그 페이지의 WebGL을 막아 새로고침 전까지 화면이 돌아오지 않는다.
// 그래서 끊기면 GPU 부담을 낮춘 뒤 복구를 기다리고, 복구되지 않거나 반복되면 새로고침을 안내한다.

// 세션 동안만 켜지는 절약 모드: 텍스처 상한과 렌더 해상도를 한 단계 더 낮춘다(설정 값은 바꾸지 않는다)
export const gpuSafeMode = ref(false);

export const gpuContext = reactive({
  // ok | lost(복구 대기) | failed(새로고침 필요)
  status: "ok",
  label: "",
  losses: 0,
  // 복구 뒤 잠깐 띄울 안내
  notice: "",
  // "화면이 느리게 그려지고 있어요" 창이 떠 있는지(그동안 튜토리얼은 기다린다)
  slowNotice: false,
});

const RESTORE_TIMEOUT = 6000;
const REPEAT_WINDOW = 120000;
const MAX_LOSSES = 3;

const lostCanvases = new Map();
const lossTimes = [];
let failTimer;
let noticeTimer;
let downgrade = () => {};

// 품질 낮추기는 preferences를 쓰는 쪽에서 넘겨준다(순환 import 방지)
export function setGpuDowngrade(fn) {
  downgrade = fn;
}

function settle() {
  if (gpuContext.status === "failed") return;
  if (lostCanvases.size) {
    gpuContext.status = "lost";
    gpuContext.label = [...lostCanvases.values()][0];
  } else {
    gpuContext.status = "ok";
    gpuContext.label = "";
    clearTimeout(failTimer);
  }
}

function fail() {
  gpuContext.status = "failed";
}

function onLost(canvas, label) {
  const now = performance.now();
  lossTimes.push(now);
  while (lossTimes.length && now - lossTimes[0] > REPEAT_WINDOW) lossTimes.shift();
  gpuContext.losses += 1;
  lostCanvases.set(canvas, label);
  // 다시 올릴 자원을 줄여야 복구 직후 또 넘치지 않는다
  const message = downgrade();
  if (message) gpuContext.notice = message;
  if (lossTimes.length >= MAX_LOSSES) fail();
  clearTimeout(failTimer);
  failTimer = setTimeout(() => { if (lostCanvases.size) fail(); }, RESTORE_TIMEOUT);
  settle();
}

function onRestored(canvas) {
  lostCanvases.delete(canvas);
  settle();
  if (gpuContext.status === "ok" && gpuContext.notice) {
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { gpuContext.notice = ""; }, 6000);
  }
}

// 렌더러 하나를 감시한다. 해제 함수를 돌려준다.
export function watchGpuContext(renderer, label) {
  const canvas = renderer.domElement;
  if (!canvas?.addEventListener) return () => {};
  const lost = () => onLost(canvas, label);
  const restored = () => onRestored(canvas);
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  return () => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", restored);
    // 끊긴 채로 정리된 렌더러(모드를 떠남)는 더 기다리지 않는다
    if (lostCanvases.delete(canvas)) settle();
  };
}

export function dismissGpuNotice() {
  gpuContext.notice = "";
}

// 테스트용 초기화
export function resetGpuContext() {
  lostCanvases.clear();
  lossTimes.length = 0;
  clearTimeout(failTimer);
  clearTimeout(noticeTimer);
  Object.assign(gpuContext, { status: "ok", label: "", losses: 0, notice: "" });
  gpuSafeMode.value = false;
}
