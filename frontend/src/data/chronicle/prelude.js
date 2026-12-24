// 발사 장면이 없던 임무(지구–달, 행성 탐사)에 발사대 → 지구 궤도 진입 구간을 붙인다.
// 발사 시각은 각 임무의 공식 발사 시각(UTC), 발사체 치수는 대략값(m)이다.
import { ev, skip } from "./events";
import { ascentText, coastText, injectionText, padText } from "./launchNarration";
import { applyFlightHardware, flightHardware, orionSolarDeployment } from "./flightHardware";
import { jdOf } from "../../utils/missionClock";

export const SITES = {
  kennedy: [28.608, -80.604], cape: [28.562, -80.577], baikonur: [45.92, 63.342], kourou: [5.236, -52.775],
  xichang: [28.246, 102.027], sriharikota: [13.72, 80.23], tanegashima: [30.4, 130.97], uchinoura: [31.251, 131.079],
  vandenberg: [34.632, -120.611], wenchang: [19.614, 110.951],
};
export const SITE_NAMES = {
  kennedy: "케네디 우주센터 39번 발사대", cape: "케이프커내버럴 공군기지", baikonur: "바이코누르 우주기지", kourou: "기아나 우주센터",
  xichang: "시창 위성발사센터", sriharikota: "사티시 다완 우주센터", tanegashima: "다네가시마 우주센터", uchinoura: "우치노우라 우주공간관측소",
  vandenberg: "밴던버그 우주군기지", wenchang: "원창 우주발사장",
};
// 발사탑 모양: lattice(붉은 격자탑), tulip(바이코누르식 지지대), gantry(회색 정비탑)
const SITE_TOWER = { kennedy: "lattice", cape: "lattice", baikonur: "tulip", kourou: "gantry", xichang: "gantry", sriharikota: "gantry",
  tanegashima: "gantry", uchinoura: "rail", vandenberg: "gantry", wenchang: "gantry" };

const s = (length, separateSec, extra = {}) => ({ length, separateSec, ...extra });
const LAUNCHERS = {
  saturnV: { stages: [s(42, 162), s(25, 548), s(18, 709)], color: "#f1f1ee", payload: "capsule", insertSec: 709 },
  r7: { stages: [s(19, 120, { boosters: 4 }), s(20, 300), s(3, 540)], color: "#c9cdd2", insertSec: 540 },
  // 1단은 고체 부스터가 떨어질 무렵 점화해 혼자 더 탄다(바이킹 1호 비행 기록: 1단 분리 260초, 2단 분리 474초)
  titan3e: { stages: [s(22, 260, { boosters: 2 }), s(9, 474), s(9.6, 600)], color: "#d8d2c4", insertSec: 600 },
  // NASA 카시니 발사 보도 자료(1997-10) 36쪽: 1단 분리 5분 21초, 2단 분리 9분 13초, 센타우르 1차 연소 131초
  titan4b: { stages: [s(26, 321, { boosters: 2 }), s(10, 553), s(9, 696)], color: "#d8d2c4", insertSec: 696 },
  atlasCentaur: { stages: [s(21, 250), s(9, 700)], color: "#d9dde2", insertSec: 700 },
  atlasAgena: { stages: [s(21, 300), s(7, 620)], color: "#d9dde2", insertSec: 620 },
  atlasV: { stages: [s(32, 255, { color: "#cf9a62" }), s(12.7, 900)], color: "#eef0f2", insertSec: 900 },
  // 델타 II: GEM 9개(6+3)는 발사체 매핑에서 따로 떨어진다. 1단 → 2단 → 3단(Star 48B)
  delta2: { stages: [s(26, 263, { boosters: 9, color: "#4f8a86" }), s(6, 600), s(2, 700)], color: "#eef0f2", insertSec: 600 },
  ariane1: { stages: [s(18, 145), s(11, 280), s(9, 860)], color: "#e9e7e0", insertSec: 860 },
  ariane5: { stages: [s(30, 530, { boosters: 2 }), s(10, 1500)], color: "#f2f2ef", insertSec: 1500 },
  shuttle: { stages: [s(47, 124, { boosters: 2, shuttle: true }), s(37, 510)], color: "#e9ecef", insertSec: 520 },
  mv: { stages: [s(14, 75), s(11, 200), s(7, 400)], color: "#e9e7e0", insertSec: 450 },
  h2a: { stages: [s(37, 390, { boosters: 2 }), s(9, 900)], color: "#e8e6e0", insertSec: 900 },
  cz3b: { stages: [s(28, 160, { boosters: 4 }), s(12, 340), s(12, 1100)], color: "#e9eae6", insertSec: 1100 },
  lvm3: { stages: [s(21, 310, { boosters: 2 }), s(13, 500), s(13, 980)], color: "#e7e4dc", insertSec: 980 },
  pslv: { stages: [s(20, 110, { boosters: 6 }), s(12, 260), s(4, 520), s(3, 1200)], color: "#d8d6cf", insertSec: 1200 },
  deltaIVH: { stages: [s(41, 330, { boosters: 2, color: "#e48a3a" }), s(13, 1000), s(2, 1100)], color: "#e48a3a", insertSec: 1000 },
  // 몰니야: 부스터 → 블록 A → 블록 I → 블록 L
  molniya: { stages: [s(19, 120, { boosters: 4 }), s(20, 300), s(3, 540), s(3, 600)], color: "#c9cdd2", insertSec: 540 },
  proton: { stages: [s(21, 124), s(14, 334), s(7, 580), s(6, 600)], color: "#c9cdd2", insertSec: 600 },
  soyuzFregat: { stages: [s(19, 118, { boosters: 4 }), s(7, 287), s(6, 560), s(2, 650)], color: "#c9cdd2", insertSec: 560 },
  // 부스터는 174초에 떨어지고 1단은 495초까지 붙어 있다(3호기 비행 기록, 4호기도 같음). 2단은 708초에 한 번 꺼졌다가 다시 켜져 약 37분 뒤 탐사선을 놓는다
  cz5: { stages: [s(33, 495, { boosters: 4 }), s(12, 2200, { cutoffSec: 708 })], color: "#f1f0ea", insertSec: 708 },
  falconHeavy: { stages: [s(42, 154, { boosters: 2 }), s(13, 520)], color: "#e9ecef", insertSec: 520 },
  falcon9: { stages: [s(47, 160), s(14, 540)], color: "#eef0f2", insertSec: 540 },
  sls: { stages: [s(65, 480, { boosters: 2, color: "#d9772f" }), s(14, 900)], color: "#eef0f2", payload: "capsule", insertSec: 900 },
};

export const PRELUDES = {
  "luna-2": ["1959-09-12 06:39:42", "baikonur", "r7"],
  "luna-3": ["1959-10-04 00:43:40", "baikonur", "r7"],
  "luna-9": ["1966-01-31 11:41:37", "baikonur", "molniya"],
  "venera-7": ["1970-08-17 05:38:22", "baikonur", "molniya"],
  "apollo-8-earthrise": ["1968-12-21 12:51:00", "kennedy", "saturnV"],
  "apollo-11": ["1969-07-16 13:32:00", "kennedy", "saturnV"],
  "apollo-13": ["1970-04-11 19:13:00", "kennedy", "saturnV"],
  "apollo-17": ["1972-12-07 05:33:00", "kennedy", "saturnV"],
  "change-4": ["2018-12-07 18:23:00", "xichang", "cz3b"],
  "chandrayaan-3": ["2023-07-14 09:05:17", "sriharikota", "lvm3"],
  "mariner-4": ["1964-11-28 14:22:01", "cape", "atlasAgena"],
  "pioneer-10": ["1972-03-03 01:49:04", "cape", "atlasCentaur"],
  "viking-1": ["1975-08-20 21:22:00", "cape", "titan3e"],
  "voyager-2": ["1977-08-20 14:29:44", "cape", "titan3e"],
  "voyager-1": ["1977-09-05 12:56:01", "cape", "titan3e"],
  giotto: ["1985-07-02 11:23:16", "kourou", "ariane1"],
  galileo: ["1989-10-18 16:53:40", "kennedy", "shuttle"],
  "mars-pathfinder": ["1996-12-04 06:58:07", "cape", "delta2"],
  "cassini-huygens": ["1997-10-15 08:43:00", "cape", "titan4b"],
  hayabusa: ["2003-05-09 04:29:25", "uchinoura", "mv"],
  "rosetta-philae": ["2004-03-02 07:17:44", "kourou", "ariane5"],
  messenger: ["2004-08-03 06:15:56", "cape", "delta2"],
  "new-horizons-pluto": ["2006-01-19 19:00:00", "cape", "atlasV"],
  dawn: ["2007-09-27 11:34:00", "cape", "delta2"],
  juno: ["2011-08-05 16:25:00", "cape", "atlasV"],
  curiosity: ["2011-11-26 15:02:00", "cape", "atlasV"],
  mangalyaan: ["2013-11-05 09:08:00", "sriharikota", "pslv"],
  hayabusa2: ["2014-12-03 04:22:04", "tanegashima", "h2a"],
  "osiris-rex": ["2016-09-08 23:05:00", "cape", "atlasV"],
  parker: ["2018-08-12 07:31:00", "cape", "deltaIVH"],
  perseverance: ["2020-07-30 11:50:00", "cape", "atlasV"],
  dart: ["2021-11-24 06:21:02", "vandenberg", "falcon9"],
  jwst: ["2021-12-25 12:20:00", "kourou", "ariane5"],
  danuri: ["2022-08-04 23:08:48", "cape", "falcon9"],
  "artemis-1": ["2022-11-16 06:47:44", "kennedy", "sls"],
  "lunokhod-1": ["1970-11-10 14:44:01", "baikonur", "proton"],
  "mars-3": ["1971-05-28 15:26:30", "baikonur", "proton"],
  "mariner-9": ["1971-05-30 22:23:04", "cape", "atlasCentaur"],
  "viking-2": ["1975-09-09 18:39:00", "cape", "titan3e"],
  "pioneer-venus": ["1978-05-20 13:13:00", "cape", "atlasCentaur"],
  "vega-1": ["1984-12-15 09:16:24", "baikonur", "proton"],
  ulysses: ["1990-10-06 11:47:15", "kennedy", "shuttle"],
  stardust: ["1999-02-07 21:04:15", "cape", "delta2"],
  spirit: ["2003-06-10 17:58:47", "cape", "delta2"],
  opportunity: ["2003-07-08 03:18:15", "cape", "delta2"],
  "deep-impact": ["2005-01-12 18:47:08", "cape", "delta2"],
  phoenix: ["2007-08-04 09:26:34", "cape", "delta2"],
  kaguya: ["2007-09-14 01:31:01", "tanegashima", "h2a"],
  "chandrayaan-1": ["2008-10-22 00:52:11", "sriharikota", "pslv"],
  kepler: ["2009-03-07 03:49:57", "cape", "delta2"],
  ikaros: ["2010-05-20 21:58:22", "tanegashima", "h2a"],
  akatsuki: ["2010-05-20 21:58:22", "tanegashima", "h2a"],
  "change-3": ["2013-12-01 17:30:00", "xichang", "cz3b"],
  gaia: ["2013-12-19 09:12:19", "kourou", "soyuzFregat"],
  insight: ["2018-05-05 11:05:01", "vandenberg", "atlasV"],
  beresheet: ["2019-02-22 01:45:00", "cape", "falcon9"],
  hope: ["2020-07-19 21:58:14", "tanegashima", "h2a"],
  "tianwen-1": ["2020-07-23 04:41:15", "wenchang", "cz5"],
  "change-5": ["2020-11-23 20:30:12", "wenchang", "cz5"],
  lucy: ["2021-10-16 09:34:02", "cape", "atlasV"],
  "aditya-l1": ["2023-09-02 06:20:00", "sriharikota", "pslv"],
  slim: ["2023-09-06 23:42:11", "tanegashima", "h2a"],
  psyche: ["2023-10-13 14:19:43", "kennedy", "falconHeavy"],
  "change-6": ["2024-05-03 09:27:29", "wenchang", "cz5"],
  hera: ["2024-10-07 14:52:11", "cape", "falcon9"],
  "europa-clipper": ["2024-10-14 16:06:00", "kennedy", "falconHeavy"],
  "artemis-2": ["2026-04-01 22:35:00", "kennedy", "sls"],
};

const minutes = sec => `${Math.max(1, Math.round(sec / 60))}m`;
const shift = (jd, sec) => {
  const d = new Date((jd - 2440587.5) * 864e5 + sec * 1000);
  return d.toISOString().slice(0, 19).replace("T", " ");
};

// stage에 발사 구간을 붙인 새 stage를 돌려준다(이미 발사 무대가 있으면 그대로)
export function withLaunchPrelude(id, stage, launcherName = "") {
  const entry = PRELUDES[id];
  if (!stage) return stage;
  if (stage.launch && !flightHardware[id]?.catalogProbe) return stage;
  if (stage.launch) {
    const launch = applyFlightHardware(id, stage.launch);
    return launch === stage.launch ? stage : { ...stage, launch };
  }
  if (!entry) return stage;
  const [at, siteKey, rocketKey] = entry;
  const rocket = LAUNCHERS[rocketKey];
  const site = SITES[siteKey];
  const atJd = jdOf(at);
  const orionSolar = orionSolarDeployment[id];
  const launch = applyFlightHardware(id, {
    at, site, siteKey, tower: SITE_TOWER[siteKey], kind: "orbit", prelude: true,
    inclination: Math.max(Math.abs(site[0]) + 0.5, 28.5), perigeeKm: 185, apogeeKm: 190, insertSec: rocket.insertSec,
    stages: rocket.stages.map((st, i) => ({ color: rocket.color, ...st,
      ...(orionSolar && i === 1 ? { separateSec: orionSolar.icpsSeparation, cutoffSec: rocket.insertSec } : {}) })),
    payload: { kind: rocket.payload ?? "none" },
  });
  const hardware = flightHardware[id];
  const extraction = stage.chapters.find(chapter => chapter.id === "extract");
  const lunarStack = id === "apollo-11" && stage.cislunar?.tliCutoff && extraction;
  if (lunarStack) {
    const upper = launch.stages.at(-1);
    upper.separateSec = (jdOf(extraction.start) - atJd) * 86400;
  }
  const releaseSec = hardware?.spacecraftReleaseSec ?? launch.stages.at(-1).separateSec ?? launch.insertSec;
  const replayEnd = lunarStack ? launch.insertSec + 20 : orionSolar ? orionSolar.start - 20
    : Math.max(launch.insertSec, releaseSec, flightHardware[id]?.payloadModuleSec ?? 0) + 120;
  const pad = ev("pad", `${SITE_NAMES[siteKey]}`, shift(atJd, -360), "launch", "pad", padText(id, launcherName), { window: undefined });
  const ascent = ev("ascent", "발사와 상승", at, "launch", "ascent", ascentText(id, launcherName), { window: lunarStack ? `${replayEnd}s` : minutes(replayEnd), longWindow: true }); // 발사 실황을 실제 시간으로 재생한다
  if (!stage.events) { delete pad.window; delete ascent.window; ascent.until = shift(atJd, replayEnd); }
  // 지구 전체 화면으로 보여주던 기존 발사 챕터는 새 발사 구간으로 대신한다
  const rest = stage.chapters.filter((c, i) => !(i === 0 && c.id === "launch" && (c.engine === "cislunar" || id === "jwst")));
  const after = atJd + (replayEnd) / 86400;
  const deployment = id === "galileo" ? [...(stage.events ? [skip("shuttle-orbit", "궤도의 애틀랜티스", shift(atJd, replayEnd + 60), { note: "승무원이 화물칸을 열고 갈릴레오를 내보낼 준비를 했습니다." })] : []), ev("shuttle-deploy", "갈릴레오·IUS 배치", shift(atJd, 23400), "launch", "orbit",
    "애틀랜티스의 화물칸이 열리고 갈릴레오와 IUS가 우주왕복선에서 분리됩니다.", { window: "8m" })] : [];
  if (orionSolar) deployment.push(ev("orion-solar-array-deploy", "오리온 태양전지판 전개",
    shift(atJd, orionSolar.start), "launch", "orbit", "오리온이 지구 궤도에서 태양전지판 네 장을 펼칩니다.",
    { window: `${orionSolar.end - orionSolar.start + 75}s` }));
  const injection = hardware?.upperCoast;
  if (!lunarStack && injection && injection[1] - injection[0] > 240 && replayEnd > injection[1]) {
    const [coastStart, ignition] = injection;
    const parkStart = Math.round(coastStart) + 10;
    const ignitionJd = shift(atJd, ignition);
    const ascentEnd = shift(atJd, parkStart);
    if (stage.events) ascent.window = parkStart + "s";
    else ascent.until = ascentEnd;
    deployment.push(ev("departure-coast", "지구 주차 궤도", ascentEnd, "launch", "departure",
      coastText(id), { window: "50s", prelude: true }));
    deployment.push(ev("departure-injection", "전이 궤도 투입", ignitionJd, "launch", "departure",
      injectionText(id), { lead: "45s", window: Math.round(replayEnd - ignition) + "s", prelude: true }));
  }
  const chapters = [pad, ascent, ...deployment, ...rest.map(c => {
    if (lunarStack && c.id === "parking") return { ...c, start: shift(atJd, replayEnd), engine: "launch", view: "departure", skip: false, window: "3h", prelude: true };
    return jdOf(c.start) < after ? { ...c, start: shift(after, 1) } : c;
  })];
  return { ...stage, launch, chapters };
}
