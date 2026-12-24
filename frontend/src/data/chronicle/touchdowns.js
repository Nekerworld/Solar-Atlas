// 귀환 임무의 근접 착륙 장면: 실제 모형이 활주로·바다·초원에 내려앉는다.
// at: 접지(착수) 시각(UTC), site: [위도, 경도], heading: 진행 방위(도, 북=0 시계방향)
// kind: runway(왕복선 활공 착륙) · chute(낙하산 강하) · ship(스타십 플립 착수)
// sea: 바다 착수(물보라), retro: 접지 직전 역추진(연기)

const APOLLO = { kind: "chute", vehicle: "apollo", sea: true, speed: 9.4, name: "사령선" };
const DRAGON = { kind: "chute", vehicle: "dragon", sea: true, speed: 6, name: "크루 드래곤",
  drogue: { name: "dragon_drogue", count: 2 }, main: { name: "dragon_main", count: 4 } };
const ORION = { kind: "chute", vehicle: "orion", sea: true, speed: 7.6, name: "오리온",
  drogue: { name: "orion_drogue", count: 2 }, main: { name: "orion_main", count: 3 } };
const SOYUZ_CHUTES = { kit: "soyuzChutes", drogue: { name: "soyuz_drogue", count: 1 }, main: { name: "soyuz_main", count: 1 } };
const SHENZHOU_CHUTES = { kit: "soyuzChutes", drogue: { name: "shenzhou_drogue", count: 1 }, main: { name: "shenzhou_main", count: 1 } };

export const TOUCHDOWNS = {
  "sts-1": { kind: "runway", vehicle: "columbiaSts1", ground: "edwards", at: "1981-04-14 18:20:57", site: [34.93, -117.82], heading: 230, name: "컬럼비아",
    title: "에드워즈 23번 활주로 착륙", text: "컬럼비아가 바퀴를 내리고 마른 호수 바닥의 활주로에 시속 340km로 착륙했습니다. 우주에서 돌아온 우주선이 활주로에 착륙한 첫 사례입니다." },
  hubble: { kind: "runway", vehicle: "discovery", ground: "edwards", at: "1990-04-29 13:49:57", site: [34.93, -117.82], heading: 220, name: "디스커버리",
    title: "에드워즈 착륙", text: "허블을 궤도에 놓은 디스커버리가 닷새 만에 에드워즈 공군기지에 착륙했습니다." },
  galileo: { kind: "runway", vehicle: "atlantis", ground: "edwards", at: "1989-10-23 16:33:00", site: [34.93, -117.82], heading: 230, name: "애틀랜티스",
    title: "에드워즈 착륙", text: "갈릴레오를 떠나보낸 애틀랜티스가 에드워즈 공군기지에 착륙했습니다." },
  chandra: { kind: "runway", vehicle: "columbia_sts93", ground: "ksc", at: "1999-07-28 03:20:37", site: [28.615, -80.695], heading: 150, chute: true, name: "컬럼비아",
    title: "케네디 우주센터 야간 착륙", text: "컬럼비아가 밤에 활주로에 내린 뒤 꼬리의 감속용 낙하산을 펴고 멈췄습니다." },

  "vostok-1": { kind: "chute", vehicle: "vostok", speed: 10, name: "보스토크 귀환 캡슐", at: "1961-04-12 07:55:00", site: [51.27, 45.99],
    drogue: { name: "vostok_pilot_chute", count: 1 }, main: { name: "vostok_capsule_main", count: 1 },
    title: "귀환 캡슐 착지", text: "가가린이 빠져나온 빈 캡슐이 자체 낙하산을 펴고 사라토프주의 들판에 내렸습니다." },
  "voskhod-2": { kind: "chute", vehicle: "voskhod", speed: 9, retro: true, name: "보스호트 2호", at: "1965-03-19 09:02:17", site: [59.6, 56.7],
    drogue: { name: "vostok_pilot_chute", count: 1 }, main: { name: "vostok_capsule_main", count: 1 },
    title: "역추진 연착륙", text: "땅에 닿기 직전 고체 역추진 로켓을 점화해 속도를 줄이고 눈 덮인 숲에 내렸습니다." },
  "freedom-7": { kind: "chute", vehicle: "mercury", sea: true, speed: 9, name: "프리덤 7", at: "1961-05-05 14:49:35", site: [27.23, -75.88],
    drogue: { name: "mercury_drogue", count: 1 }, main: { name: "mercury_main", count: 1 },
    title: "대서양 착수", text: "낙하산을 편 머큐리 캡슐이 바하마 앞바다에 내렸습니다." },
  "gemini-8": { kind: "chute", vehicle: "gemini", sea: true, speed: 9, name: "제미니 8호", at: "1966-03-17 03:22:28", site: [25.22, 136],
    drogue: { name: "gemini_drogue", count: 1 }, main: { name: "gemini_main", count: 1 },
    title: "서태평양 착수", text: "제미니 8호가 오키나와 동쪽 바다에 내렸습니다. 예정된 곳이 아니어서 구축함 메이슨호가 도착할 때까지 기다렸습니다." },

  "friendship-7": { kind: "chute", vehicle: "mercury", sea: true, speed: 9, name: "프렌드십 7", at: "1962-02-20 19:43:02", site: [21.43, -68.68],
    drogue: { name: "mercury_drogue", count: 1 }, main: { name: "mercury_main", count: 1 },
    title: "대서양 착수", text: "글렌이 4시간 55분의 비행을 마치고 대서양에 내렸습니다. 구축함 노아호가 캡슐을 통째로 건져 올렸습니다." },
  "gemini-4": { kind: "chute", vehicle: "gemini", sea: true, speed: 9, name: "제미니 4호", at: "1965-06-07 17:12:11", site: [27.73, -74.18],
    drogue: { name: "gemini_drogue", count: 1 }, main: { name: "gemini_main", count: 1 },
    title: "대서양 착수", text: "지구를 62바퀴 돈 제미니 4호가 나흘 만에 대서양에 내렸습니다." },

  "apollo-8-earthrise": { ...APOLLO, at: "1968-12-27 15:51:42", site: [8.1, -165.0],
    title: "새벽의 태평양 착수", text: "사령선이 낙하산 세 개를 펴고 해가 뜨기 전의 태평양에 내렸습니다." },
  // 보조 낙하산은 기록된 시각(195:12:06.9, 착수 388초 전)에 편다. 주 낙하산의 정확한 시각은 기록을 찾지 못해,
  // 보조 낙하산 약 7.3 km(24,000피트)와 주 낙하산 약 3 km(10,000피트)를 함께 만족하는 335초 전으로 잡았다
  // (195:13:22에 관제가 "지금쯤 주 낙하산이 펴졌을 것"이라고 말했다). 주 낙하산은 10초 동안 반쯤 접혀 있다가 다 펴진다
  "apollo-11": { ...APOLLO, ship: "hornet", at: "1969-07-24 16:50:35", site: [13.32, -169.15], speed: 8.4, lead: 32,
    descent: { drogue: -388, main: -335, reef: 10, fall: [150, 78, 24], from: -396, to: -318,
      title: "낙하산 전개", text: "높이 약 7km에서 작은 낙하산 두 개로 흔들림을 잡고, 약 3km에서 큰 낙하산 세 개를 펴 속도를 시속 약 30km까지 줄였습니다." },
    title: "태평양 착수와 호넷", text: "사령선 컬럼비아가 바다에 내린 뒤 공기 주머니를 부풀려 뒤집힌 선체를 바로 세웠습니다. 승무원을 태울 항공모함 호넷이 다가옵니다." },
  "apollo-13": { ...APOLLO, at: "1970-04-17 18:07:41", site: [-21.63, -165.37],
    title: "무사 귀환", text: "사령선이 낙하산 세 개를 모두 펴고 사모아 남동쪽 바다에 내렸습니다. 산소 탱크가 폭발한 지 약 87시간 만에 세 우주비행사가 무사히 돌아왔습니다." },
  "apollo-17": { ...APOLLO, at: "1972-12-19 19:24:59", site: [-17.88, -166.11],
    title: "마지막 아폴로 착수", text: "사령선 아메리카가 태평양에 내렸습니다. 아폴로 계획의 마지막 달 비행이 끝났습니다." },

  "shenzhou-5": { kind: "chute", vehicle: "shenzhou", speed: 7, retro: true, name: "선저우 5호", at: "2003-10-15 22:23:00", site: [42.3, 111.4], ...SHENZHOU_CHUTES,
    title: "역추진 착지", text: "귀환 캡슐이 지면 약 1m 위에서 역추진 엔진을 점화해 속도를 줄이고 초원에 내렸습니다." },
  "shenzhou-7": { kind: "chute", vehicle: "shenzhou", speed: 7, retro: true, name: "선저우 7호", at: "2008-09-28 09:37:00", site: [42.3, 111.4], ...SHENZHOU_CHUTES,
    title: "내몽골 착지", text: "우주비행사 세 명을 태운 귀환 캡슐이 사흘 만에 내몽골 초원에 내렸습니다." },
  "soyuz-tma-12": { kind: "chute", vehicle: "soyuz", speed: 7, retro: true, name: "소유스 TMA-11", at: "2008-04-19 08:30:00", site: [50.5, 64], ...SOYUZ_CHUTES,
    title: "역추진 착지", text: "땅에 닿기 직전 역추진 엔진을 점화해 속도를 줄이고 카자흐스탄 초원에 내렸습니다." },

  "crew-dragon-demo2": { ...DRAGON, at: "2020-08-02 18:48:06", site: [29.8, -87.2],
    title: "멕시코만 착수", text: "자세를 안정시키는 작은 낙하산 두 개에 이어 큰 낙하산 네 개를 펴고 엔데버가 바다에 내렸습니다." },
  inspiration4: { ...DRAGON, at: "2021-09-18 23:06:49", site: [29.6, -80.6],
    title: "플로리다 앞바다 착수", text: "레질리언스가 해 질 무렵 플로리다 앞 대서양에 내렸습니다." },
  "artemis-1": { ...ORION, at: "2022-12-11 17:40:30", site: [29.0, -117.9],
    title: "바하칼리포르니아 앞바다 착수", text: "오리온이 낙하산 세 개를 펴고 시속 약 30km까지 속도를 줄여 바다에 내렸습니다." },
  "artemis-2": { ...ORION, at: "2026-04-11 00:07:00", site: [32.0, -118.8],
    title: "태평양 착수", text: "우주비행사 네 명이 탄 오리온이 낙하산 세 개를 펴고 태평양에 내렸습니다." },

  "starship-ift5": { kind: "ship", vehicle: "starship", sea: true, retro: true, name: "스타십", at: "2024-10-13 13:30:40", site: [-20.0, 105.0], heading: 90,
    title: "플립과 착수 점화", text: "수평으로 누운 자세로 떨어지던 스타십이 엔진을 켜고 몸체를 세워 인도양에 내렸습니다." },
};

const LEAD = { runway: 80, chute: 112, ship: 58 };
const WINDOW = { runway: 62, chute: 45, ship: 26 };
// 정거장·정비 임무에서 따로 올라간 방문선의 귀환(visits.js의 방문 챕터 id 기준)
const KSC_RWY = { kind: "runway", ground: "ksc", site: [28.615, -80.695], heading: 150, chute: true };
const EDW_RWY = { kind: "runway", ground: "edwards", site: [34.93, -117.82], heading: 220 };
const orbiter = (vehicle, name, at, runway = KSC_RWY) => ({ ...runway, vehicle, name, at,
  title: `${name} 착륙`, text: runway.ground === "ksc" ? "임무를 마친 우주왕복선이 케네디 우주센터 활주로에 착륙했습니다." : "임무를 마친 우주왕복선이 에드워즈 공군기지 활주로에 착륙했습니다." });
const soyuzReturn = (name, at, site) => ({ kind: "chute", vehicle: "soyuz", speed: 7, retro: true, name, at, site, ...SOYUZ_CHUTES,
  title: `${name} 착지`, text: "낙하산을 편 귀환 캡슐이 땅에 닿기 직전 역추진 엔진을 점화해 속도를 줄이고 카자흐스탄 초원에 내렸습니다." });
export const VISIT_TOUCHDOWNS = {
  iss: {
    unity: orbiter("endeavour", "엔데버 STS-88", "1998-12-15 03:53:29"),
    expedition: soyuzReturn("소유스 TM-31", "2001-05-06 05:41:00", [47.36, 70.12]),
    p6: orbiter("endeavour", "엔데버 STS-97", "2000-12-11 23:03:25"),
    destiny: orbiter("atlantis", "애틀랜티스 STS-98", "2001-02-20 20:33:05", EDW_RWY),
    harmony: orbiter("discovery", "디스커버리 STS-120", "2007-11-07 18:01:18"),
    columbus: orbiter("atlantis", "애틀랜티스 STS-122", "2008-02-20 14:07:10"),
    kibo: orbiter("discovery", "디스커버리 STS-124", "2008-06-14 15:15:19"),
    s6: orbiter("discovery", "디스커버리 STS-119", "2009-03-28 19:13:17"),
    tranquility: orbiter("endeavour", "엔데버 STS-130", "2010-02-22 03:22:10"),
    complete: orbiter("endeavour", "엔데버 STS-134", "2011-06-01 06:34:51"),
  },
  mir: {
    shuttle: orbiter("atlantis", "애틀랜티스 STS-71", "1995-07-07 14:54:34"),
    docking: orbiter("atlantis", "애틀랜티스 STS-74", "1995-11-20 17:01:27"),
  },
  hubble: {
    sm1: orbiter("endeavour", "엔데버 STS-61", "1993-12-13 05:25:33"),
    sm2: orbiter("discovery", "디스커버리 STS-82", "1997-02-21 08:32:26"),
    sm3a: orbiter("discovery", "디스커버리 STS-103", "1999-12-28 00:00:47"),
    sm3b: orbiter("columbia_sts93", "컬럼비아 STS-109", "2002-03-12 09:32:00"),
    sm4: orbiter("atlantis", "애틀랜티스 STS-125", "2009-05-24 15:39:05", EDW_RWY),
  },
  "salyut-1": {
    dock: { ...soyuzReturn("소유스 11호", "1971-06-29 23:16:52", [47.36, 70.12]), retro: false,
      title: "소유스 11호 귀환", text: "캡슐은 예정대로 초원에 내렸지만 세 승무원은 숨진 채 발견되었습니다. 우주선을 분리할 때 밸브가 열려 선실의 공기가 빠져나갔기 때문입니다." },
  },
  skylab: {
    repair: { ...APOLLO, name: "스카이랩 2 사령선", at: "1973-06-22 13:49:48", site: [24.75, -127.03],
      title: "스카이랩 2 착수", text: "스카이랩에서 28일을 지낸 첫 승무원이 샌디에이고 앞 태평양에 내렸습니다." },
  },
};
// 챕터가 방문선 귀환 장면이면(touchdownOf 필드) 그 방문선의 사양을, 아니면 임무 자체의 사양을 돌려준다
export const touchdownOf = (id, chapter = null) => chapter?.touchdownOf
  ? VISIT_TOUCHDOWNS[id]?.[chapter.touchdownOf] ?? null : TOUCHDOWNS[id] ?? null;
export const visitTouchdowns = id => Object.entries(VISIT_TOUCHDOWNS[id] ?? {});
export const touchdownLead = spec => spec.lead ?? LEAD[spec.kind];
export const touchdownWindow = spec => WINDOW[spec.kind];
