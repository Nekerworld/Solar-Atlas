// Genesis 항성 진화 엔진.
// 초기 질량(0.1–150 M☉)과 금속함량으로 탄생부터 잔해까지의 진화 경로를 만든다.
// 해석적 근사(질량–광도·질량–반경 관계, Hurley 2000류 단계 비율, 초기–최종 질량 관계)를
// 태양 기준점(solar_evolution · MESA r26.04.1)에 맞춰 보정했다. 교육용 근사이며 정밀 모델이 아니다.

export const Z_SUN = 0.014;
export const T_SUN = 5772;
export const R_SUN_AU = 0.00465047;
export const SOLAR_AGE_GYR = 4.57;

export const STAGE_INFO = {
  cloud: { name: "분자운 핵 붕괴", short: "분자운", note: "차가운 분자운 핵이 자체 중력으로 무너지며 회전 원반이 생깁니다." },
  protostar: { name: "원시별", short: "원시별", note: "원반에서 물질을 끌어모으며 두꺼운 먼지 껍질 속에서 빛납니다." },
  preMain: { name: "주계열 전 수축", short: "T 타우리", note: "중력 수축으로 가열되며 하야시 경로를 따라 내려옵니다. 원시행성계 원반에서 행성이 자랍니다." },
  main: { name: "주계열", short: "주계열", note: "중심핵에서 수소가 헬륨으로 융합됩니다. 일생의 대부분을 차지합니다." },
  blueDwarf: { name: "청색왜성", short: "청색왜성", note: "완전 대류 별이 수소를 거의 다 태운 뒤 뜨거워지며 수축합니다. 우주 나이보다 먼 미래의 이론적 단계입니다." },
  subgiant: { name: "준거성", short: "준거성", note: "중심핵 수소가 바닥나 핵이 수축하고, 껍질에서 수소가 타며 외층이 부풉니다." },
  redGiant: { name: "적색거성", short: "적색거성", note: "외층이 수백 배로 부풀고 표면은 식어 붉어집니다. 강한 항성풍으로 질량을 잃습니다." },
  heliumFlash: { name: "헬륨 섬광", short: "헬륨 섬광", note: "축퇴된 헬륨 핵에서 헬륨 융합이 폭주하듯 점화됩니다. 표면에서는 거의 보이지 않습니다." },
  horizontalBranch: { name: "수평가지 · 적색 군집", short: "수평가지", note: "중심핵에서 헬륨이 탄소와 산소로 융합되며 별이 다시 작아집니다." },
  blueLoop: { name: "헬륨 핵융합 · 청색 고리", short: "청색 고리", note: "중심 헬륨 연소 동안 별이 H–R 도표에서 뜨거운 쪽으로 고리를 그립니다." },
  agb: { name: "점근거성가지", short: "AGB", note: "헬륨과 수소 껍질이 번갈아 타며 맥동하고, 외층을 우주로 흘려보냅니다." },
  planetaryNebula: { name: "행성상 성운", short: "행성상 성운", note: "벗겨진 외층이 뜨거운 핵의 자외선에 빛나는 성운이 됩니다. 수만 년 만에 흩어집니다." },
  whiteDwarf: { name: "백색왜성", short: "백색왜성", note: "지구만 한 탄소·산소 핵이 핵융합 없이 수십억 년 동안 식어갑니다." },
  heliumWhiteDwarf: { name: "헬륨 백색왜성", short: "백색왜성", note: "헬륨으로 이루어진 백색왜성으로 식어갑니다." },
  blueSupergiant: { name: "청색 초거성", short: "청색 초거성", note: "무거운 별이 주계열을 떠나 빠르게 부풀기 시작합니다." },
  redSupergiant: { name: "적색 초거성", short: "적색 초거성", note: "태양의 수백~천 배 반경. 중심에서 탄소부터 철까지 차례로 융합됩니다." },
  lbv: { name: "고광도 청색 변광성", short: "LBV", note: "에딩턴 한계 가까이 빛나며 큰 분출로 질량을 잃습니다." },
  wolfRayet: { name: "볼프-레이에 별", short: "WR", note: "외층을 모두 잃고 드러난 뜨거운 헬륨 핵. 매우 강한 항성풍을 내뿜습니다." },
  supernova: { name: "핵붕괴 초신성", short: "초신성", note: "철 핵이 1초 안에 붕괴하고 반동 충격파가 별을 날려버립니다. 은하 전체만큼 밝아집니다." },
  neutronStar: { name: "중성자별", short: "중성자별", note: "반경 약 12 km, 질량은 태양의 약 1.4배. 빠르게 자전하며 펄서로 관측되기도 합니다." },
  blackHole: { name: "블랙홀", short: "블랙홀", note: "핵이 무너져 빛도 빠져나올 수 없는 천체가 되었습니다." },
};

export const PRESETS = [
  { id: "sun", name: "태양", mass: 1, z: Z_SUN, ageGyr: SOLAR_AGE_GYR, planets: true, note: "G2V · 46억 살", universe: "star:sun" },
  { id: "proxima", name: "프록시마 센타우리", mass: 0.12, z: 0.02, ageGyr: 4.85, note: "M5.5V 적색왜성",
    planets: [
      { name: "프록시마 d", a: 0.0288, color: "#b9a28c", size: 0.4, angle: 2.2 },
      { name: "프록시마 b", a: 0.0485, color: "#d9a27a", size: 1.07, angle: 0.8 },
    ] },
  { id: "sirius", name: "시리우스 A", mass: 2.06, z: 0.02, ageGyr: 0.24, note: "A1V · 짝별은 이미 백색왜성" },
  { id: "rigel", name: "리겔", mass: 21, z: 0.014, ageGyr: 0, at: { stage: "blueSupergiant", f: 0.5 }, note: "B8Ia 청색 초거성" },
  { id: "betelgeuse", name: "베텔게우스", mass: 18, z: 0.014, ageGyr: 0, at: { stage: "redSupergiant", f: 0.6 }, note: "M1Ia 적색 초거성" },
  { id: "eta-carinae", name: "에타 카리나 A", mass: 150, z: 0.014, ageGyr: 0, at: { stage: "lbv", f: 0.5 }, note: "LBV · 1843년 대분출" },
];

// 트랙이 다루는 초기 질량 범위(M☉)
export const MIN_MASS = 0.1;
export const MAX_MASS = 150;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

export function zamsLuminosity(m) {
  if (m < 0.43) return 0.7 * 0.43 ** 4 * (m / 0.43) ** 2.3;
  if (m < 2) return 0.7 * m ** 4;
  if (m < 10) return 11.2 * (m / 2) ** 3.9;
  if (m < 40) return 11.2 * 5 ** 3.9 * (m / 10) ** 2.5;
  // 아주 무거운 별은 에딩턴 한계에 가까워져 광도가 완만하게 는다(120 M☉ 약 140만 L☉)
  return 11.2 * 5 ** 3.9 * 4 ** 2.5 * (m / 40) ** 1.8;
}
export function zamsRadius(m) {
  return m <= 1 ? 0.89 * m ** 0.8 : 0.89 * m ** 0.6;
}
export function mainSequenceGyr(m) {
  if (m < 0.5) return 9 * 0.5 ** -2.5 * (m / 0.5) ** -3.5;
  if (m <= 10) return 9 * m ** -2.5;
  if (m <= 40) return 9 * 10 ** -2.5 * (m / 10) ** -1.1;
  // 광도가 완만해지는 만큼 수명도 천천히 준다(120 M☉ 약 290만 년, Yusof 2013은 약 270만 년)
  return 9 * 10 ** -2.5 * 4 ** -1.1 * (m / 40) ** -0.7;
}
export const radiusFrom = (l, t) => Math.sqrt(l) * (T_SUN / t) ** 2;
export const temperatureFrom = (l, r) => T_SUN * (l / (r * r)) ** 0.25;

export function remnantFor(m) {
  if (m < 0.5) return { stage: "heliumWhiteDwarf", mass: Math.min(0.45, m * 0.9), radius: 0.016 };
  if (m < 8) return { stage: "whiteDwarf", mass: Math.min(1.33, 0.08 * m + 0.47), radius: 0.0125 * (0.6 / (0.08 * m + 0.47)) ** 0.33 };
  if (m < 25) return { stage: "neutronStar", mass: 1.4, radius: 1.7e-5 };
  // 40 M☉ 위로는 항성풍이 질량을 크게 깎아 블랙홀 질량이 거의 늘지 않는다(태양 금속함량, 150 M☉ → 약 15 M☉로 가정)
  const mass = m <= 40 ? Math.max(3, 0.25 * m) : 10 + 5 * (m - 40) / 110;
  return { stage: "blackHole", mass, radius: 4.24e-6 * mass };
}

export function massClass(m) {
  if (m < 0.5) return "red-dwarf";
  if (m < 2) return "low";
  if (m < 8) return "intermediate";
  if (m < 25) return "massive";
  return "very-massive";
}

// 각 단계 끝에서의 상태(광도, 온도 또는 반경, 질량). 단계 안에서는 로그 공간에서 부드럽게 보간한다.
export function buildTrack(mass, z = Z_SUN) {
  const m = clamp(mass, MIN_MASS, MAX_MASS);
  const zx = Math.log10(clamp(z, 0.001, 0.04) / Z_SUN);
  const lz = zamsLuminosity(m) * 10 ** (-0.12 * zx);
  const rz = zamsRadius(m) * 10 ** (0.05 * zx);
  const tms = mainSequenceGyr(m) * 10 ** (0.12 * zx) * 1e9;
  const kind = massClass(m);
  const remnant = remnantFor(m);
  const heavy = clamp((Math.log10(m) - Math.log10(2)) / Math.log10(10), 0, 1);
  const lt = lz * lerp(2.39, 1.9, heavy);
  const rt = rz * lerp(1.33, 2.3, heavy);
  const tPms = clamp(0.04e9 * m ** -2.5, 2e4, 2e8);
  const stages = [];
  let time = 0;
  const push = (key, duration, end, extra = {}) => {
    const start = stages.at(-1)?.end ?? end;
    const state = { ...end };
    if (state.r == null) state.r = radiusFrom(state.l, state.t);
    if (state.t == null) state.t = temperatureFrom(state.l, state.r);
    stages.push({ key, ...STAGE_INFO[key], start: time, duration, startState: stages.at(-1)?.endState ?? state, endState: state, ...extra });
    time += duration;
  };
  // 탄생
  const cloudState = { l: Math.max(lz * 0.6, 0.3), t: 2900, m: m };
  cloudState.r = radiusFrom(cloudState.l, cloudState.t);
  stages.push({ key: "cloud", ...STAGE_INFO.cloud, start: 0, duration: Math.max(1e5, tPms * 0.05), startState: cloudState, endState: cloudState });
  time = stages[0].duration;
  push("protostar", tPms * 0.15, { l: m < 3 ? Math.max(5 * m ** 1.6, lz * 2) : lz * 1.2, t: m < 3 ? 3600 : temperatureFrom(lz, rz * 3), m });
  stages.at(-1).startState = cloudState;
  push("preMain", tPms * 0.8, { l: lz, r: rz, m });
  // 주계열
  push("main", tms, { l: lt, r: rt, m: m < 8 ? m : m * 0.93 }, { msCurve: true, zams: { l: lz, r: rz } });
  if (kind === "red-dwarf") {
    push("blueDwarf", tms * 0.08, { l: lz * 6, t: 7500, m });
    push("heliumWhiteDwarf", Math.max(3e10, time * 0.3), { l: 10 ** -4.5, r: remnant.radius, m: remnant.mass }, { cooling: { l0: 0.04 } });
  } else if (kind === "low") {
    const tipL = 2760 * (m < 1 ? m ** 0.15 : 1);
    const tipM = m - 0.24 * Math.min(1, 1 / m);
    push("subgiant", tms * 0.164, { l: lt * 1.45, t: 4950, m: m - 0.01 });
    push("redGiant", tms * 0.164, { l: tipL, t: 3000, m: tipM }, { ease: 5 });
    push("heliumFlash", Math.max(1, tms * 1e-7), { l: tipL * 0.6, t: 3200, m: tipM }, { instant: true });
    push("horizontalBranch", tms * 0.0133, { l: 45 * m ** 0.5, t: 4750, m: tipM - 0.02 });
    push("agb", tms * 0.0027, { l: 4200 * m ** 0.4, t: 2950, m: remnant.mass + 0.03 });
    push("planetaryNebula", 3e4, { l: 3000 * m ** 0.4, t: 110000, m: remnant.mass }, { nebula: true });
    push("whiteDwarf", 1.4e10, { l: 10 ** -4.6, r: remnant.radius, m: remnant.mass }, { cooling: { l0: 80 } });
  } else if (kind === "intermediate") {
    push("subgiant", tms * 0.012, { l: lt * 1.1, t: 5200, m: m * 0.995 });
    push("redGiant", tms * 0.02, { l: lt * 3, t: 4100, m: m * 0.98 });
    push("blueLoop", tms * 0.15, { l: lt * 2.4, t: 4400, m: m * 0.96 }, { loop: 7800 });
    push("agb", tms * 0.012, { l: 9000 * (m / 3) ** 1.6, t: 2900, m: remnant.mass + 0.08 });
    push("planetaryNebula", 3e4, { l: 6000 * (m / 3) ** 1.2, t: 140000, m: remnant.mass }, { nebula: true });
    push("whiteDwarf", 1.4e10, { l: 10 ** -4.6, r: remnant.radius, m: remnant.mass }, { cooling: { l0: 200 } });
  } else if (kind === "massive") {
    push("blueSupergiant", tms * 0.04, { l: lt * 1.15, t: lerp(16000, 22000, (m - 8) / 17), m: m * 0.9 });
    push("redSupergiant", tms * 0.09, { l: lt * 1.45, t: 3550, m: m * 0.72 }, { easeOut: 4, cross: 0.22 });
    push("supernova", 1, { l: 1e9, r: radiusFrom(lt * 1.45, 3550) * 1.02, m: m * 0.72 }, { instant: true, explosion: true });
    push("neutronStar", 1e9, { l: 1e-5, r: remnant.radius, m: remnant.mass }, { cooling: { l0: 0.3 } });
  } else {
    const bare = 0.4 * Math.min(1, (40 / m) ** 0.5); // 폭발 직전에 남는 질량의 비율
    push("blueSupergiant", tms * 0.025, { l: lt * 1.1, t: 25000, m: m * 0.82 });
    push("lbv", tms * 0.02, { l: lt * 1.25, t: 16000, m: m * 0.6 });
    push("wolfRayet", tms * 0.06, { l: lt * 1.2, t: 90000, m: m * bare }, { cross: 0.12 }); // 껍질을 벗자마자 작고 뜨거운 별로(단계 초반에 줄어든다)
    push("supernova", 1, { l: 6e8, r: 4, m: m * bare }, { instant: true, explosion: true });
    push("blackHole", 1e9, { l: 1e-6, r: remnant.radius, m: remnant.mass }, { dark: true });
  }
  const life = stages.find(s => s.key === "main");
  return {
    mass: m, z, zx, kind, remnant, stages, total: time,
    zamsAge: life.start, msYears: tms, lz, rz,
    deathAge: stages.find(s => s.cooling || s.dark || s.key === "neutronStar")?.start ?? time,
  };
}

function interpolate(stage, f) {
  const a = stage.startState;
  const b = stage.endState;
  if (stage.cooling) {
    // 백색왜성·중성자별 냉각: 초반엔 빠르게, 나중엔 느리게(로그 시간)
    const g = Math.log10(1 + 999 * f) / 3;
    const l = 10 ** lerp(Math.log10(stage.cooling.l0), Math.log10(b.l), g);
    return { l, r: b.r, t: temperatureFrom(l, b.r), m: b.m };
  }
  if (stage.dark) return { l: b.l, r: b.r, t: 0, m: b.m };
  const e = stage.msCurve ? f ** 1.32 : stage.ease ? f ** stage.ease : stage.easeOut ? 1 - (1 - f) ** stage.easeOut : smooth(f);
  const l = 10 ** lerp(Math.log10(a.l), Math.log10(b.l), e);
  let t;
  let r;
  if (stage.msCurve) {
    r = 10 ** lerp(Math.log10(a.r), Math.log10(b.r), e);
    t = temperatureFrom(l, r);
  } else {
    // cross: 청색→적색 초거성 사이(헤르츠스프룽 틈)는 단계의 몇 %만에 건너간다. 실제로도 수천 년이면 지나가므로
    // 단계 대부분이 뜨거운 색으로 남지 않게 표면 온도만 그 안에 식힌다
    t = 10 ** lerp(Math.log10(a.t), Math.log10(b.t), stage.cross ? smooth(Math.min(1, f / stage.cross)) : e);
    if (stage.loop) t *= 1 + (stage.loop / Math.sqrt(a.t * b.t) - 1) * Math.sin(Math.PI * f);
    r = radiusFrom(l, t);
  }
  return { l, r, t, m: lerp(a.m, b.m, stage.ease || stage.easeOut ? e : f) };
}

export function stageIndexAt(track, age) {
  const a = clamp(age, 0, track.total);
  let i = track.stages.findIndex(s => a < s.start + s.duration);
  if (i < 0) i = track.stages.length - 1;
  return i;
}

export function sampleTrack(track, age) {
  const a = clamp(age, 0, track.total);
  const index = stageIndexAt(track, a);
  const stage = track.stages[index];
  const f = stage.duration ? clamp((a - stage.start) / stage.duration, 0, 1) : 1;
  const state = stage.key === "cloud" ? { ...stage.endState } : interpolate(stage, f);
  return { ...state, age: a, stage, index, fraction: f, temperature: state.t, radius: state.r, luminosity: state.l, mass: state.m };
}

// H–R 도표용 경로 점들. 각 단계에서 균등하게 뽑는다.
export function trackPath(track, perStage = 24) {
  const points = [];
  for (const stage of track.stages) {
    if (stage.key === "cloud" || stage.dark || stage.explosion) continue;
    const n = stage.instant ? 2 : stage.cooling ? perStage * 2 : perStage;
    for (let i = 0; i <= n; i++) {
      const s = interpolate(stage, i / n);
      points.push({ l: s.l, t: s.t, key: stage.key, age: stage.start + stage.duration * i / n });
    }
  }
  return points;
}

// 타임라인: 단계 균등(로그 가중) 축과 실제 시간 축 사이 변환.
export function timelineWeights(track) {
  return track.stages.map(s => s.instant ? 0.35 : 0.7 + 0.3 * clamp(Math.log10(s.duration) - 3, 0, 8) / 8 * 3);
}

export function createTimeline(track, mode = "stage") {
  const weights = timelineWeights(track);
  const total = weights.reduce((a, b) => a + b, 0);
  const offsets = [];
  weights.reduce((acc, w, i) => (offsets[i] = acc / total, acc + w), 0);
  const widths = weights.map(w => w / total);
  const ageToU = age => {
    if (mode === "linear") return clamp(age / track.deathAge, 0, 1) * 0.92 + (age > track.deathAge ? 0.08 * clamp(Math.log10(1 + (age - track.deathAge) / 1e6) / Math.log10(1 + (track.total - track.deathAge) / 1e6), 0, 1) : 0);
    const i = stageIndexAt(track, age);
    const s = track.stages[i];
    const f = s.duration ? clamp((age - s.start) / s.duration, 0, 1) : 1;
    const g = s.cooling || s.dark ? Math.log10(1 + 1e6 * f) / 6 : f;
    return offsets[i] + widths[i] * g;
  };
  const uToAge = u => {
    const v = clamp(u, 0, 1);
    if (mode === "linear") {
      if (v <= 0.92) return v / 0.92 * track.deathAge;
      const span = Math.log10(1 + (track.total - track.deathAge) / 1e6);
      return track.deathAge + (10 ** ((v - 0.92) / 0.08 * span) - 1) * 1e6;
    }
    let i = offsets.findIndex((o, k) => v < o + widths[k]);
    if (i < 0) i = offsets.length - 1;
    const s = track.stages[i];
    let g = clamp((v - offsets[i]) / widths[i], 0, 1);
    if (s.cooling || s.dark) g = (10 ** (g * 6) - 1) / 1e6;
    return s.start + s.duration * g;
  };
  const segments = track.stages.map((s, i) => mode === "linear"
    ? { stage: s, u0: ageToU(s.start), u1: ageToU(s.start + s.duration) }
    : { stage: s, u0: offsets[i], u1: offsets[i] + widths[i] });
  return { mode, ageToU, uToAge, segments };
}

// 흑체 온도 → sRGB (Tanner Helland 근사)
export function blackbodyColor(temperature) {
  const t = clamp(temperature, 1000, 40000) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * (t - 60) ** -0.1332;
    g = 288.12 * (t - 60) ** -0.0755;
    b = 255;
  }
  return [r, g, b].map(v => clamp(v, 0, 255) / 255);
}
export function blackbodyHex(temperature) {
  return "#" + blackbodyColor(temperature).map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}

// 한국어 단위(만·억·조)로 쓴다: 9.33e11 → "9330억 년", 1.23e12 → "1조 2300억 년". 유효숫자는 세 자리
export function formatYears(years) {
  const y = Math.abs(years);
  if (y < 1e4) return `${Math.round(years).toLocaleString("ko-KR")}년`;
  const digits = Math.floor(Math.log10(y));
  // 1경(10¹⁶) 이상은 지수 표기
  if (digits >= 16) {
    const m = Math.round(y / 10 ** digits * 10) / 10;
    const sup = String(digits).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
    return `${years < 0 ? "-" : ""}${m === 1 ? "" : `${m}×`}10${sup}년`;
  }
  let n = Math.round(y / 10 ** (digits - 2)) * 10 ** (digits - 2);
  const parts = [];
  for (const [unit, size] of [["경", 1e16], ["조", 1e12], ["억", 1e8], ["만", 1e4]]) {
    const q = Math.floor(n / size);
    if (q > 0) { parts.push(`${q}${unit}`); n -= q * size; }
  }
  if (n >= 1) parts.push(String(Math.round(n)));
  return `${years < 0 ? "-" : ""}${parts.join(" ")}${n >= 1 ? "" : " "}년`;
}

export function formatQuantity(v) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a >= 1e5 || a < 1e-3) {
    const e = Math.floor(Math.log10(a));
    return `${(v / 10 ** e).toFixed(1)}×10${String(e).replace(/-/, "⁻").replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d])}`;
  }
  return v.toLocaleString("ko-KR", { maximumFractionDigits: a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3 });
}

// 태양 행성: 항성 질량 감소에 따라 궤도가 a ∝ 1/M 로 넓어지고, 별 반경(조석 포함)이 닿으면 삼켜진다.
export const SOLAR_PLANETS = [
  { name: "수성", a: 0.387, color: "#c9b6a6", size: 0.38, angle: 0.5 },
  { name: "금성", a: 0.723, color: "#f3d6a1", size: 0.95, angle: 2.7 },
  { name: "지구", a: 1.0, color: "#6fb6ff", size: 1, angle: 4.1 },
  { name: "화성", a: 1.524, color: "#e88f68", size: 0.53, angle: 0.9 },
];
export function planetStates(track, age, list = SOLAR_PLANETS) {
  const initial = track.mass;
  let maxRadiusAu = 0;
  const steps = 160;
  const out = list.map(p => ({ ...p, orbit: p.a, engulfedAge: null }));
  // 지금까지의 최대 반경으로 포획 판정(한 번 삼켜지면 돌아오지 않는다)
  for (let i = 0; i <= steps; i++) {
    const t = age * i / steps;
    const s = sampleTrack(track, t);
    maxRadiusAu = Math.max(maxRadiusAu, s.r * R_SUN_AU);
    for (const p of out) {
      if (p.engulfedAge == null && s.stage.key !== "supernova" && s.r * R_SUN_AU >= 0.92 * p.a * initial / s.m) p.engulfedAge = t;
    }
  }
  const now = sampleTrack(track, age);
  for (const p of out) p.orbit = p.a * initial / now.m;
  return out;
}

// 엔진 결과에서 특정 기준(태양 사건)을 계산: Genesis 태양 프리셋의 사건 표시에 쓴다.
export function planetEvents(track, list = SOLAR_PLANETS) {
  const events = [];
  let prev = planetStates(track, track.zamsAge, list);
  for (let i = 1; i <= 400; i++) {
    const age = track.zamsAge + (track.deathAge - track.zamsAge) * (0.6 + 0.4 * i / 400);
    const next = planetStates(track, age, list);
    next.forEach((p, k) => { if (p.engulfedAge != null && prev[k].engulfedAge == null) events.push({ age: p.engulfedAge, name: `${p.name} 포획` }); });
    prev = next;
  }
  return events;
}

// 프리셋의 '현재' 나이(탄생 기준, 년). 관측된 진화 단계로 지정된 별은 그 단계 안의 위치로 계산한다.
export function presentAgeOf(track, preset) {
  if (preset?.at) {
    const stage = track.stages.find(s => s.key === preset.at.stage);
    if (stage) return stage.start + stage.duration * preset.at.f;
  }
  return preset?.ageGyr != null ? track.zamsAge + preset.ageGyr * 1e9 : null;
}

// Universe에 이미 모델링된 실제 천체(단계별 예시)
export const UNIVERSE_EXAMPLES = {
  planetaryNebula: [{ id: "nebula:m57", name: "고리 성운" }, { id: "nebula:southern-ring", name: "남쪽 고리 성운" }],
  whiteDwarf: [{ id: "nebula:m57", name: "고리 성운의 중심별" }],
  supernova: [{ id: "nebula:crab", name: "게 성운 (1054년 초신성)" }, { id: "nebula:cas-a", name: "카시오페이아 A" }],
  neutronStar: [{ id: "nebula:crab", name: "게 성운 펄서" }, { id: "nebula:cas-a", name: "카시오페이아 A" }],
  blackHole: [{ id: "nebula:sn1987a", name: "SN 1987A 잔해" }],
  redSupergiant: [],
};
