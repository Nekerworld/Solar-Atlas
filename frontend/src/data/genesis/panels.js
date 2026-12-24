// 별이 아닌 이야기(우주·은하·태양계·잔해·우주의 끝)의 좌우 패널 구성.
//   left.card(ctx)   왼쪽 신분증 카드: { eyebrow, name, sub, fields: [{ k, v }], tabs?, tab?, bars? }
//   right.rows       오른쪽 자료 행: { id, label, value? } (그리는 법은 GenesisStoryPanels가 id로 정한다)
//   right.auto       장 id → 그 장에서 자동으로 펼칠 행
// ctx = { chapter, beat, tab } (tab: 사용자가 고른 탭 id, 없으면 장에 맞는 기본값)

const COSMOS_GAUGE = {
  void: { era: "빅뱅 이전", age: "알 수 없음", temp: "알 수 없음", size: "알 수 없음" },
  inflation: { era: "급팽창", age: "10⁻³⁶ ~ 10⁻³²초", temp: "가늠하기 어려울 만큼", size: "순식간에 10²⁶배 이상" },
  seeds: { era: "급팽창의 끝", age: "약 10⁻³²초", temp: "10²⁷ K 안팎(추정)", size: "지금 보이는 우주 전체가 주먹만 했을 것" },
  quarkSoup: { era: "쿼크 시대", age: "10⁻¹²초", temp: "약 1000조 K", size: "지금의 약 1000조분의 1" },
  annihilation: { era: "물질이 남다", age: "약 10⁻⁶초", temp: "약 10조 K", size: "지금의 수조분의 1" },
  hadron: { era: "양성자·중성자의 시대", age: "10⁻⁶초 ~ 1초", temp: "약 2조 → 100억 K", size: "지금의 수천억분의 1" },
  neutronFreeze: { era: "중성자가 남다", age: "약 1초", temp: "약 100억 K", size: "지금의 약 40억분의 1" },
  bigbang: { era: "빅뱅", age: "1초 미만", temp: "100억 K 이상", size: "지금의 100억분의 1 이하" },
  nucleo: { era: "원소 합성", age: "약 3분", temp: "약 10억 K", size: "지금의 약 4억분의 1" },
  nuclei: { era: "원소 합성", age: "약 3분", temp: "약 10억 K", size: "지금의 약 4억분의 1" },
  nucleoEnd: { era: "원소 합성의 끝", age: "약 20분", temp: "약 3억 K", size: "지금의 약 1억분의 1" },
  plasmaFog: { era: "빛이 갇힌 시대", age: "수만 년", temp: "수만 K", size: "지금의 약 1만분의 1" },
  cmb: { era: "재결합 · 첫 빛", age: "38만 년", temp: "약 3000 K", size: "지금의 약 1100분의 1" },
  recombine: { era: "재결합 · 첫 빛", age: "38만 년", temp: "약 3000 K", size: "지금의 약 1100분의 1" },
  cmbNow: { era: "우주배경복사", age: "138억 년을 건너온 빛", temp: "2.7 K", size: "빛의 파장이 1100배 늘어남" },
  dark: { era: "암흑 시대", age: "38만 ~ 1억 년", temp: "수천 ~ 수십 K", size: "지금의 수십분의 1" },
  web: { era: "암흑 시대 · 우주 그물", age: "수천만 년", temp: "수백 ~ 수십 K", size: "지금의 수십분의 1" },
  molecule: { era: "첫 분자", age: "수십만 ~ 수천만 년", temp: "수천 ~ 수십 K", size: "지금의 수십 ~ 수백분의 1" },
  cooling: { era: "첫 성간가스", age: "약 1억 년", temp: "구름 속 약 200 K", size: "지금의 약 25분의 1" },
  collapse: { era: "첫 별의 탄생", age: "1억 ~ 2억 년", temp: "구름 중심이 점점 뜨거워짐", size: "지금의 약 20분의 1" },
  firstStars: { era: "우주의 새벽", age: "약 1억 ~ 2억 년", temp: "약 50 K", size: "지금의 약 20분의 1" },
  reion: { era: "재이온화", age: "수억 ~ 10억 년", temp: "기체가 다시 약 1만 K", size: "지금의 약 10분의 1" },
  recycle: { era: "은하의 시대", age: "수억 ~ 수십억 년", temp: "수십 ~ 수 K", size: "지금의 몇분의 1" },
  now: { era: "지금", age: "138억 년", temp: "2.7 K", size: "지금" },
};
const COSMOS_MIX = {
  hadron: [["양성자", 50, "#ff9e7a"], ["중성자", 50, "#9fc4ff"]],
  neutronFreeze: [["양성자", 86, "#ff9e7a"], ["중성자", 14, "#9fc4ff"]],
  nucleo: [["수소", 75, "#9fc4ff"], ["헬륨", 25, "#ffd27a"], ["무거운 원소", 0, "#ff8a5a"]],
  recycle: [["수소", 74, "#9fc4ff"], ["헬륨", 24.6, "#ffd27a"], ["무거운 원소", 1.4, "#ff8a5a"]],
};
// 아직 원자핵이 없는 시기에 막대 대신 보일 한 줄
const COSMOS_EMPTY = {
  void: "알 수 없음", inflation: "아직 물질이라 부를 것이 없음", seeds: "아직 물질이라 부를 것이 없음",
  quarkSoup: "쿼크와 글루온이 뒤엉킨 뜨거운 수프", annihilation: "물질과 반물질이 서로 지워지는 중", bigbang: "아직 원자핵도 없는 뜨거운 입자 수프",
};
const cosmosMix = mode => {
  if (mode in COSMOS_EMPTY) return null;
  if (["recycle", "now"].includes(mode)) return COSMOS_MIX.recycle;
  return COSMOS_MIX[mode] ?? COSMOS_MIX.nucleo;
};

const GALAXY_CARDS = {
  firstGalaxies: { eyebrow: "가장 먼 은하 가운데 하나", name: "JADES-GS-z14-0", fields: [
    { k: "보이는 시점", v: "빅뱅 후 약 2억 9천만 년" }, { k: "지름", v: "약 1600광년" }, { k: "발견", v: "2024년 · 제임스 웹 망원경" }, { k: "모습", v: "작고 밝은 덩어리" }] },
  mwBirth: { eyebrow: "우리은하가 삼킨 은하", name: "가이아-엔켈라두스", fields: [
    { k: "부딪힌 때", v: "약 80억~110억 년 전" }, { k: "질량", v: "당시 우리은하의 약 1/4 (추정)" }, { k: "남은 흔적", v: "헤일로 별들의 길쭉한 궤도" }, { k: "발견", v: "2018년 · 가이아 위성" }] },
  milkyWay: { eyebrow: "우리가 사는 은하", name: "우리은하", fields: [
    { k: "형태", v: "막대나선은하" }, { k: "지름", v: "약 10만 광년" }, { k: "별", v: "1000억 ~ 4000억 개" }, { k: "중심 블랙홀", v: "태양의 약 400만 배" }, { k: "태양의 공전", v: "2억 3천만 년에 한 바퀴" }] },
  sgrA: { eyebrow: "우리은하 중심의 블랙홀", name: "궁수자리 A*", fields: [
    { k: "질량", v: "태양의 약 400만 배(430만)" }, { k: "거리", v: "약 2만 6천 광년" }, { k: "지평선 지름", v: "약 0.17 AU · 수성 궤도보다 작음" }, { k: "첫 사진", v: "2022년 · 사건의 지평선 망원경" }] },
  quasar: { eyebrow: "처음 확인된 퀘이사", name: "3C 273", fields: [
    { k: "거리", v: "약 24억 광년" }, { k: "밝기", v: "우리은하 전체의 약 100배" }, { k: "중심 블랙홀", v: "태양의 약 9억 배" }, { k: "발견", v: "1963년" }] },
  milkdromeda: { eyebrow: "먼 미래의 은하", name: "밀크드로메다", fields: [
    { k: "형태", v: "거대 타원은하" }, { k: "별", v: "1조 개 이상" }, { k: "생기는 때", v: "부딪힌다면 수십억~100억 년 뒤" }, { k: "중심 블랙홀", v: "두 블랙홀이 합쳐진 하나" }] },
  collision: { eyebrow: "가장 가까운 큰 이웃", name: "안드로메다 은하", fields: [
    { k: "거리", v: "약 250만 광년" }, { k: "지름", v: "약 15만 ~ 20만 광년" }, { k: "별", v: "약 1조 개" }, { k: "다가오는 속도", v: "초속 약 110 km" }, { k: "중심 블랙홀", v: "태양의 약 1억 배" }] },
};

export const PLANET_TABS = [
  { id: "mercury", label: "수성", c: "#b9a28c", fields: [["태양 거리", "0.39 AU"], ["지름", "지구의 0.38배"], ["재료", "암석 · 금속"], ["위성", "없음"]] },
  { id: "venus", label: "금성", c: "#e8c98a", fields: [["태양 거리", "0.72 AU"], ["지름", "지구의 0.95배"], ["재료", "암석"], ["위성", "없음"]] },
  { id: "earth", label: "지구", c: "#5b8fd6", fields: [["태양 거리", "1 AU"], ["지름", "12,742 km"], ["재료", "암석 · 금속"], ["위성", "달 1개"]] },
  { id: "mars", label: "화성", c: "#d0694a", fields: [["태양 거리", "1.52 AU"], ["지름", "지구의 0.53배"], ["재료", "암석"], ["위성", "2개"]] },
  { id: "jupiter", label: "목성", c: "#d9b48a", fields: [["태양 거리", "5.2 AU"], ["지름", "지구의 11.2배"], ["재료", "수소 · 헬륨 기체"], ["위성", "90개 이상"]] },
  { id: "saturn", label: "토성", c: "#e6cf9a", fields: [["태양 거리", "9.5 AU"], ["지름", "지구의 9.4배"], ["재료", "수소 · 헬륨 기체"], ["위성", "270개 이상"]] },
  { id: "uranus", label: "천왕성", c: "#9fd8e0", fields: [["태양 거리", "19.2 AU"], ["지름", "지구의 4.0배"], ["재료", "물 · 메테인 · 암모니아 얼음"], ["위성", "28개"]] },
  { id: "neptune", label: "해왕성", c: "#5a7fe0", fields: [["태양 거리", "30.1 AU"], ["지름", "지구의 3.9배"], ["재료", "물 · 메테인 · 암모니아 얼음"], ["위성", "16개"]] },
];
const PLANET_DEFAULT = { disk: "earth", snowline: "jupiter", growth: "earth", giants: "jupiter", migration: "neptune", moon: "earth", rings: "saturn", today: "earth" };

export const REMNANT_TABS = [
  { id: "wd", label: "백색왜성", c: "#e8eeff", eyebrow: "예: 시리우스 B", fields: [["질량", "태양의 약 1배"], ["지름", "약 1만 2천 km · 지구만 함"], ["무게를 버티는 힘", "전자의 축퇴압"], ["표면 온도", "약 2만 5천 K"]] },
  { id: "ns", label: "중성자별", c: "#9fc4ff", eyebrow: "예: 게 성운 펄서", fields: [["질량", "태양의 약 1.4배"], ["지름", "약 20 km"], ["무게를 버티는 힘", "중성자의 축퇴압 · 핵력"], ["회전", "1초에 30바퀴"]] },
  { id: "mag", label: "마그네타", c: "#c9a4ff", eyebrow: "예: SGR 1806-20", fields: [["자기장", "약 1000조 가우스"], ["지름", "약 20 km"], ["사건", "2004년 거대 섬광이 지구 대기를 흔듦"], ["회전", "7.5초에 한 바퀴"]] },
  { id: "bh", label: "블랙홀", c: "#ff9e5a", eyebrow: "예: 백조자리 X-1", fields: [["질량", "태양의 약 21배"], ["지평선 지름", "약 120 km"], ["무게를 버티는 힘", "없음 · 끝없이 무너짐"], ["찾는 법", "짝별에서 빼앗은 기체의 엑스선"]] },
];
const REMNANT_DEFAULT = { whiteDwarf: "wd", neutron: "ns", magnetar: "mag", blackhole: "bh", merger: "ns" };

const END_CLOCK = {
  now: { era: "별의 시대", exp: "약 138억 년", mix: [["빛나는 별", 70], ["별의 잔해", 25], ["블랙홀", 5]] },
  lastStars: { era: "별의 시대의 끝", exp: "약 10¹⁴년(100조 년)", mix: [["빛나는 별", 5], ["별의 잔해", 80], ["블랙홀", 15]] },
  darkEra: { era: "축퇴의 시대 → 블랙홀의 시대", exp: "약 10¹⁵ ~ 10¹⁰⁰년", mix: [["별의 잔해", 30], ["블랙홀", 40], ["옅은 입자·빛", 30]] },
  heatDeath: { era: "암흑의 시대", exp: "약 10¹⁰⁰년 이후", mix: [["옅은 입자·빛", 100]] },
  bigRip: { era: "빅 립", exp: "수백억 년보다 먼 미래(일어난다면)", mix: [["빛나는 별", 70], ["별의 잔해", 25], ["블랙홀", 5]] },
  bigCrunch: { era: "빅 크런치", exp: "수백억 년 뒤(일어난다면)", mix: [["빛나는 별", 70], ["별의 잔해", 25], ["블랙홀", 5]] },
};
const MIX_COLORS = { "빛나는 별": "#ffd27a", "별의 잔해": "#9fc4ff", "블랙홀": "#9a7cff", "옅은 입자·빛": "#5d6472" };

// 먼 미래(별 이야기의 끝): 장마다 10ⁿ년 시계 카드
const FAR_CARDS = {
  blackDwarf: { name: "흑색왜성", fields: [["시각", "약 10¹⁵년"], ["남은 것", "빛을 잃은 탄소·산소(또는 헬륨) 덩어리"], ["버티는 힘", "전자의 축퇴압"]] },
  ironStar: { name: "철 별", fields: [["시각", "약 10¹⁵⁰⁰년"], ["바꾸는 힘", "양자 터널링으로 일어나는 차가운 핵융합"], ["남은 것", "철 원자핵(가장 안정한 원소)"]] },
  limit: { name: "찬드라세카르 한계", fields: [["탄소·산소일 때", "태양의 약 1.4배"], ["철일 때", "태양의 약 1.2배"], ["낮아지는 이유", "같은 무게에 든 전자 수가 줄어듦"]] },
  blackDwarfSN: { name: "흑색왜성 초신성", fields: [["시각", "약 10¹¹⁰⁰년부터"], ["일으키는 것", "전자 포획으로 버팀이 무너짐"], ["남는 것", "중성자별"]] },
  collapse: { name: "마지막 붕괴", fields: [["시각", "10의 10⁷⁶제곱 년 무렵"], ["일으키는 것", "별 전체의 양자 터널링"], ["남는 것", "중성자별 또는 블랙홀"]] },
  coldNeutron: { name: "식은 중성자별", fields: [["시각", "수십억 년 이상"], ["버티는 힘", "중성자의 축퇴압 · 핵력"], ["빛", "펄서의 빛줄기도 꺼짐"]] },
  hawking: { name: "호킹 복사", fields: [["시각", "10⁶⁴년 이상(무거울수록 더 김)"], ["내보내는 것", "빛 · 전자 · 양전자 같은 입자"], ["마지막", "작아질수록 빨라져 섬광으로 사라짐"]] },
};

const tabbed = (list, id) => list.find(t => t.id === id) ?? list[0];

export const PANELS = {
  "cosmic-dawn": {
    left: {
      card: ({ beat }) => {
        const mode = beat?.vizMode ?? "bigbang";
        const g = COSMOS_GAUGE[mode] ?? COSMOS_GAUGE.bigbang;
        const mix = cosmosMix(mode);
        return {
          eyebrow: "우주 계기판", name: g.era,
          fields: [{ k: "나이", v: g.age }, { k: "온도", v: g.temp }, { k: "크기", v: g.size }],
          bars: mix ? { title: "보통 물질의 구성(질량)", items: mix.map(([k, v, c]) => ({ k, v, c, text: `${v}%` })) } : { title: "보통 물질의 구성", empty: COSMOS_EMPTY[mode] },
        };
      },
    },
    right: {
      rows: [{ id: "eras", label: "시대 연표" }, { id: "forces", label: "네 가지 힘" }, { id: "cmb", label: "우주배경복사" }, { id: "nucleo", label: "원소 비율" }],
      auto: { before: "eras", bigbang: "eras", quarks: "forces", nuclei: "nucleo", firstLight: "cmb", firstStars: "nucleo" },
    },
  },
  galaxies: {
    left: { card: ({ chapter }) => GALAXY_CARDS[chapter?.id] ?? GALAXY_CARDS.milkyWay },
    right: {
      rows: [{ id: "hubble", label: "은하의 모양" }, { id: "rotation", label: "회전 곡선 · 직접 해 보기" }, { id: "local", label: "이웃 은하들" }, { id: "bhRelation", label: "블랙홀과 은하" }],
      auto: { firstGalaxies: "hubble", mwBirth: "local", milkyWay: "rotation", sgrA: "bhRelation", quasar: "bhRelation", collision: "local", milkdromeda: "hubble" },
    },
  },
  "solar-system": {
    left: {
      card: ({ chapter, tab }) => {
        const t = tabbed(PLANET_TABS, tab ?? PLANET_DEFAULT[chapter?.id]);
        return { eyebrow: "행성", name: t.label, tabs: PLANET_TABS, tab: t.id, color: t.c, fields: t.fields.map(([k, v]) => ({ k, v })) };
      },
    },
    right: {
      rows: [{ id: "planetTable", label: "행성 비교" }, { id: "materials", label: "재료가 갈린 이유" }, { id: "earthTimeline", label: "지구의 연대표" }, { id: "moonDistance", label: "달까지의 거리" }],
      auto: { disk: "materials", snowline: "materials", growth: "planetTable", giants: "planetTable", migration: "planetTable", moon: "moonDistance", rings: "planetTable", today: "earthTimeline" },
    },
  },
  remnants: {
    left: {
      card: ({ chapter, tab }) => {
        const t = tabbed(REMNANT_TABS, tab ?? REMNANT_DEFAULT[chapter?.id]);
        return { eyebrow: t.eyebrow, name: t.label, tabs: REMNANT_TABS, tab: t.id, color: t.c, fields: t.fields.map(([k, v]) => ({ k, v })) };
      },
    },
    right: {
      rows: [{ id: "destiny", label: "질량과 운명" }, { id: "catalog", label: "실제 천체들" }],
      auto: { whiteDwarf: "destiny", neutron: "catalog", magnetar: "catalog", blackhole: "destiny", merger: "catalog" },
    },
  },
  "far-future": {
    left: {
      card: ({ chapter, beat }) => {
        const c = FAR_CARDS[chapter?.id?.replace(/^far-/, "")] ?? FAR_CARDS.blackDwarf;
        return { eyebrow: "10ⁿ년 시계", name: c.name, fields: [{ k: "지금 장면", v: beat?.when ?? "" }, ...c.fields.map(([k, v]) => ({ k, v }))].filter(f => f.v) };
      },
    },
    right: {
      rows: [{ id: "farEras", label: "먼 미래 연표" }],
      auto: { "far-blackDwarf": "farEras", "far-ironStar": "farEras", "far-limit": "farEras", "far-blackDwarfSN": "farEras", "far-collapse": "farEras", "far-coldNeutron": "farEras", "far-hawking": "farEras" },
    },
  },
  "cosmic-end": {
    left: {
      card: ({ chapter }) => {
        const c = END_CLOCK[chapter?.id] ?? END_CLOCK.now;
        return {
          eyebrow: "10ⁿ년 시계", name: c.era, fields: [{ k: "시각", v: c.exp }],
          bars: { title: "우주에 남은 것 (대략적인 개념도)", items: c.mix.map(([k, v]) => ({ k, v, c: MIX_COLORS[k], text: `${v}%` })) },
        };
      },
    },
    right: {
      rows: [{ id: "darkEnergy", label: "암흑 에너지 · 직접 해 보기" }, { id: "endEras", label: "시대 이름표" }],
      auto: { now: "endEras", lastStars: "endEras", darkEra: "endEras", heatDeath: "darkEnergy", bigRip: "darkEnergy", bigCrunch: "darkEnergy" },
    },
  },
};

export const panelsFor = storyId => PANELS[storyId] ?? null;

// 장이 어느 조각에서 왔는지로 패널을 고른다(별 이야기 앞의 우주 프롤로그도 우주 패널을 쓴다)
const SEGMENT_PANEL = { cosmicDawn: "cosmic-dawn", galaxies: "galaxies", solarSystem: "solar-system", remnants: "remnants", cosmicEnd: "cosmic-end", farFuture: "far-future" };
export const panelKeyFor = segment => SEGMENT_PANEL[segment] ?? null;
