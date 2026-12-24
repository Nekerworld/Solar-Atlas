import { shallowRef } from "vue";

// 표면 지명 클릭 → 그 지명에 얽힌 크로니클 임무 콜아웃. el = 화면에 붙은 지명 라벨(콜아웃이 따라간다)
export const placeCallout = shallowRef(null);
export function showPlaceCallout(place, el) { placeCallout.value = { place, el }; }
export function closePlaceCallout() { placeCallout.value = null; }
