// 임무 무대의 시간: UTC 문자열 ↔ 율리우스일, 챕터 가중 타임라인, 궤적 표본 보간, 천체력 근사.

const J2000 = 2451545;
const DEG = Math.PI / 180;

export function jdOf(text) {
  if (typeof text === "number") return text;
  const [date, time = "00:00"] = text.trim().split(/[ T]/);
  const [y, m, d] = date.split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) / 864e5 + ss / 86400 + 2440587.5;
}

export const dateOfJd = jd => new Date((jd - 2440587.5) * 864e5);

export function utcText(jd, precision = "minute") {
  const iso = dateOfJd(jd).toISOString();
  if (precision === "day") return iso.slice(0, 10);
  if (precision === "second") return iso.slice(0, 19).replace("T", " ") + " UTC";
  return iso.slice(0, 16).replace("T", " ") + " UTC";
}

// 경과 시간 표시: T+ 초·분·시간·일·년
export function elapsedText(days) {
  const sign = days < 0 ? "T−" : "T+";
  const d = Math.abs(days);
  const s = d * 86400;
  if (s < 120) return `${sign}${s.toFixed(s < 10 ? 1 : 0)}초`;
  if (s < 7200) return `${sign}${Math.floor(s / 60)}분 ${Math.floor(s % 60)}초`;
  if (d < 3) return `${sign}${Math.floor(s / 3600)}시간 ${Math.floor(s / 60 % 60)}분`;
  if (d < 730) return `${sign}${Math.floor(d)}일 ${Math.floor(d % 1 * 24)}시간`;
  return `${sign}${(d / 365.25).toFixed(1)}년`;
}

// 기간 문자열 → 일: 숫자(일), "90s", "30m", "2h", "3d"
export function parseDuration(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") return value;
  const match = /^(-?[\d.]+)\s*(s|m|h|d)$/.exec(value.trim());
  if (!match) throw new Error(`기간을 읽을 수 없습니다: ${value}`);
  return Number(match[1]) / { s: 86400, m: 1440, h: 24, d: 1 }[match[2]];
}

// 챕터 시계.
// - 사건 챕터(window 지정): 사건 시각 start 앞 lead부터 뒤 window까지만 재생한다.
// - 건너뛰기 챕터(skip): 재생하지 않는다. 다음 재생 챕터의 skipped·gapFrom·gapTo로 남는다.
//   sweep: true면 짧은 전환 구간(기본 가중치 0.25)으로 재생한다.
// - 그 밖(기존 방식): start부터 until 또는 다음 챕터 시작까지.
// 챕터마다 비슷한 화면 시간을 주고(weight), 챕터 안에서는 실제 시간이 선형으로 흐른다.
export function createChapterClock(chapters, endJd, { firstSpan = null } = {}) {
  const items = [];
  let skipped = [];
  for (const chapter of chapters) {
    if (chapter.skip && !chapter.sweep) { skipped.push(chapter); continue; }
    const eventJd = jdOf(chapter.start);
    const window = parseDuration(chapter.window);
    const lead = parseDuration(chapter.lead) ?? 0;
    const item = { ...chapter, eventJd, startJd: eventJd - lead, skipped, transit: !!chapter.sweep };
    if (window !== null) item.endJd = eventJd + window;
    if (item.transit && chapter.weight === undefined) item.weight = 0.25;
    items.push(item);
    skipped = [];
  }
  items.forEach((chapter, i) => {
    if (chapter.endJd === undefined) {
      const next = items[i + 1]?.startJd;
      const until = chapter.until === "end" ? endJd : chapter.until ? jdOf(chapter.until) : null;
      chapter.endJd = until ?? next ?? endJd;
    }
    const nextStart = items[i + 1]?.startJd;
    // rewind 챕터(시간을 되돌려 다른 기체를 따라가는 장면) 앞에서는 끝을 자르지 않는다
    if (nextStart !== undefined && chapter.endJd > nextStart && !items[i + 1].rewind) chapter.endJd = nextStart;
    if (chapter.endJd <= chapter.startJd) chapter.endJd = chapter.startJd + 1 / 1440;
    chapter.weight = chapter.weight ?? 1;
    const previous = items[i - 1];
    chapter.gapFrom = previous ? previous.endJd : null;
    chapter.gapTo = previous && !chapter.rewind && chapter.startJd - previous.endJd > 1 / 1440 ? chapter.startJd : null;
    if (chapter.gapTo === null) chapter.gapFrom = null;
  });
  // 첫 챕터는 끝에서 firstSpan(일)만 남긴다: 시작하자마자 거의 다 찬 것처럼 보이지 않게
  if (firstSpan && items[0] && items[0].endJd - items[0].startJd > firstSpan) items[0].startJd = items[0].endJd - firstSpan;
  let u = 0;
  for (const chapter of items) {
    chapter.u0 = u;
    u += chapter.weight;
    chapter.u1 = u;
  }
  const total = u;
  function chapterAtU(value) {
    const v = Math.min(total, Math.max(0, value));
    return items.find(chapter => v < chapter.u1) ?? items.at(-1);
  }
  return {
    chapters: items, total,
    startJd: items[0].startJd, endJd: items.at(-1).endJd,
    chapterAtU,
    uToJd(value) {
      const chapter = chapterAtU(value);
      const f = Math.min(1, Math.max(0, (value - chapter.u0) / chapter.weight));
      return chapter.startJd + (chapter.endJd - chapter.startJd) * f;
    },
    // 건너뛴 구간의 날짜는 다음 재생 챕터의 시작으로 보낸다.
    // 되감기 챕터 때문에 같은 시각이 두 챕터에 있을 수 있다: prefer(지금 챕터)가 그 시각을 품으면 그쪽을 쓴다
    jdToU(jd, prefer = null) {
      const covering = items.filter(item => jd >= item.startJd && jd <= item.endJd);
      if (covering.length > 1) {
        const chapter = covering.includes(prefer) ? prefer : covering.at(-1);
        return chapter.u0 + (jd - chapter.startJd) / (chapter.endJd - chapter.startJd) * chapter.weight;
      }
      const index = items.findLastIndex(item => item.startJd <= jd);
      const chapter = items[Math.max(0, index)];
      if (index >= 0 && jd > chapter.endJd && items[index + 1]) return items[index + 1].u0;
      const f = Math.min(1, Math.max(0, (jd - chapter.startJd) / (chapter.endJd - chapter.startJd)));
      return chapter.u0 + f * chapter.weight;
    },
  };
}

// track: [[t, x, y, z], ...] (t 오름차순). 범위를 벗어나면 끝값으로 고정(clamp=false면 null)
export function sampleTrack(track, t, out = [0, 0, 0], clamp = true) {
  if (!track?.length) return null;
  if (t <= track[0][0]) {
    if (!clamp && t < track[0][0]) return null;
    out[0] = track[0][1]; out[1] = track[0][2]; out[2] = track[0][3];
    return out;
  }
  const last = track[track.length - 1];
  if (t >= last[0]) {
    if (!clamp && t > last[0]) return null;
    out[0] = last[1]; out[1] = last[2]; out[2] = last[3];
    return out;
  }
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const a = track[lo];
  const b = track[hi];
  const f = (t - a[0]) / (b[0] - a[0] || 1);
  out[0] = a[1] + (b[1] - a[1]) * f;
  out[1] = a[2] + (b[2] - a[2]) * f;
  out[2] = a[3] + (b[3] - a[3]) * f;
  return out;
}

export function trackIndexAt(track, t) {
  let lo = 0;
  let hi = track.length - 1;
  if (t <= track[0][0]) return 0;
  if (t >= track[hi][0]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

// 행성 평균 궤도 요소(Standish, J2000 황도): a, e, I, L, ϖ, Ω 와 세기당 변화율
const ELEMENTS = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  Uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};
export const PLANET_NAMES = Object.keys(ELEMENTS);

function solveKepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

// 황도 좌표(AU). 장면 좌표 변환은 sceneFromEcliptic에서.
export function planetPosition(name, jd, out = [0, 0, 0]) {
  const [base, rate] = ELEMENTS[name];
  const T = (jd - J2000) / 36525;
  const [a, e, I, L, w, O] = base.map((value, i) => value + rate[i] * T);
  const M = ((L - w) % 360) * DEG;
  const E = solveKepler(M, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const omega = (w - O) * DEG;
  const node = O * DEG;
  const inc = I * DEG;
  const co = Math.cos(omega), so = Math.sin(omega), cn = Math.cos(node), sn = Math.sin(node), ci = Math.cos(inc), si = Math.sin(inc);
  out[0] = (co * cn - so * sn * ci) * xp + (-so * cn - co * sn * ci) * yp;
  out[1] = (co * sn + so * cn * ci) * xp + (-so * sn + co * cn * ci) * yp;
  out[2] = so * si * xp + co * si * yp;
  return out;
}

// 지구 중심 달 위치(1000 km, 황도). 평균 운동 + 주요 섭동 몇 항.
export function moonPosition(jd, out = [0, 0, 0]) {
  const d = jd - J2000;
  const L = (218.316 + 13.176396 * d) * DEG;
  const M = (134.963 + 13.064993 * d) * DEG;
  const F = (93.272 + 13.22935 * d) * DEG;
  const lon = L + 6.289 * DEG * Math.sin(M);
  const lat = 5.128 * DEG * Math.sin(F);
  const r = 385.001 - 20.905 * Math.cos(M);
  out[0] = r * Math.cos(lat) * Math.cos(lon);
  out[1] = r * Math.cos(lat) * Math.sin(lon);
  out[2] = r * Math.sin(lat);
  return out;
}

// 태양 방향(지구 중심 황도 단위벡터)
export function sunDirection(jd, out = [0, 0, 0]) {
  planetPosition("Earth", jd, out);
  const l = Math.hypot(out[0], out[1], out[2]);
  out[0] /= -l; out[1] /= -l; out[2] /= -l;
  return out;
}

// 그리니치 항성시(rad)
export function gmst(jd) {
  const d = jd - J2000;
  return ((280.46061837 + 360.98564736629 * d) % 360) * DEG;
}

// 황도(x, y, z) → 장면(x, z가 수평, y가 북쪽)
export function sceneFromEcliptic(v, out) {
  out.set(v[0], v[2], -v[1]);
  return out;
}
