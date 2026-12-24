// 크로니클 무대 데이터: 굽힌 궤적·합성 궤적·발사/지구–달 계획을 한데 모은다
import { jdOf, parseDuration } from "../../utils/missionClock";
import { createFlightTrack, withTrack } from "./flightTrack";
import { buildCislunarPlan, buildLaunchPlan, moonScene, moonSurface } from "./paths";
import { extendDartWindow } from "./encounters";
import { buildSyntheticDeep, buildSyntheticWindow } from "./synthetic";
import { TODAY, asset } from "./stageShared";

// ───────────────────────── 데이터
export async function loadStageData(mission) {
  const stage = mission.stage;
  let baked = null;
  if (stage.data) {
    const response = await fetch(asset(`data/chronicle/missions/${stage.data}.v1.json`));
    if (!response.ok) throw new Error(`궤적 데이터를 불러오지 못했습니다 (${response.status})`);
    baked = await response.json();
  }
  let deep = null;
  if (stage.synthetic) {
    const s = stage.synthetic;
    const spec = s.legs ? { ...s, points: s.points ?? stage.points } : { legs: [{ from: s.from, to: s.to, depart: s.depart, arrive: s.arrive }], end: s.end };
    deep = buildSyntheticDeep({ synthetic: spec }, baked);
  } else if (baked?.craft?.length) deep = baked;
  const windows = new Map();
  for (const w of deep?.windows ?? []) windows.set(w.id, mission.id === "dart" ? extendDartWindow(w) : w);
  const specs = [...(stage.windows ?? [])];
  if (stage.synthetic?.landing && !stage.synthetic.legs) {
    specs.push({ id: "mars", kind: "landing", target: "Mars", at: stage.synthetic.landing, site: stage.synthetic.site, entryKm: 125,
      orbitFrom: stage.synthetic.arrive, orbitHours: 24.6 });
  }
  if (deep) for (const spec of specs) windows.set(spec.id, buildSyntheticWindow(spec, deep.t0Jd));
  let launch = stage.launch ? buildLaunchPlan(stage, mission.id) : null;
  let cislunar = stage.cislunar ? buildCislunarPlan(stage) : null;
  // 아폴로 11호: 지구와 달의 중력으로 미리 계산해 둔 경로를 쓴다(scripts/chronicle/bake-apollo11.mjs)
  if (cislunar && mission.id === "apollo-11") {
    const { default: data } = await import("../../data/chronicle/apollo11Track.json");
    cislunar = withTrack(cislunar, createFlightTrack(data, moonScene, moonSurface));
  }
  let endJd = 0;
  if (deep?.craft?.length) endJd = Math.max(endJd, deep.t0Jd + deep.craft.at(-1)[0]);
  // 굽힌 궤적이 착륙 직전에 끝나는 임무: 무대 끝은 stage.end까지 늘린다
  if (stage.end) endJd = Math.max(endJd, jdOf(stage.end));
  if (launch) endJd = Math.max(endJd, launch.endJd);
  if (cislunar) endJd = Math.max(endJd, cislunar.endJd);
  if (mission.lineage?.end === null && launch) endJd = Math.max(endJd, jdOf(TODAY));
  // The parking-to-TLI time cut changes trajectories while retaining the assembled stack.
  const tliChapter = stage.chapters?.find(chapter => chapter.id === "tli");
  const extraction = stage.chapters?.find(chapter => chapter.id === "extract");
  const lunarStack = launch && cislunar && stage.cislunar.tliCutoff && tliChapter && extraction && mission.id === "apollo-11"
    ? { from: jdOf(tliChapter.start) - (parseDuration(tliChapter.lead) ?? 0), to: jdOf(extraction.start) }
    : null;
  if (lunarStack) {
    const ascent = launch.craft;
    launch = { ...launch, craft: jd => jd >= lunarStack.from ? cislunar.craft(jd) : ascent(jd) };
  }
  const lunarDeparture = cislunar?.phases.find(phase => phase.kind === "transfer")?.from ?? null;
  const deepDeparture = deep && (stage.synthetic?.legs?.[0]?.depart ?? stage.synthetic?.depart ?? stage.launch?.at ?? stage.epoch);
  return { deep, windows, launch, cislunar, lunarStack, lunarDeparture, deepDeparture: deepDeparture ? jdOf(deepDeparture) : null, endJd, geo: !!stage.geo };
}
