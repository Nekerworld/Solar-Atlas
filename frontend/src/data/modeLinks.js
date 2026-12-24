import { ref } from "vue";
// 모드 연계 동선: 한 모드의 대상을 다른 모드에서 이어 보게 만드는 진입점 모음.
import { missionBodies } from "./chronicle/exploration";
import { SITE_NAMES, SITES } from "./chronicle/prelude";
import { openMode } from "./handoff";
import { missionRoute } from "./missionRoutes";

const SKY_BODY = { Moon: "moon", Sun: "sun", Mercury: "mercury", Venus: "venus", Mars: "mars", Jupiter: "jupiter", Saturn: "saturn", Uranus: "uranus", Neptune: "neptune", Pluto: "pluto" };
const utc = text => {
  if (!text) return null;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text.replace(" ", "T") : `${text.replace(" ", "T")}Z`);
  return Number.isFinite(d.getTime()) ? d : null;
};

const siteName = (launch) => {
  if (SITE_NAMES[launch.siteKey]) return SITE_NAMES[launch.siteKey];
  const [lat, lon] = launch.site;
  const near = Object.entries(SITES).find(([, [a, b]]) => Math.abs(a - lat) < 1.5 && Math.abs(b - lon) < 1.5);
  return near ? SITE_NAMES[near[0]] : `발사장 (${lat.toFixed(1)}°, ${lon.toFixed(1)}°)`;
};

// ① 크로니클 → 플라네타리움 "그날의 하늘": 발사 시각·발사장의 하늘, 향한 천체(없으면 발사 방위)를 바라본다
export function launchSky(mission) {
  const launch = mission?.stage?.launch;
  const site = launch?.site;
  const at = utc(launch?.at) ?? utc(mission?.stage?.epoch) ?? utc(mission?.stage?.chapters?.[0]?.start);
  if (!site || !at) return null;
  const body = missionBodies(mission.id).map(name => SKY_BODY[name]).find(Boolean) ?? null;
  // 순행 궤도 발사 방위: sin(az) = cos(i)/cos(위도) — 경사각을 모르면 정동쪽
  const lat = site[0] * Math.PI / 180;
  const inc = Number.isFinite(launch.inclination) ? launch.inclination * Math.PI / 180 : null;
  const ratio = inc === null ? 1 : Math.min(1, Math.cos(inc) / Math.cos(lat));
  return {
    start: at.toISOString(),
    end: new Date(at.getTime() + 3600e3).toISOString(),
    latitude: site[0], longitude: site[1],
    placeName: siteName(launch),
    targetId: body,
    gaze: { azimuth: Math.asin(ratio) * 180 / Math.PI, altitude: 30 },
  };
}
export function openLaunchSky(mission) {
  const plan = launchSky(mission);
  if (!plan) return false;
  openMode("ground", { from: "chronicle", plan, back: () => openMode("chronicle", { target: { highlight: [mission.id] } }) });
  return true;
}

// ③ 크로니클 → 오디세이 "이 임무 직접 날아보기"
export function openMissionFlight(mission) {
  const route = missionRoute(mission?.id);
  if (!route) return false;
  openMode("odyssey", { from: "chronicle", route, back: () => openMode("chronicle", { target: { highlight: [mission.id] } }) });
  return true;
}
export const canFlyMission = mission => Boolean(missionRoute(mission?.id));

// ④ 오디세이 → 크로니클 "이곳의 역사"
export function openPlaceHistory(missionIds) {
  if (!missionIds?.length) return;
  openMode("chronicle", { from: "odyssey", target: missionIds.length === 1 ? { missionId: missionIds[0] } : { highlight: missionIds } });
}

// ⑤ 유니버스 천체 콜아웃 → 오디세이 "여기서 비행": 그 천체에 락온한 채 오디세이를 연다
export function openFlightTo(bodyName) {
  openMode("odyssey", { from: "solar", lock: `sol:${bodyName}` });
}
// ⑦ 유니버스 천체 콜아웃 → 플라네타리움 "천구에서 보기": 지금 시각·내 위치의 하늘에서 그 천체를 바라본다
export const skyBodyId = bodyName => SKY_BODY[bodyName] ?? null;
// 플라네타리움 탐색에서 그 천체를 직접 고른 것과 같게: 지금 시각으로 맞춘 뒤 SkyPicker가 이 요청을 받아 고른다
export const skyPickRequest = ref(null);
export function openSkyFor(bodyName) {
  const targetId = skyBodyId(bodyName);
  if (!targetId) return false;
  skyPickRequest.value = targetId;
  openMode("ground", { plan: { start: new Date().toISOString() } });
  return true;
}
// ⑥ 코덱스 이스터에그 → 오디세이 "위치로 이동": 그 신호 근처로 순간이동
export function openEggSite(eggId) {
  openMode("odyssey", { egg: eggId });
}
