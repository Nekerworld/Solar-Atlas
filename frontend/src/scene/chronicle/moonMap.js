// 달 곁의 궤도 지도(아폴로 11호): 달 궤도 진입, 동력 하강, 지구 귀환 점화.
// 선의 뜻은 "달로 출발" 지도와 같다: 흐린 실선 = 지나온 길, 밝은 실선 = 지금 엔진을 끄면 갈 길, 점선 = 가야 할 길.
// 앞으로 갈 길은 이름표 대신 그 길을 달리는 점으로, 내릴 곳은 점선 원으로, 부딪히는 곳은 붉은 표시로 보여 준다.
// 가까이 볼 때는 달을 세워 두고 달에서 본 길을, 귀환 결과만 지구에서 본 길을 그린다.
import { fatLine, MAP_COLORS } from "./flightMap";
import { EARTH_R, MOON_R } from "./paths";
import { MU_M, moonR, T0 } from "./threeBody";
import { ease, toV, V } from "./stageShared";
import { createPreview } from "./mapPreview";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const length = a => Math.hypot(a[0], a[1], a[2]);
const meters = units => units * 1e6;

// 엔진 없이 달의 중력만 받고 가는 길(달 기준, 1000 km). 땅에 닿거나 한 바퀴를 돌거나 reach보다 멀어지면 멈춘다.
// 반환: { points, times(초), end: "ground" | "closed" | "away" }
export function coastAtMoon(r0, v0, { reach = 16, fine = 0.02, max = 1400 } = {}) {
  const pull = r => { const k = -MU_M / length(r) ** 3; return [r[0] * k, r[1] * k, r[2] * k]; };
  const move = (a, b, h) => [a[0] + b[0] * h, a[1] + b[1] * h, a[2] + b[2] * h];
  let r = r0, v = v0, swept = 0;
  const points = [r], times = [0];
  while (points.length < max) {
    const h = fine * Math.sqrt(length(r) ** 3 / MU_M);
    const k1 = pull(r), v2 = move(v, k1, h / 2), k2 = pull(move(r, v, h / 2)), v3 = move(v, k2, h / 2), k3 = pull(move(r, v2, h / 2)), v4 = move(v, k3, h), k4 = pull(move(r, v3, h));
    const next = r.map((x, i) => x + h / 6 * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]));
    v = v.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    const a = length(r), b = length(next);
    if (b < MOON_R) {
      const s = (a - MOON_R) / (a - b);
      points.push(r.map((x, i) => x + (next[i] - x) * s));
      times.push(times.at(-1) + h * s);
      return { points, times, end: "ground" };
    }
    swept += Math.acos(Math.min(1, (r[0] * next[0] + r[1] * next[1] + r[2] * next[2]) / (a * b)));
    r = next;
    points.push(r);
    times.push(times.at(-1) + h);
    if (swept > 2 * Math.PI) return { points, times, end: "closed" };
    if (b > reach) return { points, times, end: "away" };
  }
  return { points, times, end: "away" };
}

export function createMoonMap(ctx, w, track, group) {
  const { labels, camera } = ctx;
  const { eagle } = track;
  const burn = track.burns.find(b => b.id === "tei"), capture = track.burns.find(b => b.id === "loi");
  const sec = jd => (jd - T0) * 86400;
  // 달 기준 위치와 속도
  const moonState = (jd, own) => ({ r: sub(own.r, moonR(sec(jd))), v: sub(own.v, track.moonVelocity(jd)) });
  const eagleAt = jd => moonState(jd, eagle.state(jd));
  const shipAt = jd => moonState(jd, track.state(jd));
  const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);

  const past = fatLine(MAP_COLORS.past, 2.2, { opacity: 0.75 });
  const goal = fatLine(MAP_COLORS.target, 2.4, { opacity: 0.85, dashed: true });
  const live = fatLine(MAP_COLORS.live, 3.6);
  live.renderOrder = 4;
  const lines = [past, goal, live];
  group.add(...lines);

  // 하강: 옆에서 본 단면. 귀환: 달 궤도를 위에서 본 모습
  const landingJd = eagle.landing - 1e-6;
  const descent = steps(eagle.pdi, landingJd, 160).map(jd => eagleAt(jd).r);
  const site = toV(descent.at(-1)), entry = toV(descent[0]);
  // 시간 막대처럼 왼쪽에서 오른쪽으로 내려오게 보는 쪽
  const descentSide = V().crossVectors(site, entry).normalize();
  const escape = coastAtMoon(...Object.values(shipAt(burn.to))).points;
  const departure = [...steps(burn.from, burn.to, 24).map(jd => shipAt(jd).r), ...escape.slice(1)];
  // 미리 보기 점이 달릴 길: 화면을 벗어날 때까지를 같은 시간 간격으로 나눈다
  const leaving = steps(burn.from, burn.to + 45 / 1440, 160).map(jd => shipAt(jd).r);
  const before = shipAt(burn.from);
  const orbitSide = V().crossVectors(toV(before.r), toV(before.v)).normalize();
  const outward = toV(escape.at(-1)).normalize();
  // 귀환 결과: 지구에서 본 실제 경로
  const homeSpan = track.state(burn.to).r;
  const home = steps(burn.to, track.to, 500).map(jd => track.state(jd).r);

  // 달 궤도 진입: 엔진을 켜지 않으면 갈 길과, 점화가 끝나면 돌 고리
  const arrival = shipAt(capture.from);
  const passing = coastAtMoon(arrival.r, arrival.v);
  const captured = [...steps(capture.from, capture.to, 40).map(jd => shipAt(jd).r), ...coastAtMoon(...Object.values(shipAt(capture.to))).points.slice(1)];
  const captureSide = V().crossVectors(toV(arrival.r), toV(arrival.v)).normalize();
  const away = toV(passing.points.at(-1)).normalize();
  // 미리 보기 점이 같은 시간 간격으로 달리게 고쳐 나눈다: 스쳐 지나 화면 밖으로 나가는 길
  const skimming = (() => {
    const before = steps(capture.from - 540 / 86400, capture.from, 30).map(jd => shipAt(jd).r);
    const every = 540 / 30, until = passing.times.findIndex((_, i) => length(passing.points[i]) > 7);
    const list = [];
    for (let t = every, i = 0; t < passing.times[until]; t += every) {
      while (passing.times[i + 1] < t) i += 1;
      const k = (t - passing.times[i]) / (passing.times[i + 1] - passing.times[i]);
      list.push(passing.points[i].map((x, j) => x + (passing.points[i + 1][j] - x) * k));
    }
    return [...before, ...list];
  })();

  let kind = null, moon = V(), upv = V(), craft = V(), impact = null, height = 0;
  const on = name => group.visible && kind === name;
  const label = (text, style, when, getter, html) => labels.add(text, style, "geo", out => ((w.orbitFade ?? 1) > 0.4 && when() ? getter(out) : null), { always: true, html });
  const down = () => on("pdi");
  label("이글", "mapcraft", down, out => out.copy(craft));
  label("", "ghost", down, out => out.copy(site).add(moon), "<i></i>");
  const altitude = label("", "map-height", down, out => out.copy(craft));
  label("", "map-impact", () => down() && impact, out => out.copy(impact).add(moon), "<i></i>");
  label("컬럼비아", "mapcraft", () => on("tei") || on("home") || on("loi"), out => out.copy(craft));
  label("달", "body-over", () => on("tei") || on("home") || on("loi"), out => out.copy(moon).addScaledVector(upv, kind === "home" ? 11 : MOON_R * 1.05));
  label("지구", "body-over", () => on("home"), out => out.copy(upv).multiplyScalar(EARTH_R * 1.4));
  // 미리 보기: 하강은 착륙 지점까지, 귀환은 달을 벗어나는 길과 지구까지의 길을 몇 초로 줄여 달린다
  const previewClock = createPreview(), previewAt = V();
  let preview = null;
  const scout = label("", "scout", () => kind && preview, out => out.copy(previewAt), "<i></i>");
  const showPreview = (list, offset) => {
    preview = previewClock(list !== null);
    if (!preview) return;
    const at = preview.k * (list.length - 1), i = Math.min(list.length - 2, Math.floor(at));
    toV(list[i], previewAt).lerp(toV(list[i + 1]), at - i).add(offset);
    scout.el.style.opacity = preview.opacity;
  };

  const kindOf = () => {
    if (ctx.shot?.view !== "map") return null;
    if (["pdi", "loi"].includes(ctx.chapter?.id)) return ctx.chapter.id;
    if (ctx.chapter?.id === "mcc5") return "home";
    return ctx.chapter?.id === "tei" ? (ctx.shot.shot === "result" ? "home" : "tei") : null;
  };
  const tan = Math.tan(21 * Math.PI / 180);
  const fit = (wide, high) => Math.max(wide / (2 * tan * Math.max(0.4, camera.aspect)), high / (2 * tan));
  return {
    owns: () => kindOf() !== null,
    // 하강 지도의 기체는 컬럼비아가 아니라 이글이다
    get craft() { return on("pdi") ? craft : null; },
    view(shot) {
      const base = { lock: true, icon: true, map: true };
      const now = toV(moonR(sec(ctx.currentJd)));
      if (kindOf() === "pdi") {
        // 내려가는 길을 옆에서 본다. 이글(왼쪽)과 착륙 지점(오른쪽)을 늘 함께 담고, 가까워질수록 다가간다
        const from = toV(eagleAt(shot.shot === "goal" ? eagle.pdi - 80 / 86400 : Math.min(ctx.currentJd, landingJd)).r);
        const wide = Math.max(0.12, from.distanceTo(site));
        const target = from.lerp(site, 0.5).normalize().multiplyScalar(MOON_R + 0.01);
        const up = target.clone().normalize();
        const dir = descentSide.clone().addScaledVector(up, 0.1).normalize();
        return { ...base, target: target.add(now), dist: fit(wide * 1.6, wide * 0.9), dir, up };
      }
      if (kindOf() === "loi") {
        // 스쳐 지나갈 길까지 멀리서 보다가, 길이 고리로 닫히면 달 둘레로 다가간다
        const k = shot.shot === "goal" ? 0 : shot.shot === "change" ? ease(Math.min(1, Math.max(0, (shot.since - 120) / 230))) : 1;
        const size = MOON_R * (7 - 3.6 * k);
        const right = away.clone().addScaledVector(captureSide, -away.dot(captureSide)).normalize();
        const over = V().crossVectors(captureSide, right);
        const dir = captureSide.clone().multiplyScalar(0.92).addScaledVector(over, -0.38).normalize();
        const up = V().crossVectors(dir, right).normalize();
        return { ...base, target: now.addScaledVector(right, MOON_R * 1.4 * (1 - k)).addScaledVector(up, -MOON_R * 0.3), dist: fit(size * 1.25, size), dir, up };
      }
      if (kindOf() === "tei") {
        // 지구로 가는 쪽을 오른쪽에 두고, 엔진이 켜지면 물러난다
        const k = shot.shot === "change" ? ease(Math.min(1, Math.max(0, shot.since / 70))) : 0;
        const size = MOON_R * (3.7 + 2.8 * k);
        const right = outward.clone().addScaledVector(orbitSide, -outward.dot(orbitSide)).normalize();
        const over = V().crossVectors(orbitSide, right);
        const dir = orbitSide.clone().multiplyScalar(0.9).addScaledVector(over, -0.42).normalize();
        const up = V().crossVectors(dir, right).normalize();
        // 아래쪽 조작 막대에 가리지 않게 조금 올려 둔다
        return { ...base, target: now.addScaledVector(right, MOON_R * 1.5 * k).addScaledVector(up, -MOON_R * 0.3), dist: fit(size * 1.25, size), dir, up };
      }
      // 달에서 지구까지 한 화면에: 달은 왼쪽, 지구는 오른쪽
      const far = toV(homeSpan), right = far.clone().negate().normalize();
      const side = V().crossVectors(far, toV(home[Math.round(home.length / 2)])).normalize();
      const dir = side.multiplyScalar(0.95).addScaledVector(V().set(0, 1, 0), 0.05).normalize();
      return { ...base, target: far.clone().multiplyScalar(0.5), dist: fit(far.length() * 1.35, far.length() * 0.6), dir, up: V().crossVectors(dir, right).normalize() };
    },
    update(jd) {
      kind = kindOf();
      for (const line of lines) {
        line.visible = kind !== null;
        line.material.opacity = line.userData.opacity * (w.orbitFade ?? 1);
        line.material.resolution.set(ctx.width || 1, ctx.height || 1);
      }
      if (!kind) { showPreview(null); return; }
      toV(moonR(sec(jd)), moon);
      const { target, up } = this.view(ctx.shot);
      upv.copy(up);
      goal.material.dashScale = 110 / Math.max(1e-6, camera.position.distanceTo(target));
      const offset = kind === "home" ? V() : moon;
      for (const line of lines) line.position.copy(offset);
      const flownHome = kind === "home" ? Math.max(0, Math.round((jd - burn.to) / (track.to - burn.to) * 500)) : 0;
      const ahead = kind === "home" ? home.slice(Math.min(498, flownHome)) : ctx.shot.shot !== "goal" ? null : kind === "pdi" ? descent : kind === "loi" ? skimming : leaving;
      showPreview(ahead, offset);
      if (kind === "pdi") {
        const at = eagleAt(Math.min(jd, landingJd));
        toV(at.r, craft).add(moon);
        height = length(at.r) - MOON_R;
        altitude.el.textContent = `${meters(height) >= 10000 ? `${(meters(height) / 1000).toFixed(1)} km` : `${(Math.round(meters(height) / 10) * 10).toLocaleString()} m`}`;
        const coast = coastAtMoon(at.r, at.v, { fine: 0.01 });
        impact = coast.end === "ground" ? toV(coast.points.at(-1)) : null;
        live.set(coast.points);
        goal.set(descent);
        past.set(steps(eagle.pdi - 700 / 86400, Math.min(jd, landingJd), 80).map(t => eagleAt(t).r));
        return;
      }
      const at = shipAt(jd);
      if (kind === "home") {
        toV(track.state(jd).r, craft);
        live.set(home.slice(Math.min(498, flownHome)));
        past.set(home.slice(0, flownHome + 1));
        goal.visible = false;
        return;
      }
      toV(at.r, craft).add(moon);
      if (kind === "loi") {
        const over = jd >= capture.to;
        live.set(coastAtMoon(at.r, at.v).points);
        goal.set(captured);
        goal.visible = !over;
        past.set(steps(capture.from - 5400 / 86400, jd, 160).map(t => shipAt(t).r));
        return;
      }
      live.set(coastAtMoon(at.r, at.v).points);
      goal.set(departure);
      past.set(steps(burn.from - 7100 / 86400, jd, 160).map(t => shipAt(t).r));
    },
  };
}
