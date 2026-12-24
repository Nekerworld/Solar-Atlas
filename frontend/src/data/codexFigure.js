// 사진이 없는 도감 항목을 카탈로그 값으로 그린 그림(SVG 문자열).
// 별은 분광형·색지수, 외계행성은 지구와의 실제 크기 비, 성단은 구성원의 실제 위치·밝기·색을 쓴다. 값이 없으면 중립색으로 둔다.

const SPECTRAL = { W: "#aecbff", O: "#91b2ff", B: "#a9c5ff", A: "#d9e7ff", F: "#fff9e8", G: "#ffedbd", K: "#ffcb92", M: "#ffa482", L: "#e0714f", T: "#b3506a", Y: "#7d4a72", D: "#dfe9ff" };
const NEUTRAL = "#aeb8c9";
const W = 128, H = 100, CX = W / 2, CY = H / 2;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const f = value => value.toFixed(1);
const hashOf = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };
const hex = value => `#${value.toString(16).padStart(6, "0")}`;

const spectralLetter = type => /^(?:sd|esd|d|g|c)?([WOBAFGKMLTYD])/.exec(type ?? "")?.[1];
const bpRpColor = value => value < 0 ? SPECTRAL.B : value < .4 ? SPECTRAL.A : value < .75 ? SPECTRAL.F : value < 1.1 ? SPECTRAL.G : value < 1.9 ? SPECTRAL.K : SPECTRAL.M;
const temperatureColor = kelvin => kelvin > 28000 ? SPECTRAL.O : kelvin > 10000 ? SPECTRAL.B : kelvin > 7500 ? SPECTRAL.A : kelvin > 6000 ? SPECTRAL.F : kelvin > 5000 ? SPECTRAL.G : kelvin > 3700 ? SPECTRAL.K : SPECTRAL.M;

/** 별의 색: 분광형 → 색지수 → 온도 순으로 쓰고, 셋 다 없으면 중립색 */
export function starColor(record = {}) {
  const letter = spectralLetter(record.spectralType ?? record.spectral);
  if (letter) return SPECTRAL[letter];
  if (Number.isFinite(record.bpRp)) return bpRpColor(record.bpRp);
  if (record.distant) return SPECTRAL.K; // 은하 원반의 세페이드
  return Number.isFinite(record.temp) ? temperatureColor(record.temp) : NEUTRAL;
}

function starRadius(type = "") {
  if (/^D/.test(type)) return 5;
  if (/I(?!V)(ab|a|b|$|[^IV])/.test(type) && !/II/.test(type)) return 24;
  if (/II/.test(type)) return 19;
  return { O: 18, B: 16, A: 14, F: 13, G: 12, K: 10, M: 8, L: 6, T: 6 }[spectralLetter(type)] ?? 12;
}

const planetColor = radius => radius < 1.25 ? "#b08d6e" : radius < 2 ? "#a99c86" : radius < 4 ? "#8fc4d4" : radius < 10 ? "#7f9fe0" : "#d9b48a";
const PLACE_COLORS = { Moon: "#a9a9ad", Mars: "#c0704a", Venus: "#cf9a55", Mercury: "#9a938b", Earth: "#5f8fc4", Titan: "#c98f3f", Io: "#d8c25f", Europa: "#c9b8a0", Pluto: "#c9ad91" };
const NEBULA_COLORS = { planetary: "#79d2c8", preplanetary: "#d8b98a", supernova: "#e58f86", hii: "#ec8fb0", emission: "#ec8fb0", reflection: "#86b4f2", dark: "#7d6657", wolfRayet: "#93a7f0" };

/** 상세 화면 배경에 번지는 색 */
export function figureTint(entry) {
  const r = entry.record ?? {};
  if (Number.isFinite(r.color)) return hex(r.color);
  switch (entry.category) {
    case "stars": return starColor(r);
    case "clusters": return r.kind === "cluster" ? "#8fb4e8" : starColor(r);
    case "exoplanets": return Number.isFinite(r.radiusEarth) ? planetColor(r.radiusEarth) : NEUTRAL;
    case "nebulae": return NEBULA_COLORS[r.nebulaType] ?? "#b59ad6";
    case "places": return PLACE_COLORS[r.body ?? r.name] ?? "#a08c78";
    case "compact": return (r.type ?? r.kind) === "black-hole" ? "#e0a05a" : (r.type === "white-dwarf" ? starColor(r) : "#9fb0ff");
    case "constellations": return "#6f94cc";
    default: return "#8497c4";
  }
}

// 같은 색은 같은 그라데이션 id를 쓴다. 목록에 같은 별이 여러 번 나와도 정의가 어긋나지 않는다
function globe(x, y, r, color) {
  const id = `cx-globe-${color.slice(1)}`;
  return `<defs><radialGradient id="${id}" cx=".34" cy=".32" r=".8"><stop offset="0" stop-color="${color}"/><stop offset=".55" stop-color="${color}" stop-opacity=".72"/><stop offset="1" stop-color="#05070c"/></radialGradient></defs>`
    + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#05070c"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${id})"/>`;
}
function sun(x, y, r, color) {
  const id = `cx-star-${color.slice(1)}`;
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${color}"/><stop offset=".36" stop-color="${color}" stop-opacity=".42"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`
    + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2.6)}" fill="url(#${id})"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .8)}" fill="${color}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .5)}" fill="#fff" opacity=".55"/>`;
}

function planetFigure({ radiusEarth: radius }) {
  if (!Number.isFinite(radius) || radius <= 0) return `<circle cx="${CX}" cy="${CY}" r="22" fill="none" stroke="${NEUTRAL}" stroke-width="1.5" stroke-dasharray="3 4" opacity=".7"/>`;
  // 큰 쪽을 반지름 32로 맞추고, 옆에 같은 비율의 지구를 윤곽으로 둔다
  const scale = 32 / Math.max(1, radius);
  const planet = radius * scale, earth = scale;
  const left = CX - earth - 4, bands = radius >= 10
    ? [-.5, -.1, .3].map(k => `<path d="M${f(left - planet * Math.sqrt(1 - k * k) * .96)} ${f(CY + k * planet)}H${f(left + planet * Math.sqrt(1 - k * k) * .96)}" stroke="#7a5638" stroke-width="${f(planet * .1)}" opacity=".35"/>`).join("") : "";
  return globe(left, CY, planet, planetColor(radius)) + bands
    + `<circle cx="${f(left + planet + earth + 7)}" cy="${f(CY + planet - earth)}" r="${f(Math.max(1, earth))}" fill="none" stroke="#8fb8e8" stroke-width="1.2"/>`;
}

// 모항성 색을 모를 때: 주계열성으로 보고 질량에서 어림한 색
const massColor = mass => mass > 1.5 ? SPECTRAL.A : mass > 1.05 ? SPECTRAL.F : mass > .8 ? SPECTRAL.G : mass > .5 ? SPECTRAL.K : SPECTRAL.M;
/** 외계행성계: 왼쪽에 모항성, 오른쪽으로 공전 주기 순서대로 행성을 놓는다(행성끼리는 실제 크기 비율). */
function systemFigure(record, planets) {
  const known = starColor(record);
  const mass = planets.find(({ record: planet }) => Number.isFinite(planet.hostMassSolar))?.record.hostMassSolar;
  const sorted = planets.map(({ record: planet }) => planet).sort((a, b) => (a.periodDays ?? 1e9) - (b.periodDays ?? 1e9)).slice(0, 8);
  const sizes = sorted.map(({ radiusEarth }) => radiusEarth > 0 ? radiusEarth : 1);
  // 행성 원의 지름 합이 자리 폭을 넘지 않게 함께 줄인다
  const unit = Math.min(1.1, 11 / Math.max(...sizes), 58 / (2 * sizes.reduce((sum, size) => sum + size, 0)));
  const gap = 78 / (sorted.length + 1);
  return sun(20, CY, 11, known === NEUTRAL && mass ? massColor(mass) : known)
    + sorted.map((planet, i) => globe(42 + gap * (i + .8), CY, Math.max(1.6, sizes[i] * unit), planet.radiusEarth > 0 ? planetColor(planet.radiusEarth) : NEUTRAL)).join("");
}

const clusterCache = new WeakMap();
/** 성단: 구성원을 하늘에서 보이는 위치 그대로 찍는다(밝은 별 160개까지). */
function clusterFigure(record) {
  if (clusterCache.has(record)) return clusterCache.get(record);
  const all = record.members ?? [];
  const step = Math.max(1, Math.floor(all.length / 1500));
  const sample = all.filter((member, i) => i % step === 0 && Number.isFinite(member.raDeg) && Number.isFinite(member.decDeg));
  let figure = "";
  if (sample.length > 4) {
    const cos = Math.cos(record.decDeg * Math.PI / 180);
    const points = sample.map(({ raDeg, decDeg, gMag, bpRp }) => ({
      // 하늘을 올려다본 방향이라 적경은 왼쪽으로 커진다
      x: -(((raDeg - record.raDeg + 540) % 360) - 180) * cos, y: record.decDeg - decDeg, mag: gMag ?? 20, color: Number.isFinite(bpRp) ? bpRpColor(bpRp) : SPECTRAL.A,
    })).sort((a, b) => a.mag - b.mag).slice(0, 160);
    const reach = points.map(({ x, y }) => Math.hypot(x, y)).sort((a, b) => a - b)[Math.floor(points.length * .8)] || 1;
    const bright = points[0].mag, span = Math.max(1, points[points.length - 1].mag - bright);
    figure = points.map(({ x, y, mag, color }) => {
      const px = CX + x / reach * 40, py = CY + y / reach * 40;
      if (px < 1 || px > W - 1 || py < 1 || py > H - 1) return "";
      const light = 1 - (mag - bright) / span;
      return `<circle cx="${f(px)}" cy="${f(py)}" r="${f(.5 + 1.9 * light * light)}" fill="${color}" opacity="${f(.55 + .45 * light)}"/>`;
    }).join("");
  }
  clusterCache.set(record, figure);
  return figure;
}

function nebulaFigure(record, h) {
  const color = NEBULA_COLORS[record.nebulaType] ?? "#b59ad6";
  const id = `cx-neb-${color.slice(1)}-${["planetary", "preplanetary", "supernova", "wolfRayet"].includes(record.nebulaType) ? "ring" : "cloud"}`;
  if (id.endsWith("ring")) {
    // 가운데 별이 내놓은 껍질: 가장자리가 밝다
    return `<defs><radialGradient id="${id}"><stop offset=".25" stop-color="${color}" stop-opacity=".12"/><stop offset=".72" stop-color="${color}" stop-opacity=".75"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`
      + `<ellipse cx="${CX}" cy="${CY}" rx="${30 + h % 6}" ry="${24 + (h >>> 5) % 6}" transform="rotate(${(h >>> 9) % 180} ${CX} ${CY})" fill="url(#${id})"/><circle cx="${CX}" cy="${CY}" r="1.6" fill="#fff"/>`;
  }
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity=".6"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`
    + Array.from({ length: 5 }, (_, i) => { const a = i * 1.26 + h % 6, d = 8 + (h >>> (i * 4)) % 14; return `<ellipse cx="${f(CX + Math.cos(a) * d * 1.3)}" cy="${f(CY + Math.sin(a) * d * .8)}" rx="${18 + (h >>> (i * 3)) % 12}" ry="${12 + (h >>> (i * 2)) % 9}" fill="url(#${id})"/>`; }).join("");
}

function compactFigure(record, h) {
  const type = record.type ?? record.kind;
  if (type === "black-hole") {
    const r = Number.isFinite(record.mass) ? clamp(9 + Math.log10(Math.max(1, record.mass)) * 3, 9, 24) : 14;
    return `<g transform="rotate(${h % 40 - 20} ${CX} ${CY})"><ellipse cx="${CX}" cy="${CY}" rx="${f(r * 2.3)}" ry="${f(r * .5)}" fill="none" stroke="#e0a05a" stroke-width="3"/><circle cx="${CX}" cy="${CY}" r="${f(r)}" fill="#020308" stroke="#ffd9a0" stroke-width="1.6"/><path d="M${f(CX - r * 2.3)} ${CY}A${f(r * 2.3)} ${f(r * .5)} 0 0 0 ${f(CX + r * 2.3)} ${CY}" fill="none" stroke="#ffc27a" stroke-width="3"/></g>`;
  }
  if (type === "neutron-star") {
    const a = (h >>> 6) % 180;
    return `<g transform="rotate(${a} ${CX} ${CY})"><path d="M${CX} ${CY}l56 -7v14zM${CX} ${CY}l-56 -7v14z" fill="#9fb0ff" opacity=".28"/></g>${sun(CX, CY, 6, "#c9d6ff")}`;
  }
  return sun(CX, CY, type === "white-dwarf" ? 7 : 10, starColor(record));
}

function placeFigure(record) {
  const color = PLACE_COLORS[record.body ?? record.name] ?? "#a08c78";
  const latitude = (record.latitude ?? NaN) * Math.PI / 180;
  // 지점이 앞면 오른쪽에 오도록 돌려 본 천체. 위도는 실제 값이다
  const mark = Number.isFinite(latitude)
    ? `<circle cx="${f(CX + 34 * Math.cos(latitude) * .4)}" cy="${f(CY - 34 * Math.sin(latitude))}" r="3" fill="#ffb27a" stroke="#fff" stroke-width="1.2"/>` : "";
  return globe(CX, CY, 34, color) + `<path d="M${CX - 34} ${CY}h68" stroke="#fff" stroke-width=".6" opacity=".3"/>` + mark;
}

/** children: 외계행성계 항목이면 그 행성 항목들 */
export function codexFallbackIcon(entry, children = []) {
  const record = entry.record ?? {};
  const h = hashOf(String(entry.id ?? entry.key ?? ""));
  const color = figureTint({ ...entry, record });
  let body = "";
  if (entry.category === "clusters" && (record.kind === "cluster" || !record.kind)) body = clusterFigure(record);
  else if (entry.category === "nebulae") body = nebulaFigure(record, h);
  else if (entry.category === "compact") body = compactFigure(record, h);
  else if (entry.category === "exoplanets" && record.kind !== "system") body = planetFigure(record);
  else if (entry.category === "exoplanets" && children.length) body = systemFigure(record, children);
  else if (entry.category === "places") body = placeFigure(record);
  else if (entry.category === "solar") {
    const km = record.physicalRadiusKm ?? record.radius;
    body = globe(CX, CY, Number.isFinite(km) && km > 0 ? clamp(8 + 6 * Math.log10(km), 6, 36) : 18, color);
  } else if (entry.category === "galaxy") {
    const turn = (h >>> 6) % 180;
    body = `<g transform="rotate(${turn} ${CX} ${CY})"><ellipse cx="${CX}" cy="${CY}" rx="42" ry="${15 + (h >>> 9) % 8}" fill="${color}" opacity=".16"/><ellipse cx="${CX}" cy="${CY}" rx="29" ry="${9 + (h >>> 9) % 6}" fill="${color}" opacity=".3"/><ellipse cx="${CX}" cy="${CY}" rx="11" ry="7" fill="#fff1d8" opacity=".85"/></g>`;
  }
  body ||= sun(CX, CY, starRadius(record.spectralType), entry.category === "clusters" ? color : starColor(record));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" aria-hidden="true">${body}</svg>`;
}
