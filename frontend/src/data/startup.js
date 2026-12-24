import { reactive } from "vue";
import { READY_STAGE } from "./startupStages";
import { isSuperLowQuality } from "./preferences";

const MIN_LOADING_MS = 1200;
let startedAt = performance.now();
let finishTimer;
let modesPrepared = false;
let modeStartup = null;

export const startup = reactive({
  stage: "catalog",
  error: false,
  loading: true,
  attempt: 0,
});

export function restartStartup(stage) {
  clearTimeout(finishTimer);
  modeStartup?.abort();
  modeStartup = null;
  modesPrepared = false;
  startedAt = performance.now();
  Object.assign(startup, { stage, error: false, loading: true });
  startup.attempt++;
}

export function completeStartup() {
  clearTimeout(finishTimer);
  finishTimer = setTimeout(() => {
    startup.loading = false;
  }, Math.max(0, MIN_LOADING_MS - (performance.now() - startedAt)));
}

/**
 * 유니버스 씬이 준비된 뒤, 나머지 모드를 순서대로 모두 준비한 다음 로딩을 끝낸다.
 * 각 모드는 유니버스 씬과 카탈로그가 준비된 뒤에 초기화한다.
 *
 * @returns {Promise<void>}
 */
export async function continueStartupAfterUniverse() {
  if (modesPrepared) {
    completeStartup();
    return;
  }
  if (modeStartup) return;
  modeStartup = new AbortController();
  const { signal } = modeStartup;
  if (isSuperLowQuality()) {
    // 초저사양에서는 유니버스가 뜨자마자 진입을 열고, 일괄 백그라운드 로딩 대신 사용자가 모드 휠에 마우스를 올릴 때 필요한 모드만 준비한다.
    modesPrepared = true;
    modeStartup = null;
    startup.stage = READY_STAGE.key;
    completeStartup();
    return;
  }
  const { prepareStartupModes } = await import("./modePreparation");
  await prepareStartupModes(signal, (stageKey) => {
    if (!signal.aborted) startup.stage = stageKey;
  });
  if (signal.aborted) return;
  modesPrepared = true;
  modeStartup = null;
  startup.stage = READY_STAGE.key;
  completeStartup();
}
