// 무거운 화면(첫 렌더에서 셰이더를 컴파일하는 3D 화면)이 첫 프레임을 그렸는지 알리는 신호.
// 전환 연출은 이 신호를 기다렸다가 시작한다: 함께 돌리면 컴파일하는 동안 메인 스레드가 막혀
// 연출이 통째로 씹혔다(샌드박스 진입 시 약 1초).
const ready = new Set();
const waiters = new Map();

export function resetModeReady(mode) {
  ready.delete(mode);
}

export function markModeReady(mode) {
  ready.add(mode);
  for (const resolve of waiters.get(mode) ?? []) resolve();
  waiters.delete(mode);
}

/** 신호가 오거나 timeout(ms)이 지나면 이행한다. */
export function waitModeReady(mode, timeout = 2500) {
  if (ready.has(mode)) return Promise.resolve();
  return new Promise((resolve) => {
    const list = waiters.get(mode) ?? [];
    list.push(resolve);
    waiters.set(mode, list);
    setTimeout(resolve, timeout);
  });
}
