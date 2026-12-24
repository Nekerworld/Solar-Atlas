// 지도의 미리 보기 점: 앞으로 갈 길을 몇 초로 줄여 되풀이한다(글 대신 움직임으로 보여 준다).
const MOVE = 3.4, HOLD = 0.9, GAP = 0.5; // 초
const LOOP = MOVE + HOLD + GAP;

const stillMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// 반환한 함수에 지금 켤지를 매 프레임 넘기면 { k: 진행(0~1), opacity } 또는 null을 준다. 꺼졌다 켜지면 처음부터 다시 간다
export function createPreview() {
  const still = stillMotion();
  let since = 0;
  return on => {
    if (!on || still) { since = 0; return null; }
    since ||= performance.now();
    const s = ((performance.now() - since) / 1000) % LOOP;
    return { k: Math.min(1, s / MOVE), opacity: Math.min(1, s / 0.3, Math.max(0, (LOOP - GAP - s) / 0.4)) };
  };
}
