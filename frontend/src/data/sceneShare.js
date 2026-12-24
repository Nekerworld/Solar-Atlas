import { ref, shallowRef } from "vue";
import { captureRendererFrame } from "./debugMetrics";
import { openFlightTo } from "./modeLinks";
import { showSolar, store } from "./store";
import { SOLAR_SYSTEM_ID } from "./universeCatalog";
import { openChronicle, openGenesis, openGround, plannerContext, setView, viewMode } from "./viewMode";
import { captureAtlasSky } from "../scene/atlasSky";

// Constellation 장면 공유: 어느 모드에서든 지금 화면을 찍고, 그 장면을 다시 열 상태(scene)를 함께 저장한다.
// 플라네타리움은 기존처럼 하늘 상태(sky)를 쓰고, 나머지 모드는 각 화면이 registerScene으로 상태를 알려 준다.

export const SCENE_MODES = {
  ground: { label: "Planetarium", renderer: null },
  solar: { label: "Universe", renderer: "유니버스" },
  odyssey: { label: "Odyssey", renderer: "오디세이" },
  genesis: { label: "Genesis", renderer: "제네시스" },
  sandbox: { label: "Sandbox", renderer: "샌드박스" },
  chronicle: { label: "Chronicle", renderer: "크로니클 무대" },
};
export const canShareScene = mode => mode in SCENE_MODES;

const providers = new Map();
/** 화면이 열려 있는 동안 지금 장면 상태를 돌려줄 함수를 등록한다. 해제 함수를 돌려준다. */
export function registerScene(mode, provider) {
  providers.set(mode, provider);
  return () => { if (providers.get(mode) === provider) providers.delete(mode); };
}

/** "이 장면에서 출발": 열어 둔 원본 게시물. 이 상태에서 찍어 올리면 리믹스로 이어진다. */
export const remixSource = shallowRef(null);
/** 샌드박스가 열리면서 불러올 레시피(샌드박스 파일과 같은 스냅숏) */
export const sandboxRecipeRequest = ref(null);

function universeScene() {
  const { spaceId, selectedId } = store.universe;
  const focusedBody = store.userSettings.focusedBody;
  const inSolar = spaceId === SOLAR_SYSTEM_ID && (!selectedId || selectedId === SOLAR_SYSTEM_ID);
  return {
    scene: { spaceId, selectedId, focusedBody },
    subject: inSolar ? (focusedBody ? `sol:${focusedBody}` : "") : selectedId ?? "",
  };
}

function subjectOf(mode, scene) {
  if (mode === "odyssey") return scene.lock?.startsWith("sol:") ? scene.lock : "";
  return "";
}

const toBlob = canvas => new Promise((resolve, reject) =>
  canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("사진을 만들지 못했습니다."))), "image/jpeg", 0.9));

/** 지금 모드의 화면을 찍는다 → { image, mode, sky?, scene?, subject, plan?, parent? } */
export async function captureScene() {
  const mode = viewMode.value;
  if (!canShareScene(mode)) throw new Error("이 화면은 아직 장면을 공유할 수 없어요.");
  const extra = {};
  if (remixSource.value) extra.parent = remixSource.value;
  if (mode === "ground") {
    const { image, sky } = await captureAtlasSky();
    const plan = plannerContext.plan;
    if (store.planner.groundPlan && plan?.targetName) {
      extra.plan = { target: plan.targetName, start: plan.start ?? undefined, place: plan.placeName ?? "" };
    }
    return { image, mode, sky, subject: sky.subject ?? "", ...extra };
  }
  let scene;
  let subject = "";
  if (mode === "solar") ({ scene, subject } = universeScene());
  else {
    scene = providers.get(mode)?.();
    if (!scene) throw new Error(mode === "chronicle" ? "임무 3D 재현을 연 뒤 촬영해 주세요." : "화면이 준비된 뒤 촬영해 주세요.");
    subject = subjectOf(mode, scene);
  }
  const canvas = await captureRendererFrame(SCENE_MODES[mode].renderer);
  return { image: await toBlob(canvas), mode, scene, subject, ...extra };
}

/** 게시물의 장면을 그 모드에서 다시 연다. remix면 이후 촬영이 이 게시물의 리믹스가 된다. */
export function restoreScene(post, { remix = false } = {}) {
  remixSource.value = remix ? { id: post.id, title: post.title } : null;
  const { mode, sky, scene } = post;
  // 직접 찍은 사진은 EXIF로 연결한 그날 밤 하늘을 플라네타리움에서 연다
  if (mode === "ground" || !mode || (mode === "photo" && sky)) {
    openGround({ observerBody: sky.body, latitude: sky.lat, longitude: sky.lon, start: new Date(sky.timeMs).toISOString(), sharedSky: sky });
  } else if (mode === "solar") {
    showSolar();
    store.universe.focusRequest = !scene.selectedId || scene.selectedId === SOLAR_SYSTEM_ID || scene.spaceId === SOLAR_SYSTEM_ID && scene.selectedId === scene.spaceId
      ? { solarBody: scene.focusedBody, afterModeReturn: true }
      : { id: scene.selectedId, adjustZoom: true, afterModeReturn: true };
  } else if (mode === "genesis") {
    openGenesis({ mass: scene.mass, z: scene.z, ageGyr: scene.ageGyr, name: scene.name ?? null });
  } else if (mode === "sandbox") {
    sandboxRecipeRequest.value = scene;
    setView("sandbox");
  } else if (mode === "chronicle") {
    openChronicle({ missionId: scene.missionId, eventId: scene.chapterId ?? null });
  } else if (mode === "odyssey") {
    if (scene.lock?.startsWith("sol:")) openFlightTo(scene.lock.slice(4));
    else setView("odyssey");
  }
  return mode === "ground" || !mode || mode === "photo" ? "ground" : mode;
}
