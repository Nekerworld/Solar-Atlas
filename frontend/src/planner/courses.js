import { dashboard } from "./api";
import { dayOf } from "./night";

/** 서버가 짠 코스를 계획 하나로 저장한다. */
export function saveCourse(rows) {
  const names = rows.map(item => item.target_name);
  return dashboard.save({
    title: `${dayOf(rows[0].observation_start)} 관측 코스 · ${names[0]} 외 ${names.length - 1}개`.slice(0, 160),
    candidate_ids: rows.map(item => item.id),
    slots: rows.map(item => ({ candidate_id: item.id, start: item.observation_start, end: item.observation_end })),
  });
}

const STAY = [30, 45, 60];
/** 저장한 코스를 같은 관측지, 같은 대상으로 다른 밤에 다시 짜서 저장한다. */
export async function moveCourse(plan, night) {
  const [first] = plan.items;
  const minutes = (Date.parse(first.observation_end) - Date.parse(first.observation_start)) / 60000;
  const { items, skipped } = await dashboard.course({
    site: { name: first.site.name, latitude: first.site.latitude, longitude: first.site.longitude },
    start: new Date(night.start).toISOString(), end: new Date(night.end).toISOString(),
    target_ids: plan.items.map(item => item.target_id), equipment: first.equipment || "naked_eye",
    minutes: STAY.reduce((near, value) => Math.abs(value - minutes) < Math.abs(near - minutes) ? value : near),
  });
  if (items.length < 2) throw new Error("이 밤에는 코스를 만들 수 없어요. 다른 날짜를 골라 주세요.");
  await saveCourse(items);
  return { skipped };
}
