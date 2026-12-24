// 지금 시각의 컷을 고른다. 컷은 임무 시각에만 묶여 있어 일시정지, 되감기, 배속에서도 어긋나지 않는다.
import { SHOTS } from "../../data/chronicle/shots";
import { jdOf } from "../../utils/missionClock";

export function shotsOf(missionId, chapterId) {
  return SHOTS[missionId]?.[chapterId] ?? null;
}

// 반환: { index, count, shot, view, title, line, since } 또는 null. since = 컷이 시작된 뒤 흐른 임무 시간(초)
export function shotAt(missionId, chapterId, jd) {
  const plan = shotsOf(missionId, chapterId);
  if (!plan) return null;
  const t = (jd - jdOf(plan.start)) * 86400;
  // 율리우스일의 반올림(약 0.00005초) 때문에 경계에서 앞 컷이 잡히지 않게 한다
  const index = Math.max(0, plan.shots.findLastIndex(s => s.at <= t + 1e-3));
  const shot = plan.shots[index];
  return { ...shot, index, count: plan.shots.length, t, since: t - shot.at };
}
