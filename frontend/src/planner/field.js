// 현장 모드가 보여 줄 "지금"과 "다음", 준비물. 화면(PlannerField.vue)과 떼어 두고 단위 테스트로 확인한다.
const MINUTE = 60000;

/**
 * 지금 볼 대상과 다음 대상. phase는 before(시작 전), now(관측 중), between(다음 대상을 기다리는 중), after(끝남)다.
 * shown은 화면에 크게 보여 줄 대상, at은 그 대상의 방향을 계산할 시각이다. 아직 시작하지 않았으면 시작할 때의 방향을 보여 준다.
 */
export function fieldState(items, now) {
  const rows = items.map(item => ({ item, start: Date.parse(item.observation_start), end: Date.parse(item.observation_end) }))
    .sort((a, b) => a.start - b.start);
  const current = rows.find(row => row.start <= now && now < row.end) ?? null;
  const next = rows.find(row => row.start > now) ?? null;
  const phase = current ? "now" : !next ? "after" : next === rows[0] ? "before" : "between";
  const shown = current ?? next ?? rows.at(-1);
  return { phase, current, next, shown, at: current ? now : next ? next.start : shown.end };
}

/** 남은 시간. 분은 올림해서 "0분"이 나오지 않게 한다. */
export function leftText(ms) {
  const minutes = Math.ceil(ms / MINUTE);
  if (minutes < 60) return `${Math.max(1, minutes)}분`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours}시간 ${minutes % 60}분` : `${hours}시간`;
  return hours % 24 ? `${Math.floor(hours / 24)}일 ${hours % 24}시간` : `${hours / 24}일`;
}

const COMMON = [
  ["light", "붉은 손전등", "없으면 휴대폰 손전등에 붉은 비닐을 씌워요"],
  ["clothes", "한 겹 더 입을 옷", "가만히 있으면 생각보다 추워요"],
  ["battery", "보조 배터리", "추운 곳에서는 휴대폰이 빨리 꺼져요"],
];
const GEAR = {
  naked_eye: [["mat", "돗자리나 접이식 의자", "누워서 보면 목이 편해요"]],
  binocular: [["binocular", "쌍안경", "팔꿈치를 받치면 덜 흔들려요"], ["cloth", "렌즈 닦는 천", "이슬이 맺힐 수 있어요"]],
  telescope: [["telescope", "망원경과 받침대", "바깥 온도에 30분쯤 두면 더 또렷해요"], ["eyepiece", "접안렌즈", "낮은 배율부터 끼워요"],
    ["finder", "파인더 맞추기", "밝을 때 먼 건물로 미리 맞춰요"]],
  camera: [["camera", "카메라와 삼각대", "타이머나 리모컨으로 찍으면 덜 흔들려요"], ["card", "여분 배터리와 메모리 카드", "오래 노출하면 배터리가 빨리 닳아요"],
    ["cloth", "렌즈 닦는 천", "이슬이 맺힐 수 있어요"]],
};
/** 장비에 맞는 준비물 [id, 이름, 도움말] */
export const checklist = equipment => [...(GEAR[equipment] ?? GEAR.naked_eye), ...COMMON];

const CHECK_KEY = "atlas.planner.checklist";
const KEEP = 20;
const readChecks = () => {
  try { return JSON.parse(localStorage.getItem(CHECK_KEY) || "[]") ?? []; }
  catch { return []; }
};
/** 계획마다 챙긴 준비물을 이 브라우저에 기억한다. 최근 계획 20개만 남긴다. */
export const checkedItems = planId => readChecks().find(([id]) => id === planId)?.[1] ?? [];
export function saveChecked(planId, ids) {
  try { localStorage.setItem(CHECK_KEY, JSON.stringify([[planId, ids], ...readChecks().filter(([id]) => id !== planId)].slice(0, KEEP))); }
  catch { /* 저장 공간이 막혀 있으면 이번 화면에서만 표시한다. */ }
}
