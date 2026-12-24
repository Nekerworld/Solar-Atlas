// 점화 챕터의 궤도 지도(아폴로 11호). 선의 뜻은 끝까지 바뀌지 않는다.
//  흐린 실선 = 지나온 길, 밝은 실선 = 지금 엔진을 끄면 갈 길, 점선 = 점화가 끝나면 될 길, 하늘색 실선 = 달 중력권 안의 길
// 모든 선은 지구에서 본 실제 경로다. 달은 그동안에도 움직이므로 도착할 자리를 점선 원으로 표시하고,
// 우주선과 달이 같은 시간 동안 움직여 그 자리에서 만나는 모습을 글 없이 되풀이해 보여 준다(미리 보기).
import * as THREE from "three";
import { Line2, LineGeometry, LineMaterial } from "three-stdlib";
import { EARTH_R, MOON_R } from "./paths";
import { MU_E, T0, moonR, predictFlight } from "./threeBody";
import { ease, toV, V } from "./stageShared";
import { createMoonMap } from "./moonMap";
import { createPreview } from "./mapPreview";

export const MAP_COLORS = { past: "#8fa3c8", live: "#ffd28f", target: "#ffffff", moon: "#6fe0ff", ring: "#5b6b8c", drift: "#b9c7e6" };
const MONTH = 27.321661 * 86400;
const DRIFT = 96;

// 화면 픽셀 굵기의 선. 버퍼를 한 번만 만들고 값만 바꾼다(매번 새로 만들면 GPU 버퍼가 쌓인다)
export function fatLine(color, width, { max = 1500, opacity = 1, dashed = false } = {}) {
  const geometry = new LineGeometry();
  const points = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 6), 6, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("instanceStart", new THREE.InterleavedBufferAttribute(points, 3, 0));
  geometry.setAttribute("instanceEnd", new THREE.InterleavedBufferAttribute(points, 3, 3));
  const lengths = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 2), 2, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("instanceDistanceStart", new THREE.InterleavedBufferAttribute(lengths, 1, 0));
  geometry.setAttribute("instanceDistanceEnd", new THREE.InterleavedBufferAttribute(lengths, 1, 1));
  geometry.instanceCount = 0;
  const material = new LineMaterial({ color: new THREE.Color(color), linewidth: width, transparent: true, opacity, depthWrite: false, toneMapped: false });
  if (dashed) { material.dashed = true; material.dashSize = 1; material.gapSize = 0.8; }
  const line = new Line2(geometry, material);
  line.frustumCulled = false;
  line.renderOrder = 3;
  line.userData.opacity = opacity;
  line.set = list => {
    const n = Math.min(max, list.length - 1);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const a = list[i], b = list[i + 1];
      points.array.set(a, i * 6);
      points.array.set(b, i * 6 + 3);
      lengths.array[i * 2] = sum;
      sum += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      lengths.array[i * 2 + 1] = sum;
    }
    points.needsUpdate = lengths.needsUpdate = true;
    geometry.instanceCount = Math.max(0, n);
  };
  return line;
}

const kmText = units => {
  const km = units * 1000;
  const step = 10;
  if (km >= 10000) return `${(km / 10000).toFixed(1).replace(/\.0$/, "")}만 km`;
  return `${(Math.round(km / step) * step).toLocaleString()} km`;
};

export function createFlightMap(ctx, w, track, moonImage) {
  const { labels, camera } = ctx;
  const group = new THREE.Group();
  group.visible = false;
  // 달 곁의 지도(하강, 귀환 점화)는 따로 그린다
  const moonGroup = new THREE.Group();
  moonGroup.visible = false;
  w.far.add(group, moonGroup);
  const moonMap = track.eagle ? createMoonMap(ctx, w, track, moonGroup) : null;
  const sec = jd => (jd - T0) * 86400;
  const burn = track.burns.find(b => b.id === "tli");
  const end = track.state(burn.to);
  const target = predictFlight(sec(burn.to), end.r, end.v);
  const ghost = toV(target.peri.moon);
  // 중간 궤도 수정: 같은 지도에서 달 곁을 지나는 높이가 달라지는 것을 본다
  const fix = track.burns.find(b => b.id === "mcc2");
  const fixing = () => !!fix && ctx.chapter?.id === "mcc2";
  let fixed = null; // 수정한 뒤의 길(처음 볼 때 한 번 계산한다)
  const fixPlan = () => {
    if (!fixed) {
      const after = track.state(fix.to), before = track.state(fix.from).v;
      const flight = predictFlight(sec(fix.to), after.r, after.v);
      fixed = { flight, ghost: toV(flight.peri.moon), push: after.v.map((x, i) => x - before[i]) };
    }
    return fixed;
  };
  const planNow = () => (fixing() ? fixPlan().flight : target);
  const start = track.state(burn.from);
  const parkingR = Math.hypot(...start.r);
  const period = 2 * Math.PI * Math.sqrt(parkingR ** 3 / MU_E) / 86400;

  const ring = fatLine(MAP_COLORS.ring, 1.4, { opacity: 0.75 });
  ring.set(Array.from({ length: 241 }, (_, i) => moonR(target.peri.t + (i / 240 - 0.5) * MONTH)));
  const past = fatLine(MAP_COLORS.past, 1.8, { opacity: 0.6 });
  const dashed = fatLine(MAP_COLORS.target, 2, { opacity: 0.75, dashed: true });
  dashed.set([...target.earth, ...target.moon.slice(1)]);
  const live = fatLine(MAP_COLORS.live, 3.4);
  const liveMoon = fatLine(MAP_COLORS.moon, 3.4);
  live.renderOrder = liveMoon.renderOrder = 4;
  // 달이 지금 자리에서 도착 자리까지 움직이는 길. 미리 보기에서는 달을 따라 자란다
  const drift = fatLine(MAP_COLORS.drift, 2.6, { opacity: 0.95 });
  const lines = [ring, drift, past, dashed, live, liveMoon];
  group.add(...lines);
  const ghostMoon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 96, 48),
    new THREE.MeshStandardMaterial({ map: moonImage, roughness: 1, metalness: 0, emissive: "#ffffff", emissiveMap: moonImage, emissiveIntensity: 0.28 }));
  ghostMoon.position.copy(ghost);
  // 조석 고정: 경도 0이 지구를 향한다
  {
    const x = ghost.clone().negate().normalize();
    const z = toV(moonR(target.peri.t + 864)).sub(ghost).cross(x).normalize();
    ghostMoon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, V().crossVectors(z, x).negate()));
  }
  group.add(ghostMoon);

  const shown = () => group.visible && (w.orbitFade ?? 1) > 0.4;
  const label = (text, kind, getter, html) => labels.add(text, kind, "geo", out => (shown() ? getter(out) : null), { always: true, html });
  const arriving = () => (ctx.shot?.shot === "arrival" || fixing()) && camera.position.distanceTo(ghostMoon.position) < 150;
  label("", "ghost", out => (arriving() ? null : out.copy(ghostMoon.position)), "<i></i>");
  label("달", "body-under", out => (arriving() ? out.copy(ghostMoon.position).addScaledVector(upv, -MOON_R * 1.25) : null));
  // 달을 지날 때의 높이. 지나는 자리 바로 바깥에 적는다
  const passAt = V();
  const passHeight = label("", "apogee", out => (fixing() && arriving() ? out.copy(passAt) : null), "<b></b>");
  label("지구", "body-over", out => (ctx.shot?.shot === "arrival" || arriving() ? null : out.set(0, 0, 0).addScaledVector(upv, EARTH_R * 1.12)));
  const moonNow = V();
  label("", "moon-now", out => (wideNow() ? out.copy(moonNow) : null), "<i></i>달");
  const craft = V();
  label(ctx.craftName, "mapcraft", out => out.copy(craft));
  const farthest = V();
  let apogee = null;
  const far = label("", "apogee", out => (apogee ? out.copy(farthest) : null), "<b></b>");
  const wideNow = () => camera.position.length() > 400 && ctx.shot?.shot !== "arrival" && !arriving();
  // 미리 보기: 엔진을 끈 뒤 달에 닿을 때까지를 몇 초로 줄여, 우주선과 달을 같은 시각에 놓는다
  const previewAt = V(), previewMoonAt = V();
  let preview = null;
  const scout = label("", "scout", out => (preview ? out.copy(previewAt) : null), "<i></i>");
  const scoutMoon = label("", "scout-moon", out => (preview ? out.copy(previewMoonAt) : null), "<i></i>");
  let flown = target.times.filter(([t]) => t <= target.peri.t);
  const previewClock = createPreview(), passClock = createPreview();
  let passing = []; // 달 곁을 지나는 길의 [시각, 점]

  // 화면 축: 달 궤도면을 수평으로 놓고 비스듬히 내려다본다. 달의 공전 궤도가 기울지 않은 타원으로 보인다.
  // 도착할 때의 달은 오른쪽 조금 뒤, 사흘 전인 지금의 달은 오른쪽 앞에 온다
  const normal = V().crossVectors(ghost, toV(moonR(target.peri.t + 3600)).sub(ghost)).normalize();
  const right = ghost.clone().normalize().applyAxisAngle(normal, -21 * Math.PI / 180);
  const over = V().crossVectors(normal, right);
  const TILT = 36 * Math.PI / 180; // 궤도면에서 카메라까지의 높이각
  const dir = normal.clone().multiplyScalar(Math.sin(TILT)).addScaledVector(over, -Math.cos(TILT)).normalize();
  const upv = V().crossVectors(dir, right).normalize();
  const reach = ghost.length();
  const wide = () => {
    const tan = Math.tan(21 * Math.PI / 180);
    const dist = Math.max(reach * 2 / (2 * tan * camera.aspect), reach * 1.1 / (2 * tan));
    return { target: right.clone().multiplyScalar(reach * 0.42).addScaledVector(upv, -dist * 0.05), dist };
  };
  const near = { target: V(), dist: 46 };
  const arrivalDist = 34;

  let opened = 1; // 전체 지도까지 물러난 정도
  let last = { t: Infinity, at: -Infinity };
  let mode = "tli";
  // 지도를 여는 챕터가 바뀌면 목표 길과 도착할 달의 자리를 바꿔 단다
  const useMode = next => {
    if (mode === next) return;
    mode = next;
    last.t = Infinity;
    const { peri, earth, moon, times } = planNow();
    dashed.set([...earth, ...moon.slice(1)]);
    ghostMoon.position.copy(toV(peri.moon));
    flown = times.filter(([t]) => t <= peri.t);
  };
  // 수정 전의 길이 달 표면에서 약 324 km를 지나도록 맞춘 몫. 구운 경로의 수정량을 다 빼면 실제보다 훨씬 멀리 지나간다
  const FIX_SHARE = MCC2_SHARE;
  const passDist = 9.5;
  return {
    get visible() { return group.visible || moonGroup.visible; },
    get craft() { return moonMap?.craft ?? null; },
    peri: target.peri.distance - MOON_R,
    // 목표와 결과는 전체를, 변화는 지구 곁에서 물러나며 자라는 궤도를 본다
    view(shot) {
      if (moonMap?.owns()) return moonMap.view(shot);
      const all = wide();
      let k = 1;
      opened = 1;
      if (fixing()) {
        // 지구에서 달까지를 먼저 보고, 도착할 달 곁으로 다가간다. 결과는 달 곁에서 이어 본다
        const s = shot.shot === "goal" ? ease(Math.min(1, Math.max(0, (shot.since - 34) / 40))) : 1;
        const dist = Math.exp(Math.log(all.dist) + (Math.log(passDist) - Math.log(all.dist)) * s);
        const slide = (all.dist - dist) / (all.dist - passDist);
        return { target: all.target.lerp(fixPlan().ghost.clone().addScaledVector(upv, -passDist * 0.06), slide), dist, dir: dir.clone(), up: upv.clone(), lock: true, icon: true, map: true };
      }
      // 목표: 지금 도는 작은 궤도를 먼저 보여 준 뒤 달까지 물러난다
      if (shot.shot === "goal") opened = k = ease(Math.min(1, Math.max(0, (shot.since - 12) / 22)));
      if (shot.shot === "arrival") {
        const s = ease(Math.min(1, Math.max(0, shot.since / 45)));
        const dist = Math.exp(Math.log(all.dist) + (Math.log(arrivalDist) - Math.log(all.dist)) * s);
        const slide = (all.dist - dist) / (all.dist - arrivalDist);
        return { target: all.target.lerp(ghost.clone().addScaledVector(upv, -arrivalDist * 0.05), slide), dist, dir: dir.clone(), up: upv.clone(), lock: true, icon: true, map: true };
      }
      if (shot.shot === "change") k = ease(Math.min(1, Math.max(0, shot.since / 190)));
      const dist = Math.exp(Math.log(near.dist) + (Math.log(all.dist) - Math.log(near.dist)) * k);
      const slide = (dist - near.dist) / (all.dist - near.dist);
      return { target: near.target.clone().lerp(all.target, slide), dist, dir: dir.clone(), up: upv.clone(), lock: true, icon: true, map: true };
    },
    update(jd, visible) {
      const nearMoon = visible && !!moonMap?.owns();
      moonGroup.visible = nearMoon;
      moonMap?.update(jd);
      group.visible = visible && !nearMoon;
      if (!group.visible) return;
      useMode(fixing() ? "mcc2" : "tli");
      const target = planNow(), fixingNow = fixing();
      const fade = w.orbitFade ?? 1;
      for (const line of lines) {
        line.material.opacity = line.userData.opacity * fade;
        line.material.resolution.set(ctx.width || 1, ctx.height || 1);
      }
      dashed.material.dashScale = 110 / Math.max(1, camera.position.distanceTo(arriving() ? ghostMoon.position : ORIGIN_NEAR));
      const now = performance.now(), t = sec(jd);
      preview = previewClock(wideNow() && opened > 0.98 && ["goal", "result"].includes(ctx.shot?.shot));
      if (preview) {
        const at = t + (target.peri.t - t) * preview.k;
        toV(moonR(at), previewMoonAt);
        const when = flown[0][0] + (target.peri.t - flown[0][0]) * preview.k;
        const i = Math.min(flown.length - 2, Math.max(0, flown.findLastIndex(([s]) => s <= when)));
        const [ta, a] = flown[i], [tb, b] = flown[i + 1];
        previewAt.copy(toV(a)).lerp(toV(b), Math.min(1, (when - ta) / (tb - ta)));
        scout.el.style.opacity = scoutMoon.el.style.opacity = preview.opacity;
      }
      // 달 곁에서는 그 길을 지나는 점만 되풀이한다(달은 이미 도착한 자리에 있다)
      const near = fixingNow && arriving();
      ring.visible = drift.visible = !near;
      const pass = passClock(near && passing.length > 2);
      if (pass) {
        preview = pass;
        const when = passing[0][0] + (passing.at(-1)[0] - passing[0][0]) * pass.k;
        const i = Math.min(passing.length - 2, Math.max(0, passing.findLastIndex(([s]) => s <= when)));
        const [ta, a] = passing[i], [tb, b] = passing[i + 1];
        previewAt.copy(toV(a)).lerp(toV(b), Math.min(1, (when - ta) / (tb - ta)));
        previewMoonAt.set(0, 0, 0);
        scout.el.style.opacity = pass.opacity;
      }
      scoutMoon.el.style.visibility = pass ? "hidden" : "";
      const grown = preview ? Math.round(DRIFT * preview.k) : DRIFT;
      drift.geometry.instanceCount = grown;
      // 점화 중에는 초당 약 20번, 시각이 멈춰 있으면 다시 계산하지 않는다
      if (t === last.t || (now - last.at < 50 && Math.abs(t - last.t) < 5)) return;
      last = { t, at: now };
      const burning = fixingNow || jd < burn.to;
      const state = track.state(jd), { r } = state;
      let { v } = state;
      if (fixingNow) {
        // 결과 컷에서는 높던 길이 목표 길로 내려앉는다
        const since = (jd - fix.to) * 86400, settled = ease(Math.min(1, Math.max(0, (since - 5) / 12)));
        const missing = (jd < fix.from ? 1 : 0) - FIX_SHARE * (1 - settled);
        if (jd < fix.from || jd >= fix.to) v = v.map((x, i) => x + fixPlan().push[i] * missing);
      }
      toV(r, craft);
      const flight = predictFlight(t, r, v);
      live.set(flight.earth);
      liveMoon.set(flight.moon);
      dashed.visible = burning;
      drift.set(Array.from({ length: DRIFT + 1 }, (_, i) => moonR(t + (target.peri.t - t) * i / DRIFT)));
      drift.geometry.instanceCount = grown;
      toV(moonR(t), moonNow);
      // 지나온 길: 마지막 주차 궤도 한 바퀴와 점화 뒤의 길
      if (fixingNow) {
        const { peri } = flight;
        passing = flight.times.filter(([, p]) => Math.hypot(p[0] - ghostMoon.position.x, p[1] - ghostMoon.position.y, p[2] - ghostMoon.position.z) < 7);
        if (peri) {
          passAt.copy(toV(peri.point)).sub(toV(peri.moon));
          passAt.setLength(passAt.length() + 0.25).add(toV(peri.moon));
          passHeight.el.firstChild.textContent = kmText(peri.distance - MOON_R);
        }
        past.set(Array.from({ length: 161 }, (_, i) => track.state(burn.from + (jd - burn.from) * (i / 160) ** 2).r));
        apogee = null;
        return;
      }
      const from = burn.from - period;
      const list = Array.from({ length: 121 }, (_, i) => track.state(Math.min(jd, from + period * i / 120)).r);
      if (jd > burn.from) for (let i = 1; i <= 60; i++) list.push(track.state(burn.from + (jd - burn.from) * i / 60).r);
      past.set(list);
      // 가장 먼 지점: 지구를 도는 닫힌 궤도일 때만
      apogee = null;
      if (jd > burn.from + 15 / 86400 && !flight.moon.length) {
        let best = null, most = 0;
        for (const p of flight.earth) { const d = Math.hypot(...p); if (d > most) { most = d; best = p; } }
        if (most > parkingR * 1.03) {
          apogee = most - EARTH_R;
          toV(best, farthest);
          far.el.firstChild.textContent = kmText(apogee);
        }
      }
    },
  };
}
// 구운 경로의 수정량 가운데 달을 지나는 높이 324 km → 113 km에 해당하는 몫(apollo11Flight.test.js가 확인한다)
export const MCC2_SHARE = 0.187;
const ORIGIN_NEAR = new THREE.Vector3();
