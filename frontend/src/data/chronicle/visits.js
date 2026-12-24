// 궤도 위 방문 장면: 다른 우주선이 다가와 도킹하거나, 모듈을 싣고 와 정거장에 붙이는 챕터.
//  vehicle : shuttle | soyuz | progress | dragon | csm | agena | null(모듈이 스스로 비행해 도킹)
//  module  : 정거장 모형에서 이 장면에 붙는 노드 이름(그 노드가 방문선과 함께 날아와 제자리에 붙는다)
//  port    : 도킹할 기존 노드 이름(모듈을 싣지 않는 방문)
//  craft   : 방문선 모형(없으면 종류별 기본 모형)
//  axis    : 노드가 없을 때 쓸 접근 방향(탑재체 좌표)
//  mode    : arrive(기본) | undock(붙어 있다가 떠남) | berthed(이미 붙어 있음, 접근 연출 없음)
//  depart  : 모듈을 넘겨준 뒤 방문선이 떠나는지
//  launch  : 방문선의 지상 발사(실제 발사 시각·발사장·단 구성). history.js의 `launchOf` 챕터가 이 발사를 그린다
const KSC = [28.608, -80.604];
const KSC_39B = [28.627, -80.621];
const BAIKONUR = [45.92, 63.34];
const BAIKONUR_1 = [45.92, 63.342];
const WENCHANG = [19.614, 110.951];
const CAPE_14 = [28.491, -80.547];
// 발사체 단 구성(모형은 절차적으로 만든다): 셔틀 · 소유즈 · 프로톤 · 새턴 IB · 아틀라스-아제나 · 창정 5B
const ROCKETS = {
  shuttle: { plume: "shuttle", pad: "shuttlePad", insertSec: 510, stages: [{ color: "#e9ecef", length: 47, boosters: 2, separateSec: 124, shuttle: true, parallel: true }, { color: "#e9ecef", length: 37, separateSec: 510 }] },
  soyuz: { plume: "hangar-soyuz_fg", model: "hangar-soyuz_fg", pad: "gagarin_start", insertSec: 528, stages: [{ color: "#cfd6cf", length: 19.6, separateSec: 118, parallel: true }, { color: "#cfd6cf", length: 27.1, separateSec: 288 }, { color: "#cfd6cf", length: 9.4, separateSec: 528 }] },
  proton: { plume: "proton_k_station", model: "proton_k_station", pad: "baikonur_proton", insertSec: 580, stages: [{ color: "#d9dde2", length: 21, boosters: 6, separateSec: 126 }, { color: "#d9dde2", length: 17, separateSec: 334 }, { color: "#d9dde2", length: 6.5, separateSec: 580 }] },
  saturnIB: { plume: "saturn_ib_skylab", model: "saturn_ib_skylab", pad: "lc39b_saturn_ib", insertSec: 600, stages: [{ color: "#eceae4", length: 25.5, boosters: 0, separateSec: 142 }, { color: "#eceae4", length: 17.8, separateSec: 600 }] },
  atlasAgena: { plume: "atlas_agena_d", model: "atlas_agena_gatv", pad: "cape_lc14", insertSec: 552, stages: [{ color: "#d6d8da", length: 21, separateSec: 308 }, { color: "#3a3d42", length: 7.1, noFairing: true }] },
  longMarch5B: { plume: "hangar-long_march_5b", model: "hangar-long_march_5b", pad: "wenchang_cz5", insertSec: 490, stages: [{ color: "#f1efe8", length: 33, boosters: 4, separateSec: 490 }] },
};
const STATION_ORBIT = { iss: [380, 400, 51.6], mir: [380, 395, 51.6], hubble: [580, 600, 28.5], salyut: [200, 220, 51.6], skylab: [420, 440, 50], gemini: [290, 300, 28.9], tiangong: [380, 390, 41.5] };
const ORBITERS = { 엔데버: "endeavour", 디스커버리: "discovery", 애틀랜티스: "atlantis", 컬럼비아: "columbia_sts93" };
// name: 발사체·기체 이름(라벨), at: 실제 발사 시각(UTC). 셔틀은 이름의 기체로 모형을 고른다
const launch = (rocket, name, at, site, orbit) => {
  const [perigeeKm, apogeeKm, inclination] = STATION_ORBIT[orbit];
  const r = ROCKETS[rocket];
  return { rocket, name, at, site, kind: "orbit", inclination, perigeeKm, apogeeKm, insertSec: r.insertSec, plume: r.plume, model: rocket === "shuttle" ? ORBITERS[name.split(" ")[0]] : r.model, pad: r.pad, stages: r.stages };
};
const shuttle = (module, name, at, orbit = "iss") => ({ vehicle: "shuttle", module, depart: true, launch: launch("shuttle", name, at, KSC, orbit) });
// payload: 로켓 꼭대기에 실어 보낼 모듈 모형("node"면 정거장 모형에서 그 모듈을 복사한다)
const self = (module, name, at, orbit, rocket = "proton", site = BAIKONUR) => ({ vehicle: null, module, payload: orbit === "iss" ? "node" : module, launch: launch(rocket, name, at, site, orbit) });
const service = (name, at) => ({ vehicle: "shuttle", axis: [0, 0, 1], depart: true, launch: launch("shuttle", name, at, KSC, "hubble") });

export const VISITS = {
  iss: {
    unity: shuttle("unity", "엔데버 STS-88", "1998-12-04 08:35:34"),
    zvezda: self("zvezda", "프로톤-K · 즈베즈다", "2000-07-12 04:56:36", "iss"),
    expedition: { vehicle: "soyuz", craft: "soyuz_tm", port: "zvezda", launch: launch("soyuz", "소유스 TM-31", "2000-10-31 07:52:47", BAIKONUR_1, "iss") },
    p6: shuttle("p6", "엔데버 STS-97", "2000-12-01 03:06:01"),
    destiny: shuttle("destiny", "애틀랜티스 STS-98", "2001-02-07 23:13:02"),
    harmony: shuttle("harmony", "디스커버리 STS-120", "2007-10-23 15:38:19"),
    columbus: shuttle("columbus", "애틀랜티스 STS-122", "2008-02-07 19:45:30"),
    kibo: shuttle("kibo", "디스커버리 STS-124", "2008-05-31 21:02:12"),
    s6: shuttle("s6", "디스커버리 STS-119", "2009-03-15 23:43:44"),
    tranquility: shuttle("tranquility", "엔데버 STS-130", "2010-02-08 09:14:08"),
    complete: shuttle("ams", "엔데버 STS-134", "2011-05-16 12:56:28"),
  },
  mir: {
    kvant: self("kvant", "프로톤-K · 크반트", "1987-03-31 00:06:16", "mir"),
    kvant2: self("kvant2", "프로톤-K · 크반트 2", "1989-11-26 13:01:41", "mir"),
    kristall: self("kristall", "프로톤-K · 크리스탈", "1990-05-31 10:33:20", "mir"),
    spektr: self("spektr", "프로톤-K · 스펙트르", "1995-05-20 03:33:22", "mir"),
    shuttle: { vehicle: "shuttle", port: "kristall", depart: true, launch: launch("shuttle", "애틀랜티스 STS-71", "1995-06-27 19:32:19", KSC, "mir") },
    docking: shuttle("docking_module", "애틀랜티스 STS-74", "1995-11-12 12:30:43", "mir"),
    priroda: self("priroda", "프로톤-K · 프리로다", "1996-04-23 11:48:50", "mir"),
    collision: { vehicle: "progress", craft: "progress_m", port: "spektr", launch: launch("soyuz", "프로그레스 M-34", "1997-04-06 16:04:05", BAIKONUR_1, "mir") },
  },
  hubble: {
    sm1: service("엔데버 STS-61", "1993-12-02 09:27:00"),
    sm2: service("디스커버리 STS-82", "1997-02-11 08:55:17"),
    sm3a: service("디스커버리 STS-103", "1999-12-20 00:50:00"),
    sm3b: service("컬럼비아 STS-109", "2002-03-01 11:22:02"),
    sm4: service("애틀랜티스 STS-125", "2009-05-11 18:01:56"),
  },
  "salyut-1": {
    dock: { vehicle: "soyuz", craft: "soyuz_7k_oks", axis: [0, 1, 0], launch: launch("soyuz", "소유스 11호", "1971-06-06 04:55:21", BAIKONUR_1, "salyut") },
    undock: { vehicle: "soyuz", craft: "soyuz_7k_oks", axis: [0, 1, 0], mode: "undock" },
  },
  skylab: {
    repair: { vehicle: "csm", axis: [0, 1, 0], launch: launch("saturnIB", "새턴 IB · 스카이랩 2", "1973-05-25 13:00:00", KSC_39B, "skylab") },
    last: { vehicle: "csm", axis: [0, 1, 0], mode: "undock" },
  },
  "gemini-8": {
    dock: { vehicle: "agena", axis: [0, 1, 0], launch: launch("atlasAgena", "아틀라스-아제나", "1966-03-16 15:00:03", CAPE_14, "gemini") },
  },
  tiangong: {
    wentian: self("wentian", "창정 5B · 원톈", "2022-07-24 06:22:32", "tiangong", "longMarch5B", WENCHANG),
    // 이 챕터는 도킹이 아니라 옆 포트로 옮겨 붙은 뒤의 모습이라 다가오는 연출을 하지 않는다
    mengtian: { ...self("mengtian", "창정 5B · 멍톈", "2022-10-31 07:37:23", "tiangong", "longMarch5B", WENCHANG), mode: "berthed" },
  },
};

// 챕터 안 진행도 f(0~1) → 정거장에서 떨어진 거리(m). 모듈과 방문선을 따로 돌려준다
export function visitDistance(visit, f, range = 220) {
  const ease = s => s * s * (3 - 2 * s);
  const clamp = s => Math.min(1, Math.max(0, s));
  if (visit.mode === "undock") {
    const d = range * ease(clamp((f - 0.3) / 0.7));
    return { module: 0, vehicle: d };
  }
  const arrive = range * (1 - ease(clamp(f / 0.55)));
  const leave = visit.depart && f > 0.8 ? range * ease(clamp((f - 0.8) / 0.2)) : 0;
  return { module: arrive, vehicle: arrive + leave };
}

// 방문선 발사 챕터(`launchOf`가 붙은 챕터)가 그릴 발사 사양
export function visitLaunchOf(missionId, chapter) {
  return chapter?.launchOf ? VISITS[missionId]?.[chapter.launchOf]?.launch ?? null : null;
}
