import { waitModeReady } from "./modeReady";
import { isSuperLowQuality, preferences } from "../data/preferences";
import { plannerContext } from "../data/viewMode";
import { cancelUniverseFlight, flyUniverse } from "./universeFlight";
// 떠나는 화면은 목적지 연출이 끝난 뒤 제거하고,
// Planetarium의 천구는 별도 렌더러에서 같은 타이밍으로 유지하거나 숨긴다.

import { animateAtlas, atlasReady, showAtlas } from "./atlasSky";

export const DIVE_MS = 1700;
export const IRIS_MS = 700;
export const PLANNER_MS = 520;
const FLIGHT_MS = 760; // 유니버스 카메라가 움직이는 전환은 움직임이 읽히도록 조금 길다
export const ASCEND_MS = 1400;
export const CLOCK_JUMP_MS = 1600;
const FADE_MS = 200;

/** 유니버스와 두 화면 사이의 전환 길이. */
const modeMs = (from, to) => (from === "solar" || to === "solar") && from !== "planner" && to !== "planner" ? FLIGHT_MS : PLANNER_MS;
/** 플라네타리움이 지금 서 있는(또는 서려는) 천체 id */
const observerBody = () => plannerContext.plan?.observerBody || "earth";

let overlay = null;
let animations = [];
let jumpToken = 0;
let hideTimer = 0;
let visualRevision = 0;
let groundEntryRevision = 0;

export function reducedMotion() {
  // 초저사양(super-low)에서는 모드 전환 애니메이션을 단축해 전환 스터터를 줄인다.
  if (preferences.reduceMotion || isSuperLowQuality()) return true;
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** 모드 스위치의 아이콘 이동에 사용하는 화면 전환 길이. */
export function modeTransitionMs(from, to) {
  if (to === "ground") {
    if (!atlasReady()) return 0;
    if (reducedMotion()) return FADE_MS;
    return from === "solar" ? DIVE_MS : IRIS_MS;
  }
  if (from === "ground" && to === "solar") return groundLeaveMs({ to });
  return reducedMotion() ? FADE_MS : modeMs(from, to);
}

/** 지상 화면이 떠날 때 천구를 계속 보여 줘야 하는 시간(ms). 연출이 없으면 0. */
export function groundLeaveMs({ to }) {
  if (!atlasReady() || (!to || to === "ground")) return 0;
  if (reducedMotion()) return FADE_MS;
  return to === "solar" ? ASCEND_MS : PLANNER_MS;
}

/** 플래너가 지상으로 가며 떠날 때, 하늘이 열리는 동안 플래너를 남겨 둘 시간(ms). */
export function plannerHoldMs() {
  if (!atlasReady()) return 0;
  return reducedMotion() ? FADE_MS : IRIS_MS;
}

/**
 * 천구를 숨긴다. 떠나는 연출이 있으면(ms > 0) 그 연출이 끝나는 대로 leaveGround가 숨기고, 여기서는 훅이 불리지 않은
 * 경우를 대비한 안전장치만 건다(연출이 끝나기 전에 숨기면 플래너·태양계가 열리는 사이 하늘이 먼저 사라진다).
 */
export function hideAtlasAfter(ms) {
  clearTimeout(hideTimer);
  if (ms > 0) hideTimer = setTimeout(() => showAtlas(false), ms + GATE_TIMEOUT_MS + 1000);
  else showAtlas(false);
}

/** 대기 중인 천구 숨김을 취소한다(지상 화면이 다시 열렸을 때). */
export function cancelAtlasHide() {
  clearTimeout(hideTimer);
}

/** 천구를 지금 바로 숨긴다. 연출이 걸어 둔 것을 걷어 내기 전에 불러야, 걷는 순간 하늘이 잠깐 다시 보이지 않는다. */
function hideAtlasNow() {
  clearTimeout(hideTimer);
  showAtlas(false);
}

// 지상에서 플래너로 갈 때는 두 훅(지상이 떠나는 훅, 플래너가 열리는 훅)이 서로를 기다려야 한다.
// 지상은 플래너가 다 열린 뒤에 사라지고, 플래너는 지상이 완전히 사라진 뒤에 제자리(z-index)로 돌아간다.
// 고정 시간으로 맞추면 프레임이 늦는 기기에서 어긋나 지상 화면이 잠깐 비친다. 전환 번호별로 문을 만든다.
const gates = new Map();
function gate(key) {
  let found = gates.get(key);
  if (!found) {
    let open;
    const promise = new Promise((resolve) => { open = resolve; });
    found = { promise, open };
    gates.set(key, found);
  }
  return found;
}
const GATE_TIMEOUT_MS = 5000;
const waitGate = (key) => Promise.race([gate(key).promise, new Promise((resolve) => setTimeout(resolve, GATE_TIMEOUT_MS))]);

function track(animation) {
  if (animation) animations.push(animation);
  return animation;
}

function makeOverlay() {
  overlay?.remove();
  overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.modeTransition = "";
  overlay.style.cssText = "position:fixed;inset:0;z-index:300;pointer-events:auto;overflow:hidden;";
  document.body.appendChild(overlay);
  return overlay;
}

/** 연출이 걸어 둔 애니메이션과 덮개를 걷어 낸다(시계 점프는 건드리지 않는다). */
function clearVisuals() {
  visualRevision += 1;
  cancelUniverseFlight();
  for (const animation of animations) animation.cancel();
  animations = [];
  overlay?.remove();
  overlay = null;
}

/** 진행 중인 연출과 시계 점프를 멈추고 덮개를 치운다. */
export function cancelGroundEntry() {
  jumpToken += 1;
  clearVisuals();
}

function settled(list) {
  return Promise.allSettled(list.filter(Boolean).map((animation) => animation.finished));
}

function fade(target, from, to) {
  return track(target.animate([{ opacity: from }, { opacity: to }], { duration: FADE_MS, fill: "forwards" }));
}

function glowLayer(cover, duration, register = track) {
  const glow = document.createElement("div");
  glow.style.cssText = "position:absolute;left:50%;top:50%;width:140vmax;height:140vmax;margin:-70vmax 0 0 -70vmax;border-radius:50%;"
    + "background:radial-gradient(circle,#fffffff0 0%,#a9d4ffa6 18%,#4f86e659 38%,#14327800 62%);opacity:0;will-change:transform,opacity;";
  cover.appendChild(glow);
  return register(glow.animate(
    [{ transform: "scale(0.05)", opacity: 0 }, { transform: "scale(0.55)", opacity: 0.95, offset: 0.42 }, { transform: "scale(1.15)", opacity: 0 }],
    { duration, easing: "ease-in-out" },
  ));
}

export async function playSpaceZoom(viewport, outward, switchView, signal) {
  const cover = document.createElement("div");
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = "position:absolute;inset:0;z-index:5;pointer-events:auto;overflow:hidden;background:#070d19;opacity:0";
  viewport.appendChild(cover);
  const elements = [...viewport.children].filter(element => element !== cover);
  const animations = [];
  const register = animation => { animations.push(animation); return animation; };
  const cancel = () => { for (const animation of animations) animation.cancel(); };
  const reduced = reducedMotion();
  const phase = reduced ? FADE_MS / 2 : 430;
  const startScale = outward ? 0.72 : 1.55;
  const endScale = outward ? 1.55 : 0.72;
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (!reduced) glowLayer(cover, phase * 2, register);
    const fadeOut = register(cover.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: phase, easing: "ease-in", fill: "forwards" }));
    const outgoing = reduced ? [] : elements.map(element => register(element.animate(
      [{ transform: "scale(1)" }, { transform: `scale(${startScale})` }],
      { duration: phase, easing: "cubic-bezier(.5,0,.9,.4)", fill: "forwards" },
    )));
    await fadeOut.finished;
    if (signal.aborted || switchView() === false) return;
    for (const animation of outgoing) animation.cancel();
    if (!reduced) for (const element of elements) register(element.animate(
      [{ transform: `scale(${endScale})` }, { transform: "scale(1)" }],
      { duration: phase, easing: "cubic-bezier(.1,.55,.3,1)", fill: "both" },
    ));
    await register(cover.animate([{ opacity: 1 }, { opacity: 0 }],
      { duration: phase, easing: "ease-out", fill: "forwards" })).finished;
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    cover.remove();
  }
}

// ── 공통 규칙: 떠나는 UI가 먼저 사라지고 → 장면이 움직이고 → 새 화면이 뜬 뒤 새 UI가 나타난다 ──
// 여러 효과를 겹치지 않는다. 브라우저 합성만 쓰는 투명도·크기와 유니버스 카메라(universeFlight)로만 만든다.

const UI_OUT_MS = 160;
const UI_IN_MS = 260;
const EASE_OUT = "cubic-bezier(.22,.68,.24,1)";

/** 모드 화면에서 장면(캔버스) 위에 얹힌 UI. 플래너는 화면 전체가 UI다. */
const modeUi = {
  solar: ".application-shell > :not(.solar-viewport), .solar-viewport > .body-labels",
  ground: ".ground-view",
  odyssey: ".odyssey-view > :not(.flight-canvas)",
  genesis: ".genesis-ui",
  sandbox: ".sandbox-ui",
  chronicle: ".chronicle-ui",
};
const uiOf = (mode) => modeUi[mode] ? document.querySelectorAll(modeUi[mode]) : [];

function hideUi(mode, duration = UI_OUT_MS) {
  return [...uiOf(mode)].map((element) => track(element.animate([{ opacity: 0 }], { duration, fill: "forwards" })));
}

/** 원래 투명도(예: 흐린 이름표)로 돌아오도록 시작 값만 정한다. */
function showUi(mode, delay) {
  return [...uiOf(mode)].map((element) => track(element.animate([{ opacity: 0 }, {}], { duration: UI_IN_MS, delay, fill: "backwards" })));
}

/** 유니버스가 끼지 않는 전환에서 두 화면을 이어 주는 별 흐름. 그림 한 장을 키우기만 해 가볍다. */
function starDrift(cover, duration) {
  const stars = document.createElement("div");
  stars.style.cssText = "position:absolute;inset:-10%;opacity:0;will-change:transform,opacity;background:"
    + [[12, 24], [31, 71], [44, 16], [58, 83], [69, 37], [83, 62], [91, 14], [22, 48], [76, 90], [6, 80]]
      .map(([x, y], i) => `radial-gradient(${i % 3 ? 1.2 : 1.8}px ${i % 3 ? 1.2 : 1.8}px at ${x}% ${y}%,#e8efff,transparent)`).join(",");
  cover.append(stars);
  return track(stars.animate(
    [{ opacity: 0, transform: "scale(1)" }, { opacity: .9, offset: .45 }, { opacity: 0, transform: "scale(1.5)" }],
    { duration, easing: "ease-in" },
  ));
}

function animateMode(element, { duration }, from, to, leaving) {
  const cover = makeOverlay();
  const scene = leaving ? to : from;
  const other = leaving ? from : to;
  const list = [...hideUi(from)];
  const delay = UI_OUT_MS / 2;
  const flight = scene === "solar" ? flyUniverse({ move: other, ms: duration, reverse: leaving }) : null;
  if (scene !== "solar") list.push(starDrift(cover, duration));
  if (leaving) {
    list.push(track(element.animate([{ opacity: 1 }, { opacity: 0 }], { delay, duration: duration - delay, easing: EASE_OUT, fill: "both" })));
    list.push(...showUi("solar", duration - UI_IN_MS));
  } else {
    // 장면이 먼저 움직이는 것이 보이도록 새 화면은 중간부터 드러난다
    const start = flight ? duration * .4 : delay;
    list.push(track(element.animate([{ opacity: 0 }, { opacity: 1 }], { delay: start, duration: duration - start, easing: "ease-out", fill: "both" })));
    list.push(...showUi(to, duration - UI_IN_MS / 2));
  }
  return Promise.all([flight, settled(list)]);
}

// ── 지상 모드로 들어올 때 ────────────────────────────────────────────

// 대기가 있는 천체는 지표에 닿을 무렵 대기 색이 화면을 옅게 덮는다
const HAZE = { earth: "#5f8fc4", mars: "#a8714d", venus: "#c49a5c", titan: "#a8763a" };

function hazeLayer(cover, body) {
  const layer = document.createElement("div");
  layer.style.cssText = `position:absolute;inset:0;opacity:0;will-change:opacity;background:linear-gradient(transparent 5%,${HAZE[body] ?? "#05070c"} 85%)`;
  cover.append(layer);
  return layer;
}

/** 천체 지표로 내려가는 동안 하늘을 열 준비가 되면(진행률 mark) 이행하고, 비행을 못 하면 바로 이행한다. */
function descend(body, reverse, mark) {
  let reached;
  const ready = new Promise((resolve) => { reached = resolve; });
  const flight = flyUniverse({
    body, reverse, ms: reverse ? ASCEND_MS - 200 : DIVE_MS - 400,
    onMark: (progress) => { if (progress >= mark) reached(); },
  });
  if (!flight) reached();
  // 비행이 도중에 끝나거나 화면이 가려져 프레임이 멈춰도 하늘은 열려야 한다
  flight?.then(reached);
  setTimeout(reached, DIVE_MS * 2);
  return { flight, ready };
}

async function dive(root) {
  const revision = visualRevision;
  const cover = makeOverlay();
  const body = observerBody();
  const sky = track(animateAtlas([{ opacity: 0 }, { opacity: 0 }], { duration: 60_000, fill: "both" }));
  if (root) track(root.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 60_000, fill: "both" }));
  hideUi("solar");
  const { flight, ready } = descend(body, false, .7);
  const haze = hazeLayer(cover, body);
  if (flight) track(haze.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: .75 }], { duration: DIVE_MS - 400, fill: "forwards" }));
  await ready;
  if (revision !== visualRevision) return;
  const opening = track(animateAtlas(
    [{ opacity: 0, transform: flight ? "translateY(5%)" : "none" }, { opacity: 1, transform: "none" }],
    { duration: 480, easing: EASE_OUT, fill: "both" },
  ));
  sky?.cancel();
  const list = [opening, track(haze.animate([{ opacity: 0 }], { duration: 480, fill: "forwards" }))];
  if (root) list.push(track(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: UI_IN_MS, delay: 320, fill: "both" })));
  await Promise.all([flight, settled(list)]);
}

function openSky(root, from) {
  const cover = makeOverlay();
  const sky = track(animateAtlas([{ opacity: 0 }, { opacity: 1 }],
    { delay: UI_OUT_MS, duration: IRIS_MS - UI_OUT_MS, easing: "ease-out", fill: "backwards" }));
  const chrome = track(root?.animate([{ opacity: 0 }, { opacity: 1 }],
    { delay: IRIS_MS - UI_IN_MS, duration: UI_IN_MS, fill: "backwards" }));
  return settled([sky, chrome, starDrift(cover, IRIS_MS), ...hideUi(from)]);
}

/**
 * 지상 모드에 들어오는 연출을 재생한다. 천구를 보이게 한 직후(같은 틱)에 불러야 첫 프레임이 깜빡이지 않는다.
 *
 * @param {{from: string, root: HTMLElement|null}} options
 * @returns {Promise<void>} 연출이 끝나면(연출이 없으면 바로) 이행
 */
export async function playGroundEntry({ from, root }) {
  groundEntryRevision += 1;
  clearVisuals();
  if (!atlasReady() || (!from || from === "ground")) return;
  const revision = visualRevision;
  if (reducedMotion()) {
    await settled([track(animateAtlas([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, fill: "backwards" }))]);
  } else {
    await (from === "solar" ? dive(root) : openSky(root, from));
  }
  if (revision === visualRevision) clearVisuals();
}

// ── 지상 모드에서 나갈 때 ────────────────────────────────────────────

async function ascend(root) {
  const cover = makeOverlay();
  const body = observerBody();
  if (root) track(root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: UI_OUT_MS, fill: "forwards" }));
  const { flight } = descend(body, true, 1);
  const haze = hazeLayer(cover, body);
  const list = [
    track(animateAtlas([{ opacity: 1, transform: "none" }, { opacity: 0, transform: flight ? "translateY(5%)" : "none" }],
      { delay: UI_OUT_MS, duration: 420, easing: "ease-in", fill: "both" })),
    ...showUi("solar", ASCEND_MS - UI_IN_MS),
  ];
  if (flight) list.push(track(haze.animate([{ opacity: 0 }, { opacity: .6, offset: .35 }, { opacity: 0 }], { duration: 1000 })));
  await Promise.all([flight, settled(list)]);
}

/**
 * 지상 화면이 떠나는 동안 붙잡아 둘 때 쓴다(Transition의 leave 훅). 태양계로 가면 올라가는 연출을 하고, 플래너로 가면
 * 플래너가 위에서 열리는 동안 그대로 남아 있는다.
 *
 * @param {HTMLElement} element 지상 화면의 루트
 * @param {() => void} done
 * @param {{to: string}} transition
 */
export async function leaveGround(element, done, transition) {
  const covered = transition.to !== "solar" && transition.to !== "ground";
  const entryRevision = groundEntryRevision;
  const revision = visualRevision;
  const wait = groundLeaveMs(transition);
  if (!wait) {
    done();
    if (covered) gate(`${transition.id}:gone`).open();
    return;
  }
  element.setAttribute("inert", "");
  if (covered) {
    // 플래너가 위에서 다 열릴 때까지 그대로 둔다(열리는 시간이 기기마다 다르다).
    await waitGate(`${transition.id}:opened`);
  } else if (!reducedMotion()) {
    await ascend(element);
  } else {
    await settled([fade(element, 1, 0)]);
  }
  if (entryRevision === groundEntryRevision) hideAtlasNow(); // 걷어 내기 전에 먼저 숨긴다
  if (!covered && revision === visualRevision) clearVisuals();
  done();
  if (covered) gate(`${transition.id}:gone`).open();
}

// ── 플래너가 열리고 닫힐 때 ──────────────────────────────────────────

const READY_SIGNAL_MODES = new Set(["sandbox"]);
// 화면 쪽에서 신호를 주지 않는 무거운 화면은 프레임이 안정될 때까지 기다린다.
// (오디세이: 진입 직후 300~440ms짜리 초기화가 두 번 이어져 연출이 통째로 씹혔다. 제네시스: 첫 장면 생성에 약 275ms)
const CALM_MODES = new Set(["odyssey", "genesis"]);

/** 매끄러운 프레임(34ms 미만 간격)이 frames번 이어지거나 timeout(ms)이 지나면 이행한다. */
function waitCalmFrames(frames = 8, timeout = 2500) {
  return new Promise((resolve) => {
    const start = performance.now();
    let last = start;
    let calm = 0;
    function check(now) {
      calm = now - last < 34 ? calm + 1 : 0;
      last = now;
      if (calm >= frames || now - start > timeout) resolve();
      else requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  });
}

/** 새 화면을 위에 올려 이전 화면과 모드별 연출을 재생한다. */
export async function enterMode(element, done, { id, from, to }) {
  const motion = { duration: modeMs(from, to) };
  clearVisuals();
  const revision = visualRevision;
  element.style.zIndex = "200"; // 지상 천구(70)와 지상 화면(80) 위로
  // 첫 렌더가 무거운 화면은 첫 프레임을 그린 뒤에 연출을 시작한다(그동안은 숨기고, 떠나는 화면이 그대로 보인다)
  if (READY_SIGNAL_MODES.has(to) || CALM_MODES.has(to)) {
    element.style.opacity = "0";
    await (READY_SIGNAL_MODES.has(to) ? waitModeReady(to) : waitCalmFrames());
    element.style.opacity = "";
  }
  if (reducedMotion()) {
    await settled([track(element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS }))]);
  } else {
    await animateMode(element, motion, from, to, false);
  }
  if (from && from !== "solar") {
    // Keep the entering view above the outgoing view until its leave hook removes it.
    gate(`${id}:opened`).open();
    await waitGate(`${id}:gone`);
    gates.delete(`${id}:opened`);
    gates.delete(`${id}:gone`);
  }
  if (revision === visualRevision) clearVisuals();
  element.style.zIndex = "";
  done();
}

/**
 * 떠나는 화면은 새 화면의 연출이 끝날 때까지 유지한다. Universe로 돌아가면 떠나는 화면이 직접 전환을 재생한다.
 */
export async function leavePlanner(element, done, { id, from, to }) {
  const motion = { duration: modeMs(from, to) };
  if (to !== "solar" && to !== "ground") {
    element.setAttribute("inert", "");
    await waitGate(`${id}:opened`);
    done();
    gate(`${id}:gone`).open();
    return;
  }
  if (to === "ground") {
    const wait = plannerHoldMs();
    if (!wait) {
      done();
      return;
    }
    element.setAttribute("inert", "");
    await new Promise((resolve) => setTimeout(resolve, wait + 50));
    done();
    return;
  }
  if (to !== "solar") {
    done();
    return;
  }
  clearVisuals();
  const revision = visualRevision;
  element.setAttribute("inert", "");
  if (reducedMotion()) {
    await settled([fade(element, 1, 0)]);
  } else {
    await animateMode(element, motion, from, to, true);
  }
  if (revision === visualRevision) clearVisuals();
  done();
}

export const leaveOdyssey = leavePlanner;

/**
 * 시각을 from에서 to까지 빠르게 흘려 보낸다(처음과 끝은 천천히, 가운데는 빠르게). 끝에는 정확히 to를 알린다.
 *
 * @param {{from: number, to: number, ms?: number, onFrame: (at: Date) => void}} options 시각은 ms 단위 에포크
 * @returns {Promise<boolean>} 끝까지 갔으면 true, 도중에 취소되면 false
 */
export function runClockJump({ from, to, ms = CLOCK_JUMP_MS, onFrame }) {
  const token = ++jumpToken;
  return new Promise((resolve) => {
    const started = performance.now();
    function step(now) {
      if (token !== jumpToken) {
        resolve(false);
        return;
      }
      const progress = Math.min(1, (now - started) / ms);
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - ((-2 * progress + 2) ** 3) / 2;
      onFrame(new Date(from + ((to - from) * eased)));
      if (progress >= 1) resolve(true);
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
}
