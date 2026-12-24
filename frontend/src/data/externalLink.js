import { shallowRef } from "vue";

// 밖으로 나가는 링크(출처 등)를 바로 열지 않고, 주소를 먼저 보여 준 뒤 사용자가 고르면 새 탭에서 연다.
// 실수로 눌러 다른 사이트로 넘어가는 일을 막는다. 휠 클릭·Ctrl 클릭처럼 사용자가 일부러 새 탭을 고른 경우는 그대로 둔다.
export const pendingLink = shallowRef(null); // { href, label, host }

export function linkHost(href) {
  try { return new URL(href, location.href).host; } catch { return ""; }
}

export function confirmExternalLink(event, label = "") {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const href = event.currentTarget?.href;
  if (!href) return;
  event.preventDefault();
  pendingLink.value = { href, label, host: linkHost(href) };
}

export function openPendingLink() {
  const link = pendingLink.value;
  pendingLink.value = null;
  if (link) window.open(link.href, "_blank", "noopener,noreferrer");
}
