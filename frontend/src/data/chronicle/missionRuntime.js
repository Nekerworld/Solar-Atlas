import { jdOf, parseDuration, utcText } from "../../utils/missionClock";
import { entryOf, entryTiming, visitEntries } from "./entries";
import { cruiseText } from "./launchNarration";
import { withLaunchPrelude } from "./prelude";
import { archiveChapters } from "./radioArchive";
import { touchdownLead, touchdownOf, touchdownWindow, visitTouchdowns } from "./touchdowns";

function withDepartureWindow(id, stage) {
  if (!stage?.chapters || stage.cislunar || !(stage.synthetic || stage.data)) return stage;
  const origin = stage.synthetic?.legs?.[0]?.from ?? stage.synthetic?.from;
  if (origin && origin !== "Earth") return stage;
  const index = stage.chapters.findIndex(chapter => chapter.id === "launch" && chapter.engine === "deep");
  const launch = stage.chapters[index];
  const next = stage.chapters[index + 1];
  if (!launch || !next || launch.skip || launch.view.startsWith("window:") || launch.window) return stage;
  const end = jdOf(launch.start) + 2 / 24;
  if (end + 1 / 24 >= jdOf(next.start)) return stage;
  const chapters = stage.chapters.slice();
  chapters.splice(index, 1, { ...launch, view: "departure", window: "2h" }, {
    id: "departure-cruise", title: "항행", start: utcText(end + 1 / 86400, "second").slice(0, -4),
    engine: "deep", view: "system", text: cruiseText(id),
  });
  return { ...stage, chapters };
}

function withRecoveryLead(stage) {
  const first = stage?.launch?.stages.find(part => part.returnSec && Number.isFinite(part.separateSec));
  if (!first) return stage;
  const at = jdOf(stage.launch.at ?? stage.epoch);
  const chapters = stage.chapters.map(chapter => {
    if (chapter.id !== "boostback" || chapter.lead) return chapter;
    const lead = Math.round((jdOf(chapter.start) - at) * 86400 - first.separateSec - 2);
    return lead > 0 ? { ...chapter, lead: lead + "s" } : chapter;
  });
  return { ...stage, chapters };
}

// 귀환 임무: 실제 모형이 내려앉는 근접 착륙 챕터를 접지 시각에 맞춰 넣는다.
// 접지 장면 안에 시작하는 기존 착지·착수 챕터(지구본 시점)는 이 챕터로 합친다
function withTouchdown(id, stage) {
  const spec = touchdownOf(id);
  if (!spec || !stage?.chapters) return stage;
  const event = jdOf(spec.at);
  const start = event - touchdownLead(spec) / 86400;
  const engine = stage.launch ? "launch" : stage.cislunar ? "cislunar" : "deep";
  let title = spec.title;
  let text = spec.text;
  const chapters = stage.chapters.filter(chapter => {
    const at = jdOf(chapter.start);
    if (at < start || at > event + touchdownWindow(spec) / 86400 || !/^(landing|splash|splashdown)$/.test(chapter.id)) return true;
    title = chapter.title;
    text = chapter.text;
    return false;
  });
  const chapter = { id: "touchdown", title, text, start: spec.at, lead: touchdownLead(spec) + "s", window: touchdownWindow(spec) + "s", engine, view: "touchdown" };
  const index = chapters.findIndex(item => jdOf(item.start) - (parseDuration(item.lead) ?? 0) > start && !item.rewind);
  // 낙하산을 실제 높이에서 펴는 임무: 펴는 구간을 앞 챕터로 따로 보여 주고, 바다까지 내려오는 몇 분은 건너뛴다
  const { descent } = spec;
  const opening = descent ? [{ id: "parachutes", title: descent.title, text: descent.text, start: utcText(event + descent.main / 86400, "second").replace(/ UTC$/, ""),
    lead: descent.main - descent.from + "s", window: descent.to - descent.main + "s", engine, view: "touchdown" }] : [];
  chapters.splice(index < 0 ? chapters.length : index, 0, ...opening, chapter);
  return { ...stage, chapters };
}

// 정거장·정비 임무: 따로 올라간 방문선마다 귀환 착륙 챕터를 접지 시각에 맞춰 넣는다
function withVisitTouchdowns(id, stage) {
  const list = visitTouchdowns(id);
  if (!list.length || !stage?.chapters) return stage;
  const chapters = stage.chapters.slice();
  for (const [visit, spec] of list) {
    const start = jdOf(spec.at) - touchdownLead(spec) / 86400;
    const chapter = { id: `${visit}-landing`, touchdownOf: visit, title: spec.title, text: spec.text, start: spec.at,
      lead: touchdownLead(spec) + "s", window: touchdownWindow(spec) + "s", engine: "launch", view: "touchdown" };
    const index = chapters.findIndex(item => jdOf(item.start) - (parseDuration(item.lead) ?? 0) > start && !item.rewind);
    chapters.splice(index < 0 ? chapters.length : index, 0, chapter);
  }
  return { ...stage, chapters };
}

// 대기권 진입: 착륙 장면 앞, 또는 대기권에서 사라진 임무의 마지막에 기체 곁에서 보는 챕터를 넣는다.
// replaces가 있으면 지구 전체를 보던 기존 재진입 챕터의 문구를 그대로 쓰고 장면만 바꾼다(retitle이면 문구도 바꾼다)
function withEntries(id, stage) {
  if (!stage?.chapters) return stage;
  const own = entryOf(id);
  const list = [...(own ? [[null, own]] : []), ...visitEntries(id).filter(([, spec]) => spec)];
  if (!list.length) return stage;
  let chapters = stage.chapters.slice();
  const startOf = item => jdOf(item.start) - (parseDuration(item.lead) ?? 0);
  for (const [visit, spec] of list) {
    const { event, start } = entryTiming(spec);
    const anchor = Math.max(0, spec.from); // 진입 도중에 시작하는 장면은 그때를 기준으로 삼는다
    const old = spec.replaces && chapters.find(item => item.id === spec.replaces);
    const chapter = { id: visit ? `${visit}-entry` : old?.id ?? "atmosphere-entry", ...(visit ? { entryOf: visit } : {}),
      ...(old && !spec.retitle ? { title: old.title, text: old.text } : { title: spec.title, text: spec.text }), start: utcText(event + (anchor + 0.5) / 86400, "second").replace(/ UTC$/, ""),
      lead: anchor - spec.from + "s", window: spec.to - anchor + "s", engine: "launch", view: "entry", rate: spec.speed };
    if (old) chapters = chapters.filter(item => item !== old);
    let index = chapters.findIndex(item => startOf(item) > start && !item.rewind);
    if (index < 0) index = chapters.length;
    if (spec.gap) {
      const previous = chapters[index - 1];
      const from = jdOf(previous.start) + (parseDuration(previous.window) ?? 0);
      chapters.splice(index++, 0, { id: `${chapter.id}-coast`, title: spec.gap[0], text: spec.gap[1], start: utcText(from).replace(/ UTC$/, ""), engine: "deep", view: "system", skip: true });
    }
    chapters.splice(index, 0, chapter);
  }
  return { ...stage, chapters };
}

// 무대 챕터를 사건 목록으로도 쓴다(검색·상세 패널)
export function prepareMission(record) {
  const mission = { year: record.timelineDate.slice(0, 4), playback: null, aliases: [], events: [], ...record };
  const flown = withRecoveryLead(withDepartureWindow(mission.id, withLaunchPrelude(mission.id, mission.stage ?? null, mission.lineage?.launcher)));
  const prepared = withEntries(mission.id, withVisitTouchdowns(mission.id, withTouchdown(mission.id, flown))) ?? null;
  const chapters = archiveChapters(mission.id, prepared?.chapters ?? []);
  const stage = prepared && chapters !== prepared.chapters ? { ...prepared, chapters } : prepared;
  const events = chapters.length ? chapters.map(chapter => ({ id: chapter.id, title: chapter.title,
    date: chapter.start.slice(0, 16), description: chapter.text })) : mission.events;
  return { ...mission, stage, lineage: mission.lineage, events };
}

