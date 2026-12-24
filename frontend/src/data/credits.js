// 설정 › 정보 및 크레딧에 나오는 출처. 새 자료를 쓰면 여기 알맞은 묶음에 한 줄을 더한다.
// 직접 만든 것은 적지 않는다. 항목: { name, by(저작자·제공처), use(쓰는 곳), license, url }. url이 /로 시작하면 앱에 든 파일이다.
// lists: 사진·음악처럼 개수가 많은 자료. 펼칠 때만 불러온다(항목은 { title, by, license, url }).
import { assetUrl } from "../assetUrl";

const NASA = "NASA 미디어 지침";
const doi = id => `https://doi.org/${id}`;

// 라이선스 주소를 짧은 이름으로 바꾼다. 이름을 이미 적은 것은 그대로 둔다
export function licenseName(value = "") {
  const text = String(value ?? "");
  const cc = /creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)(?:\/(igo|[a-z]{2})(?=\/|$))?/.exec(text);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}${cc[3] ? ` ${cc[3].toUpperCase()}` : ""}`;
  if (text.includes("publicdomain/zero")) return "CC0";
  if (text.includes("nasa.gov")) return NASA;
  if (text.includes("irsa.ipac")) return "IRSA 이용 조건";
  if (text.includes("eso.org")) return "ESO 이용 조건";
  return /^https?:/.test(text) ? "이용 조건" : text;
}

const getJson = path => fetch(assetUrl(path)).then(response => {
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  return response.json();
});
const fileTitle = page => {
  const name = page.split("/File:").pop();
  let title = name;
  try { title = decodeURIComponent(name); } catch { /* 잘못된 주소 표기는 그대로 보인다 */ }
  return title.replace(/_/g, " ").replace(/\.\w{3,4}$/, "");
};
const byUrl = items => [...new Map(items.map(item => [item.url, item])).values()];

// NOTICE.md의 "- 설명 (주소, 구간)" 줄을 항목으로 바꾼다
export function parseNotice(text) {
  return byUrl(text.split(/\r?\n/).flatMap(line => {
    const url = /^- /.test(line) && /https:\/\/(?:www\.)?youtu[^\s)\],]+/.exec(line)?.[0];
    if (!url) return [];
    const title = line.slice(2).replace(url, "").replace(/\s*\(\s*[,)].*$/, "").replace(/^\s*—\s*/, "").trim();
    return [{ title: title || url, by: "", license: "", url }];
  }));
}

// 사진 묶음 안에 사진과 목록이 섞여 있어 src가 있는 것만 골라낸다
export function slideItems(node) {
  if (Array.isArray(node)) return node.flatMap(slideItems);
  if (!node || typeof node !== "object") return [];
  if (node.src) return [{ title: fileTitle(node.page), by: node.credit, license: node.license, url: node.page }];
  return Object.values(node).flatMap(slideItems);
}
export function photoItems(source) {
  return Object.values(source).filter(entry => entry?.file).flatMap(entry => [entry, ...(entry.more ?? [])])
    .map(photo => ({ title: photo.caption, by: photo.credit, license: photo.license, url: photo.commons ?? photo.source }));
}

const loadCodexImages = async () => Object.values((await import("./codexImages.json")).default).map(image => {
  const hidden = image.path?.includes("easteregg"); // 숨은 항목의 이름은 밝히지 않는다
  return { title: hidden ? "숨은 항목 그림" : image.alt, by: image.credit, license: image.license, url: hidden ? null : image.source };
});
const loadCodexTexts = async () => {
  const [wiki, content] = await Promise.all([import("./codexWikipedia.json"), import("./codexContent.json")]);
  return byUrl([
    ...Object.values(wiki.default).map(page => ({ title: page.title, by: "위키백과", license: page.license, url: page.revision })),
    ...Object.values(content.default).flatMap(entry => entry.references ?? []).map(reference => ({
      title: reference.label, url: reference.url,
      by: reference.url.includes("namu.wiki") ? "나무위키" : reference.url.includes("wikipedia.org") ? "위키백과" : "",
      license: reference.url.includes("namu.wiki") ? "CC BY-NC-SA 2.0 KR" : reference.url.includes("wikipedia.org") ? "CC BY-SA 4.0" : "",
    })),
  ]);
};
const loadNebulae = async () => {
  const kinds = { coordinateSource: "좌표", distanceSource: "거리", sizeSource: "크기" };
  const found = new Map();
  for (const [name, entry] of Object.entries((await import("./nebulaBakeMeasurements.json")).default)) {
    for (const [key, label] of Object.entries(kinds)) {
      const url = entry[key];
      if (!/^https?:/.test(url ?? "")) continue;
      const item = found.get(url) ?? { title: "", by: new URL(url).hostname.replace(/^www\./, ""), license: "", url, uses: [] };
      item.uses.push(`${name} ${label}`);
      found.set(url, item);
    }
  }
  return [...found.values()].map(({ uses, ...item }) => ({ ...item, title: uses.join(", ") }));
};
const loadMusic = async () => (await import("./musicTracks")).musicTracks
  .map(track => ({ title: track.title, by: track.details, license: track.license, url: track.source }));
const loadRadio = async () => {
  const response = await fetch(assetUrl("/audio/chronicle/NOTICE.md"));
  if (!response.ok) throw new Error(`NOTICE ${response.status}`);
  return parseNotice(await response.text());
};
const loadVideos = async () => {
  const { MISSION_VIDEOS, MILESTONE_VIDEOS } = await import("./chronicle/videos");
  return byUrl([...Object.values(MISSION_VIDEOS), ...Object.values(MILESTONE_VIDEOS)]
    .map(video => ({ title: video.title, by: video.channel, license: "YouTube 재생", url: `https://www.youtube.com/watch?v=${video.id}` })));
};

export const CREDIT_GROUPS = [
  {
    id: "solar", title: "태양계 궤도와 위치", items: [
      { name: "JPL Horizons", by: "NASA/JPL", use: "행성·위성·소천체·탐사선의 위치와 궤적", url: "https://ssd.jpl.nasa.gov/horizons/" },
      { name: "Small-Body Database", by: "NASA/JPL", use: "소행성·혜성·왜소행성의 궤도와 크기", url: "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html" },
      { name: "행성 위성 평균 궤도 요소", by: "NASA/JPL", use: "위성의 궤도", url: "https://ssd.jpl.nasa.gov/sats/elem/" },
      { name: "행성 근사 위치", by: "NASA/JPL", use: "행성의 궤도", url: "https://ssd.jpl.nasa.gov/planets/approx_pos.html" },
      { name: "Planetary Fact Sheet", by: "NASA NSSDCA", use: "천체의 물리량", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/" },
      { name: "하우메아 위성의 궤도", by: "Ragozzine & Brown (2009)", use: "히이아카·나마카", url: "https://arxiv.org/abs/0903.4213" },
      { name: "WGCCRE 2015 자전 요소", by: "Archinal 외 (2018), IAU", use: "천체의 자전축과 자전", url: doi("10.1007/s10569-017-9805-5") },
      { name: "Gazetteer of Planetary Nomenclature", by: "IAU · USGS", use: "달과 행성의 지명", license: "퍼블릭 도메인", url: "https://planetarynames.wr.usgs.gov/" },
      { name: "Natural Earth", by: "Natural Earth", use: "지구 도시의 위치", license: "퍼블릭 도메인", url: "https://www.naturalearthdata.com/" },
    ],
  },
  {
    id: "stars", title: "별·은하·성운", items: [
      { name: "Gaia DR3", by: "ESA/Gaia/DPAC", use: "별의 위치·거리·색, 천구의 별", license: "CC BY-SA 3.0 IGO", url: "https://www.cosmos.esa.int/web/gaia/dr3" },
      { name: "Gaia 별의 거리", by: "Bailer-Jones 외 (2021)", use: "천구의 별", url: doi("10.3847/1538-3881/abd806") },
      { name: "The 10 parsec sample in the Gaia era", by: "Reylé 외 (2021, 2023 갱신판)", use: "가까운 항성계", license: "CC BY-NC-SA", url: doi("10.1051/0004-6361/202140985") },
      { name: "우리은하 세페이드 변광성", by: "Skowron 외 (2019), OGLE", use: "먼 별의 분포", url: doi("10.1126/science.aau3181") },
      { name: "우리은하 나선팔 구조", by: "Reid 외 (2019)", use: "나선팔의 모양", url: "https://arxiv.org/abs/1910.03357" },
      { name: "우리은하 상상도", by: "NASA/JPL-Caltech", use: "은하 구조 참고", license: NASA, url: "https://science.nasa.gov/resource/the-milky-way-galaxy/" },
      { name: "구상성단", by: "Vasiliev & Baumgardt (2021)", use: "성단의 별과 운동", license: "CC BY 4.0", url: doi("10.1093/mnras/stab1475") },
      { name: "구상성단의 거리와 운동", by: "Baumgardt 외 (2019)", use: "성단의 위치와 운동", url: doi("10.1093/mnras/sty2997") },
      { name: "산개성단", by: "Hunt & Reffert (2024)", use: "성단의 별과 성질", license: "CC BY 4.0", url: doi("10.1051/0004-6361/202348662") },
      { name: "GaiaTools", by: "Galactic Dynamics Oxford", use: "구상성단의 3차원 운동", url: "https://github.com/GalacticDynamics-Oxford/GaiaTools" },
      { name: "NASA Exoplanet Archive", by: "NASA/IPAC", use: "외계행성", url: "https://exoplanetarchive.ipac.caltech.edu/" },
      { name: "ATNF Pulsar Catalogue", by: "CSIRO", use: "펄서", url: "https://www.atnf.csiro.au/research/pulsar/psrcat/" },
      { name: "BlackCAT", by: "Corral-Santana 외 (2016)", use: "항성 질량 블랙홀", url: doi("10.1051/0004-6361/201527130") },
      { name: "백색왜성 목록", by: "Gentile Fusillo 외 (2021)", use: "백색왜성", url: doi("10.1093/mnras/stab2672") },
      { name: "40파섹 안의 백색왜성", by: "O'Brien 외 (2024)", use: "백색왜성", url: doi("10.1093/mnras/stad3773") },
      { name: "20파섹 안의 별과 갈색왜성", by: "Kirkpatrick 외 (2024)", use: "갈색왜성", url: doi("10.3847/1538-4365/ad24e2") },
      { name: "Sixth Orbit Catalog (WDS)", by: "미국 해군 천문대", use: "쌍성의 궤도", url: "https://crf.usno.navy.mil/wds-orb6" },
      { name: "SIMBAD", by: "CDS, 스트라스부르", use: "별과 성운의 좌표", url: "https://simbad.cds.unistra.fr/" },
      { name: "Celestia 별 목록", by: "Celestia 프로젝트 · ESA 히파르코스", use: "별자리의 별과 선", url: "https://celestiaproject.space/" },
      { name: "Milky-Way-Visualization · milky-way-sim", by: "공개 프로젝트", use: "우리은하 별 배치 참고" },
    ],
    lists: [{ title: "성운별 좌표·거리·크기 출처", load: loadNebulae }],
  },
  {
    id: "images", title: "천체 이미지와 지형", items: [
      { name: "Solar Textures", by: "Solar System Scope", use: "태양·행성·달의 표면", license: "CC BY 4.0", url: "https://www.solarsystemscope.com/textures/" },
      { name: "천체 텍스처 이미지", by: "Planet Texture Maps Wiki 제작자들", use: "위성·왜소행성의 표면", license: "CC BY-NC-SA 4.0", url: "/assets/planet-texture-maps/CREDITS.html" },
      { name: "금성 마젤란 레이더 지도", by: "NASA/JPL-Caltech", use: "금성 표면", license: "JPL 이미지 정책", url: "https://maps.jpl.nasa.gov/tmaps/venus.html" },
      { name: "Blue Marble · 야간 불빛", by: "NASA Earth Observatory · NOAA · GIBS", use: "크로니클의 지구 확대 지도", license: NASA, url: "https://nasa-gibs.github.io/gibs-api-docs/" },
      { name: "달 LROC · 화성 바이킹 · 금성 마젤란 지도", by: "NASA · 애리조나 주립대 · USGS", use: "크로니클의 확대 지도", url: "https://planetarymaps.usgs.gov/" },
      { name: "달 지형 (LRO LOLA)", by: "NASA SVS", use: "달의 높낮이", license: NASA, url: "https://svs.gsfc.nasa.gov/4720/" },
      { name: "화성 지형 (MGS MOLA)", by: "NASA PDS", use: "화성의 높낮이", license: NASA, url: "https://pds-geosciences.wustl.edu/missions/mgs/megdr.html" },
      { name: "지구 지형 (ETOPO 2022)", by: "NOAA NCEI", use: "지구의 높낮이", url: "https://www.ncei.noaa.gov/products/etopo-global-relief-model" },
      { name: "말머리성운·불꽃성운 사진", by: "ESO and Digitized Sky Survey 2 · Davide De Martin", use: "성운의 무늬 (흑백 변환, 별빛 제거)", license: "CC BY 4.0", url: "https://www.eso.org/public/images/eso0949k/" },
      { name: "오리온성운 사진", by: "ESO", use: "성운의 무늬 (흑백 변환, 별빛 제거)", license: "CC BY 4.0", url: "https://www.eso.org/public/images/eso0421a/" },
      { name: "마녀머리성운 사진", by: "Zdeněk Bardon/ESO", use: "성운의 무늬 (흑백 변환, 별빛 제거)", license: "CC BY 4.0", url: "https://www.eso.org/public/images/witchhead-ch17-bardon-cc/" },
      { name: "보도블록 사진", by: "JaCrispy / Dreamstime", use: "플라네타리움의 바닥 (이음매 없이 가공)", license: "Dreamstime 라이선스", url: "https://www.dreamstime.com/" },
    ],
  },
  {
    id: "models", title: "3D 모델", items: [
      { name: "인공물 3D 모델", by: "저작자별 상세 표기", use: "수정한 내용까지 모두 보기", url: "/assets/models/CREDITS.html" },
      { name: "자연 천체 모델 · 표면 표현", by: "NASA · ESA · PDS · Stooke 외", use: "위성·소행성·혜성", url: "/assets/models/natural/CREDITS.html" },
      { name: "추가 자연 천체 모델", by: "DAMIT · NASA/JPL · ISAS/JAXA 외", use: "소행성·왜소행성·혜성", url: "/assets/models/natural/EXPANSION_CREDITS.html" },
      { name: "Hubble space telescope", by: "Cybertron B-127", use: "허블 우주망원경", license: "CC BY 4.0", url: "/assets/models/community/hubble/ATTRIBUTION.txt" },
      { name: "ISS - International Space Station", by: "rhuket", use: "국제우주정거장", license: "CC BY 4.0", url: "https://sketchfab.com/3d-models/33c72dd6671c40b3ae5bf90c917a6adb" },
      { name: "tianGong", by: "w29572227", use: "톈궁 우주정거장", license: "CC BY 4.0", url: "https://sketchfab.com/3d-models/tiangong-aca22b1dd6d242c1ae7b88de2f483b77" },
      { name: "Voyager 1&2", by: "Sheikh Miah", use: "보이저 1·2호", license: "CC BY 4.0", url: "https://sketchfab.com/3d-models/edac5c8bbbec4321b49bff0da2ca4fda" },
      { name: "James Webb Space Telescope", by: "Isaac Kishibe", use: "제임스 웹 우주망원경", license: "CC BY 4.0", url: "https://sketchfab.com/3d-models/c5addca8cba14edfa346fda22442bc37" },
      { name: "Juno OBJ Transparent", by: "mbrennan · NASA/JPL-Caltech", use: "주노", license: "CC BY 4.0", url: "https://sketchfab.com/3d-models/6b37230169d44874998e0ddcb106ca8e" },
      { name: "New Horizons", by: "NASA/VTAD", use: "뉴 허라이즌스", license: NASA, url: "https://science.nasa.gov/resource/new-horizons-3d-model/" },
      { name: "Pioneer 10", by: "NASA/JPL", use: "파이어니어 10·11호", license: NASA, url: "https://science.nasa.gov/3d-resources/pioneer/" },
    ],
  },
  {
    id: "chronicle", title: "크로니클", items: [
      { name: "아폴로 11호 임무 보고서", by: "NASA", use: "사건의 시각과 수치", url: "https://ntrs.nasa.gov/citations/19700008096" },
      { name: "Apollo by the Numbers (SP-4029)", by: "NASA", use: "아폴로 11호의 비행 경로", url: "https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm" },
      { name: "임무 기록", by: "NASA · ESA · JAXA · ISRO · CNSA · KARI 외", use: "임무별 원문은 재현 화면의 출처 버튼에서 볼 수 있습니다" },
      { name: "국기", by: "Wikimedia Commons · FlagCDN", use: "나라 표지", license: "퍼블릭 도메인", url: "https://commons.wikimedia.org/wiki/Category:SVG_flags_by_country" },
      { name: "찬드라얀 3호·필레 교신", by: "ISRO Official · ESA", use: "관제 음성", license: "CC BY 3.0 · ESA 이용 조건", url: "/audio/chronicle/LICENSE.md" },
      { name: "NASA 역사 음성", by: "NASA", use: "교신과 엔진 소리", license: NASA, url: "https://www.nasa.gov/historical-sounds/" },
      { name: "연출된 교신음", by: "Piper · LibriTTS-R", use: "녹음이 없는 장면의 합성음", license: "CC BY 4.0 · CC0", url: "https://www.openslr.org/141/" },
    ],
    lists: [
      { title: "임무 재현 사진", load: async () => byUrl(slideItems(await getJson("/data/chronicle/slides.json"))) },
      { title: "연표 사진", load: async () => photoItems(await getJson("/data/chronicle/photos/SOURCE.json")) },
      { title: "교신·발사 녹음", load: loadRadio },
      { title: "실제 영상", load: loadVideos },
    ],
  },
  {
    id: "sky", title: "플라네타리움", items: [
      { name: "Celestiary", by: "Pablo Mayrgundter", use: "천구 엔진", license: "ISC", url: "https://github.com/celestiary/web" },
      { name: "Gaia DR3 별 타일", by: "ESA/Gaia/DPAC · Celestiary", use: "천구의 별", license: "CC BY-SA 3.0 IGO", url: "/sky/large/gaia/v1/LICENSE.txt" },
      { name: "별자리 그림", by: "Stellarium · Johan Meuris", use: "별자리 그림 85장", license: "Free Art License", url: "/constellation-art/NOTICE.md" },
      { name: "d3-celestial", by: "Olaf Frohn", use: "별자리 경계", license: "BSD 3-Clause", url: "https://github.com/ofrohn/d3-celestial" },
      { name: "위성 구름 사진", by: "NASA EOSDIS GIBS", use: "지구의 실제 구름", license: NASA, url: "https://nasa-gibs.github.io/gibs-api-docs/" },
    ],
  },
  {
    id: "theory", title: "제네시스·샌드박스", items: [
      { name: "solar_evolution", by: "oklo", use: "태양의 일생 모형", license: "MIT", url: "https://github.com/oklo/solar_evolution" },
      { name: "MESA r26.04.1", by: "MESA 개발진", use: "별 진화 계산", url: "https://zenodo.org/records/19722306" },
      { name: "죽어 가는 우주", by: "Adams & Laughlin (1997)", use: "마지막 별과 먼 미래", url: doi("10.1103/RevModPhys.69.337") },
      { name: "먼 은하가 사라지는 때", by: "Krauss & Scherrer (2007)", use: "먼 미래의 우주", url: doi("10.1007/s10714-007-0472-9") },
      { name: "빅 립", by: "Caldwell 외 (2003)", use: "우주의 결말", url: doi("10.1103/PhysRevLett.91.071301") },
      { name: "우주의 수명", by: "Luu, Qiu & Tye (2025)", use: "우주의 결말", url: "https://arxiv.org/abs/2506.24011" },
      { name: "Orbital Playground", by: "Nordin Belkacemi", use: "샌드박스 궤도 계산 참고", url: "https://github.com/nordinbelkacemi/orbital-playground" },
      { name: "Gravitas", by: "공개 프로젝트", use: "샌드박스 구성 참고", url: "https://gravitas-kappa.vercel.app/" },
    ],
  },
  {
    id: "docs", title: "도감·아틀라스", items: [
      { name: "위키백과", by: "위키백과 기여자", use: "도감 글과 아틀라스 답변", license: "CC BY-SA 4.0", url: "https://ko.wikipedia.org/" },
      { name: "나무위키", by: "나무위키 기여자", use: "도감 글과 아틀라스 답변", license: "CC BY-NC-SA 2.0 KR", url: "https://namu.wiki/" },
      { name: "Wikidata", by: "Wikidata 기여자", use: "천체의 속성", license: "CC0", url: "https://www.wikidata.org/" },
      { name: "NASA Science", by: "NASA", use: "천체 설명", license: NASA, url: "https://science.nasa.gov/" },
      { name: "AllWISE 적외선 사진", by: "NASA/WISE · NASA/IPAC IRSA · CDS HiPS", use: "성단과 성운 사진", license: "IRSA 이용 조건", url: "https://www.ipac.caltech.edu/doi/10.26131/IRSA151" },
      { name: "숨은 항목의 그림", by: "각 작품의 저작권자", use: "도감의 숨은 항목" },
    ],
    lists: [
      { title: "도감 사진", load: loadCodexImages },
      { title: "도감 글", load: loadCodexTexts },
    ],
  },
  {
    id: "planner", title: "아스테리아 관측 계획", items: [
      { name: "Open-Meteo", by: "Open-Meteo.com", use: "날씨 예보", license: "CC BY 4.0", url: "https://open-meteo.com/" },
      { name: "Google Maps Platform", by: "Google", use: "장소 검색과 지도", license: "Google 이용약관", url: "https://developers.google.com/maps" },
      { name: "Black Marble 2016", by: "NASA EOSDIS GIBS", use: "관측지 주변의 불빛", license: NASA, url: "https://nasa-gibs.github.io/gibs-api-docs/" },
      { name: "2027 Meteor Shower Calendar", by: "국제유성기구 (IMO)", use: "유성우 일정", url: "https://imo.net/files/meteor-shower/cal2027.pdf" },
      { name: "Astronomy Engine", by: "Don Cross", use: "뜨고 지는 시각 계산", license: "MIT", url: "https://github.com/cosinekitty/astronomy" },
    ],
  },
  {
    id: "audio", title: "음악과 효과음", items: [
      { name: "Scott Buckley", by: "scottbuckley.com.au", use: "배경음악", license: "CC BY 4.0", url: "https://www.scottbuckley.com.au/" },
      { name: "Kevin MacLeod", by: "incompetech.com", use: "배경음악", license: "CC BY 4.0", url: "https://incompetech.com/" },
      { name: "클래식·우주 앰비언트", by: "Wikimedia Commons · OpenGameArt", use: "배경음악. 표기 전문 보기", license: "곡마다 다름", url: "/assets/music/CREDITS.txt" },
      { name: "Sci-fi Sounds", by: "Kenney", use: "오디세이 효과음", license: "CC0", url: "https://kenney.nl/assets/sci-fi-sounds" },
      { name: "Fighter Jet Engine Startup Sound Effect", by: "YouTube 업로더", use: "오디세이 엔진 소리", license: "허락받아 사용", url: "https://youtu.be/O3SpU75ZpHY" },
      { name: "Sounds of a Rocket Blasting in Space", by: "YouTube 업로더", use: "오디세이 부스터 소리", license: "허락받아 사용", url: "https://youtu.be/B-yqeT5cfPU" },
      { name: "Voyager Engineering NIGHT SHIFT Ambience", by: "ender4life", use: "오디세이 워프 소리", license: "허락받아 사용", url: "https://youtu.be/B_IrmMic724" },
      { name: "braam", by: "unfa", use: "효과음", license: "CC0", url: "https://commons.wikimedia.org/wiki/File:647712_unfa_braam.flac" },
      { name: "Phonk Riser (1) Sample", by: "UnKnownrNone", use: "효과음 (거꾸로 재생)", license: "CC0", url: "https://commons.wikimedia.org/wiki/File:Phonk_Riser_(1)_Sample.wav" },
    ],
    lists: [{ title: "배경음악", load: loadMusic }],
  },
  {
    id: "software", title: "소프트웨어와 글꼴", items: [
      { name: "model-solar-system", by: "nbetts", use: "유니버스의 바탕이 된 프로젝트", url: "https://github.com/nbetts/model-solar-system" },
      { name: "Three.js", by: "three.js authors", use: "3D 화면", license: "MIT", url: "https://threejs.org/" },
      { name: "Vue · Vue Router · Vite", by: "Evan You 외", use: "화면 구성", license: "MIT", url: "https://vuejs.org/" },
      { name: "postprocessing", by: "Raoul van Rüschen", use: "화면 효과", license: "Zlib", url: "https://github.com/pmndrs/postprocessing" },
      { name: "Draco", by: "Google", use: "3D 모델 압축", license: "Apache 2.0", url: "https://github.com/google/draco" },
      { name: "Django · Django REST framework", by: "각 개발진", use: "서버", license: "BSD 3-Clause", url: "https://www.djangoproject.com/" },
      { name: "LangGraph · LangChain", by: "LangChain", use: "AI 답변 흐름", license: "MIT", url: "https://github.com/langchain-ai/langgraph" },
      { name: "Chroma", by: "Chroma", use: "문서 검색", license: "Apache 2.0", url: "https://github.com/chroma-core/chroma" },
      { name: "Space Grotesk", by: "Florian Karsten", use: "글꼴", license: "SIL OFL 1.1", url: "https://fonts.google.com/specimen/Space+Grotesk" },
    ],
  },
];
