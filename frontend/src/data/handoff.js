// 모드 사이 이동 규격: openMode(mode, handoff)로 다음 모드에 넘길 값을 맡기고, 그 모드가 consumeHandoff(mode)로 한 번 꺼내 쓴다.
// handoff.from(출발 모드)과 handoff.returnLabel이 있으면 도착 모드에 "← 이전 모드로" 칩이 뜨고, 누르면 handoff.back(있으면)으로 돌아간다.
import { reactive, ref, watch } from "vue";
import { chronicleTarget, plannerContext, setView, viewMode } from "./viewMode";

// 기존 모드들이 이미 읽고 있는 진입 값으로 옮겨 주는 어댑터(그 모드는 바꾸지 않아도 된다)
const ADAPTERS = {
  ground: h => { if (h.plan) plannerContext.plan = h.plan; },
  chronicle: h => { if (h.target) chronicleTarget.value = h.target; },
};

const pending = reactive({});
export const returnTrip = ref(null); // { from, to, label, back }

export const MODE_LABELS = {
  solar: "유니버스", planner: "플래너", ground: "플라네타리움", odyssey: "오디세이",
  genesis: "제네시스", sandbox: "샌드박스", chronicle: "크로니클",
};

// "크로니클로", "플라네타리움으로": 받침(ㄹ 제외)이 있으면 '으로'
export function toward(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const jong = code >= 0 && code < 11172 ? code % 28 : 0;
  return `${word}${jong && jong !== 8 ? "으로" : "로"}`;
}

export function openMode(mode, handoff = {}) {
  pending[mode] = handoff;
  ADAPTERS[mode]?.(handoff);
  // 모드 사이 "돌아가기" 칩은 쓰지 않는다
  returnTrip.value = null;
  setView(mode);
}

export function consumeHandoff(mode) {
  const value = pending[mode] ?? null;
  delete pending[mode];
  return value;
}
export const peekHandoff = mode => pending[mode] ?? null;

export function goBack() {
  const trip = returnTrip.value;
  if (!trip) return;
  returnTrip.value = null;
  if (trip.back) trip.back();
  else setView(trip.from);
}

// 다른 모드로 옮겨 가면 칩은 사라진다
watch(viewMode, mode => {
  if (returnTrip.value && mode !== returnTrip.value.to) returnTrip.value = null;
});
