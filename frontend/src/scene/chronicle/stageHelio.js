// 태양 중심 세계(helio): 행성 궤도·탐사선 궤적. 1 AU = 10
import * as THREE from "three";
import { planetPosition, PLANET_NAMES, sampleTrack, trackIndexAt } from "../../utils/missionClock";
import { EARTH_R } from "./paths";
import { buildBodyIcon, buildMarker } from "./models";

const HIGHLIGHT = new THREE.Color("#ccff00");
import { BODY_LABELS } from "./synthetic";
import { AU, PLANET_COLORS, PERIOD_DAYS, V, trailLines, SUN_MU, shell } from "./stageShared";

export function buildHelioWorld(ctx) {
  const { data, labels, texture, stage, craftName, craftColor, makeWorld, orbitDisplay, vec3, addProbe, addCraftIcon } = ctx;
  // ───────────── helio
  let helio = null;
  if (data.deep && !data.geo) {
    const w = makeWorld("helio");
    const d = data.deep;
    const t0 = d.t0Jd;
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.00465 * AU, 48, 32), new THREE.MeshBasicMaterial({ map: texture("assets/8k_sun.jpg"), color: "#ffe1a8" }));
    const glow = buildMarker("#ffcc66", 3.2);
    w.far.add(sun, glow);
    labels.add("태양", "body", "helio", out => out.set(0, 0, 0));
    // 행성 궤도와 표지
    const bodies = [];
    w.fadeLines = []; // 탐사선을 가까이서 보는 챕터에서 숨길 궤도선
    const span = d.craft.at(-1)[0];
    const maxR = d.craft.reduce((m, p) => Math.max(m, Math.hypot(p[1], p[2], p[3])), 1.2);
    for (const name of PLANET_NAMES) {
      const r = planetPosition(name, t0);
      if (Math.hypot(...r) > Math.max(2, maxR * 1.6) && !d.bodies[name]) continue;
      const pts = [];
      const period = PERIOD_DAYS[name];
      for (let i = 0; i <= 256; i++) {
        const v = planetPosition(name, t0 + period * i / 256);
        pts.push([v[0] * AU, v[2] * AU, -v[1] * AU]);
      }
      const orbit = trailLines(pts, PLANET_COLORS[name], PLANET_COLORS[name]);
      orbit.future.material.opacity = 0.18;
      w.far.add(orbit.future);
      w.fadeLines.push(orbit.future);
      bodies.push({ name, track: d.bodies[name] ?? null, color: PLANET_COLORS[name] });
    }
    for (const name of Object.keys(d.bodies)) if (!PLANET_NAMES.includes(name)) bodies.push({ name, track: d.bodies[name], color: "#c9c2b6", small: true });
    for (const body of bodies) {
      body.marker = buildBodyIcon(body.color, body.small ? 0.75 : 1);
      body.pos = V();
      w.far.add(body.marker);
      if (body.small && body.track) {
        const pts = body.track.map(p => [p[1] * AU, p[3] * AU, -p[2] * AU]);
        const line = trailLines(pts, body.color, body.color);
        line.future.material.opacity = 0.16;
        w.far.add(line.future);
        w.fadeLines.push(line.future);
      }
      labels.add(BODY_LABELS[body.name] ?? body.name, "body", "helio", out => out.copy(body.pos));
    }
    // 탐사선 궤적
    const pts = d.craft.map(p => [p[1] * AU, p[3] * AU, -p[2] * AU]);
    // 지나온 길은 옅게만 남기고, 궤도는 태양 기준 예측 궤도로 그린다
    const trail = trailLines(pts, "#6f88b8", craftColor);
    trail.past.material.opacity = 0.22;
    w.far.add(trail.past);
    w.fadeLines.push(trail.past);
    const helioOrbit = orbitDisplay(w, craftColor);
    helioOrbit.mark("escape", "⊘ 태양계 탈출", "태양 중력을 벗어나는 쌍곡선 궤도");
    const craftMarker = buildMarker(craftColor, 1.2);
    w.far.add(craftMarker);
    w.craftMarkers = [craftMarker];
    const probe = addProbe(w);
    const craftPos = V();
    const prevPos = V();
    labels.add(craftName, "craft", "helio", out => out.copy(craftPos));
    addCraftIcon("helio", () => craftPos);
    if (stage.heliosphere) {
      const ts = shell(stage.heliosphere.shock * AU, "#4f9dff");
      const hp = shell(stage.heliosphere.pause * AU, "#b46cff");
      ts.scale.set(1, 0.92, 1.12);
      hp.scale.set(1, 0.9, 1.25);
      w.far.add(ts, hp);
      labels.add("말단 충격", "region", "helio", out => out.set(stage.heliosphere.shock * AU * 0.71, stage.heliosphere.shock * AU * 0.6, 0));
      labels.add("태양권계면", "region", "helio", out => out.set(stage.heliosphere.pause * AU * 0.71, stage.heliosphere.pause * AU * 0.62, 0));
    }
    let lastJd = null;
    let speed = 0;
    const tmp = [0, 0, 0];
    const earth = V();
    const velocity = V();
    probe.userData.velocity = velocity;
    const earthRadius = EARTH_R * 1000 / 149597870.7 * AU;
    const earthGlobe = new THREE.Mesh(new THREE.SphereGeometry(earthRadius, 48, 24),
      new THREE.MeshLambertMaterial({ map: texture("assets/8k_earth_daymap.jpg") }));
    earthGlobe.visible = false;
    w.far.add(earthGlobe);
    const earthMarker = bodies.find(body => body.name === "Earth")?.marker;
    w.update = jd => {
      const day = jd - t0;
      sampleTrack(d.craft, day, tmp);
      prevPos.copy(craftPos);
      craftPos.set(tmp[0] * AU, tmp[2] * AU, -tmp[1] * AU);
      if (lastJd !== null && jd !== lastJd) speed = prevPos.distanceTo(craftPos) / AU * 149597870.7 / Math.abs((jd - lastJd) * 86400);
      lastJd = jd;
      craftMarker.position.copy(craftPos);
      probe.position.copy(craftPos);
      trail.setProgress(trackIndexAt(d.craft, day));
      {
        const at = j => { const p = sampleTrack(d.craft, j, [0, 0, 0]); return [p[0] * AU, p[2] * AU, -p[1] * AU]; };
        const a = at(day - 0.5);
        const b = at(day + 0.5);
        const inside = day > d.craft[0][0] + 0.5 && day < d.craft.at(-1)[0] - 0.5;
        if (inside) helioOrbit.update(vec3(craftPos), [b[0] - a[0], b[1] - a[1], b[2] - a[2]], SUN_MU, { minR: 0.0465, maxR: Math.max(60 * AU, craftPos.length() * 4) });
        else helioOrbit.hide();
      }
      for (const body of bodies) {
        const v = body.track ? sampleTrack(body.track, day, tmp) : planetPosition(body.name, jd, tmp);
        body.pos.set(v[0] * AU, v[2] * AU, -v[1] * AU);
        body.marker.position.copy(body.pos);
        if (body.name === "Earth") earth.copy(body.pos);
      }
      // 이번 챕터의 목표 천체(챕터 제목·id에 이름이 들어간 천체)를 #ccff00으로 강조한다. 태양계 지도에서만
      const chapter = ctx.chapter;
      const key = `${chapter?.id ?? ""} ${chapter?.title ?? ""}`.toLowerCase();
      for (const body of bodies) {
        const label = (BODY_LABELS[body.name] ?? body.name).toLowerCase();
        const target = !!chapter && (key.includes(body.name.toLowerCase()) || key.includes(label));
        const m = body.marker;
        m.material.color.copy(target ? HIGHLIGHT : m.userData.baseColor);
        m.scale.setScalar(m.userData.baseScale * (target ? 1.35 : 1));
        m.renderOrder = target ? 12 : 11;
        m.material.depthTest = false;
      }
      sampleTrack(d.craft, day + 1 / 1440, tmp);
      velocity.set(tmp[0] * AU, tmp[2] * AU, -tmp[1] * AU).sub(craftPos);
      if (velocity.lengthSq() < 1e-24) {
        sampleTrack(d.craft, day - 1 / 1440, tmp);
        velocity.set(tmp[0] * AU, tmp[2] * AU, -tmp[1] * AU).sub(craftPos).negate();
      }
      earthGlobe.visible = false;
      if (earthMarker) earthMarker.visible = true;
      const sunDirection = V().copy(craftPos).negate().normalize();
      w.setSun(sunDirection);
      // 파커는 방열판(+Y)을 늘 태양 쪽으로 돌린다
      if (["juno", "parker"].includes(ctx.mission.id)) { probe.userData.ownAttitude = true; probe.quaternion.setFromUnitVectors(up, sunDirection); }
    };
    w.readout = () => {
      const r = craftPos.length() / AU;
      const e = craftPos.distanceTo(earth) / AU;
      return [["태양까지", r < 2 ? `${(r * 149.6).toFixed(1)}백만 km` : `${r.toFixed(r < 20 ? 2 : 1)} AU`],
        ["지구까지", e < 2 ? `${(e * 149.6).toFixed(1)}백만 km` : `${e.toFixed(e < 20 ? 2 : 1)} AU`],
        ["빛 시간", e * 499 < 3600 ? `${(e * 499 / 60).toFixed(1)}분` : `${(e * 499 / 3600).toFixed(1)}시간`],
        ...(speed > 0.1 && speed < 400 ? [["속도(태양 기준)", `${speed.toFixed(1)} km/s`]] : [])];
    };
    const up = new THREE.Vector3(0, 1, 0);
    w.departureView = () => {
      const age = ctx.currentJd - data.deepDeparture;
      if (ctx.chapter?.id === "departure-cruise") return null;
      if (data.deepDeparture === null || !earthMarker || age < 0 || age > 8 || ctx.chapter?.rewind) return null;
      const relative = V().subVectors(craftPos, earth);
      const range = relative.length();
      if (range < earthRadius || range > 320 * earthRadius) return null;
      const radial = relative.normalize();
      const side = V().crossVectors(up, radial).normalize();
      // 지구와 탐사선의 햇빛 드는 쪽에 선다
      const toSun = V().copy(earth).negate().normalize();
      if (side.dot(toSun) < 0) side.negate();
      const dir = side.addScaledVector(up, 0.28).addScaledVector(radial, 0.22).addScaledVector(toSun, 0.45).normalize();
      earthGlobe.position.copy(earth);
      earthGlobe.visible = true;
      earthMarker.visible = false;
      return { target: V().copy(earth).lerp(craftPos, 0.62), dist: Math.max(5 * earthRadius, range * 1.75),
        dir, fov: 38, probe: true, lock: true, icon: !ctx.hasCraftModel && !ctx.chapterModels[ctx.chapter?.id] };
    };
    w.views = {
      system: () => {
        const r = Math.max(craftPos.length(), earth.length(), 1.3 * AU);
        return { target: V(), dist: r * 2.3, dir: V().set(0.25, 1, 0.6).normalize() };
      },
      craft: () => {
        if (ctx.mission.id === "ulysses" && ctx.chapter?.id === "bay-release") {
          return { target: craftPos.clone(), dist: 0.18 * AU, dir: V().set(0.55, 0.3, 1).normalize(),
            probe: true, lock: true };
        }
        const back = V().copy(craftPos).normalize();
        // 파커: 정면으로 역광을 받으면 새까맣다. 비스듬히 서서 햇빛 받는 옆면과 태양을 함께 본다
        if (ctx.mission.id === "parker") {
          const side = V().crossVectors(up, back).normalize();
          return { target: craftPos.clone(), dist: 0.04 * AU, dir: back.multiplyScalar(0.7).addScaledVector(side, 0.68).addScaledVector(up, 0.2).normalize(), fov: 58, probe: true, lock: true, probeRadiusRatio: 0.14 };
        }
        const dir = ctx.mission.id === "juno"
          ? back.multiplyScalar(-0.65).addScaledVector(up, 0.82)
          // 태양을 등지고 보면 기체가 새까맣다: 옆에서 비껴 보아 햇빛 받는 면이 드러나게 한다
          : V().crossVectors(up, back).normalize().multiplyScalar(0.75).addScaledVector(back, -0.45).addScaledVector(up, 0.4);
        return { target: craftPos.clone(), dist: 0.35 * AU * Math.max(0.3, Math.min(1, craftPos.length() / (3 * AU))), dir: dir.normalize(), probe: true, icon: !ctx.hasCraftModel && !ctx.chapterModels[ctx.chapter?.id],
          // 떨어져 나온 큐브위성은 함께 볼 천체가 없으니 크게 본다
          ...(ctx.chapterModels[ctx.chapter?.id] && ["dart", "hera"].includes(ctx.mission.id) && { probeRadiusRatio: 0.15 }) };
      },
      lookback: () => {
        const back = V().copy(craftPos).normalize();
        return { target: V(), dist: craftPos.length() * 1.08, dir: back.add(up.clone().multiplyScalar(0.12)).normalize(), lock: true };
      },
    };
    w.focusPoint = () => craftPos;
    // 태양계 지도에서는 모형이 보이지 않으면 기체를 점 대신 아이콘으로 표시한다
    w.mapIcons = true;
    helio = w;
  }

  return helio;
}
