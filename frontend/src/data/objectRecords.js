import { reactive, ref } from "vue";
import { clearObjectDiscoveries, fetchObjectRecords, updateObjectRecord } from "../api/atlas";
import { showToast } from "./toast";

export const objectRecords = reactive(new Map());
export const objectRecordsError = ref("");
let pending = Promise.resolve();
let loaded = false;

function apply(records) {
  objectRecords.clear();
  for (const row of records) objectRecords.set(row.object_id, row);
  objectRecordsError.value = "";
}

function enqueue(work) {
  pending = pending.then(work).catch(() => {
    objectRecordsError.value = "천체 기록을 불러오거나 저장하지 못했습니다.";
  });
  return pending;
}

export function loadObjectRecords() {
  return enqueue(async () => {
    if (loaded) return;
    const result = await fetchObjectRecords();
    apply(result.records);
    loaded = true;
  });
}

export function visitObject(id) {
  if (id) enqueue(async () => apply((await updateObjectRecord({ objectId: id, visit: true })).records));
}

export function discoverObject(id) {
  let discovered = false;
  return enqueue(async () => {
    if (!loaded) {
      apply((await fetchObjectRecords()).records);
      loaded = true;
    }
    if (objectRecords.get(id)?.discovered_at) return;
    apply((await updateObjectRecord({ objectId: id, visit: true })).records);
    discovered = Boolean(objectRecords.get(id)?.discovered_at);
  }).then(() => discovered);
}

export function resetObjectDiscoveries(ids) {
  return enqueue(async () => apply((await clearObjectDiscoveries(ids)).records));
}

// 받침이 있으면 '을', 없으면 '를'(한글이 아닌 끝 글자는 '을(를)')
export function objectParticle(word) {
  const code = word.trim().slice(-1).charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 ? "을" : "를";
}

// label: 토스트에 보일 천체 이름. 저장이 끝난 뒤 결과를 알린다(실패하면 오류 안내)
export function toggleObjectFavorite(id, label = "") {
  if (!id) return;
  let favorite = false;
  let saved = false;
  enqueue(async () => {
    if (!loaded) {
      apply((await fetchObjectRecords()).records);
      loaded = true;
    }
    favorite = !objectRecords.get(id)?.favorite;
    apply((await updateObjectRecord({ objectId: id, favorite })).records);
    saved = true;
  }).then(() => {
    const name = label ? `${label}${objectParticle(label)} ` : "";
    if (!saved) showToast("즐겨찾기를 저장하지 못했어요. 잠시 뒤 다시 해 주세요.", { tone: "error" });
    else showToast(favorite ? `★ ${name}즐겨찾기에 추가했어요 · 코덱스 즐겨찾기에서 볼 수 있어요` : `${name}즐겨찾기에서 뺐어요`);
  });
}
