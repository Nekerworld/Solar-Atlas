import { TARGET_NAMES_KO, VISIBILITY_RULES } from "../utils/visibility";
import sky from "./skyTargets.json";

// 플래너가 다루는 대상: 태양계 천체(utils/visibility.js)와 하늘에 고정된 별자리·유성우(skyTargets.json).
// skyTargets.json은 서버의 backend/planner/sky_targets.json과 같은 내용이고, 서버 테스트가 확인한다.

const ruleFrom = rule => ({ minAltitude: rule.min_altitude_deg, maxSunAltitude: rule.max_sun_altitude_deg,
  minMinutes: rule.min_window_minutes, fullDark: rule.full_dark_deg, moonSensitivity: rule.moon_sensitivity });
const GROUPS = Object.fromEntries(Object.entries(sky.groups).map(([name, rule]) => [name, ruleFrom(rule)]));

export const CONSTELLATIONS = [...sky.constellations].sort((a, b) => a.name.localeCompare(b.name, "ko"));
export const SHOWERS = sky.showers;
/** 자리가 고정된 대상(J2000 적경·적위) */
export const FIXED = new Map([...sky.constellations, ...sky.showers].map(item => [item.id, item]));

export const isConstellation = id => String(id).startsWith("con:");
export const isShower = id => String(id).startsWith("met:");
export const targetName = id => TARGET_NAMES_KO[id] ?? FIXED.get(id)?.name ?? "";
export const targetRule = id => VISIBILITY_RULES[id] ?? GROUPS[FIXED.get(id)?.group ?? "meteor"];
/** 플라네타리움에서 찾을 수 있는 이름. 유성우는 복사점이 있는 별자리를 바라본다. */
export const skyTargetId = id => FIXED.get(id)?.constellation ?? id;

/** 관측 후보 목록을 태양계와 별자리로 나눈다. 유성우는 달력에서 골라 들어왔을 때만 보여 준다. */
export function targetGroups(targets, selected = "") {
  const of = test => targets.filter(item => test(item.target_id));
  return [
    { label: "천문 현상", items: of(id => isShower(id) && id === selected) },
    { label: "태양계", items: of(id => !FIXED.has(id)) },
    { label: "별자리", items: of(isConstellation).sort((a, b) => a.display_name.localeCompare(b.display_name, "ko")) },
  ].filter(group => group.items.length);
}
