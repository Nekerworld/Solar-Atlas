import { computed, watch } from "vue";
import { MODE_PATHS, router } from "../router";
import { startup } from "./startup";
import { openGround, setView, viewMode } from "./viewMode";
import { noteInterest } from "./interestTrail";
import { store } from "./store";

// 주소 ↔ 화면 동기화. 모든 이동은 history API로만 하고 페이지를 새로 불러오지 않으므로,
// 3D 장면·천구·준비해 둔 모드가 그대로 살아 있어 주소를 바꿔도 로딩 화면이 다시 뜨지 않는다.

/** 3D 화면 위에 다른 페이지(Constellation)가 덮여 있는가: 그동안 3D 렌더를 쉬게 한다. */
export const pageCovered = computed(() => Boolean(router.currentRoute.value.meta.page));
export const modePath = (mode = viewMode.value) => MODE_PATHS[mode] ?? MODE_PATHS.solar;

function applyMode(route) {
  const mode = route.meta.mode;
  if (!mode || mode === viewMode.value) return;
  if (mode === "ground") openGround(null);
  else setView(mode);
}

export function installAppRoute() {
  watch(() => store.userSettings.focusedBody, name => { if (name && viewMode.value === "solar") noteInterest(`sol:${name}`); });
  // 첫 화면 준비(로딩 화면)가 끝난 뒤에 주소의 모드로 들어간다.
  watch(() => [startup.loading, router.currentRoute.value], ([loading, route]) => {
    if (!loading) applyMode(route);
  }, { immediate: true });
  // 화면 안에서 모드를 바꾸면(모드 전환 버튼 등) 주소도 따라간다. 뒤로 가기로 이전 모드에 돌아갈 수 있다.
  watch(viewMode, mode => {
    const route = router.currentRoute.value;
    if (route.meta.codex || route.meta.page || route.meta.mode === mode) return;
    router.push({ path: modePath(mode), query: route.query });
  });
}

/** 덮어 연 화면(코덱스·Constellation)을 닫으며 지금 모드 주소로 돌아간다. 바로 전 기록이 그 모드면 뒤로 가기로 기록을 되돌린다. */
export function leaveToMode() {
  const target = modePath();
  if (router.options.history.state.back === target) router.back();
  else return router.replace(target);
}
