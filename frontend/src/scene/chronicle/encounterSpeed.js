// 작은 천체 근접 통과의 재생 감속
import { TARGETS } from "./synthetic";

const SMALL_BODY_KM = 50;
const SLOW_SECONDS = 4; // 최근접 거리만큼 움직이는 데 화면에서 걸리는 시간
export const ENCOUNTER_SPEED = 1e4;

// 행성의 위성을 지나는 장면도 같은 시점과 감속을 쓴다
export const isSmallFlyby = win => win?.synthetic?.kind === "flyby" && ((TARGETS[win.target]?.radius ?? 100) < SMALL_BODY_KM || !!TARGETS[win.target].parent);

// 근접 통과의 재생 배속 상한: 멀리서는 빠르게, 최근접에 다가갈수록 느리게(지나는 데 늘 몇 초가 걸리게)
export function encounterSpeedCap(win, jd) {
  if (win?.slow) {
    // 금성·목성 진입처럼 1분 안에 끝나는 불꽃은 그동안만 느리게 보여 준다
    const [from, to, rate] = win.slow;
    return rate + Math.max(0, from - jd, jd - to) * 86400 / SLOW_SECONDS;
  }
  const encounter = win?.encounter;
  if (!encounter) return Infinity;
  return Math.max(1, Math.hypot(encounter.passSec, (jd - encounter.jd) * 86400) / SLOW_SECONDS);
}
