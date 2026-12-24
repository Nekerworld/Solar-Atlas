import { computed, reactive } from "vue";

export const TUTORIAL_STORAGE_KEY = "solarAtlas.tutorials.v1";

// 모드별 안내는 ./tutorials/*.js에 한 파일씩 있고 여기서 자동으로 등록한다.
// 파일마다 mode, label, scenarios, avoidSelectors(안내 카드가 가리지 않을 곳), resolve(지금 띄울 안내 고르기)를 내보낸다.
//
// 단계(step)
// - title, body: 아틀라스가 하는 말. 한 단계에 한 가지만 말한다. 줄바꿈(\n)은 문단을 나눈다.
// - selectors: 강조할 곳. firstMatchOnly면 화면에 있는 첫 번째만. dim이면 강조한 곳만 남기고 어둡게 한다.
// - joined: 강조할 곳이 여럿이면 하나로 묶는다. showLabels: 오른쪽 아래 버튼의 이름을 늘 보여 준다.
// - action: 직접 해 보는 단계. 해 보면 완료로 표시하고 잠시 뒤 넘어간다.
//   done이 있으면 제목과 본문을 doneTitle, done으로 바꾸고, 읽고 [다음]을 누를 때까지 기다린다. finishOnAction이면 바로 끝낸다.
// - panelSelector: 해 본 뒤에 열리는 창. 완료되면 강조가 이쪽으로 옮겨 간다.
// - handoff: 이 단계에서 연 창의 안내로 넘긴다. 창을 닫으면 다음 단계부터 잇는다.
// - requires: 화면에 없으면 이 단계를 건너뛴다.
// - next: [다음] 대신 쓸 버튼 이름
const modules = Object.values(import.meta.glob("./tutorials/*.js", { eager: true })).filter(item => item.mode && item.scenarios);

export const TUTORIAL_SCENARIOS = Object.assign({}, ...modules.map(item => item.scenarios));
export const TUTORIAL_MODE_LABELS = Object.freeze(Object.fromEntries(modules.map(item => [item.mode, item.label])));
export const TUTORIAL_AVOID_SELECTORS = Object.fromEntries(modules.map(item => [item.mode, item.avoidSelectors ?? []]));
const RESOLVERS = Object.fromEntries(modules.map(item => [item.mode, item.resolve]));

function loadPersisted() {
  try {
    const raw = JSON.parse(localStorage.getItem(TUTORIAL_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        disabled: Boolean(raw.disabled),
        done: raw.done && typeof raw.done === "object" ? { ...raw.done } : {},
        progress: raw.progress && typeof raw.progress === "object" ? { ...raw.progress } : {},
      };
    }
  } catch { /* 저장소를 쓸 수 없으면 이번 방문 동안만 기억한다 */ }
  return { disabled: false, done: {}, progress: {} };
}

function savePersisted() {
  const { disabled, done, progress } = tutorialState;
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify({ disabled, done, progress }));
  } catch { /* 저장소를 쓸 수 없으면 이번 방문 동안만 기억한다 */ }
}

const initial = loadPersisted();

export const tutorialState = reactive({
  activeId: null,
  stepIndex: 0,
  /** 지금 단계의 조작을 해 보았는지 */
  actionDone: false,
  disabled: initial.disabled,
  done: initial.done,
  /** 도중에 멈춘 안내가 이어서 시작할 단계: { 안내 id: 단계 id }. 단계 순서가 바뀌어도 맞도록 번호 대신 id로 기억한다 */
  progress: initial.progress,
});

const idleBridge = () => ({
  ready: false,
  menuOpen: false,
  catalogOpen: false,
  hangarOpen: false,
  mapOpen: false,
  photoMode: false,
  inSpaceWarpReady: false,
  approachActive: false,
  descending: false,
  /** 지금 하고 있는 조작. 조종을 시작하지 않아 기체가 반응하지 않으면 켜지지 않는다 */
  thrusting: false,
  boosting: false,
  airborne: false,
  warping: false,
});

/** 오디세이의 비행 상태. OdysseyView가 채우고 안내가 읽는다 */
export const odysseyBridge = reactive(idleBridge());

export function resetOdysseyBridge() {
  Object.assign(odysseyBridge, idleBridge());
}

/**
 * 지금 화면에 맞는 안내 id. 띄울 것이 없으면 null.
 * @param {string} mode
 * @param {object} context 모드별 하위 상태
 * @param {{ preferMainIfUndone?: boolean }} options preferMainIfUndone: 기본 안내를 아직 마치지 않았으면 그것부터(자동 시작용)
 */
export function resolveModeTutorialId(mode, context = {}, { preferMainIfUndone = false } = {}) {
  return RESOLVERS[mode]?.({ odyssey: odysseyBridge, ...context }, {
    mainFirst: id => preferMainIfUndone && !isTutorialDone(id),
    paused: id => preferMainIfUndone && Boolean(tutorialState.progress[id]),
  }) ?? null;
}

export function isTutorialSupportedMode(mode) {
  return Boolean(TUTORIAL_MODE_LABELS[mode]);
}

export const activeScenario = computed(() => TUTORIAL_SCENARIOS[tutorialState.activeId] ?? null);
export const activeStep = computed(() => activeScenario.value?.steps[tutorialState.stepIndex] ?? null);
export const isTutorialActive = computed(() => Boolean(activeStep.value));

export function isTutorialDone(id) {
  return Boolean(tutorialState.done[id]);
}

function rememberStep(index = tutorialState.stepIndex) {
  const step = activeScenario.value?.steps[index];
  if (step) tutorialState.progress[tutorialState.activeId] = step.id;
  savePersisted();
}

function clearActive() {
  tutorialState.actionDone = false;
  tutorialState.activeId = null;
  tutorialState.stepIndex = 0;
}

/** 멈췄던 단계부터 시작한다. 다시 보기(force)는 처음부터 */
export function startTutorial(id, { force = false } = {}) {
  const scenario = TUTORIAL_SCENARIOS[id];
  if (!scenario) return false;
  if (!force && (tutorialState.disabled || tutorialState.done[id])) return false;
  tutorialState.actionDone = false;
  tutorialState.activeId = id;
  tutorialState.stepIndex = force ? 0 : Math.max(0, scenario.steps.findIndex(step => step.id === tutorialState.progress[id]));
  rememberStep();
  return true;
}

/** 다른 안내가 떠 있지 않을 때만 시작한다 */
export function tryStartTutorial(id) {
  return tutorialState.activeId ? false : startTutorial(id);
}

export function finishTutorial() {
  const id = tutorialState.activeId;
  clearActive();
  if (!id) return;
  tutorialState.done[id] = true;
  delete tutorialState.progress[id];
  savePersisted();
}

export function nextTutorialStep() {
  if (!activeScenario.value) return;
  if (tutorialState.stepIndex >= activeScenario.value.steps.length - 1) return finishTutorial();
  tutorialState.actionDone = false;
  tutorialState.stepIndex += 1;
  rememberStep();
}

export function prevTutorialStep() {
  if (tutorialState.stepIndex <= 0) return;
  tutorialState.actionDone = false;
  tutorialState.stepIndex -= 1;
  rememberStep();
}

/** 단계의 조작을 해 보았을 때. 다음 단계로 넘기는 일은 안내 카드가 한다 */
export function completeTutorialAction(actionName) {
  const step = activeStep.value;
  if (!step || step.action !== actionName) return false;
  if (step.finishOnAction) {
    finishTutorial();
    return true;
  }
  if (tutorialState.actionDone) return false;
  tutorialState.actionDone = true;
  return true;
}

/**
 * 다른 화면으로 넘어갈 때 멈춘다. 돌아오면 멈춘 단계부터 잇는다.
 * advance: 멈춘 단계를 이미 마쳤으므로 그다음 단계부터 잇는다.
 */
export function pauseTutorial({ advance = false } = {}) {
  if (!activeScenario.value) return;
  const passed = advance || tutorialState.actionDone;
  if (passed && tutorialState.stepIndex >= activeScenario.value.steps.length - 1) return finishTutorial();
  rememberStep(tutorialState.stepIndex + (passed ? 1 : 0));
  clearActive();
}

export function setTutorialsDisabled(disabled) {
  tutorialState.disabled = Boolean(disabled);
  if (tutorialState.disabled) clearActive();
  savePersisted();
}

/** 본 기록을 지워 처음 쓰는 것처럼 되돌린다 */
export function resetTutorials() {
  clearActive();
  Object.assign(tutorialState, { disabled: false, done: {}, progress: {} });
  savePersisted();
}

/** 지금 화면의 안내를 처음부터 다시 본다. 자동 안내를 꺼 두었어도 띄우고, 꺼 둔 설정은 그대로 둔다 */
export function replayModeTutorial(mode, context = {}) {
  return startTutorial(resolveModeTutorialId(mode, context), { force: true });
}
