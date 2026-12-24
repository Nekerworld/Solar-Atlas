import { onBeforeUnmount, ref } from "vue";

/** CSS 미디어 쿼리가 맞는지 반응형으로 */
export function useMediaQuery(query) {
  const list = matchMedia(query);
  const matches = ref(list.matches);
  const update = event => { matches.value = event.matches; };
  list.addEventListener("change", update);
  onBeforeUnmount(() => list.removeEventListener("change", update));
  return matches;
}
