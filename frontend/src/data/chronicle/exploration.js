// 유니버스 천체·표면 지명 → 크로니클 임무 연결.
// 콜아웃의 "탐사 순간" 버튼은 임무 재생이 아니라 타임라인으로 가서 해당 임무들을 강조한다.
import { missions } from "./catalog";

const BODY_MISSIONS = {
  Moon: ["luna-2", "luna-3", "luna-9", "surveyor-1", "apollo-8-earthrise", "apollo-11", "apollo-13", "lunokhod-1", "luna-16", "apollo-17", "change-1", "kaguya", "chandrayaan-1", "change-3", "change-4", "beresheet", "chandrayaan-2", "change-5", "danuri", "artemis-1", "chandrayaan-3", "slim", "change-6", "artemis-2"],
  Mars: ["mariner-4", "mars-3", "mariner-9", "viking-1", "viking-2", "mars-pathfinder", "spirit", "opportunity", "phoenix", "curiosity", "mangalyaan", "insight", "hope", "tianwen-1", "perseverance"],
  Venus: ["venera-7", "venera-9", "venera-13", "pioneer-venus", "vega-1", "akatsuki"],
  Mercury: ["messenger", "bepicolombo"],
  Sun: ["ulysses", "parker", "aditya-l1"],
  Jupiter: ["pioneer-10", "voyager-1", "voyager-2", "ulysses", "galileo", "juno"],
  Io: ["voyager-1", "galileo", "juno"],
  Europa: ["voyager-2", "galileo", "juno", "europa-clipper"],
  Ganymede: ["galileo", "juno"],
  Callisto: ["galileo"],
  Saturn: ["voyager-1", "voyager-2", "cassini-huygens"],
  Titan: ["voyager-1", "cassini-huygens"],
  Enceladus: ["cassini-huygens"],
  Uranus: ["voyager-2"],
  Neptune: ["voyager-2"],
  Triton: ["voyager-2"],
  Pluto: ["new-horizons-pluto"],
  Charon: ["new-horizons-pluto"],
  Arrokoth: ["new-horizons-pluto"],
  Ceres: ["dawn"],
  Vesta: ["dawn"],
  Bennu: ["osiris-rex"],
  Ryugu: ["hayabusa2"],
  Itokawa: ["hayabusa"],
  Didymos: ["dart", "hera"],
  Dimorphos: ["dart", "hera"],
  Psyche: ["psyche"],
  ChuryumovGerasimenko: ["rosetta-philae"],
  Halley: ["vega-1", "giotto", "sakigake-suisei"],
  Tempel1: ["deep-impact"],
  Wild2: ["stardust"],
  Voyager1: ["voyager-1"],
  Voyager2: ["voyager-2"],
  NewHorizons: ["new-horizons-pluto"],
};

// "천체:지명(영문)" → 임무
const PLACE_MISSIONS = {
  "Moon:Apollo 11": ["apollo-11"], "Moon:Apollo 12": ["apollo-12"], "Moon:Apollo 14": ["apollo-14"], "Moon:Apollo 15": ["apollo-15"], "Moon:Apollo 16": ["apollo-16"],
  "Moon:Chang'e 3": ["change-3"], "Moon:Chang'e 5": ["change-5"], "Moon:Chang'e 6": ["change-6"], "Moon:Chandrayaan-3": ["chandrayaan-3"], "Moon:SLIM": ["slim"],
  "Moon:Lunokhod 1": ["lunokhod-1"], "Moon:Surveyor 1": ["surveyor-1"], "Moon:Mare Tranquillitatis": ["apollo-11"], "Moon:Apollo 17": ["apollo-17"],
  "Moon:Luna 9": ["luna-9"], "Moon:Luna 16": ["luna-16"], "Moon:Chang'e 4": ["change-4"],
  "Mars:Curiosity": ["curiosity"], "Mars:Gale": ["curiosity"], "Mars:Perseverance": ["perseverance"], "Mars:Jezero": ["perseverance"],
  "Mars:InSight": ["insight"], "Mars:Viking 1": ["viking-1"], "Mars:Viking 2": ["viking-2"], "Mars:Pathfinder": ["mars-pathfinder"],
  "Mars:Spirit": ["spirit"], "Mars:Opportunity": ["opportunity"], "Mars:Phoenix": ["phoenix"], "Mars:Zhurong": ["tianwen-1"],
  "Venus:Venera 7": ["venera-7"], "Venus:Venera 9": ["venera-9"], "Venus:Venera 13": ["venera-13"],
  "Earth:Naro Space Center": ["naro-3", "nuri-1", "nuri-2", "nuri-3"],
  "Earth:Kennedy Space Center": ["explorer-1", "apollo-8-earthrise", "apollo-11", "apollo-13", "apollo-17", "skylab", "sts-1", "hubble", "falcon9-landing", "falcon-heavy-demo", "crew-dragon-demo2", "inspiration4", "artemis-1", "artemis-2"],
  "Earth:Baikonur Cosmodrome": ["sputnik-1", "sputnik-2", "luna-2", "luna-3", "vostok-1", "vostok-6", "voskhod-2", "luna-9", "venera-7", "salyut-1", "mir"],
  "Earth:Tanegashima Space Center": ["kaguya", "akatsuki", "ikaros", "hayabusa2", "hope", "slim"],
  "Earth:Jiuquan Satellite Launch Center": ["dfh-1", "shenzhou-5", "shenzhou-7", "tiangong-1"],
  "Earth:Xichang Satellite Launch Center": ["change-1", "change-3", "change-4"],
  "Earth:Wenchang Spacecraft Launch Site": ["long-march-5", "change-5", "tianwen-1", "change-6", "tiangong"],
  "Earth:Rocket Lab Launch Complex 1 (Māhia)": ["electron-still-testing"],
  "Earth:Johnson Space Center": ["apollo-11", "apollo-13", "iss"],
  "Earth:Guiana Space Centre (Kourou)": ["ariane-1", "rosetta-philae", "herschel-planck", "jwst", "bepicolombo"],
};

const known = new Set(missions.map(m => m.id));
const order = new Map(missions.map((m, i) => [m.id, i]));
const keep = ids => (ids ?? []).filter(id => known.has(id));
const elsewhere = new Set(Object.values(BODY_MISSIONS).flat());
// 지구: 다른 천체로 가지 않은 임무(궤도·정거장·발사체 시험 등)
const EARTH = missions.filter(m => !elsewhere.has(m.id)).map(m => m.id);

export const bodyMissions = name => (name === "Earth" ? EARTH : keep(BODY_MISSIONS[name]));
// 지구 발사장: 임무 데이터의 발사 좌표가 기지 근처(위도·경도 1.5° 안)면 그 기지에서 쏜 임무로 본다
const NEAR_DEG = 1.5;
const launchedFrom = place => missions
  .filter(m => {
    const site = m.stage?.launch?.site;
    return site && Math.abs(site[0] - place.latitude) < NEAR_DEG && Math.abs(((site[1] - place.longitude + 540) % 360) - 180) < NEAR_DEG;
  })
  .map(m => m.id);
export const placeMissions = place => {
  if (!place) return [];
  const manual = keep(PLACE_MISSIONS[`${place.body}:${place.name}`]);
  const auto = place.body === "Earth" && Number.isFinite(place.latitude) ? launchedFrom(place) : [];
  const ids = new Set([...manual, ...auto]);
  return [...ids].sort((a, b) => order.get(a) - order.get(b));
};
// 지구의 기지(발사장·관제 센터)인지: 콜아웃에서 "N개 임무"로 묶어 보여 준다
export const isEarthBase = place => place?.body === "Earth";
export const missionTitle = id => missions.find(m => m.id === id)?.title ?? id;

// 콜아웃의 최초 탐사 단추: 지구는 첫 유인 비행, 달은 첫 유인 착륙, 나머지는 가장 이른 탐사 임무
const FIRST_OVERRIDE = { Earth: "vostok-1", Moon: "apollo-11" };
// 달에 처음 닿은 것은 1959년 루나 2호라, 달과 지구는 "유인"이라고 밝힌다
export const firstMissionLabel = name => ({ Earth: "최초 유인 우주비행", Moon: "최초 유인 착륙" })[name] ?? "최초 탐사 순간";
export const firstMission = name => {
  const id = FIRST_OVERRIDE[name] ?? keep(BODY_MISSIONS[name]).sort((a, b) => order.get(a) - order.get(b))[0];
  return id && known.has(id) ? missions.find(m => m.id === id) : null;
};

// 임무가 향한 천체들(BODY_MISSIONS 순서). 탐사선 자체 항목(Voyager1 등)은 뺀다
const CRAFT_KEYS = new Set(["Voyager1", "Voyager2", "NewHorizons"]);
export const missionBodies = id => Object.entries(BODY_MISSIONS)
  .filter(([name, ids]) => !CRAFT_KEYS.has(name) && ids.includes(id)).map(([name]) => name);
