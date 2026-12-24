// 플래너의 관측 기록을 Constellation 사진 올리기 화면으로 넘긴다. 로그인 화면을 거쳐도 남아 있게 sessionStorage에 둔다.
// Constellation 화면에 3D나 천문 계산 코드가 딸려 가지 않도록 이 파일은 아무것도 불러오지 않는다.
const KEY = "atlas.planner.share";

export function stashShare(draft) {
  try { sessionStorage.setItem(KEY, JSON.stringify(draft)); return true; }
  catch { return false; }
}
export function readShare() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return draft?.planId && draft.targets?.length ? draft : null;
  } catch { return null; }
}
export function clearShare() {
  try { sessionStorage.removeItem(KEY); } catch { /* 저장 공간을 못 쓰면 남은 것도 없다. */ }
}
