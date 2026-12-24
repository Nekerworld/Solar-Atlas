import { accountKey } from "../api/communityApi";
import { hasCoordinates } from "./maps";
import { FIXED, isConstellation } from "./targets";

/** 관측 결과. 값은 서버(backend/planner/schemas.py ObservationRecord)와 같다. */
export const RESULTS = [["seen", "봤어요"], ["faint", "흐릿했어요"], ["missed", "못 봤어요"]];

/** 서버에 보내는 모양. 기록한 시각은 서버가 붙인다. */
export const recordBody = record => ({ results: { ...record?.results }, note: record?.note ?? "", shot_id: record?.shot_id ?? null });

/** 계획에 있는 대상을 한 번씩만, 계획 순서대로 */
export const planTargets = plan => [...new Map(plan.items.map(item => [item.target_id, item])).values()];

/** Constellation이 아는 천체 id(sol:Jupiter, con:Orion). 유성우는 도감에 없어서 비운다. */
export const communitySubject = id => isConstellation(id) ? id : FIXED.has(id) ? "" : `sol:${id[0].toUpperCase()}${id.slice(1)}`;

const coarse = value => Math.round(value * 10) / 10;
/** 사진 올리기 화면에 넘길 정보. 정확한 관측 위치는 넘기지 않고 0.1°(약 10km)로 뭉갠다. */
export function shareDraft(plan) {
  const record = recordBody(plan.record);
  const watched = planTargets(plan).filter(item => record.results[item.target_id] && record.results[item.target_id] !== "missed");
  const { site } = plan.items[0];
  return {
    planId: plan.id, owner: accountKey(), record, place: site.name,
    ...(hasCoordinates(site) && { lat: coarse(site.latitude), lon: coarse(site.longitude) }),
    targets: (watched.length ? watched : planTargets(plan)).map(item => ({ name: item.target_name, subject: communitySubject(item.target_id),
      start: item.observation_start, time: item.best_observation?.time ?? item.observation_start })),
  };
}

// ── 아직 서버에 닿지 않은 기록 ──────────────────────────────────────────
// 관측지는 통신이 약한 곳이 많다. 기록은 먼저 이 브라우저에 적어 두고, 서버에 저장되면 지운다.
const keptKey = owner => `atlas.planner.records:${owner}`;
let memory = {};
export function keptRecords(owner = accountKey()) {
  try { return JSON.parse(localStorage.getItem(keptKey(owner)) || "{}") ?? {}; }
  catch { return memory[owner] ?? {}; }
}
function writeKept(owner, rows) {
  memory = { ...memory, [owner]: rows };
  try { localStorage.setItem(keptKey(owner), JSON.stringify(rows)); }
  catch { /* 저장 공간이 막혀 있으면 이 화면을 닫을 때까지만 기억한다. */ }
}
export function keepRecord(id, record, owner = accountKey()) { writeKept(owner, { ...keptRecords(owner), [id]: recordBody(record) }); }
export function dropRecord(id, owner = accountKey()) {
  const { [id]: _, ...rest } = keptRecords(owner);
  writeKept(owner, rest);
}

const sending = new Set();
/**
 * 적어 둔 기록을 서버로 보낸다. 보내는 사이에 고친 내용이 있으면 이어서 보낸다.
 * 돌려주는 값은 서버에 저장된 기록이고, 이미 보내는 중이거나 보낼 것이 없으면 null이다.
 */
export async function sendRecord(id, send, owner = accountKey()) {
  const key = `${owner}/${id}`;
  if (sending.has(key)) return null;
  sending.add(key);
  try {
    let saved = null;
    for (let next = keptRecords(owner)[id]; next; next = keptRecords(owner)[id]) {
      saved = await send(id, next, { guest: owner === "guest" });
      if (JSON.stringify(keptRecords(owner)[id]) === JSON.stringify(next)) dropRecord(id, owner);
    }
    return saved;
  } finally { sending.delete(key); }
}
