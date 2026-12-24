// 3D 앱 안에서 열린 Constellation만 쓰는 연결부. 단독 페이지에 3D 코드가 딸려 오지 않도록 동적으로 불러온다.
import { watch } from "vue";
import { leaveToMode, modePath } from "../data/appRoute";
import { canPlanObservation, openPlannerFor, showSolar, store, universeCatalog } from "../data/store";
import { kerbolSystem } from "../data/universeCatalog";
import { galacticLandmarks } from "../scene/galacticLandmarks";
import { restoreScene } from "../data/sceneShare";
import { escapeInterceptors, openChronicle, viewMode } from "../data/viewMode";
import { reducedMotion } from "../scene/viewTransitions";

/** Constellation이 떠 있는 동안 Esc가 아래 3D 화면의 설정 창을 열지 않게 막는다. */
export function holdEscape() {
  const swallow = () => true;
  escapeInterceptors.add(swallow);
  return () => escapeInterceptors.delete(swallow);
}

export const backToAtlas = () => leaveToMode();

// 모드 준비(첫 진입 로딩)가 끝나 화면이 바뀐 뒤에 주소를 옮긴다. 먼저 옮기면 주소가 빈 상태로 모드를 다시 연다.
function whenMode(mode, timeoutMs = 30000) {
  if (viewMode.value === mode) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(done, timeoutMs);
    const stop = watch(viewMode, value => { if (value === mode) done(); });
    function done() { clearTimeout(timer); stop(); resolve(); }
  });
}
async function goTo(router, mode) {
  await whenMode(mode);
  return router.push(modePath(mode));
}

/** 게시물의 장면을 그 모드에서 연다. remix면 이후 촬영이 이 게시물에서 출발한 리믹스가 된다. */
export async function openScene(router, post, options, photo) {
  const reveal = expandPhoto(photo);
  try { await goTo(router, restoreScene(post, options)); } finally { reveal?.(); }
}

/** 게시물 사진을 화면 전체로 키워 그 장면으로 들어가는 느낌을 준다. 돌려준 함수를 부르면 사진이 걷히며 장면이 드러난다. */
function expandPhoto(photo) {
  if (!photo?.complete || !photo.naturalWidth || reducedMotion()) return null;
  const box = photo.getBoundingClientRect();
  // object-fit: contain으로 남는 여백을 뺀 실제 사진 자리
  const fit = Math.min(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
  const width = photo.naturalWidth * fit;
  const height = photo.naturalHeight * fit;
  const x = box.left + box.width / 2 - innerWidth / 2;
  const y = box.top + box.height / 2 - innerHeight / 2;
  const cover = Math.max(innerWidth / width, innerHeight / height);
  const copy = new Image();
  copy.src = photo.currentSrc || photo.src;
  copy.alt = "";
  copy.style.cssText = `position:fixed;left:50%;top:50%;width:${width}px;height:${height}px;margin:${-height / 2}px 0 0 ${-width / 2}px;z-index:1100;pointer-events:none;will-change:transform,opacity`;
  document.body.append(copy);
  const grow = copy.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `scale(${cover})` }],
    { duration: 420, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
  return async () => {
    await grow.finished;
    await copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: "ease-out", fill: "forwards" }).finished;
    copy.remove();
  };
}

/** "나도 보러 가기": 그 천체의 관측 계획을 플래너에서 세운다. */
export function planFor(router, subject) {
  const name = subject?.startsWith("sol:") ? subject.slice(4) : null;
  if (!name || !canPlanObservation(name)) return false;
  openPlannerFor(name);
  void goTo(router, "planner");
  return true;
}
export const canPlan = subject => Boolean(subject?.startsWith("sol:") && canPlanObservation(subject.slice(4)));

/** 코덱스에서 그 천체를 연다(Constellation 위에 띄운다. 닫으면 Constellation으로 돌아온다). */
export function openCodex(router, id, title) {
  window.dispatchEvent(new CustomEvent("atlas:open-codex", { detail: { id, title } }));
}

/** 아틀라스 챗봇에 이 장면을 설명해 달라고 묻는다(챗봇이 있는 유니버스로 돌아가 질문을 보낸다). */
export async function askAbout(router, question) {
  const mode = ["solar", "ground", "chronicle"].includes(viewMode.value) ? viewMode.value : "solar";
  if (mode !== viewMode.value) { const { setView } = await import("../data/viewMode"); setView(mode); }
  await goTo(router, mode);
  // Constellation에서 바로 시작했으면 유니버스를 처음 불러오느라 챗봇이 한참 뒤에 뜬다:
  // 챗봇이 받았다고 답할 때까지(preventDefault) 다시 건넨다.
  let tries = 0;
  const send = () => {
    const taken = !window.dispatchEvent(new CustomEvent("atlas:ask", { cancelable: true, detail: { question } }));
    if (!taken && ++tries < 150) setTimeout(send, 400);
  };
  setTimeout(send, 400);
}

export function openMission(router, missionId) {
  openChronicle({ missionId });
  return goTo(router, "chronicle");
}

/** 천체 허브의 "우주에서 보기": 유니버스 모드에서 이 천체로 카메라를 옮길 수 있는가 */
export const canFocus = id => Boolean(id) && (id.startsWith("sol:") || universeCatalog.has(id) || galacticLandmarks.some(landmark => landmark.id === id));

/** 유니버스 모드로 가서 그 천체에 초점을 맞춘다(코덱스의 "유니버스 모드에서 보기"와 같은 요청). */
export function focusObject(router, id) {
  if (!canFocus(id)) return false;
  showSolar();
  store.universe.focusRequest = id.startsWith("sol:")
    ? { solarBody: id.slice(4), afterModeReturn: true }
    : { id, adjustZoom: true, enterSystem: id === kerbolSystem.id, afterModeReturn: true };
  void goTo(router, "solar");
  return true;
}
