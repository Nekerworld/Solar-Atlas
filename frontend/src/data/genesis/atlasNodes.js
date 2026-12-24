// 선택기(첫 화면)와 '다음 이야기' 고르기 화면이 함께 쓰는 이야기 노드: 자리 + 제목 + 그림
import { PRESETS, STAGE_INFO, blackbodyHex, buildTrack, formatQuantity } from "../../utils/stellarTrack";
import { storyById } from "./stories";
import { CATEGORY, NODES } from "./atlas";

// 별 노드의 그림: 잘 알려진 모습의 색, 질량에 따른 크기
const starInfo = Object.fromEntries(PRESETS.map(p => {
  const t = buildTrack(p.mass, p.z);
  const ms = t.stages.find(s => s.key === (p.at?.stage ?? "main")) ?? t.stages.find(s => s.key === "main");
  const color = blackbodyHex((p.at ? ms?.endState?.t : ms?.startState?.t) ?? 5772);
  const r = 4 + 9 * Math.min(1, Math.max(0, Math.log10(p.mass * 8) / Math.log10(800)));
  return [p.id, { color, r, sub: `${formatQuantity(p.mass)} M☉ · ${STAGE_INFO[t.remnant.stage]?.name ?? ""}` }];
}));
const THUMB_KIND = { "solar-system": "planet", remnants: "remnant", galaxies: "galaxy", "cosmic-dawn": "cosmos", "cosmic-end": "end", binary: "binary" };

export const STORY_NODES = NODES.map(n => {
  const s = storyById(n.story);
  const star = s.kind === "star" ? starInfo[s.preset] : null;
  return {
    ...n,
    title: n.name ?? s.title,
    sub: star ? `${star.sub} · ${s.note}` : s.note,
    category: CATEGORY[n.cat],
    thumb: star ? { kind: "star", color: star.color, r: star.r } : { kind: THUMB_KIND[n.story] ?? "star", color: CATEGORY[n.cat].color },
  };
});
export const storyNode = id => STORY_NODES.find(n => n.story === id) ?? null;
