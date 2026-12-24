// 크로니클 임무별 자료 현황표: npx vite-node ../scripts/chronicle-status.mjs (frontend 폴더에서)
// 사건화·실궤적·녹음·발사 중계음·영상·사진 여부를 표로 찍고, 마지막에 합계를 보여 준다.
import { existsSync, readdirSync } from "node:fs";
import { missions } from "../frontend/src/data/chronicle/catalog";
import { RECORDINGS, LAUNCH_CLIPS } from "../frontend/src/data/chronicle/stageAudio";
import { MISSION_VIDEOS } from "../frontend/src/data/chronicle/videos";

const baked = new Set(readdirSync(new URL("../frontend/public/data/chronicle/missions", import.meta.url)).map(f => f.split(".")[0]));
const mark = v => (v ? "●" : "·");
const rows = missions.map(m => ({
  id: m.id, year: m.timelineDate?.slice(0, 4), chapters: m.stage?.chapters?.length ?? 0,
  events: !!m.stage?.events, baked: baked.has(m.stage?.data ?? m.id),
  radio: !!RECORDINGS[m.id], clip: !!LAUNCH_CLIPS[m.id], video: !!MISSION_VIDEOS[m.id], image: !!m.image,
}));
const only = process.argv[2];
const list = only === "--todo" ? rows.filter(r => !r.events) : rows;
console.log("임무".padEnd(26), "연도", "챕터", "사건", "궤적", "녹음", "중계", "영상", "사진");
for (const r of list) console.log(r.id.padEnd(26), r.year, String(r.chapters).padStart(4), ...["events", "baked", "radio", "clip", "video", "image"].map(k => `  ${mark(r[k])} `));
const count = k => rows.filter(r => r[k]).length;
console.log(`\n임무 ${rows.length} · 사건화 ${count("events")} · 실궤적 ${count("baked")} · 녹음 ${count("radio")} · 중계음 ${count("clip")} · 영상 ${count("video")} · 사진 ${count("image")} · 챕터 3개 이하 ${rows.filter(r => r.chapters <= 3).length}`);
