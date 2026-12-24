// 크로니클 임무 목록: history.js(임무)를 화면에서 쓰는 형태로 정리한다.
// 임무 추가·수정은 history.js에서, 우주사 사건은 milestones.js에서 한다.
import { missionCountries, missions as records } from "./history";
import { prepareMission } from "./missionRuntime";

export { missionCountries };
export const defaultMission = "voyager-1";

export const missions = records
  .map(prepareMission)
  .sort((a, b) => a.timelineDate.localeCompare(b.timelineDate));

function normalize(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}

export function searchMissions(value) {
  const query = normalize(value);
  if (!query) return [];
  const results = [];
  for (const mission of missions) {
    if ([mission.title, mission.subtitle, mission.year, ...mission.aliases].some(text => normalize(text).includes(query))) {
      results.push({ mission });
    }
    for (const event of mission.events) {
      if ([event.title, event.date].some(text => normalize(text).includes(query))) results.push({ mission, event });
    }
  }
  return results;
}
