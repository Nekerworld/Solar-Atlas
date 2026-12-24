import { computed, reactive, ref, watch } from "vue";
import { modeIsReady, prepareMode } from "./modePreparation";
import { isLowQuality } from "./preferences";
import { releaseAtlasNow } from "../scene/atlasSky";

// 다른 무거운 3D 모드로 들어갈 때 뒤에서 숨 쉬는 플라네타리움 천구 VRAM을 즉시 회수할 대상 목록
const HEAVY_3D_MODES = new Set(["odyssey", "genesis", "sandbox", "chronicle"]);

export const viewMode = ref("solar");
/** 지상(플라네타리움) 천구·크롬이 열리기 전에는 false — ChatDock 등도 같이 숨긴다. */
export const groundChromeReady = ref(true);
/** 플라네타리움 진입 연출이 끝나 천구가 화면을 다 덮었는가 — 그동안은 가려진 유니버스(태양계) 렌더를 멈춘다. */
export const groundCoversUniverse = ref(false);
export const sandboxCatalogTarget = ref(null);
const pendingUniverseReturn = ref(null);
export const atlasOpenRequested = ref(null);
export const universeNavigationLocked = computed(() =>
  viewMode.value !== "solar" || pendingUniverseReturn.value !== null);

export function finishUniverseReturn(id) {
  if (pendingUniverseReturn.value === id) pendingUniverseReturn.value = null;
}
export const plannerContext = reactive({
  selectedTargetId: null,
  targetRevision: 0,
  plan: null,
});

// 화면을 바꿀 때의 연출이 쓰는 정보: 어느 화면에서 어느 화면으로 가는지
export const viewTransition = { id: 0, from: "", to: "" };
let latestRequest = 0;

function commitView(next) {
  // 저사양에서 무거운 3D 모드로 전환하기 직전 숨겨진 플라네타리움 WebGL 컨텍스트를 먼저 비워 2GB VRAM 초과를 막는다.
  if (isLowQuality() && HEAVY_3D_MODES.has(next)) releaseAtlasNow();
  const from = viewMode.value;
  viewTransition.id += 1;
  viewTransition.from = from === next ? "" : from;
  viewTransition.to = next;
  pendingUniverseReturn.value = next === "solar" && from !== "solar" ? viewTransition.id : null;
  // 지상 진입 직후에는 GroundView가 천구를 연 뒤에야 크롬·채팅을 켠다.
  groundChromeReady.value = next !== "ground";
  groundCoversUniverse.value = false;
  viewMode.value = next;
}

export function setView(next) {
  const request = ++latestRequest;
  if (next === viewMode.value) return;
  if (modeIsReady(next)) {
    commitView(next);
    return;
  }

  prepareMode(next).then((ready) => {
    if (ready && request === latestRequest) commitView(next);
  });
}

export function openPlanner(targetId) {
  if (targetId !== undefined) {
    plannerContext.selectedTargetId = targetId;
    plannerContext.targetRevision++;
  }
  setView("planner");
}

export function openGround(plan = null) {
  plannerContext.plan = plan;
  setView("ground");
}

export function openSolar() {
  setView("solar");
}

export function openOdyssey() {
  setView("odyssey");
}

// Sandbox → Genesis: 이 별의 일생 보기 { mass, z, ageGyr }
export const genesisTarget = ref(null);
export function openGenesis(target = null) {
  genesisTarget.value = target;
  setView("genesis");
}

// Genesis → Sandbox: 이 별로 중력 실험 { mass, z, ageGyr }
export const sandboxStarTarget = ref(null);
export function openSandbox(target = null, star = null) {
  sandboxCatalogTarget.value = target;
  sandboxStarTarget.value = star;
  setView("sandbox");
}

/** 임무 무대처럼 전체 화면을 쓰는 동안 공통 UI(모드 전환·채팅·음악·도감·설정)를 숨긴다. */
export const chromeHidden = ref(false);
/** 공통 UI가 숨은 화면에서 Esc로 잠깐 꺼내 보인 상태(설정·모드 전환·음악·도감에 접근). */
export const chromePeek = ref(false);
/** Esc를 먼저 가로챌 화면별 처리(true를 돌려주면 그 화면이 Esc를 소비해 설정이 열리지 않는다). */
export const escapeInterceptors = new Set();
watch(chromeHidden, hidden => { if (!hidden) chromePeek.value = false; });
export const chronicleTarget = ref(null);
export function openChronicle(target = null) {
  chronicleTarget.value = target;
  setView("chronicle");
}

// 아틀라스가 '지금 보고 있는 것'으로 쓸 모드별 맥락. 각 화면이 자기 값을 채우고, 떠날 때 비운다.
// { name, id? }: id가 카탈로그에 있으면 item_id로, 없으면(별·별자리·발사체) 첨부 맥락으로 보낸다.
export const atlasContext = reactive({ ground: null, chronicle: null });

// 아틀라스 답변의 링크가 다른 화면에 보내는 선택 요청. 받는 화면이 처리한 뒤 비운다.
// ground: { label, id? } 천구에서 그 대상으로 시선 이동 · hangar: 발사체 이름(격납고에서 선택)
export const atlasLinkRequest = reactive({ ground: null, hangar: null });
