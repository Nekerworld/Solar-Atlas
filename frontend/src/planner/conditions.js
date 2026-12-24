import { FIXED, isConstellation, isShower, targetRule } from "./targets";

/** 결과에 함께 보여 줄 달빛 설명과 확인하지 못한 항목. 값은 서버(backend/planner/rules.py, views.py)가 준다. */
const UNVERIFIED = {
  light_pollution: "광공해",
  horizon_obstruction: "건물·산에 가리는지",
  access: "밤에 들어갈 수 있는지",
};

/** 관측지 비교의 주변 불빛 단계(backend/planner/tools/night_lights.py LEVELS) */
export const LIGHT_TEXT = { very_dark: "거의 없음", dark: "적음", some: "조금 있음", bright: "많음", city: "도심처럼 밝음" };

export const unverifiedLabels = chart => (chart?.unverified_metrics ?? []).map(key => UNVERIFIED[key]).filter(Boolean);

/** 가장 보기 좋은 시각(없으면 추천 구간의 시작)의 달 상태. 달이 대상이거나 값이 없으면 빈 문자열. */
export function moonNote(chart) {
  if (!chart || chart.target_id === "moon") return "";
  const at = chart.best_observation?.time ?? chart.observation_start;
  const point = chart.suitability_timeline?.find(item => item.time === at);
  if (!Number.isFinite(point?.moon_altitude_deg) || !Number.isFinite(point.moon_fraction)) return "";
  if (point.moon_altitude_deg <= 0) return "달이 지평선 아래에 있어서 달빛 영향이 없어요.";
  const percent = Math.round(point.moon_fraction * 100);
  const base = Number.isFinite(point.moon_separation_deg) && !isShower(chart.target_id)
    ? `달이 ${isConstellation(chart.target_id) ? "별자리" : "천체"}에서 ${Math.round(point.moon_separation_deg)}° 떨어져 떠 있어요(밝은 면 ${percent}%).`
    : `달이 떠 있어요(밝은 면 ${percent}%).`;
  const faint = targetRule(chart.target_id).moonSensitivity < .4 || percent < 50 ? ""
    : isShower(chart.target_id) ? " 달빛 때문에 어두운 유성은 보기 어려워요." : FIXED.has(chart.target_id) ? " 달빛 때문에 어두운 별은 보기 어려워요."
      : " 달빛 때문에 찾기 어려울 수 있어요.";
  return base + faint;
}
