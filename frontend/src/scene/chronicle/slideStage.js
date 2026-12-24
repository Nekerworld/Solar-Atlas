// 크로니클 사진 무대: 3D(WebGL) 대신 임무의 실제 사진을 챕터마다 넘겨 보여 준다.
// 저사양 기기(낮음 품질)에서 3D 무대의 VRAM 부족·하얀 화면을 피하려고 만들었다.
// MissionStage가 쓰는 3D 무대(createMissionStage)와 같은 모양의 컨트롤러를 돌려주므로
// 재생 시계·교신 녹음·자막·챕터 타임라인은 그대로 동작한다.
//
// 사진은 저장소에 넣지 않고 위키미디어 공용 링크(public/data/chronicle/slides.json)만 쓴다.
// 링크를 못 읽으면 앱에 들어 있는 임무 사진(public/data/chronicle/photos)으로 대신한다.
import { assetUrl } from "../../assetUrl";
import { jdOf } from "../../utils/missionClock";
import { isLowQuality, isSuperLowQuality } from "../../data/preferences";

let catalogPromise = null;
function loadCatalog() {
  catalogPromise ??= Promise.all([
    fetch(assetUrl("/data/chronicle/slides.json")).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
    fetch(assetUrl("/data/chronicle/photos/SOURCE.json")).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
  ]).then(([slides, local]) => ({ slides, local }));
  return catalogPromise;
}

// 챕터(한국어) ↔ 사진 설명(영어) 짝짓기용 낱말
const KEYWORDS = [
  [/발사대|조립|준비|이송|롤아웃/, ["pad", "rollout", "roll-out", "assembly", "stacked", "integration", "preparation", "vehicle assembly"]],
  [/발사|이륙|점화|상승/, ["launch", "liftoff", "lift-off", "lifts off", "launches", "ascent"]],
  [/승무원|우주인|비행사|조종사|선장/, ["crew", "astronaut", "cosmonaut", "taikonaut", "portrait", "pilot", "commander"]],
  [/착륙|착지|착륙선|터치다운/, ["landing", "landed", "touchdown", "lander", "land "]],
  [/표면|탐사차|로버|월면|선외|걸음|발자국/, ["surface", "rover", "eva", "moonwalk", "footprint", "spacewalk"]],
  [/달/, ["moon", "lunar"]],
  [/궤도|선회|공전/, ["orbit", "orbiting"]],
  [/귀환|착수|회수|재진입|낙하산/, ["splashdown", "recovery", "recovered", "reentry", "re-entry", "parachute", "capsule", "return"]],
  [/분리|단 /, ["separation", "stage", "jettison"]],
  [/도킹|결합/, ["docking", "docked", "dock"]],
  [/부스터|1단/, ["booster", "first stage", "landing"]],
  [/관제|센터|교신/, ["mission control", "control center", "control room"]],
  [/지구/, ["earth", "earthrise"]],
  [/화성/, ["mars", "martian"]],
  [/금성/, ["venus"]],
  [/목성/, ["jupiter"]],
  [/토성/, ["saturn"]],
  [/명왕성/, ["pluto"]],
  [/혜성/, ["comet"]],
  [/소행성/, ["asteroid"]],
  [/태양/, ["sun", "solar"]],
  [/촬영|사진|영상|관측/, ["image", "photograph", "taken", "view", "picture"]],
  [/망원경/, ["telescope", "mirror"]],
];
const VIEW_WORDS = {
  pad: ["pad", "rollout"], ascent: ["launch", "liftoff"], orbit: ["orbit", "earth"], globe: ["earth", "orbit"],
  moon: ["moon", "lunar"], craft: ["spacecraft", "probe", "satellite"], touchdown: ["landing", "touchdown"], earthrise: ["earthrise"],
};

function chapterWords(chapter) {
  const text = `${chapter.title ?? ""} ${chapter.text ?? ""}`;
  const words = new Set(VIEW_WORDS[chapter.view] ?? []);
  for (const [pattern, list] of KEYWORDS) if (pattern.test(text)) list.forEach(w => words.add(w));
  return [...words];
}

// 챕터마다 설명이 가장 잘 맞는 사진을 고르고, 맞는 게 없으면 아직 안 쓴 사진을 순서대로 쓴다
// 같은 id가 두 번 나오는 챕터(아폴로 11호 "ascent" 등)는 두 번째부터 "id#2"로 구분한다
function chapterKeys(chapters) {
  const seen = new Map();
  return chapters.map(chapter => {
    const n = (seen.get(chapter.id) ?? 0) + 1;
    seen.set(chapter.id, n);
    return n > 1 ? `${chapter.id}#${n}` : chapter.id;
  });
}

function assignSlides(chapters, slides, picks = {}) {
  const keys = chapterKeys(chapters);
  const used = new Set();
  const plan = new Map();
  if (!slides.length && !Object.keys(picks).length) return plan;
  let next = 0;
  for (const [i, chapter] of chapters.entries()) {
    // 사람이 고른 챕터 사진이 있으면 그것부터
    if (picks[keys[i]]) { plan.set(keys[i], picks[keys[i]]); continue; }
    if (!slides.length) continue;
    const words = chapterWords(chapter);
    let best = -1;
    let bestScore = 0;
    slides.forEach((slide, index) => {
      if (used.has(index)) return;
      const desc = (slide.desc || "").toLowerCase();
      const score = words.reduce((sum, word) => sum + (desc.includes(word) ? 1 : 0), 0);
      if (score > bestScore) { bestScore = score; best = index; }
    });
    if (best < 0) {
      while (next < slides.length && used.has(next)) next++;
      best = next < slides.length ? next : (plan.size % slides.length);
    }
    used.add(best);
    plan.set(keys[i], slides[best]);
  }
  return plan;
}

function localSlides(missionId, local) {
  const entry = local[missionId];
  if (!entry?.file) return [];
  const list = [{ src: assetUrl(`/data/chronicle/photos/${entry.file}`), desc: entry.caption ?? "", page: entry.commons }];
  for (const more of entry.more ?? []) if (more.file) list.push({ src: assetUrl(`/data/chronicle/photos/${more.file}`), desc: more.caption ?? "", page: more.commons });
  return list;
}

// 초저사양·낮음 품질: 위키미디어 썸네일을 960px(초저사양) / 1280px(낮음)으로 받는다(1920px 대비 디코딩·GPU 메모리 절감)
function sized(src) {
  if (!isLowQuality() || !/\/thumb\//.test(src)) return src;
  const cap = isSuperLowQuality() ? 960 : 1280;
  return src.replace(/\/(\d+)px-([^/]+)$/, (all, width, name) => (Number(width) > cap ? `/${cap}px-${name}` : all));
}

function decode(src) {
  src = sized(src);
  const image = new Image();
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  image.src = src;
  return image.decode().then(() => image);
}

export function createSlideStage(host, mission, data) {
  const root = document.createElement("div");
  root.className = "slide-stage";
  const layers = [0, 1].map(() => {
    const layer = document.createElement("div");
    layer.className = "slide-layer";
    const img = document.createElement("img");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    layer.append(img);
    root.append(layer);
    return { layer, img };
  });
  const credit = document.createElement("a");
  credit.className = "slide-credit";
  credit.target = "_blank";
  credit.rel = "noopener";
  root.append(credit);
  host.append(root);

  let plan = new Map();
  let fallback = [];
  let front = 0;
  let shownKey = null;
  let shownChapter = null;
  let disposed = false;
  let pending = 0;
  let lastStep = -1;
  let lastWrite = 0;
  let motionT = 0;
  function motion(layer, t) {
    const dir = layer.layer.dataset.dir === "left" ? -1 : 1;
    layer.img.style.transform = `translate3d(${(dir * t * 1.6).toFixed(3)}%, 0, 0) scale(${(1.03 + t * 0.09).toFixed(4)})`;
  }
  function applyMotion(t) {
    motionT = t;
    for (const layer of layers) if (layer.layer.classList.contains("on")) motion(layer, t);
  }

  // 화면에 쓸 사진: 링크가 깨지면 앱에 들어 있는 사진으로
  async function load(slide, index) {
    try {
      return { slide, image: await decode(slide.src) };
    } catch {
      const local = fallback[index % Math.max(1, fallback.length)];
      if (!local) return null;
      try { return { slide: local, image: await decode(local.src) }; } catch { return null; }
    }
  }

  // 재생 시계의 챕터 → 사진 계획의 키. 같은 id가 여럿이면 시작 시각이 가장 가까운 쪽
  let stageChapters = [];
  let stageKeys = [];
  function keyOf(chapter) {
    const same = stageKeys.map((key, i) => [key, stageChapters[i]]).filter(([, c]) => c.id === chapter.id);
    if (same.length < 2) return same[0]?.[0] ?? chapter.id;
    const at = chapter.eventJd ?? chapter.startJd;
    const near = ([, c]) => Math.abs((c.start ? jdOf(c.start) : at) - at);
    return same.reduce((a, b) => (near(b) < near(a) ? b : a))[0];
  }

  async function show(chapter) {
    const chapterKey = keyOf(chapter);
    const slide = plan.get(chapterKey) ?? fallback[0];
    const key = slide?.src ?? null;
    if (!slide || key === shownKey) return;
    shownKey = key;
    const ticket = ++pending;
    const index = [...plan.keys()].indexOf(chapterKey);
    const loaded = await load(slide, Math.max(0, index));
    if (disposed || ticket !== pending || !loaded) return;
    const back = layers[1 - front];
    back.img.src = loaded.image.src;
    back.layer.dataset.dir = index % 2 ? "left" : "right";
    motion(back, motionT);
    back.layer.classList.add("on");
    layers[front].layer.classList.remove("on");
    front = 1 - front;
    const who = [loaded.slide.credit, loaded.slide.license].filter(Boolean).join(" · ");
    credit.textContent = who ? `사진: ${who}` : "사진: 위키미디어 공용";
    if (loaded.slide.page) credit.href = loaded.slide.page;
    else credit.removeAttribute("href");
    // 다음 챕터 사진을 미리 받아 둔다
    const ids = [...plan.keys()];
    const upcoming = plan.get(ids[index + 1]);
    if (upcoming) decode(upcoming.src).catch(() => {});
  }

  const ready = loadCatalog().then(async ({ slides, local }) => {
    fallback = localSlides(mission.id, local);
    const linked = slides[mission.id] ?? [];
    const chapters = mission.stage?.chapters ?? [];
    stageChapters = chapters;
    stageKeys = chapterKeys(chapters);
    // 링크 사진이 적은 임무는 앱에 들어 있는 사진을 뒤에 붙여 챕터마다 다른 사진이 나오게 한다
    plan = assignSlides(chapters, linked.length >= 3 ? linked : [...linked, ...fallback], slides._picks?.[mission.id]);
    const first = chapters[0];
    if (first) await show(first);
  });

  return {
    ready,
    setTime(jd, chapter) {
      if (!chapter) return;
      if (chapter !== shownChapter) {
        shownChapter = chapter;
        show(chapter);
      }
      // 챕터 안 진행률로 천천히 확대(재생·정지·스크럽에 그대로 따라간다)
      const span = (chapter.endJd ?? jd) - (chapter.startJd ?? jd);
      const t = span > 0 ? Math.min(1, Math.max(0, (jd - chapter.startJd) / span)) : 0;
      // 확대·이동은 사진 요소의 transform만 바꾼다(합성만, 다시 그리기 없음).
      // 챕터 전체에 걸쳐 9%만 확대되므로 1/1000 단위로 끊고, 초당 30번까지만 갱신한다
      const step = Math.round(t * 1000);
      const now = performance.now();
      if (step === lastStep || now - lastWrite < 33) return;
      lastStep = step;
      lastWrite = now;
      applyMotion(step / 1000);
    },
    setPaused() {},
    setMode() {},
    setLabels() {},
    readout() { return []; },
    altitude() { return null; },
    attitude() { return null; },
    engineLevel() { return 0; },
    engineAir() { return 1; },
    fairingJd() { return null; },
    worldName() { return "사진"; },
    dispose() {
      disposed = true;
      root.remove();
    },
  };
}
