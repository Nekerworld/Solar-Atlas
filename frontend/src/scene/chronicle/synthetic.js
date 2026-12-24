// JPL 궤적이 없는 구간을 위한 합성 궤적과 근접 구간(window) 생성.
// 결과는 굽힌 데이터와 같은 모양: { t0Jd, craft: [[day, x, y, z]], bodies: { name: track }, windows: [...] }
import { jdOf, planetPosition, PLANET_NAMES, sampleTrack } from "../../utils/missionClock";
import { monotone } from "../../data/chronicle/entries";

// 근접 구간 표적: 반지름(km), 텍스처, 색. natural은 실측 형상 폴더(읽기 전이나 실패하면 rocky 다면체)
export const TARGETS = {
  199: { name: "수성", radius: 2440, texture: "assets/8k_mercury.jpg" },
  301: { name: "달", radius: 1737, texture: "assets/8k_moon.jpg" },
  499: { name: "화성", radius: 3390, texture: "assets/8k_mars.jpg" },
  599: { name: "목성", radius: 71492, texture: "assets/8k_jupiter.jpg", oblate: 0.935 },
  699: { name: "토성", radius: 60268, texture: "assets/8k_saturn.jpg", oblate: 0.902, rings: true },
  799: { name: "천왕성", radius: 25559, texture: "assets/2k_uranus.jpeg", tilt: 97.8 },
  899: { name: "해왕성", radius: 24764, texture: "assets/2k_neptune.jpeg" },
  999: { name: "명왕성", radius: 1188, texture: "assets/planet-texture-maps/pluto_2048.webp" },
  1000012: { name: "혜성 67P", radius: 2, color: "#6b6560", rocky: "duck", natural: "ChuryumovGerasimenko" },
  2101955: { name: "베누", radius: 0.245, color: "#5e5a55", rocky: "spin", natural: "Bennu" },
  20065803: { name: "디디모스", radius: 0.35, color: "#7a746b", rocky: "spin", natural: "Didymos" },
  Mars: { name: "화성", radius: 3390, texture: "assets/8k_mars.jpg" },
  Mercury: { name: "수성", radius: 2440, texture: "assets/8k_mercury.jpg" },
  Venus: { name: "금성", radius: 6052, texture: "assets/4k_venus_atmosphere.jpg" },
  Halley: { name: "핼리 혜성", radius: 5.5, color: "#3d3936", rocky: "potato", natural: "Halley" },
  Itokawa: { name: "이토카와", radius: 0.17, color: "#8a8174", rocky: "peanut", natural: "Itokawa" },
  Ryugu: { name: "류구", radius: 0.45, color: "#4c4844", rocky: "spin", natural: "Ryugu" },
  Vesta: { name: "베스타", radius: 263, color: "#9a9184", rocky: "potato", natural: "Vesta" },
  Ceres: { name: "세레스", radius: 470, texture: "assets/planet-texture-maps/ceres_2048.webp" },
  Tempel1: { name: "템펠 1 혜성", radius: 2.73, color: "#4a4540", rocky: "potato", natural: "Tempel1" },
  Wild2: { name: "빌트 2 혜성", radius: 1.93, color: "#4d4843", rocky: "potato", natural: "Wild2" },
  Didymos: { name: "디디모스", radius: 0.35, color: "#7a746b", rocky: "spin", natural: "Didymos", companion: { name: "Dimorphos", km: 1.15, hours: 11.37 } },
  Dinkinesh: { name: "딩크네시", radius: 0.36, color: "#7d776d", rocky: "spin", natural: "Dinkinesh", companion: { name: "Selam", km: 3.1 } },
  Donaldjohanson: { name: "도널드조핸슨", radius: 2.21, color: "#6f695f", rocky: "peanut", natural: "Donaldjohanson" },
  Arrokoth: { name: "아로코스", radius: 9, color: "#8c5a45", rocky: "peanut", natural: "Arrokoth" },
  // 행성의 위성: 근접 장면 뒤편에 모행성(parent)을 실제 거리(parentKm)로 띄운다
  Io: { name: "이오", radius: 1822, texture: "assets/planet-texture-maps/io_2048.webp", parent: 599, parentKm: 421800 },
  Europa: { name: "유로파", radius: 1561, texture: "assets/planet-texture-maps/europa_2048.webp", parent: 599, parentKm: 671100 },
  Ganymede: { name: "가니메데", radius: 2634, texture: "assets/planet-texture-maps/ganymede_2048.webp", parent: 599, parentKm: 1070400 },
  Titan: { name: "타이탄", radius: 2575, texture: "assets/planet-texture-maps/titan_2000.webp", parent: 699, parentKm: 1221870, haze: "#e0a050" },
  Enceladus: { name: "엔켈라두스", radius: 252, texture: "assets/planet-texture-maps/enceladus_2048.webp", parent: 699, parentKm: 238040 },
  Triton: { name: "트리톤", radius: 1353, texture: "assets/planet-texture-maps/triton_texture_map_14k.jpg", parent: 899, parentKm: 354760 },
};
export const WINDOW_BODIES = {
  Titan: { name: "타이탄", radius: 2575, color: "#d8a24a", texture: "assets/planet-texture-maps/titan_2000.webp" }, Charon: { name: "카론", radius: 606, color: "#a8a39b", texture: "assets/planet-texture-maps/charon_1024.webp" },
  Io: { name: "이오", radius: 1822, color: "#e6d36a", texture: "assets/planet-texture-maps/io_2048.webp" }, Europa: { name: "유로파", radius: 1561, color: "#cdbfa6", texture: "assets/planet-texture-maps/europa_2048.webp" },
  Ganymede: { name: "가니메데", radius: 2634, color: "#9c9284", texture: "assets/planet-texture-maps/ganymede_2048.webp" }, Callisto: { name: "칼리스토", radius: 2410, color: "#6d6359", texture: "assets/planet-texture-maps/callisto_2048.webp" },
  Dimorphos: { name: "디모르포스", radius: 0.074, color: "#7a746b", natural: "Dimorphos" },
  Selam: { name: "셀람", radius: 0.13, color: "#7d776d", natural: "Selam" },
};
export const BODY_LABELS = {
  Mercury: "수성", Venus: "금성", Earth: "지구", Mars: "화성", Jupiter: "목성", Saturn: "토성", Uranus: "천왕성",
  Neptune: "해왕성", Pluto: "명왕성", Arrokoth: "아로코스", "67P": "67P", Didymos: "디디모스", Bennu: "베누",
  Moon: "달", Sun: "태양", Halley: "핼리", Itokawa: "이토카와", Ryugu: "류구", Vesta: "베스타", Ceres: "세레스",
  Tempel1: "템펠 1", Wild2: "빌트 2", Dinkinesh: "딩크네시", Donaldjohanson: "도널드조핸슨", L1: "L1", L2: "L2", KeplerOrbit: "지구 추적 궤도",
};

function bodyAt(name, data, day, out) {
  if (data.bodies[name]) return sampleTrack(data.bodies[name], day, out);
  if (PLANET_NAMES.includes(name)) return planetPosition(name, data.t0Jd + day, out);
  return null;
}

// 두 점 사이 태양 중심 전이: 반지름은 부드럽게, 각속도는 1/r²에 비례(케플러 제2법칙 흉내)
function transfer(p0, p1, steps, loops = 0, bulge = 0) {
  const r0 = Math.hypot(p0[0], p0[1]);
  const r1 = Math.hypot(p1[0], p1[1]);
  const a0 = Math.atan2(p0[1], p0[0]);
  let da = Math.atan2(p1[1], p1[0]) - a0;
  while (da < 0.35) da += Math.PI * 2;
  da += loops * Math.PI * 2;
  const radius = s => r0 + (r1 - r0) * (3 * s * s - 2 * s * s * s) + bulge * Math.sin(Math.PI * s);
  const weights = [0];
  for (let i = 1; i <= steps; i++) weights.push(weights[i - 1] + 1 / radius((i - 0.5) / steps) ** 2);
  const total = weights[steps];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps;
    const angle = a0 + da * weights[i] / total;
    const r = radius(s);
    return [r * Math.cos(angle), r * Math.sin(angle), p0[2] + (p1[2] - p0[2]) * s];
  });
}

export function buildSyntheticDeep(stage, baked = null) {
  const spec = stage.synthetic;
  const first = spec.legs[0];
  const t0Jd = baked?.t0Jd ?? jdOf(first.depart);
  const data = { schemaVersion: 1, frame: "helio-ecliptic", unit: "AU", t0Jd, craft: [], bodies: { ...(baked?.bodies ?? {}) }, windows: [] };
  const day = text => jdOf(text) - t0Jd;
  const endDay = day(spec.end);
  const names = new Set(["Earth"]);
  spec.legs.forEach(leg => { names.add(leg.from); names.add(leg.to); });
  for (const name of names) {
    if (data.bodies[name] || !PLANET_NAMES.includes(name)) continue;
    const track = [];
    for (let d = day(first.depart) - 2; d <= endDay + 2; d += 2) track.push([d, ...planetPosition(name, t0Jd + d)]);
    data.bodies[name] = track;
  }
  // 궤도 자료가 없는 작은 천체·라그랑주점: 지구 위치를 기준으로 한 근사 위치(points)
  //  at: 그 날짜의 지구 방향에서 lonDeg만큼 돌린 고정점 / follow: 매일 지구를 따라 움직이는 점(L1·L2·지구 추적 궤도)
  for (const [name, point] of Object.entries(spec.points ?? {})) {
    const track = [];
    const fixed = point.follow ? null : planetPosition("Earth", jdOf(point.at), [0, 0, 0]);
    for (let d = day(first.depart) - 2; d <= endDay + 2; d += 2) {
      const e = fixed ?? planetPosition("Earth", t0Jd + d, [0, 0, 0]);
      const a = Math.atan2(e[1], e[0]) + (point.lonDeg ?? 0) * Math.PI / 180;
      const earthRange = Math.hypot(e[0], e[1]);
      const lagrange = point.follow && (name === "L1" || name === "L2");
      const r = lagrange ? earthRange + (point.r ?? 1) - 1 : point.r ?? earthRange;
      track.push([d, r * Math.cos(a), r * Math.sin(a), point.z ?? 0]);
    }
    data.bodies[name] = track;
  }
  const craft = [];
  spec.legs.forEach((leg, index) => {
    const d0 = day(leg.depart);
    const d1 = day(leg.arrive);
    const previous = spec.legs[index - 1];
    if (previous && day(previous.arrive) < d0) {
      // 체류: 표적 천체와 함께 이동
      for (let d = day(previous.arrive); d < d0; d += 2) craft.push([d, ...bodyAt(previous.to, data, d, [0, 0, 0])]);
    }
    const p0 = bodyAt(leg.from, data, d0, [0, 0, 0]);
    const p1 = bodyAt(leg.to, data, d1, [0, 0, 0]);
    if (leg.miss) p1[2] += leg.miss;
    const steps = Math.max(40, Math.round((d1 - d0) / 2));
    const loops = leg.from === leg.to ? 1 : 0;
    const bulge = leg.from === leg.to ? 0.12 : 0;
    if (leg.from === "Earth" && ["L1", "L2"].includes(leg.to) && spec.points?.[leg.to]?.follow) {
      // Stay with the moving Earth during this schematic flight to the Lagrange point.
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const at = d0 + (d1 - d0) * f * f;
        const earth = bodyAt("Earth", data, at, [0, 0, 0]);
        const target = bodyAt(leg.to, data, at, [0, 0, 0]);
        const progress = 0.0044 + 0.9956 * f;
        craft.push([at, ...earth.map((value, axis) => value + (target[axis] - value) * progress)]);
      }
      return;
    }
    const path = transfer(p0, p1, steps, loops, bulge);
    path.forEach((p, i) => craft.push([d0 + (d1 - d0) * i / steps, ...p]));
  });
  // 마지막 도착 뒤: 착륙·체류면 표적과 함께, 근접 통과면 원궤도 흉내로 계속 비행
  const last = spec.legs.at(-1);
  const dLast = day(last.arrive);
  if (last.flyby) {
    const p = craft.at(-1);
    const r = Math.hypot(p[1], p[2]);
    const a0 = Math.atan2(p[2], p[1]);
    const rate = 2 * Math.PI / (365.25 * r ** 1.5);
    for (let d = dLast + 1; d <= endDay; d += 1) {
      const a = a0 + rate * (d - dLast);
      craft.push([d, r * Math.cos(a), r * Math.sin(a), p[3]]);
    }
  } else {
    for (let d = dLast + 0.5; d <= endDay; d += 0.5) craft.push([d, ...bodyAt(last.to, data, d, [0, 0, 0])]);
  }
  data.craft = craft;
  return data;
}

// 대기 진입부터 착륙까지: [착륙 기준 초, 고도 km, 착륙지까지 남은 지상 거리 km]. 각 임무의 진입 속도·진입각에 맞춘 근사값이다.
// 표가 끝난 뒤(낙하산 하강)는 고도가 (남은 시간)^2.4에 비례해 줄어든다. slow: 불꽃이 이는 동안 재생을 늦추는 [시작 초, 끝 초, 배속]
const DESCENTS = {
  Mars: { entryKm: 125, keys: [[-420, 125, 650], [-380, 74, 435], [-340, 35, 225], [-300, 20, 95], [-260, 16, 42], [-220, 13, 20], [-170, 10.5, 8], [-120, 6.2, 2]] },
  // 금성: 초속 11km에 가까운 속도로 들어와 1분도 안 돼 고도 65km에서 거의 멈춘다
  Venus: { entryKm: 150, floor: 65, keys: [[-2100, 150, 234], [-2085, 95, 84], [-2078, 78, 30], [-2070, 70, 10], [-2055, 66.5, 2], [-2030, 65, 0.5], [-1306, 48, 0]], slow: [-2106, -2032, 4] },
  // 갈릴레오 탐사체: 초속 47km. 고도는 1기압 기준
  599: { entryKm: 450, keys: [[-240, 450, 2560], [-220, 316, 1620], [-200, 186, 700], [-190, 133, 270], [-180, 106, 90], [-165, 88, 25], [-140, 73, 8], [-68, 25, 0], [0, 10, 0]], slow: [-252, -150, 5] },
  // 하위헌스: 거의 곧장(65도) 내려온다
  Titan: { entryKm: 1270, keys: [[-360, 1270, 480], [-300, 945, 330], [-240, 620, 180], [-195, 385, 75], [-175, 290, 35], [-160, 235, 14], [-145, 205, 5], [-120, 178, 1], [-96, 157, 0], [0, 148, 0]] },
};
function descentCurve(spec) {
  const table = DESCENTS[spec.target] ?? DESCENTS.Mars;
  const { floor = 0 } = table;
  const stretch = (spec.entryKm - floor) / (table.entryKm - floor);
  const keys = table.keys.map(([t, h, range]) => [t, h > floor ? floor + (h - floor) * stretch : h, range]);
  const [t1, h1] = keys.at(-1);
  if (t1 < 0) for (let i = 1; i <= 24; i++) { const left = 1 - i / 24; keys.push([t1 * left, h1 * left ** 2.4, keys.at(-1)[2] * left]); }
  const times = keys.map(key => key[0]);
  const height = monotone(times, keys.map(key => key[1]));
  const range = monotone(times, keys.map(key => key[2]));
  return { from: times[0], slow: table.slow, at: t => [height(t), range(t)] };
}

// 근접 구간 합성: 표적 중심 km 좌표
export function buildSyntheticWindow(spec, t0Jd) {
  const target = TARGETS[spec.target] ?? { name: spec.target, radius: 100 };
  const R = target.radius;
  const at = spec.at ? jdOf(spec.at) - t0Jd : null;
  const craft = [];
  const markers = [];
  let encounter = null;
  let slow = null;
  if (spec.kind === "flyby") {
    const half = spec.span / 2;
    const pass = (spec.periKm + R) / spec.speedKms / 86400; // 최근접 거리만큼 움직이는 시간(일)
    const reach = Math.asinh(half / pass);
    encounter = { jd: t0Jd + at, passSec: pass * 86400 };
    const v = spec.speedKms * 86400;
    for (let i = 0; i <= 400; i++) {
      // 최근접 부근을 촘촘하게
      const dt = pass * Math.sinh(reach * (i / 200 - 1));
      const x = v * dt;
      // 쌍곡선 근사: 근점 고도는 그대로 두고, 멀어질수록 표적 쪽으로 살짝 휜다
      const bend = R * 0.4 * (1 - Math.exp(-((x / (spec.periKm + R)) ** 2) / 8));
      craft.push([at + dt, x, (spec.periKm + R) - bend, x * 0.08]);
    }
    markers.push({ day: at, kind: "closest" });
    if (spec.impactAt) markers.push({ day: jdOf(spec.impactAt) - t0Jd, kind: "ejecta", speeds: spec.ejectaKms });
  } else if (spec.kind === "landing") {
    const [lat, lon] = spec.site;
    const la = lat * Math.PI / 180;
    const lo = lon * Math.PI / 180;
    const dir = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    const side = [-Math.sin(lo), Math.cos(lo), 0];
    const curve = descentCurve(spec);
    const descent = -curve.from / 86400;
    slow = curve.slow && [t0Jd + at + curve.slow[0] / 86400, t0Jd + at + curve.slow[1] / 86400, curve.slow[2]];
    // 착륙지 하늘에서 서쪽으로 angle만큼 떨어진, 중심에서 radius km인 점(동쪽으로 날아와 내린다)
    const place = (angle, radius) => dir.map((value, k) => (value * Math.cos(angle) - side[k] * Math.sin(angle)) * radius);
    // 대기에 닿기 전 10분은 진입 때의 속도 그대로 곧게 날아온다
    const COAST = 600;
    const [h0, r0] = curve.at(curve.from), [h1, r1] = curve.at(curve.from + 2);
    const start = [(R + h0) * Math.cos(r0 / R), (R + h0) * Math.sin(r0 / R)];
    const next = [(R + h1) * Math.cos(r1 / R), (R + h1) * Math.sin(r1 / R)];
    const coast = back => {
      const p = start.map((value, k) => value - (next[k] - value) / 2 * back);
      return [Math.atan2(p[1], p[0]), Math.hypot(...p)];
    };
    const [farAngle, farRadius] = coast(COAST);
    const arrive = at - descent - COAST / 86400;
    const extra = spec.orbitFrom ? R * 2 : R * 10;
    if (spec.orbitFrom) {
      // 착륙 전 궤도 체류: 접근 시작점에서 끝나도록 위상을 맞춘다
      const o0 = jdOf(spec.orbitFrom) - t0Jd;
      const o1 = arrive - 1;
      const period = (spec.orbitHours ?? 24) / 24;
      const rr = farRadius + extra;
      for (let d = o0; d < o1; d += period / 60) {
        craft.push([d, ...place(farAngle + 0.9 - 2 * Math.PI * (d - o1) / period, rr)]);
      }
    }
    // 접근: 하루 전 궤도(또는 10R 밖)에서 대기 진입점까지
    for (let i = 0; i <= 120; i++) {
      const s = i / 120;
      craft.push([arrive - 1 + s, ...place(farAngle + (1 - s) * 0.9, farRadius + extra * (1 - s) ** 1.6)]);
    }
    for (let back = COAST - 10; back > 0; back -= 10) craft.push([at + (curve.from - back) / 86400, ...place(...coast(back))]);
    // 속도가 크게 바뀌는 처음 5분은 촘촘하게
    for (let t = curve.from; t < 0; t += t < curve.from + 300 ? 1 : 5) {
      const [h, along] = curve.at(t);
      craft.push([at + t / 86400, ...place(along / R, R + h)]);
    }
    const end = place(0, R + Math.max(0.002, curve.at(0)[0]));
    craft.push([at, ...end], [at + 400, ...end]);
    markers.push({ day: at - descent, kind: "entry" }, { day: at, kind: "landing" });
    if (spec.helicopter) markers.push({ day: jdOf(spec.helicopter) - t0Jd, kind: "helicopter" });
  } else if (spec.kind === "station") {
    const d0 = jdOf(spec.from) - t0Jd;
    const d1 = jdOf(spec.to) - t0Jd;
    const stand = spec.standKm + R;
    const touch = (spec.touchdowns ?? []).map(text => jdOf(text) - t0Jd);
    // 로버·착륙기를 놓으러 내려간 저고도 하강: [시각, 고도 km]
    const dips = (spec.dips ?? []).map(([text, km]) => [jdOf(text) - t0Jd, km]);
    const period = spec.orbitHours ? spec.orbitHours / 24 : null;
    // 몇 달을 도는 궤도는 한 바퀴에 적어도 24점을 둔다(성기면 궤도가 각지고 표면에 가까워진다)
    const step = Math.min(0.25, (d1 - d0) / 3000, period ? period / 24 : Infinity);
    const days = [];
    for (let d = d0; d <= d1; d += step) days.push(d);
    // 표면에 다가가는 순간은 촘촘하게(간격이 몇 시간이면 내려앉지 못하고 지나친다)
    const near = [0, 0.5, 1, 2, 4, 8, 15, 25, 40, 60, 90, 140, 210, 320, 480, 720].flatMap(m => [m / 1440, -m / 1440]);
    for (const t of [...touch, ...dips.map(([t]) => t)]) days.push(...near.map(m => t + m).filter(d => d > d0 && d < d1));
    for (const d of [...new Set(days)].sort((a, b) => a - b)) {
      let r = stand;
      for (const t of touch) {
        const dt = Math.abs(d - t);
        if (dt < 1.5) r = R + (stand - R) * Math.min(1, (dt / 1.5) ** 1.5);
      }
      for (const [t, km] of dips) {
        const dt = Math.abs(d - t);
        if (dt < 1.5) r = Math.min(r, R + km + (stand - R - km) * (dt / 1.5) ** 1.5);
      }
      if (period) {
        const a = 2 * Math.PI * (d - d0) / period + (spec.phase ?? 0) * Math.PI / 180; // phase: 챕터 때 천체의 햇빛 드는 쪽 위를 지나게 맞춘 시작 각도(모식)
        craft.push([d, r * Math.cos(a), r * Math.sin(a) * 0.4, r * Math.sin(a) * 0.92]);
      } else {
        // 옆으로 흔들리는 폭은 지금 거리에 비례한다(고정 폭이면 내려앉을 때 작은 천체를 벗어난다)
        const y = 0.05 * Math.sin((d - d0) * 0.7);
        const z = 0.03 * Math.cos((d - d0) * 0.5);
        const s = r / Math.hypot(1, y, z);
        craft.push([d, s, s * y, s * z]);
      }
    }
    touch.forEach(t => markers.push({ day: t, kind: "touchdown" }));
    if (spec.impactor) markers.push({ day: jdOf(spec.impactor) - t0Jd, kind: "impact" });
  }
  return { id: spec.id, target: spec.target, unit: "km", craft, bodies: {}, markers, encounter, slow, synthetic: spec };
}
