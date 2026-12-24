import { shallowRef } from "vue";

// 공용 토스트: 화면 아래 가운데에 짧은 안내를 띄운다(즐겨찾기 등 결과가 눈에 잘 안 보이는 동작의 피드백).
// 같은 시간에 하나만 보인다. 새 안내가 오면 앞의 것을 바꾼다.
export const toast = shallowRef(null); // { id, text, tone }
let timer = 0;
let serial = 0;

export function showToast(text, { tone = "info", duration = 2600 } = {}) {
  clearTimeout(timer);
  toast.value = { id: ++serial, text, tone };
  timer = setTimeout(() => { toast.value = null; }, duration);
}
