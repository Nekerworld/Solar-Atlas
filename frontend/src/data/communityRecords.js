import { watch } from "vue";
import { communityRequest, communitySession } from "../api/communityApi";
import { store } from "./store";

// 3D 화면의 기록 표시 레이어: Constellation에 장면·감상이 남은 천체마다 이름표 옆에 배지를 단다.
// 장면 코드(매 프레임 updateLabels)가 읽으므로 Vue 반응형이 아니라 version 숫자로 바뀜을 알린다.
export const recordLayer = { version: 0, byId: new Map() };

const REFRESH_MS = 5 * 60 * 1000;
let pending = null;
let timer = 0;

export function setRecords(rows) {
  recordLayer.byId = new Map(rows.map(row => [row.id, row]));
  recordLayer.version += 1;
}

export function refreshRecords() {
  if (!store.userSettings.showRecords) return Promise.resolve();
  pending ??= communityRequest("objects/records/")
    .then(data => setRecords(data.records ?? []))
    .catch(() => {}) // 서버가 꺼져 있어도 3D 화면은 그대로 쓴다(배지만 없다)
    .finally(() => { pending = null; });
  return pending;
}

export function recordSummary(title, record) {
  const parts = [];
  if (record.scenes) parts.push(`장면 ${record.scenes}`);
  if (record.reviews) parts.push(`감상 ${record.reviews}${record.rating ? ` (★${record.rating.toFixed(1)})` : ""}`);
  parts.push(`${record.recorders}명이 기록`);
  return `${title} · ${parts.join(" · ")}${record.mine ? " · 내 기록 있음" : ""}`;
}

// 배지 DOM을 기록 하나에 맞춘다. record가 없으면 숨긴다.
export function renderRecordBadge(badge, title, record) {
  badge.hidden = !record;
  if (!record) return;
  badge.textContent = String(record.scenes + record.reviews);
  badge.classList.toggle("mine", Boolean(record.mine));
  const summary = recordSummary(title, record);
  badge.title = `${summary}\n누르면 천체 허브를 엽니다`;
  badge.setAttribute("aria-label", `${summary}, 천체 허브 열기`);
}

export function openRecordHub(objectId) {
  // router.js는 화면 컴포넌트를 불러오므로 장면 모듈에서 정적으로 가져오지 않는다(순환 import 방지)
  return import("../router").then(({ router }) => router.push({ name: "object", params: { objectId } }));
}

function schedule() {
  clearInterval(timer);
  timer = 0;
  if (!store.userSettings.showRecords || typeof window === "undefined") return;
  void refreshRecords();
  timer = setInterval(() => { if (document.visibilityState === "visible") void refreshRecords(); }, REFRESH_MS);
}

watch(() => store.userSettings.showRecords, schedule, { immediate: true });
// 로그인·로그아웃하면 "내 기록" 표시가 달라진다
watch(() => communitySession.value?.user?.id ?? null, () => { if (store.userSettings.showRecords) void refreshRecords(); });
