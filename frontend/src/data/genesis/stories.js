// 제네시스 이야기 모델 (크로니클의 임무·투어에 해당)
//
// 조각(segment): 한 덩어리의 재현. 무엇이 있어야 시작하고(requires) 무엇을 남기는지(provides),
//   어떤 장면 렌더러를 쓰는지(scene), 장 목록을 어떻게 만드는지(build)를 가진다.
//   지금은 우주의 시작(cosmicDawn)과 별의 일생(star)이 있고, 태양계·잔해·우주의 끝이 같은 틀로 붙는다.
// 이야기(story): 선택기에 보이는 한 항목. 조각을 이어 붙인 것.
// 연결(link): 이야기가 끝난 뒤 이어 볼 다음 이야기와, 그 사이에 보여 줄 한 줄.
import { PRESETS } from "../../utils/stellarTrack";
import { beatSeconds, buildChapters } from "./documentary";
import { buildCosmicDawn } from "./cosmicDawn";
import { buildSolarSystem } from "./solarSystem";
import { buildRemnants } from "./remnants";
import { buildCosmicEnd } from "./cosmicEnd";
import { buildGalaxies } from "./galaxies";
import { buildFarFuture } from "./farFuture";

export const SEGMENTS = {
  cosmicDawn: {
    id: "cosmicDawn",
    title: "우주의 시작",
    scene: "cosmos",
    requires: [],
    provides: ["cloud"],
    build: ctx => buildCosmicDawn(ctx),
  },
  solarSystem: {
    id: "solarSystem",
    title: "태양계의 탄생",
    scene: "disk",
    requires: ["protostar"],
    provides: ["planets"],
    build: () => buildSolarSystem(),
  },
  remnants: {
    id: "remnants",
    title: "별의 잔해",
    scene: "remnant",
    requires: ["remnant"],
    provides: [],
    build: () => buildRemnants(),
  },
  cosmicEnd: {
    id: "cosmicEnd",
    title: "우주의 끝",
    scene: "fate",
    requires: [],
    provides: [],
    build: () => buildCosmicEnd(),
  },
  galaxies: {
    id: "galaxies",
    title: "은하와 거대 블랙홀",
    scene: "galaxy",
    requires: ["cloud"],
    provides: [],
    build: () => buildGalaxies(),
  },
  star: {
    id: "star",
    title: "별의 일생",
    scene: "star",
    requires: ["cloud"],
    provides: ["remnant", "elements"],
    build: ({ track, preset }) => buildChapters(track, preset),
  },
  farFuture: {
    id: "farFuture",
    title: "먼 미래",
    scene: "far",
    requires: ["remnant"],
    provides: [],
    build: ({ track, preset }) => buildFarFuture({ track, preset }),
  },
};

// 별 갈래의 대표: 가벼운 별 · 태양형 별 · 무거운 별 · 극대질량 별
export const STAR_GROUPS = ["proxima", "sun", "betelgeuse", "eta-carinae"];

const starStory = (p, extra = {}) => ({
  id: p.id, kind: "star", title: p.name, preset: p.id, note: p.note,
  segments: [{ segment: "cosmicDawn" }, { segment: "star" }, { segment: "farFuture" }], ...extra,
});

export const STORIES = [
  { id: "cosmic-dawn", kind: "cosmos", title: "우주의 시작", preset: "sun", note: "빅뱅 이전의 어둠에서 첫 별까지", segments: [{ segment: "cosmicDawn", variant: "full" }] },
  // 별은 갈래마다 대표 하나만 둔다(앞부분이 같은 이야기를 되풀이하지 않도록)
  ...STAR_GROUPS.map(id => starStory(PRESETS.find(p => p.id === id))),
  { id: "solar-system", kind: "planet", title: "태양계의 탄생", preset: "sun", note: "원반에서 행성이 자라고, 지구가 달을 얻기까지", segments: [{ segment: "solarSystem" }] },
  { id: "galaxies", kind: "galaxy", title: "은하와 거대 블랙홀", preset: "sun", note: "첫 은하 · 우리은하 · 궁수자리 A* · 퀘이사 · 밀크드로메다", segments: [{ segment: "galaxies" }] },
  { id: "cosmic-end", kind: "end", title: "우주의 끝", preset: "sun", note: "마지막 별 · 어둠의 시대 · 열죽음 · 빅 립 · 빅 크런치", segments: [{ segment: "cosmicEnd" }] },
  { id: "binary", kind: "binary", title: "쌍성", note: "짝별이 만드는 Ia형 초신성 · 킬로노바", segments: [] },
];

// 이야기가 끝난 뒤 이어 볼 다음 이야기. 여기에 없으면 권하지 않는다
const TO_GALAXY = "이 별도 우리은하를 이루는 수천억 개 가운데 하나입니다. 별들이 모인 은하와 그 중심의 거대 블랙홀로 가 봅니다.";
const LINKS = {
  // 첫 별 다음은 갈래가 여럿이라 하나로 잇지 않고 고르게 한다(시간상 훨씬 뒤인 은하·우주의 끝은 뺀다)
  "cosmic-dawn": { choices: [...STAR_GROUPS, "solar-system", "binary"], bridge: "첫 별들이 남긴 재에서 다음 세대의 별과 행성이 태어났습니다. 어떤 이야기를 이어서 볼까요?" },
  sun: { next: "solar-system", bridge: "태양이 태어날 때 남은 원반에서 행성들도 함께 태어났습니다. 태양계의 탄생을 봅니다." },
  proxima: { next: "galaxies", bridge: TO_GALAXY },
  betelgeuse: { next: "galaxies", bridge: TO_GALAXY },
  "eta-carinae": { next: "galaxies", bridge: TO_GALAXY },
  "solar-system": { next: "galaxies", bridge: "태양계는 우리은하를 2억 년에 한 바퀴씩 돕니다. 그 은하와 중심의 거대 블랙홀로 가 봅니다." },
  binary: { next: "galaxies", bridge: "짝을 이룬 별들도 은하의 일부일 뿐입니다. 별들이 모인 은하로 가 봅니다." },
  galaxies: { next: "cosmic-end", bridge: "은하가 합쳐진 뒤에도 시간은 흐릅니다. 별이 모두 꺼진 먼 미래로 가 봅니다." },
  "cosmic-end": { next: "cosmic-dawn", bridge: "우주의 끝까지 살펴보았습니다. 이제 138억 년 전으로 돌아가, 이 모든 것이 시작된 순간을 봅니다." },
};

export const storyById = id => STORIES.find(s => s.id === id) ?? null;

// 이야기가 끝난 뒤 권할 다음 이야기. 갈래가 여럿이면 choices(이야기 목록)를 준다
export function nextStory(id) {
  const link = LINKS[id];
  if (!link) return null;
  if (link.choices) return { choices: link.choices.map(storyById), bridge: link.bridge, tourTitle: "다음 이야기" };
  return { story: storyById(link.next), bridge: link.bridge, tourTitle: "이어서" };
}

// 이야기의 조각들을 이어 장 목록을 만든다. 장마다 어느 조각에서 왔는지 남긴다
// skip: 건너뛸 조각 id들(투어로 이어 볼 때 매번 같은 프롤로그를 되풀이하지 않는다).
// 그 조각이 이야기의 전부면(우주의 끝 → 우주의 시작) 건너뛰지 않는다
export function buildStoryChapters(story, ctx, { skip = [] } = {}) {
  const all = story?.segments ?? [], rest = all.filter(({ segment }) => !skip.includes(segment));
  const segs = rest.length ? rest : all;
  const parts = segs.flatMap(({ segment, variant }) => {
    const seg = SEGMENTS[segment];
    return seg ? seg.build(variant ? { ...ctx, variant } : ctx).map(c => ({ ...c, segment: seg.id, scene: seg.scene })) : [];
  });
  // 장 길이(초)는 비트 글자 수로 정한다. 조각이 미리 정했으면 그대로
  return parts.map((c, i) => ({ ...c, index: i, seconds: c.seconds ?? c.beats.reduce((a, b) => a + beatSeconds(b.text), 0) }));
}
