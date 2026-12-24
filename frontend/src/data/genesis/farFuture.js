// 조각 '먼 미래': 별의 일생이 끝난 뒤 그 잔해가 맞는 운명. 별 이야기의 마지막에 붙는다.
// 잔해에 따라 길이 갈린다.
//   백색왜성 → 흑색왜성 → (양자 터널링 핵융합) 철 별 → 찬드라세카르 한계가 낮아진다
//             → 무거우면 흑색왜성 초신성, 가벼우면 아주 먼 훗날 터널링으로 무너져 중성자별
//   중성자별 → 식은 중성자별 → 터널링으로 무너져 블랙홀 → 호킹 복사로 증발
//   블랙홀   → 호킹 복사로 증발
// 양성자가 붕괴하지 않는다고 가정한 시나리오다(Dyson 1979, Caplan 2020).
// 장면은 '먼 미래' 장면(far)이 맡고, tunnel·capture는 미시 세계로 들어가 보여 준다.

// 도표 카드 제목(GenesisFarViz 모드별)
export const FAR_TITLES = {
  cool: "식어 가는 표면 온도", coolNs: "느려지는 자전", repel: "밀어내는 벽", ball: "공을 벽에 던지면", cloudy: "퍼져 있는 입자", tunnel: "양자 터널링",
  clock: "먼 미래의 시계 (0의 개수)", clockEnd: "먼 미래의 시계 (0의 개수)", binding: "원자핵의 안정성", chandra: "낮아지는 한계", chandraStar: "한계와 이 별의 질량",
  levels: "밀려 올라가는 전자", threshold: "흡수되는 문턱", capture: "전자 포획", squeeze: "크기의 변화", squeezeBh: "크기의 변화", squeezeDirect: "크기의 변화",
  hawking: "블랙홀의 수명", hawkEnd: "마지막 순간", horizon: "지평선에서 갈라지는 쌍", annihilate: "쌍생성과 쌍소멸",
};

// 낮아진 한계(철)보다 무거운 흑색왜성은 초신성으로 터진다
export const IRON_LIMIT = 1.16;

import { formatYears } from "../../utils/stellarTrack.js";
const fmt = m => (Math.round(m * 100) / 100).toString();
// age: 탄생 후 경과 시간 — 숫자면 log10(년), 문자열이면 그대로
// label: 자막 위 시간 글자를 직접 정할 때(없으면 age로 만든다)
const b = (sceneMode, when, text, vizMode, age, label) => ({ view: "star", sceneMode, when, text, ...(age != null ? { age: label ?? farAge(age) } : {}), ...(Array.isArray(vizMode) ? { viz: "far", vizMode: vizMode[0], cards: vizMode.map(mode => ({ viz: "far", mode })) } : vizMode ? { viz: "far", vizMode } : {}) });
const SUP = s => String(s).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const TOWER = `10의 10${SUP(76)}제곱 년`;
// 블랙홀이 호킹 복사로 증발하는 데 걸리는 시간(년): 2.1×10⁶⁷ × (M/M☉)³
export const hawkingYears = m => 2.1e67 * m ** 3;
// 앞자리 한 숫자만 남긴 글: 3.5e66 → "3×10⁶⁶년"
export function hawkingText(m) {
  const [lead, exp] = hawkingYears(m).toExponential(0).split("e+");
  return `${lead === "1" ? "" : `${lead}×`}10${SUP(exp)}년`;
}
export function farAge(age) {
  if (typeof age === "string") return `탄생 후 ${age}`;
  // 10¹⁶년을 넘으면 실수로 담을 수 없으니(10⁵⁰⁰ → Infinity) 지수를 그대로 쓴다
  return age < 16 ? `탄생 후 ${formatYears(10 ** age)}` : `탄생 후 10${SUP(age)}년`;
}

function whiteDwarfPath(ctx) {
  const { name, josa, mass } = ctx;
  const heavy = mass >= IRON_LIMIT;
  const chapters = [
    { id: "blackDwarf", title: "흑색왜성", beats: [
      b("blackDwarf", "약 1000조 년 뒤",
        "백색왜성은 남은 열을 아주 천천히 내보냅니다. 1000조 년쯤 지나면 빛을 거의 잃고, 차갑고 검은 흑색왜성이 됩니다. 이 무렵의 우주에는 새로 켜지는 별이 없습니다.", "cool", 15),
    ] },
    { id: "ironStar", title: "철 별", beats: [
      b("tunnel", "그 뒤로도 끝없이",
        "별 속의 원자핵들은 서로 밀어내는 힘에 막혀 맞닿지 못합니다. 그런데 양자역학의 세계에서는 아주 드물게 이 벽을 그대로 뚫고 지나가는 일이 일어납니다.", "repel", 30),
      b("tunnel", "벽 앞에서",
        "우리가 사는 거시세계에서 공을 벽에 던지면 언제나 벽에 튕겨져 나옵니다. 그런데 원자핵처럼 아주 작은 입자가 사는 미시세계에는 입자가 한 지점에 딱 존재하는 게 아니라 그 지점에 있을 확률로 표현됩니다.", ["ball", "cloudy"], 30),
      b("tunnel", "아주 드물게",
        "그 미세한 확률이 벽 너머까지 살짝 존재해서, 아주 드물게 입자가 벽 반대편에 나타날 수 있습니다. 벽을 넘은 것이 아니라 뚫고 지나간 것입니다. 이것을 양자 터널링 효과라고 합니다.", "tunnel", 30),
      b("tunnelMerge", "10¹⁵⁰⁰년에 걸쳐",
        "한 번 일어나기까지 상상할 수 없이 오래 걸리지만, 이 별에게 남은 시간은 거의 무한합니다. 원자핵들은 터널링으로 하나씩 합쳐지며 점점 무거워집니다.", "clock", 500),
      b("ironStar", "약 10¹⁵⁰⁰년 뒤",
        "결국 별 전체가 가장 안정된 원소인 철로 바뀝니다. 이러한 별을 철 별이라 합니다. 철 별은 아직까지는 양성자가 붕괴하지 않는다는 가정 하에서만 존재하는 이론 상의 천체입니다.", "binding", 1500),
    ] },
    { id: "limit", title: "낮아지는 한계", beats: [
      b("ironStar", "철로 바뀌는 동안",
        "이 별에서 중력으로 인한 붕괴를 버티는 것은 전자의 압력입니다. 원자핵이 철로 바뀌면 같은 무게 당 전자 수가 줄어들어 버틸 수 있는 최대 질량(찬드라세카르 한계)도 태양의 약 1.4 ~ 1.2배로 감소합니다.", "chandra", 1000),
      heavy
        ? b("limitBreak", "약 10¹¹⁰⁰년 뒤",
          `${name}${josa} 남긴 별은 태양의 ${fmt(mass)}배라, 찬드라세카르 한계를 넘어섭니다. 전자의 압력이 더는 버티지 못합니다.`, "chandraStar", 1100)
        : b("ironStar", "약 10¹⁵⁰⁰년 뒤",
          `${name}${josa} 남긴 별은 태양의 ${fmt(mass)}배로 찬드라세카르 한계보다 가볍습니다. 그래서 철 별로 남을 수 있습니다.`, "chandraStar", 1500),
    ] },
  ];
  if (heavy) {
    chapters.push({ id: "blackDwarfSN", title: "흑색왜성 초신성", beats: [
      b("captureHold", "짓눌린 전자",
        "별을 버티던 전자들은 서로 같은 자리에 겹칠 수 없어, 세게 짓눌릴수록 점점 더 높은 에너지로 밀려 올라갑니다.", "levels", 1100),
      b("captureHold", "더 버티기보다",
        "에너지가 너무 커진 전자는 원자핵 속 양성자에 흡수되는 편이 오히려 쉬워집니다. 양성자(+)와 전자(−)가 합쳐지면 전하가 없는 중성자가 됩니다.", "threshold", 1100),
      b("capture", "무너지는 순간",
        "짓눌린 철 원자핵 속으로 전자가 끌려 들어가 양성자와 만나 중성자가 됩니다(전자 포획). 버팀이 되던 전자가 사라지니 붕괴는 더 빨라집니다.", "capture", 1100),
      b("bdSupernova", "우주의 마지막 초신성",
        "별의 중심이 무너지며 바깥층을 날려 보냅니다. 흑색왜성 초신성입니다. 가운데에는 중성자별이 남습니다.", "squeeze", 1100),
    ] });
    // 중성자별이 남은 뒤에는 중성자별 경로의 마지막(블랙홀 붕괴 → 증발)으로 이어진다
    chapters.push(nsToBh(), ...hawking(1.4, TOWER));
  } else {
    // 무너진 뒤의 결말은 하나로 정해져 있지 않다 — 우주의 끝처럼 가능한 결말을 차례로 보여 준다
    const light = mass < 0.2;
    chapters.push({ id: "collapse", title: "결말 ① 중성자별", beats: [
      b("tunnel", "10의 10⁷⁶제곱 년 무렵",
        "그래도 여기서 끝은 아닙니다. 별 전체가 터널링으로 한꺼번에 무너질 확률이 아주 작게나마 있습니다. 이 시간은 1 뒤에 0을 10⁷⁶개 붙인 햇수 정도입니다.", "clockEnd", TOWER),
      b("captureHold", "짓눌린 전자",
        "별의 중력을 버티던 전자들은 서로 같은 자리에 겹칠 수 없어(파울리 배타 원리), 별 자신의 중력이 원자를 압축할수록 전자들은 점점 더 높은 에너지로 밀려 올라갑니다.", "levels", TOWER),
      b("captureHold", "더 버티기보다",
        "에너지가 너무 커진 전자는 원자핵의 궤도를 돌기보단 원자핵 속 양성자에 흡수되는 편이 오히려 쉬워집니다. 양성자(+)와 전자(−)가 합쳐지면 전하가 없는 중성자가 됩니다.", "threshold", TOWER),
      b("capture", "무너지는 순간",
        "중력을 이기지 못한 전자는 원자핵 속으로 끌려 들어가 양성자와 만나 중성자가 됩니다. 이 과정을 전자 포획이라 합니다.", "capture", TOWER),
      b("collapse", "결말 하나 · 중성자별로 남는다면",
        "철 별은 단숨에 중성자별로 무너지고, 그대로 식은 채 남습니다."
        + (light ? ` 다만 ${name}${josa} 남긴 별은 중성자별이 버틸 수 있는 최소 질량인 태양의 약 0.1배에 가까워, 이 결말은 확실하지 않습니다.` : ""), "squeeze", TOWER),
    ] }, { id: "collapseBh", title: "결말 ② 블랙홀", beats: [
      b("bhCollapse", "결말 둘 · 블랙홀로 무너진다면",
        "터널링으로 무너진 별이 중성자별에 머물지 않고 곧장 블랙홀이 될 수도 있습니다. 현대의 물리학 이론은 이 두 결말을 모두 가능성이 있다고 판단합니다.", "squeezeDirect", TOWER),
    ] }, ...hawking(mass, TOWER));
  }
  return chapters;
}

function neutronPath({ mass }) {
  return [
    { id: "coldNeutron", title: "식은 중성자별", beats: [
      b("coldNeutron", "수십억 년에 걸쳐",
        "시간이 흐름에 따라 중성자별도 열을 잃고 식어 갑니다. 에너지를 점차 잃으면서 회전이 느려지고 펄서의 빛줄기도 꺼집니다.", "coolNs", 10),
    ] },
    nsToBh(),
    ...hawking(mass, TOWER),
  ];
}

function nsToBh() {
  return { id: "collapse", title: "마지막 붕괴", beats: [
    b("tunnel", "10의 10⁷⁶제곱 년 무렵",
      "중성자별보다 조금 더 무거운 질량을 가지면 블랙홀로 붕괴하게 됩니다. 중성자별은 블랙홀로 붕괴하기에는 질량이 약간 모자라 붕괴를 피할 수 있습니다. 하지만 양자 터널링 효과로 인해, 아주 작은 확률로 한꺼번에 블랙홀로 붕괴할 수 있습니다.", "clockEnd", TOWER),
    b("bhCollapse", "그리고 마지막",
      "억겁의 시간이 지난 후, 아주 작은 확률을 뚫은 중성자별은 양자역학에 의해 블랙홀로 붕괴합니다.", "squeezeBh", TOWER),
  ] };
}

// mass: 블랙홀 질량(M☉). hAge: 무너져서 생긴 블랙홀이면 그때의 나이(증발 시간이 묻힐 만큼 길다)
function hawking(mass, hAge) {
  const span = `약 ${hawkingText(mass)}`;
  const when = hAge ? `그 뒤 ${span}` : `${span} 뒤`;
  hAge ??= span;
  return [
    { id: "hawking", title: "블랙홀의 증발", beats: [
      b("pairs", when,
        "양자역학에서는 텅 빈 공간도 완전히 비어 있지 않습니다. 입자와 반입자가 잠깐 쌍으로 생겨났다가, 곧 다시 만나 빛으로 사라집니다. 이 과정을 쌍생성과 쌍소멸이라 합니다.", "annihilate", hAge),
      b("pairsHorizon", "사건의 지평선에서",
        "그런데 이 쌍이 블랙홀의 경계인 사건의 지평선 바로 바깥에서 생기면, 하나는 안으로 떨어지고 짝을 잃은 하나는 바깥으로 빠져나갑니다. 블랙홀의 중력은 너무 강력해서 빛조차 빠져나가지 못하기 때문입니다.", "horizon", hAge),
      b("hawking", "아주 천천히",
        "빠져나간 입자는 블랙홀의 에너지를 조금씩 가지고 나갑니다. 그래서 블랙홀은 아주 천천히 질량을 잃습니다. 이것을 호킹 복사라고 부릅니다.", "hawking", hAge),
      b("hawking", "마지막 순간",
        "블랙홀이 작아질수록 더 뜨거워지고 증발도 빨라집니다. 마지막 순간, 블랙홀은 섬광과 함께 사라집니다.", "hawkEnd", hAge, `블랙홀이 된 뒤 ${span}`),
    ] },
  ];
}

export function buildFarFuture({ track, preset } = {}) {
  if (!track?.remnant) return [];
  const name = preset?.name ?? "이 별";
  const stage = track.remnant.stage;
  const ctx = { name, josa: topicSubject(name), mass: track.remnant.mass };
  const list = stage === "blackHole" ? hawking(ctx.mass)
    : stage === "neutronStar" ? neutronPath(ctx)
    : whiteDwarfPath(ctx);
  const at = track.total;
  return list.map(c => ({ id: `far-${c.id}`, title: c.title, stageKeys: ["remnant"], start: at, end: at, offTrack: true, beats: c.beats }));
}

// 이름 끝 받침에 따라 이/가 (영문·숫자로 끝나면 '가')
function topicSubject(name) {
  const c = name.trim().at(-1)?.charCodeAt(0) ?? 0;
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "이" : "가";
}
