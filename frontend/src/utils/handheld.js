// 휴대폰·태블릿인지. 터치 화면이 달린 노트북은 마우스(터치패드)가 있으므로 넣지 않는다.
export function isHandheld(nav = navigator, media = query => matchMedia(query).matches) {
  const ua = nav.userAgent ?? "";
  if (nav.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk/i.test(ua)) return true;
  // iPadOS는 자신을 Mac이라고 알린다. 터치되는 Mac은 없다
  if (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) return true;
  // 데스크톱 사이트로 여는 태블릿: 손가락으로만 다룬다
  return nav.maxTouchPoints > 0 && media("(pointer: coarse)") && !media("(any-pointer: fine)");
}

// 안내는 탭을 연 동안 한 번만 띄운다(새로고침할 때마다 다시 뜨지 않게). 저장이 막힌 브라우저에서는 매번 뜬다
const SEEN = "atlas:handheld-notice";
export function handheldNoticeDue() {
  if (!isHandheld()) return false;
  try { return !sessionStorage.getItem(SEEN); } catch { return true; }
}
export function handheldNoticeSeen() {
  try { sessionStorage.setItem(SEEN, "1"); } catch { /* 저장이 막혀 있으면 다음에 다시 띄운다 */ }
}
