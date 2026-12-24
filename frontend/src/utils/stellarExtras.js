// 제네시스 보조 물리량: 에너지 흐름, 중성미자, 맥동 변광, 생명 가능 영역.
// 교육용 근사이며 기준값은 태양(또는 대표 별)의 문헌값에 맞춘 스케일링이다.
import { R_SUN_AU, buildTrack, formatYears, mainSequenceGyr, sampleTrack } from "./stellarTrack";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ── 에너지 흐름 ─────────────────────────────────────────
// 복사 확산 시간 t ≈ κM/(Rc) ∝ M/R. 태양 기준 약 17만 년(문헌 1만~17만 년 범위의 상한 쪽).
export function energyFlow(track, state, interior) {
  const key = state.stage.key;
  if (interior.cloud) return { mode: "none", text: "아직 에너지원이 없습니다. 중력 수축이 시작되는 중입니다." };
  if (interior.collapse) return { mode: "neutrino", text: "붕괴로 풀려난 에너지의 99%가 중성미자로 10초 만에 빠져나갑니다. 빛은 그 일부입니다." };
  if (interior.horizon) return { mode: "none", text: "빛을 내지 않습니다. 주변 물질이 떨어질 때만 X선으로 빛납니다." };
  if (["whiteDwarf", "heliumWhiteDwarf", "neutronStar", "planetaryNebula"].includes(key)) {
    return { mode: "cooling", text: key === "neutronStar"
      ? "핵융합 없이 남은 열로 빛납니다. 처음 10만 년은 중성미자로, 그 뒤엔 표면 복사로 식어갑니다."
      : "핵융합 없이 남은 열만 내보내며 식습니다. 축퇴된 전자가 열을 빠르게 전달해 내부 온도가 거의 고르게 유지됩니다." };
  }
  if (!interior.reactions.length) return { mode: "contraction", text: "핵융합 없이 중력 수축으로 생긴 열이 대류로 표면까지 운반됩니다." };
  const radYears = 1.7e5 * (state.m / Math.max(state.r, 0.05));
  const hasRad = interior.layers.some(l => l.kind === "rad");
  const hasConv = interior.layers.some(l => l.kind === "conv" || l.convective);
  // 대류 이동 시간: 태양 대류층(약 20만 km)을 약 10일 → 반경에 비례
  const convDays = 10 * Math.max(state.r, 0.1);
  const parts = [];
  if (hasRad) parts.push(`핵에서 만든 광자가 복사층을 빠져나오는 데 약 ${formatYears(radYears)} 걸립니다. 원자에 부딪혀 방향이 바뀌기를 셀 수 없이 반복하며 무작위로 걷기 때문입니다.`);
  if (hasConv) parts.push(`대류층에서는 뜨거운 기체 덩어리가 직접 떠올라 약 ${convDays < 60 ? `${Math.round(convDays)}일` : convDays < 730 ? `${Math.round(convDays / 30)}개월` : `${Math.round(convDays / 365)}년`} 만에 표면에 닿습니다.`);
  if (!hasRad && hasConv) parts.unshift("완전 대류 별이라 에너지가 처음부터 끓어오르는 대류로 운반됩니다.");
  const sunlight = key === "main" && Math.abs(state.m - 1) < 0.05;
  return { mode: "fusion", radYears: hasRad ? radYears : null, convDays: hasConv ? convDays : null, text: parts.join(" "),
    hook: sunlight ? "지금 내리쬐는 햇빛은 수만~십수만 년 전 태양 중심에서 만들어진 에너지입니다. 표면을 떠나 지구까지는 8분 20초면 옵니다." : null };
}

// ── 중성미자 ────────────────────────────────────────────
// ratio = 중성미자 광도 / 빛 광도. 수소 연소 pp 약 2%, CNO 약 6%. 탄소 연소 이후 중성미자 손실이 빛을 압도한다.
export function neutrinoOf(track, state, interior) {
  const key = state.stage.key;
  const r = interior.reactions;
  let ratio = 0;
  let note = "";
  if (r.includes("pp")) ratio = 0.023;
  if (r.includes("cno")) ratio = Math.max(ratio, 0.06);
  if (r.includes("tripleAlpha") && !ratio) ratio = 0.01;
  if (r.includes("carbon")) ratio = 10;
  if (r.includes("oxygen")) ratio = 1e3;
  if (r.includes("silicon") || interior.ironCore) ratio = 1e5;
  if (key === "protostar") { ratio = 0.001; note = "중수소 연소에서 소량이 나옵니다."; }
  if (key === "supernova") return { ratio: 99, lnu: 1e19, perSecond: 1e58, share: 0.99,
    note: "붕괴 에너지의 약 99%가 약 10초 동안 중성미자로 방출됩니다. 1987년 SN 1987A의 중성미자 약 20개가 가미오칸데·IMB 검출기에 잡혔습니다." };
  if (key === "neutronStar") {
    const years = state.age - state.stage.start;
    if (years < 1e5) return { ratio: 100, lnu: null, share: 0.99, note: "갓 태어난 중성자별은 첫 10만 년 동안 주로 중성미자를 내보내며 식습니다." };
    return { ratio: 0, lnu: 0, share: 0, note: "이제는 표면 복사(X선)로 식어갑니다." };
  }
  if (key === "whiteDwarf" || key === "heliumWhiteDwarf") {
    const years = state.age - state.stage.start;
    if (years < 1e7) return { ratio: 2, lnu: state.l * 2, share: 0.67, note: "갓 생긴 뜨거운 백색왜성은 내부 플라스마에서 빛보다 많은 중성미자를 냅니다." };
    return { ratio: 0, lnu: 0, share: 0, note: "식은 백색왜성은 중성미자를 거의 내지 않습니다." };
  }
  if (!ratio) return { ratio: 0, lnu: 0, share: 0, note: note || "핵융합이 없어 중성미자가 거의 나오지 않습니다." };
  const lnu = state.l * ratio;
  // 태양: 초당 약 1.8×10³⁸개(평균 에너지 약 0.27 MeV)
  const perSecond = 1.8e38 * (lnu / 0.023);
  const share = ratio / (1 + ratio);
  if (!note) {
    note = ratio >= 10
      ? "중심이 너무 뜨거워 빛보다 중성미자로 에너지를 훨씬 많이 잃습니다. 그래서 마지막 연소 단계들은 몇 년, 며칠로 급격히 짧아집니다."
      : "핵융합 때마다 중성미자가 생겨 별을 곧장 빠져나갑니다. 빛이 수만 년 걸리는 길을 2초 만에 통과합니다.";
  }
  const sunNow = key === "main" && Math.abs(track.mass - 1) < 0.05;
  return { ratio, lnu, perSecond, share, note, earth: sunNow ? "지금 손톱(1 cm²)을 1초에 약 650억 개가 지나갑니다." : null };
}

// ── 맥동 변광성 ─────────────────────────────────────────
// 불안정띠(대략): log Teff 청색 끝 3.86 − 0.04(logL − 2.5), 적색 끝 3.76 − 0.05(logL − 2.5)
export function pulsationOf(state) {
  const key = state.stage.key;
  const logL = Math.log10(Math.max(state.l, 1e-6));
  const logT = Math.log10(Math.max(state.t, 1));
  const blue = 3.86 - 0.04 * (logL - 2.5);
  const red = 3.76 - 0.05 * (logL - 2.5);
  const inStrip = logT <= blue && logT >= red;
  const logR = Math.log10(Math.max(state.r, 1e-6));
  if (inStrip && logL > 2.3 && ["blueLoop", "blueSupergiant", "subgiant", "redGiant"].includes(key)) {
    const days = 10 ** ((logL - 2.6) / 1.2);
    return { type: "cepheid", name: "고전 세페이드 변광성", periodDays: days, amp: 0.07, shape: "saw", ladder: true,
      note: "외층이 부풀고 줄기를 반복합니다. 헬륨 이온화층이 열을 가뒀다 풀었다 하는 '밸브' 역할을 합니다(κ 메커니즘).",
      example: "북극성(3.97일), 델타 세페이(5.37일)" };
  }
  if (inStrip && key === "horizontalBranch") {
    return { type: "rrlyrae", name: "거문고자리 RR형 변광성", periodDays: 0.55, amp: 0.05, shape: "saw", ladder: true,
      note: "수평가지의 불안정띠를 지나는 늙은 별입니다. 밝기가 거의 일정해 구상성단까지 거리를 재는 데 씁니다.", example: "거문고자리 RR(0.57일)" };
  }
  if (key === "agb") {
    const days = clamp(10 ** (2.52 + 1.5 * (logR - 2.48)), 80, 1000);
    return { type: "mira", name: "미라형 장주기 변광성", periodDays: days, amp: 0.12, shape: "sine",
      note: "거대한 외층 전체가 크게 맥동하며 밝기가 수백 배 변합니다. 맥동이 외층을 밀어내 질량 방출을 돕습니다.", example: "미라(332일)" };
  }
  if (key === "redSupergiant") {
    const days = clamp(10 ** (2.6 + 1.5 * (logR - 2.88)), 100, 2500);
    return { type: "srv", name: "반규칙 변광성", periodDays: days, amp: 0.035, shape: "irregular",
      note: "거대한 대류 세포와 맥동이 겹쳐 주기가 들쭉날쭉합니다.", example: "베텔게우스(약 400일)" };
  }
  if ((key === "whiteDwarf") && state.t > 10800 && state.t < 12300) {
    return { type: "zzceti", name: "ZZ 고래자리형 맥동 백색왜성", periodDays: 600 / 86400, amp: 0.02, shape: "sine",
      note: "식어가던 백색왜성이 수소 이온화 온도를 지날 때 몇 분 주기로 흔들립니다. 내부를 들여다보는 '별 지진'입니다.", example: "고래자리 ZZ(약 4~10분)" };
  }
  return null;
}
// 광도 곡선 파형(0..1 위상 → −1..1). 세페이드: 빠른 상승·느린 하강
export function lightCurve(shape, phase) {
  const p = ((phase % 1) + 1) % 1;
  if (shape === "saw") return p < 0.18 ? -1 + 2 * (p / 0.18) : 1 - 2 * ((p - 0.18) / 0.82) ** 0.9;
  if (shape === "irregular") return Math.sin(p * Math.PI * 2) * 0.7 + Math.sin(p * Math.PI * 6.3 + 1) * 0.3;
  return Math.sin(p * Math.PI * 2);
}
export function formatPeriod(days) {
  if (days < 1 / 24) return `${Math.round(days * 1440)}분`;
  if (days < 2) return `${(days * 24).toFixed(1)}시간`;
  if (days < 1000) return `${days < 20 ? days.toFixed(1) : Math.round(days)}일`;
  return `${(days / 365.25).toFixed(1)}년`;
}

// ── 생명 가능 영역 ───────────────────────────────────────
// 받는 복사가 지구의 1.1배(습윤 온실 한계) ~ 0.36배(최대 온실 한계)인 거리. d = √(L/S)
export function habitableZone(l) {
  return { inner: Math.sqrt(l / 1.1), outer: Math.sqrt(l / 0.36) };
}
export function planetClimate(l, orbitAu) {
  const s = l / (orbitAu * orbitAu);
  const tEq = 255 * s ** 0.25; // 지구 반사율 기준 평형 온도
  let status = "habitable";
  if (s > 1.1) status = "hot";
  if (s > 1.5) status = "runaway";
  if (s < 0.36) status = "cold";
  const text = { habitable: "액체 물이 있을 수 있는 영역", hot: "습윤 온실 · 바다가 서서히 증발", runaway: "폭주 온실 · 액체 물이 남을 수 없음", cold: "얼어붙은 행성" }[status];
  return { s, tEq, status, text };
}
// 지구 사건 시각: 바다 증발 시작(S > 1.1) 나이
export function earthEvents(track, orbitAu = 1) {
  const out = [];
  let prev = null;
  const start = track.zamsAge;
  const end = track.deathAge;
  for (let i = 0; i <= 600; i++) {
    const age = start + (end - start) * i / 600;
    const s = sampleTrack(track, age);
    const a = orbitAu * track.mass / s.m;
    const flux = s.l / (a * a);
    if (prev != null && prev <= 1.1 && flux > 1.1) out.push({ age, name: "지구 바다 증발 시작" });
    if (prev != null && prev <= 1.5 && flux > 1.5) { out.push({ age, name: "지구 폭주 온실" }); break; }
    prev = flux;
  }
  return out;
}
export const AU_PER_RSUN = R_SUN_AU;

// ── 형제 별(성단 등시선) ───────────────────────────────
// 같은 구름에서 같은 날 태어난 별 수백 개. 크루파 초기질량함수(0.1–0.5: α=1.3, 0.5 이상: α=2.3)에서 결정론적으로 뽑는다.
export function imfMasses(n = 300) {
  const out = [];
  const seg = (a, b, alpha) => { const k = 1 - alpha; return { a, b, k, w: (b ** k - a ** k) / k }; };
  const s1 = seg(0.1, 0.5, 1.3);
  const s2 = seg(0.5, 40, 2.3);
  const w1 = s1.w;
  const w2 = s2.w * 0.5;
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const u = (i + rnd()) / n;
    const s = u * (w1 + w2) < w1 ? s1 : s2;
    const v = rnd();
    out.push((s.a ** s.k + v * (s.b ** s.k - s.a ** s.k)) ** (1 / s.k));
  }
  out.push(3, 5, 8, 12, 20, 30); // 무거운 별이 몇 개는 꼭 있도록(교육용)
  return out;
}
export function siblingTracks(z, n = 300) { return imfMasses(n).map(m => buildTrack(m, z)); }
const ON_MS = new Set(["main", "blueDwarf"]);
// 지금 나이에서 형제 별들의 상태와 전향점(주계열에 남은 가장 무거운 별)
export function siblingsAt(tracks, age) {
  const counts = { pre: 0, ms: 0, giant: 0, dead: 0 };
  const stars = [];
  let top = null;
  for (const t of tracks) {
    const s = sampleTrack(t, Math.min(age, t.total));
    const key = s.stage.key;
    if (["cloud", "protostar", "preMain"].includes(key)) counts.pre++;
    else if (ON_MS.has(key)) { counts.ms++; if (!top || t.mass > top.m) top = { m: t.mass, s }; }
    else if (s.stage.dark || ["whiteDwarf", "heliumWhiteDwarf", "planetaryNebula", "neutronStar", "blackHole"].includes(key)) counts.dead++;
    else counts.giant++;
    if (!s.stage.dark && key !== "cloud") stars.push({ m: t.mass, t: s.t, l: s.l });
  }
  return { stars, counts, turnoff: top ? { mass: top.m, life: mainSequenceGyr(top.m) * 1e9, t: top.s.t, l: top.s.l } : null };
}

// ── 중심 온도와 점화 문턱 ───────────────────────────────
// 단계별 중심 온도(K)의 교육용 근사. 연료마다 점화 온도가 있고, 질량이 클수록 핵이 더 뜨거워져 다음 연료에 손이 닿는다.
export const IGNITION = [
  { el: "수소", t: 1e7 }, { el: "헬륨", t: 1e8 }, { el: "탄소", t: 6e8 }, { el: "네온", t: 1.2e9 }, { el: "산소", t: 1.5e9 }, { el: "규소", t: 2.7e9 },
];
const logLerp = (a, b, f) => 10 ** (Math.log10(a) + (Math.log10(b) - Math.log10(a)) * clamp(f, 0, 1));
export function coreTemperature(track, state) {
  const key = state.stage.key;
  const f = state.fraction ?? 0;
  const m = track.mass;
  const ms = 1.5e7 * Math.min(2.6, m ** 0.3);
  switch (key) {
    case "cloud": return logLerp(10, 1e3, f);
    case "protostar": return logLerp(1e5, 1e6, f);
    case "preMain": return logLerp(1e6, ms, f);
    case "main": return ms * (1 + 0.15 * f);
    case "blueDwarf": return 2e7;
    case "subgiant": return logLerp(ms * 1.15, 3e7, f);
    case "redGiant": return logLerp(3e7, 1e8, f);
    case "heliumFlash": return 1e8;
    case "horizontalBranch": case "blueLoop": return logLerp(1.1e8, 2e8, f);
    case "agb": return logLerp(2e8, 3e8, f);
    case "planetaryNebula": return 2e8;
    case "whiteDwarf": case "heliumWhiteDwarf": return logLerp(1e8, 3e6, f);
    case "blueSupergiant": return logLerp(1e8, 6e8, f);
    case "lbv": case "wolfRayet": return logLerp(2e8, 1.2e9, f);
    case "redSupergiant": return logLerp(6e8, 3.2e9, f);
    case "supernova": return 1e11;
    case "neutronStar": return logLerp(1e11, 1e8, f);
    default: return null;
  }
}
// 이 질량의 핵이 일생 동안 도달할 수 있는 최고 온도
export function maxCoreTemperature(mass) { return mass < 0.5 ? 4e7 : mass < 8 ? 3e8 : 3.2e9; }

// 무거운 별(약 15 M☉)의 단계별 연소 기간(Woosley 외 2002). 연료가 무거울수록 짧아진다.
export const BURN_LADDER = [
  { el: "수소", years: 1.1e7 }, { el: "헬륨", years: 2e6 }, { el: "탄소", years: 2e3 },
  { el: "네온", years: 0.7 }, { el: "산소", years: 2.6 }, { el: "규소", years: 18 / 365 },
];
