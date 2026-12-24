/** 채팅 없이 관측 조건만으로 계산한 결과의 id. 아스테리아 대화 id(UUID)와 겹치지 않는다. */
export const DIRECT_ID = "direct";

/** 계산에 꼭 필요한데 아직 정하지 않은 조건의 이름. */
export function missingConditions({ target, site, date }) {
  return [!target && "천체", !date && "날짜", !site && "관측지"].filter(Boolean);
}

/** 계획을 다가오는 것(가까운 순)과 지난 것(최근 순)으로 나눈다. 아직 끝나지 않은 계획은 다가오는 쪽이다. */
export function splitPlans(plans, now = Date.now()) {
  const rows = plans.filter(plan => plan.items.length).map(plan => ({
    plan,
    start: Math.min(...plan.items.map(item => Date.parse(item.observation_start))),
    end: Math.max(...plan.items.map(item => Date.parse(item.observation_end))),
  }));
  return {
    upcoming: rows.filter(row => row.end >= now).sort((a, b) => a.start - b.start).map(row => row.plan),
    past: rows.filter(row => !(row.end >= now)).sort((a, b) => b.start - a.start).map(row => row.plan),
  };
}

const kstDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

/** 한국 날짜로 며칠 남았는지. 오늘이면 "오늘", 지났으면 빈 문자열. */
export function daysLeft(iso, now = Date.now()) {
  const days = Math.round((Date.parse(kstDay.format(new Date(iso))) - Date.parse(kstDay.format(new Date(now)))) / 86400000);
  return days < 0 ? "" : days === 0 ? "오늘" : `D-${days}`;
}

const HOUR = 3600000;
const DAY = 24 * HOUR;
/**
 * 한국 날짜 하루(또는 여러 날)에서 시간대를 찾을 구간. "24일 밤"이 24일 새벽(전날 밤)으로 잡히지 않게 낮 12시부터
 * 다음 날 아침 9시까지 본다. 오늘은 지금 이어지는 밤도 볼 수 있게 지금부터 찾고, 이미 지나간 시각은 뺀다(결과 시각이 깔끔하게 30분 단위부터 센다). 서버가 받는 가장 긴 구간(3일)을 넘지 않는다.
 */
export function searchRange(firstDay, lastDay = firstDay, now = Date.now()) {
  const first = Date.parse(firstDay + "T00:00:00+09:00");
  const last = Date.parse(lastDay + "T00:00:00+09:00") + DAY + 9 * HOUR;
  const start = now >= first && now < last - 30 * 60000 ? Math.floor(now / (HOUR / 2)) * (HOUR / 2) : first + 12 * HOUR;
  return { start, end: Math.min(last, start + 3 * DAY) };
}

export const PREPARE_MINUTES = 10;
/** 관측 시작에 맞추려면 출발해야 하는 시각(이동 시간 + 준비 10분) */
export const departureTime = (start, travelMinutes) => start - (travelMinutes + PREPARE_MINUTES) * 60000;

/** 계획 카드에 보여 줄 예보의 구간. 14일 넘게 남았거나 너무 길면 null. 짧은 계획에도 정시 예보가 하나는 들어온다. */
export function forecastRange(start, end, now = Date.now()) {
  if (start - now > 14 * 24 * HOUR || end - start > 2 * 24 * HOUR) return null;
  return { start: Math.floor(start / HOUR) * HOUR, end: Math.max(Math.ceil(end / HOUR), Math.floor(start / HOUR) + 1) * HOUR };
}
