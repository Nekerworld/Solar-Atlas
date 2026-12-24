import wikipedia from "./codexWikipedia.json";

const wiki = "https://ko.wikipedia.org/w/index.php?title=%EC%9A%B0%EB%A6%AC_%EC%9D%80%ED%95%98&oldid=41697616";

const milkyWay = {
  image: {
    path: "/assets/codex/image/milky-way.jpg",
    alt: "중앙 막대에서 나선팔이 뻗어나가는 우리은하 상상도",
    credit: "우리은하 상상도 · NASA/JPL-Caltech",
    source: "https://www.jpl.nasa.gov/images/pia10748-our-milky-way-gets-a-makeover-artist-concept/",
  },
  facts: [
    ["형태", "막대나선은하"], ["소속", "국부은하군"], ["원반 지름", "약 8만 7,500광년 (추정)"],
    ["전체 질량", "태양 질량의 약 1조 배 규모 (추정)"], ["은하 중심 방향", "궁수자리"],
    ["태양의 위치", "오리온자리–백조자리 팔"],
  ],
  sections: [
    ["개요", "우리은하는 태양계가 속한 국부은하군의 막대나선은하다. 지구에서 보이는 은하수는 우리가 은하 원반 안쪽에서 많은 별이 모여 있는 방향을 바라본 모습이다. 은하 중심이 놓인 궁수자리 방향에서는 이 띠가 특히 밝게 보인다."],
    ["구조와 태양계의 위치", "별이 밀집한 중앙의 막대와 팽대부 바깥으로 원반과 나선팔이 이어진다. 태양계는 궁수자리 팔과 페르세우스자리 팔 사이의 오리온자리–백조자리 팔 주변에 있다. 은하 중심에는 궁수자리 A*가 있으며, 원반 바깥에는 구상성단과 암흑물질 등을 포함하는 헤일로가 펼쳐져 있다."],
    ["크기와 질량", "은하의 크기는 원반과 헤일로 중 어디까지 포함하는지에 따라 달라진다. 총질량도 보이는 별과 가스만 셀 때와 암흑물질 헤일로를 포함할 때 차이가 크다. 위 수치는 이 규모를 보여 주는 추정치다."],
  ],
  sources: [{ label: "한국어 위키백과 ‘우리 은하’ · 참고한 판", url: wiki }],
  related: ["black-hole:sgr-a", "galaxy:lmc", "galaxy:smc"],
};

const descriptions = {
  Sun: "태양은 태양계의 중심 항성이다. 핵융합으로 나온 에너지가 빛과 열의 형태로 행성에 전달된다.",
  Mercury: "수성은 태양에 가장 가까운 행성이다. 표면에 충돌구가 많고, 낮과 밤의 온도 차이가 크다.",
  Venus: "금성은 두꺼운 이산화탄소 대기와 구름으로 둘러싸여 있다. 강한 온실 효과로 표면 온도가 높다.",
  Earth: "지구는 태양에서 세 번째 행성으로, 표면 대부분을 바다가 덮고 있다. 달과 함께 운동하며 자전축이 기울어 계절이 생긴다.",
  Moon: "달은 지구의 자연위성이다. 공전과 자전 주기가 거의 같아 지구에서는 대체로 같은 면을 보게 된다.",
  Mars: "화성은 산화철이 섞인 표면 때문에 붉게 보이는 암석형 행성이다. 포보스와 데이모스가 주위를 돈다.",
  Jupiter: "목성은 태양계에서 가장 큰 행성이다. 가스층의 띠와 대적점이 두드러지며, 여러 위성 중에는 갈릴레이가 관측한 네 위성이 있다.",
  Saturn: "토성은 얼음과 암석 조각으로 이루어진 고리가 두드러지는 가스 행성이다. 타이탄을 비롯한 여러 위성이 주위를 돈다.",
  Uranus: "천왕성은 자전축이 공전면 쪽으로 크게 기운 얼음 거대 행성이다. 대기의 메테인이 붉은빛을 흡수해 청록색으로 보인다.",
  Neptune: "해왕성은 태양계 행성 가운데 태양에서 가장 멀다. 바람이 강한 대기와 위성 트리톤이 대표적인 특징이다.",
  Pluto: "명왕성은 카이퍼대의 왜소행성이다. 표면에는 질소 얼음이 있으며 카론을 비롯한 위성이 있다.",
};

const categoryDescriptions = {
  moon: "위성의 궤도와 중심 천체는 Solar Atlas의 태양계 장면에서 함께 볼 수 있다.",
  comet: "혜성이 태양에 가까워지면 표면의 얼음이 승화해 주변에 가스와 먼지가 퍼질 수 있다.",
  dwarf: "왜소행성은 태양 주위를 돌며 자체 중력으로 거의 둥글어졌지만, 궤도 주변의 다른 천체를 제거하지 못한 천체다.",
  region: "이 항목은 태양계 장면의 공간 영역을 나타낸다.",
  artifact: "태양계 장면에 수록된 인공물이다. 표시된 위치와 궤도는 앱에서 사용하는 모델을 따른다.",
};
const images = {
  Sun: {
    path: "/assets/codex/image/solar_system/sun.jpg", alt: "태양 동역학 관측위성이 촬영한 태양",
    credit: "태양 동역학 관측위성 · NASA/GSFC/SDO",
    source: "https://science.nasa.gov/photojournal/image-of-sun-from-nasas-solar-dynamics-observatory/",
  },
  Earth: {
    path: "/assets/codex/image/solar_system/earth.jpg", alt: "아폴로 17호에서 본 아프리카와 남극, 구름에 덮인 지구",
    credit: "푸른 구슬 · NASA Johnson Space Center",
    source: "https://science.nasa.gov/resource/the-blue-marble/",
  },
  Moon: {
    path: "/assets/codex/image/solar_system/moon.jpg", alt: "달 앞면의 바다와 충돌구를 보여 주는 관측 모자이크",
    credit: "달 앞면 모자이크 · NASA/GSFC/Arizona State University",
    source: "https://science.nasa.gov/photojournal/nearside-spectacular/",
  },
  Mars: {
    path: "/assets/codex/image/solar_system/mars-disk.jpg", alt: "타르시스 화산과 마리네리스 협곡이 보이는 붉은 화성 전면",
    credit: "화성 표면 색상 지도로 재구성한 전면 · Solar Atlas",
  },
  Jupiter: {
    path: "/assets/codex/image/solar_system/jupiter.jpg", alt: "카시니 관측 사진으로 재구성한 목성의 전면과 구름 띠",
    credit: "카시니 모자이크 · NASA/JPL/University of Arizona",
    source: "https://science.nasa.gov/photojournal/pj-high-resolution-globe-of-jupiter/",
  },
};

const formatter = new Intl.NumberFormat("ko", { maximumFractionDigits: 3 });
const measure = (value, unit) => Number.isFinite(value) && value > 0 ? `${formatter.format(value)} ${unit}` : null;

function withWikipedia(article, id) {
  const excerpt = wikipedia[id.toLowerCase()];
  if (!excerpt) return article;
  return { ...article, wiki: excerpt, sections: [["위키백과 개요", excerpt.text], ...article.sections] };
}

export function solarArticleImage(entry) {
  return entry.category === "solar" ? images[entry.record.name] : null;
}

export function codexArticle(entry) {
  if (entry?.id === "galaxy:milky-way") return withWikipedia(milkyWay, entry.id);
  if (entry?.category !== "solar") return null;
  const body = entry.record;
  const physicalBody = !["region", "artifact"].includes(body.category);
  const facts = [
    ["분류", entry.type], ["중심 천체", body.parentDisplayName],
    ["반경", physicalBody ? measure(body.physicalRadiusKm === undefined ? body.radius : body.physicalRadiusKm, "km") : null],
    ["궤도 장반경", physicalBody ? measure(body.orbit?.radius, "km") : null],
    ["공전 주기", measure(1 / Math.abs(body.orbit?.rotationPeriod), "일")],
    ["자전 주기", physicalBody ? measure(24 / Math.abs(body.rotationPeriod), "시간") : null],
    ["공식·임시 명칭", body.designation],
    ["안쪽 경계", body.category === "region" ? measure(body.innerRadius, "km") : null],
    ["바깥 경계", body.category === "region" ? measure(body.outerRadius, "km") : null],
    ["궤도 이심률", physicalBody && body.orbit?.radius > 0 && Number.isFinite(body.orbit.eccentricity)
      ? formatter.format(body.orbit.eccentricity) : null],
    ["궤도 경사각", physicalBody && body.orbit?.radius > 0 && Number.isFinite(body.orbit.inclination)
      ? formatter.format(body.orbit.inclination * 180 / Math.PI) + "°" : null],
    ["궤도 요소 기준 시점", body.orbitReferenceEpoch],
  ].filter(([, value]) => value);
  const intro = descriptions[body.name] ?? String(body.description || body.referenceNote ||
    (body.parentDisplayName ? `Solar Atlas의 ${body.parentDisplayName} 계통에 등록된 ${entry.type || "천체"}다.`
      : `Solar Atlas의 태양계 카탈로그에 등록된 ${entry.type || "천체"}다.`));
  const source = typeof body.orbitSource === "string" && body.orbitSource.startsWith("https://") ? body.orbitSource : null;
  const sources = source ? [{ label: "궤도 자료", url: source }] : [];
  if (body.name === "Phoebe") {
    sources.push({ label: "카시니 표면 지도 · NASA/JPL/SSI", url: "https://science.nasa.gov/photojournal/map-of-phoebe-december-2005/" });
  }
  if (body.category === "planet" || body.name === "Sun") {
    sources.push({ label: "NASA 태양계 안내", url: "https://science.nasa.gov/solar-system/solar-system-facts/" });
  }
  return withWikipedia({ facts, sources, image: images[body.name], modelNote: body.referenceNote, sections: [["개요", intro],
    ...(!descriptions[body.name] && categoryDescriptions[body.category] ?
      [["태양계에서 보기", categoryDescriptions[body.category]]] : [])], related: [] }, `sol:${body.name}`);
}
