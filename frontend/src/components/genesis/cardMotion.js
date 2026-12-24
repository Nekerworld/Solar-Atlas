import { onBeforeUnmount, onMounted, ref } from "vue";

// 카드 그림의 움직임 도우미.
// 한 번 일어나는 과정은 카드 진행 p(0–1)로, 끝없이 되풀이되는 움직임(자전·공전)만 useCardClock의 초로 그린다.
export const clamp01 = x => Math.min(1, Math.max(0, x));
export const mix = (a, b, k) => a + (b - a) * k;
// p가 a에서 b로 가는 동안 0 → 1 (양 끝은 부드럽게)
export const seg = (p, a, b) => { const t = clamp01((p - a) / (b - a)); return t * t * (3 - 2 * t); };
export const polyline = pts => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
// 꺾은선 위에서 전체 길이의 k(0–1)만큼 간 점과, 거기까지의 경로
export function along(pts, k) {
  const len = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  let left = len.reduce((a, b) => a + b, 0) * clamp01(k);
  const done = [pts[0]];
  for (let i = 0; i < len.length; i++) {
    if (left <= len[i]) { const f = len[i] ? left / len[i] : 0; done.push([mix(pts[i][0], pts[i + 1][0], f), mix(pts[i][1], pts[i + 1][1], f)]); break; }
    left -= len[i]; done.push(pts[i + 1]);
  }
  return { at: done.at(-1), path: polyline(done) };
}

// 카드가 떠 있는 동안 흐르는 초. 움직임 줄이기 설정이면 0에 멈춘다
export function useCardClock() {
  const t = ref(0);
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return t;
  let raf = 0, t0 = null;
  const step = now => { t0 ??= now; t.value = (now - t0) / 1000; raf = requestAnimationFrame(step); };
  onMounted(() => { raf = requestAnimationFrame(step); });
  onBeforeUnmount(() => cancelAnimationFrame(raf));
  return t;
}
