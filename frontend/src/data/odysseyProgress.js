import { reactive, watch } from "vue";

// 오디세이 탐사 기록부: 천체별 발견·근접·착륙·스캔과 완료한 미션. 이 브라우저에만 저장된다.
const KEY = "solar-atlas:odyssey-progress:v1";
export const STAGES = ["discovered", "approached", "landed", "scanned"];

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { bodies: saved.bodies || {}, missions: saved.missions || {}, photos: saved.photos || 0 };
  } catch {
    return { bodies: {}, missions: {}, photos: 0 };
  }
}

export const odysseyProgress = reactive(load());
/** 계정 기록을 브라우저에 채운 뒤 다시 읽는다(로그인 화면 뒤에서 앱을 먼저 불러온 경우) */
export function reloadOdysseyProgress() { Object.assign(odysseyProgress, load()); }
watch(odysseyProgress, (value) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // 저장 공간이 없으면 이번 방문 동안만 기억한다
  }
}, { deep: true });

// 처음 이룬 단계면 true (알림을 띄우는 데 쓴다)
export function markBody(id, stage) {
  const entry = odysseyProgress.bodies[id] ||= {};
  if (entry[stage]) return false;
  entry[stage] = Date.now();
  // 착륙했으면 근접·발견도, 근접했으면 발견도 한 것
  if (stage === "landed") entry.approached ||= entry.landed;
  if (stage === "landed" || stage === "approached") entry.discovered ||= entry[stage];
  return true;
}

export function completeMission(id) {
  if (odysseyProgress.missions[id]) return false;
  odysseyProgress.missions[id] = Date.now();
  return true;
}

export function resetOdysseyProgress() {
  odysseyProgress.bodies = {};
  odysseyProgress.missions = {};
  odysseyProgress.photos = 0;
}
