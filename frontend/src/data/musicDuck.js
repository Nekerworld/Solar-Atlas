// 배경음악 덕킹: 다른 연출이 음악을 잠시 줄일 때 쓰는 0~1 배율. 목표값까지 부드럽게(선형) 따라간다.
// MusicPlayer가 level을 지켜보며 실제 음량에 곱한다.
import { ref } from "vue";

export const musicDuckLevel = ref(1);
let frame = 0;

/** level을 target(0~1)까지 seconds 동안 부드럽게 옮긴다. 진행 중이면 현재 값에서 이어 간다. */
export function duckMusic(target, seconds = 1.5) {
  cancelAnimationFrame(frame);
  const from = musicDuckLevel.value;
  const to = Math.max(0, Math.min(1, target));
  const start = performance.now();
  const step = (now) => {
    const t = seconds > 0 ? Math.min(1, (now - start) / (seconds * 1000)) : 1;
    musicDuckLevel.value = from + (to - from) * t;
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
