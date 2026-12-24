// 근접 구간 세계(window): 표적 천체 반지름 = 1
import { bodyFixedSun } from "./bodySun";
import * as THREE from "three";
import { planetPosition, PLANET_NAMES, sampleTrack, sunDirection, trackIndexAt } from "../../utils/missionClock";
import { buildMarker } from "./models";
import { createGroundShadows, GROUND_SHADOW_MAX_KM } from "./groundShadows";
import { TARGETS, WINDOW_BODIES } from "./synthetic";
import { V, trailLines, TARGET_GRAVITY, atmosphere, rockyGeometry } from "./stageShared";
import { addSurfaceRegions } from "./surfaceRegions";
import { createImpact, encounterView, impactFromCraft, smallFlybyFov } from "./encounters";
import { isSmallFlyby } from "./encounterSpeed";
import { loadNaturalBody } from "./naturalBodies";

const GAS_GIANTS = new Set(["599", "699", "799", "899", "Jupiter", "Saturn", "Uranus", "Neptune"]);

const MOON_VIEW = 3.6; // 위성 근접 장면에서 카메라가 물러나는 최소 거리(위성 반지름 배수)

export function createWindowWorlds(ctx) {
  const { mission, data, labels, textureForWorld, camera, craftName, craftColor, makeWorld, orbitDisplay, vec3, addProbe, addCraftIcon, installModel } = ctx;
  // ───────────── window
  const windowWorlds = new Map();
  // 실측 형상은 임무를 여는 동안 미리 받는다(장면에 들어선 뒤 모양이 바뀌지 않게)
  const naturals = new Map();
  const naturalBody = (info, apply) => {
    if (!info?.natural) return;
    if (!naturals.has(info.natural)) naturals.set(info.natural, loadNaturalBody(info.natural, { color: info.color, grain: ctx.texture("assets/models/natural/surface.png") }));
    installModel(naturals.get(info.natural).then(shape => Object.assign(new THREE.Mesh(shape.geometry, shape.material), { name: `natural:${info.natural}` })), apply);
  };
  for (const win of data.windows.values()) naturalBody(TARGETS[win.target], () => {});
  function windowWorld(id) {
    if (windowWorlds.has(id)) return windowWorlds.get(id);
    const win = data.windows.get(id);
    if (!win) return null;
    const w = makeWorld(`window:${id}`);
    const texture = (path, srgb) => textureForWorld(w, path, srgb);
    const info = TARGETS[win.target] ?? { name: win.target, radius: 100, color: "#999" };
    const R = info.radius;
    const material = info.texture ? new THREE.MeshStandardMaterial({ map: texture(info.texture), roughness: 1, metalness: 0 })
      : new THREE.MeshStandardMaterial({ color: info.color ?? "#888", roughness: 0.95, metalness: 0, flatShading: !!info.rocky });
    const body = new THREE.Mesh(info.rocky ? rockyGeometry(info.rocky) : new THREE.SphereGeometry(1, 128, 80), material);
    const landingBody = win.synthetic?.kind === "landing" && ["Mars", "Venus"].includes(win.target);
    const landingSurface = landingBody && addSurfaceRegions(material, win.target, texture, win.target === "Venus" ? 4096 : 8192);
    const surfaceCamera = V();
    if (info.oblate) body.scale.set(1, info.oblate, 1);
    naturalBody(info, shape => { body.geometry = shape.geometry; body.material = shape.material; });
    w.far.add(body);
    if (win.target === "Venus" || win.target === 499 || win.target === "Mars" || win.target === "499") w.far.add(atmosphere(1.02, win.target === "Venus" ? "#ffcf8a" : "#ff9c6b", 4));
    const addRings = planet => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.24, 2.27, 160, 1), new THREE.MeshBasicMaterial({ map: texture("assets/8k_saturn_ring_alpha.png"), transparent: true, side: THREE.DoubleSide, color: "#e9d8b0", depthWrite: false }));
      const uv = ring.geometry.attributes.uv;
      const pos = ring.geometry.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const r = Math.hypot(pos.getX(i), pos.getY(i));
        uv.setXY(i, (r - 1.24) / (2.27 - 1.24), 0.5);
      }
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = 0.47;
      planet.add(ring);
      ring.rotation.x = -Math.PI / 2;
    };
    if (info.rings) addRings(body);
    if (info.haze) w.far.add(atmosphere(1.05, info.haze, 3));
    if (info.parent) {
      // 모행성은 근접 순간 위성 옆으로 보이게 둔다(방향은 모식, 거리와 크기는 실제 비율)
      const host = TARGETS[info.parent];
      const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map: texture(host.texture), roughness: 1, metalness: 0 }));
      const near = Math.max(MOON_VIEW, (win.synthetic?.periKm ?? 0) / R + 1);
      const aside = Math.asin(1 / near) + Math.asin(host.radius / info.parentKm) * 0.7;
      planet.position.set(-Math.sin(aside), 0.12, Math.cos(aside)).normalize().multiplyScalar(info.parentKm / R);
      planet.scale.set(host.radius / R, host.radius / R * (host.oblate ?? 1), host.radius / R);
      if (host.rings) { addRings(planet); planet.rotation.x = 0.45; }
      w.far.add(planet);
    }
    labels.add(info.name, "body", w.name, out => out.set(0, (info.oblate ?? 1) * 1.25, 0));
    // 같은 표적의 다른 근접 구간 위성 궤적도 함께 쓴다
    const moons = [];
    const bodyTracks = { ...win.bodies };
    for (const other of data.windows.values()) if (other.target === win.target) Object.assign(bodyTracks, other.bodies, { ...bodyTracks });
    if (info.companion?.hours && !bodyTracks[info.companion.name]) {
      // 머무는 동안에는 위성이 적도면을 돈다(공전 위상은 모식). 표본은 한 바퀴에 48개
      const { name, km, hours } = info.companion;
      const [start, end] = [win.craft[0][0], win.craft.at(-1)[0]];
      const count = Math.min(40000, Math.ceil((end - start) * 24 / hours * 48));
      bodyTracks[name] = Array.from({ length: count + 1 }, (_, i) => {
        const day = start + (end - start) * i / count;
        const angle = (day - start) * 24 / hours * 2 * Math.PI;
        return [day, km * Math.cos(angle), km * Math.sin(angle), 0];
      });
    } else if (info.companion && !info.companion.hours) {
      // 위성은 가장 가까울 때 표적 뒤로 비껴 보였다(루시의 딩키네시 사진). 그 짧은 동안에는 제자리에 둔다
      const i = win.craft.reduce((best, p, k) => (Math.hypot(...p.slice(1, 4)) < Math.hypot(...win.craft[best].slice(1, 4)) ? k : best), 0);
      const at = k => new THREE.Vector3(...win.craft[Math.max(0, Math.min(win.craft.length - 1, k))].slice(1, 4));
      const toward = at(i).normalize();
      const aside = at(i + 1).sub(at(i - 1)).projectOnPlane(toward).normalize();
      const where = toward.multiplyScalar(-1).addScaledVector(aside, 1.75 * R / info.companion.km).setLength(info.companion.km).toArray();
      bodyTracks[info.companion.name] = [[win.craft[0][0], ...where], [win.craft.at(-1)[0], ...where]];
    }
    for (const [name, track] of Object.entries(bodyTracks)) {
      const meta = WINDOW_BODIES[name] ?? { name, radius: 500, color: "#aaa" };
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(meta.radius / R, 48, 32), new THREE.MeshStandardMaterial(meta.texture ? { map: texture(meta.texture), roughness: 1 } : { color: meta.color, roughness: 1 }));
      const marker = buildMarker(meta.color, 0.6);
      w.far.add(mesh, marker);
      naturalBody(meta, shape => {
        mesh.geometry = shape.geometry;
        mesh.material = shape.material;
        mesh.scale.setScalar(meta.radius / R);
        mesh.userData.tidal = true; // 긴 축이 모천체를 향한다
      });
      const pos = V();
      moons.push({ name, track, mesh, marker, pos, radius: meta.radius / R });
      labels.add(meta.name, "body", w.name, out => out.copy(pos));
    }
    const pts = win.craft.map(p => [p[1] / R, p[3] / R, -p[2] / R]);
    const trail = trailLines(pts, "#7c8db3", craftColor);
    const gravity = TARGET_GRAVITY[win.target] ?? TARGET_GRAVITY[info.name];
    const windowOrbit = orbitDisplay(w, craftColor);
    windowOrbit.mark("escape", "⊘ 탈출", `${info.name} 중력권 탈출`);
    const marker = buildMarker(craftColor, 1);
    w.far.add(marker);
    w.craftMarkers = [marker];
    const probe = addProbe(w);
    const craftPos = V();
    const shadows = createGroundShadows(w, camera, 1 / R);
    const surfaceCenter = V();
    const solidTarget = !GAS_GIANTS.has(String(win.target));
    const ray = info.rocky ? new THREE.Raycaster() : null;
    const surfaceNormal = V();
    const radial = V();
    const terrainMaxDistance = Math.min(GROUND_SHADOW_MAX_KM / R, 0.05);
    if (ray) body.geometry.computeBoundingSphere();
    // 울퉁불퉁한 천체: 그 방향의 실제 표면 높이(반지름 배수). 궤적은 평균 반지름으로 재므로 가까이서는 이만큼 옮긴다
    const surfaceRadius = direction => {
      const { boundingSphere } = body.geometry;
      const from = boundingSphere.center.length() + boundingSphere.radius + 0.1;
      body.updateWorldMatrix(true, false);
      ray.ray.origin.copy(direction).multiplyScalar(from);
      ray.ray.direction.copy(direction).negate();
      return ray.intersectObject(body, false)[0]?.point.length() ?? 1;
    };
    let range = Infinity; // 궤적 자료의 중심 거리(반지름 배수)
    w.updateGroundShadows = () => {
      landingSurface && landingSurface.update(body.worldToLocal(surfaceCamera.copy(camera.position)), 1, craftPos);
      shadows.begin();
      if (probe.visible) {
        const width = Math.min(probe.userData.visualRadius, 0.008);
        if (ray) {
          const bound = body.geometry.boundingSphere;
          const rayStart = bound.center.length() + bound.radius + terrainMaxDistance;
          if (craftPos.length() <= rayStart && craftPos.lengthSq() > 0) {
            body.updateWorldMatrix(true, false);
            radial.copy(craftPos).normalize();
            ray.ray.origin.copy(radial).multiplyScalar(rayStart);
            ray.ray.direction.copy(radial).negate();
            const hit = ray.intersectObject(body, false)[0];
            if (hit) {
              surfaceNormal.copy(hit.face.normal).transformDirection(body.matrixWorld);
              shadows.castOnTerrain(craftPos, hit.point, surfaceNormal, width, terrainMaxDistance);
            }
          }
        } else if (solidTarget) {
          shadows.cast(craftPos, surfaceCenter, 1, width, width * 0.55);
        }
        for (const moon of moons) {
          const moonWidth = Math.min(width, moon.radius * 0.02);
          shadows.cast(craftPos, moon.pos, moon.radius, moonWidth, moonWidth * 0.55);
        }
      }
      shadows.end();
    };
    const prev = V();
    let speed = 0;
    labels.add(craftName, "craft", w.name, out => out.copy(craftPos));
    addCraftIcon(w.name, () => craftPos);
    const tmp = [0, 0, 0];
    const t0 = data.deep.t0Jd;
    const sunDir = V();
    const flash = buildMarker("#fff1c4", 5);
    flash.visible = false;
    w.far.add(flash);
    let lastJd = null;
    // 착륙: 대기 진입 무렵부터는 낙하산·역추진 쪽(진행 반대)이, 착지 뒤에는 지면 위쪽이 기체의 위가 된다
    const entryDay = win.synthetic?.kind === "landing" ? win.markers.find(m => m.kind === "entry").day - 20 / 1440 : null; // 진입 장면은 대기에 닿기 몇 분 전부터 시작한다
    const landDay = win.synthetic?.kind === "landing" ? win.markers.find(m => m.kind === "landing").day : null;
    if (landDay !== null) probe.userData.landingJd = t0 + landDay;
    const upright = V().set(0, 1, 0).clone();
    const shieldAxis = new THREE.Vector3(1, 0, 0);
    const standUp = day => {
      probe.userData.ownAttitude = entryDay !== null && day >= entryDay;
      // 지오토는 바닥의 먼지 방패(-Y)를 나아가는 쪽으로 돌리고 혜성을 지났다
      if (mission.id === "giotto" && win.target === "Halley") {
        const ahead = bodyVelocity();
        if (ahead?.lengthSq() > 0) {
          probe.userData.ownAttitude = true;
          probe.quaternion.setFromUnitVectors(upright, ahead.normalize().negate());
        }
        return;
      }
      // 스타더스트는 방패(+X)를 앞으로 하고 혜성 먼지를 뚫고 지났다
      if (mission.id === "stardust" && win.target === "Wild2") {
        const ahead = bodyVelocity();
        if (ahead?.lengthSq() > 0) {
          probe.userData.ownAttitude = true;
          probe.quaternion.setFromUnitVectors(shieldAxis, ahead.normalize());
        }
        return;
      }
      // 소행성에 다가선 탐사선은 시료 채취기(-Y)를 표면으로 향한다
      if (hovering && ["hayabusa", "hayabusa2"].includes(mission.id)) {
        probe.userData.ownAttitude = true;
        const out = craftPos.clone().normalize();
        probe.quaternion.setFromUnitVectors(upright, out);
        // 좌표는 기체 바닥이 닿는 점이다: 모형 중심은 그만큼 위에 있어야 땅에 묻히지 않는다
        if (range < 1.5) probe.position.addScaledVector(out, (probe.userData.visualRadius ?? 0) * 0.55);
        return;
      }
      if (!probe.userData.ownAttitude) return;
      const above = craftPos.clone().normalize();
      const pro = bodyVelocity();
      if (day < landDay && pro?.lengthSq() > 1e-14) {
        // 낙하산을 펴면 곧 똑바로 매달린다
        const { uprightFrom } = probe.userData;
        const settle = Number.isFinite(uprightFrom) ? THREE.MathUtils.smoothstep((day - landDay) * 86400, uprightFrom, uprightFrom + 30)
          : THREE.MathUtils.smoothstep(day, entryDay + (landDay - entryDay) * 0.6, landDay);
        above.lerp(pro.normalize().negate(), 1 - settle).normalize();
      }
      probe.quaternion.setFromUnitVectors(upright, above);
    };
    const ejecta = win.markers?.find(m => m.kind === "ejecta");
    const impactSpec = win.impact ?? (ejecta && impactFromCraft(win, ejecta.day, ejecta.speeds, R));
    const updateImpact = impactSpec && createImpact(w, camera, impactSpec, R);
    const struck = win.impact ? moons.find(m => m.name === win.impact.body) : null;
    const flybyFov = isSmallFlyby(win) ? smallFlybyFov(win) : null;
    // 작은 천체 근접 통과의 궤적은 방향이 모식적이라, 실제 관측처럼 다가가며 보는 면이 햇빛을 받게 태양을 둔다
    // 소행성 곁에 머무는 탐사선(하야부사2의 홈 포지션 등)도 해를 등지고 표적을 본다
    const hovering = !!info.rocky && win.synthetic?.kind === "station" && !win.synthetic.orbitHours;
    const flybySun = (flybyFov || hovering) && (() => {
      const at = p => V().set(p[1], p[3], -p[2]).clone().normalize();
      const nearest = win.craft.reduce((best, p) => (Math.hypot(p[1], p[2], p[3]) < Math.hypot(best[1], best[2], best[3]) ? p : best));
      return at(nearest).multiplyScalar(0.9).add(at(win.craft[0]).multiplyScalar(0.7)).add(new THREE.Vector3(0, 0.35, 0)).normalize();
    })();
    // 해를 등지고 보는 장면이라 흰 단열재가 정면으로 빛을 받는다. 하얗게 날아가지 않게 탐사선 쪽 햇빛만 낮춘다
    if (flybySun) w.sunNear.intensity = 0.7;
    // 화면 크기가 고정된 빛점은 화각이 좁아지면 그만큼 부풀어 보인다: 망원 시점에서는 줄인다
    const glows = [marker, flash, ...moons.map(m => m.marker)].map(sprite => ({ sprite, size: sprite.scale.x }));
    w.update = jd => {
      const day = jd - t0;
      const lens = Math.min(1, Math.tan(camera.fov * Math.PI / 360) / Math.tan(21 * Math.PI / 180));
      for (const { sprite, size } of glows) sprite.scale.setScalar(size * lens);
      updateImpact?.(day);
      sampleTrack(win.craft, day, tmp);
      prev.copy(craftPos);
      craftPos.set(tmp[0] / R, tmp[2] / R, -tmp[1] / R);
      // Synthetic landing tracks already use body-fixed longitude.
      if (!landingBody) body.rotation.y = (jd % 1) * Math.PI * 2 * (info.rocky ? 0.6 : 0.05);
      range = craftPos.length();
      if (ray && range > 0 && range < 3) {
        const lift = surfaceRadius(radial.copy(craftPos).divideScalar(range)) - 1;
        craftPos.setLength(Math.max(range, 1) + lift * (1 - THREE.MathUtils.smoothstep(range, 1, 3)));
      }
      if (lastJd !== null && jd !== lastJd) speed = prev.distanceTo(craftPos) * R / Math.abs((jd - lastJd) * 86400);
      lastJd = jd;
      marker.position.copy(craftPos);
      probe.position.copy(craftPos);
      standUp(day);
      trail.setProgress(trackIndexAt(win.craft, day));
      if (gravity) {
        const hs = 60;
        const at = j => { const p = sampleTrack(win.craft, j, [0, 0, 0]); return [p[0] / R, p[2] / R, -p[1] / R]; };
        const a = at(day - hs / 86400);
        const b = at(day + hs / 86400);
        windowOrbit.update(vec3(craftPos), [(b[0] - a[0]) / (2 * hs), (b[1] - a[1]) / (2 * hs), (b[2] - a[2]) / (2 * hs)], gravity.mu / R ** 3, { minR: 1, maxR: gravity.soi / R });
      } else windowOrbit.hide();
      for (const m of moons) {
        sampleTrack(m.track, day, tmp);
        m.pos.set(tmp[0] / R, tmp[2] / R, -tmp[1] / R);
        m.mesh.position.copy(m.pos);
        if (m.mesh.userData.tidal) m.mesh.rotation.y = Math.atan2(-m.pos.z, m.pos.x);
        m.marker.position.copy(m.pos);
      }
      // 태양 방향: 표적의 태양 중심 위치 반대
      const helioTarget = data.deep.bodies[{ 199: "Mercury", 499: "Mars", 599: "Jupiter", 699: "Saturn", 799: "Uranus", 899: "Neptune", 999: "Pluto", 301: "Moon" }[win.target] ?? win.target];
      const sp = helioTarget ? sampleTrack(helioTarget, day, [0, 0, 0]) : PLANET_NAMES.includes(win.target) ? planetPosition(win.target, jd) : null;
      const local = landingBody && sp ? bodyFixedSun(win.target, [-sp[0], -sp[1], -sp[2]], jd) : null;
      if (flybySun) sunDir.copy(flybySun);
      else if (local) sunDir.set(local[0], local[2], -local[1]);
      else if (sp && !data.geo) sunDir.set(-sp[0], -sp[2], sp[1]).normalize();
      else { const s = sunDirection(jd); sunDir.set(s[0], s[2], -s[1]); }
      w.setSun(sunDir);
      flash.visible = false;
      for (const mk of win.markers ?? []) {
        if (mk.kind !== "impact" && mk.kind !== "touchdown") continue;
        // 섬광은 닿는 순간에 가장 크고 곧 사그라든다
        const fade = 1 - (day - mk.day) / (mk.kind === "impact" ? 0.02 : 0.003);
        if (fade <= 0 || fade > 1) continue;
        flash.visible = true;
        if (mk.kind === "touchdown") flash.position.copy(craftPos);
        else flash.position.set(1, 0, 0).setLength(ray ? surfaceRadius(radial.set(1, 0, 0)) + 0.02 : 1.02);
        flash.scale.multiplyScalar(fade * fade);
      }
    };
    // DART는 충돌로 사라졌다: 그 챕터의 나머지 동안 계기에 뒤따르는 LICIACube 값을 보이지 않는다
    const gone = () => !!struck && ctx.chapter?.id === "impact" && ctx.currentJd - t0 >= win.impact.day;
    w.altitude = () => {
      if (gone()) return null;
      const km = (range - 1) * R;
      const air = win.target === "Venus" ? 250 : win.target === "Mars" || win.target === 499 || win.target === "499" ? 120 : /Titan|타이탄/.test(info.name) ? 600 : win.target === 599 && win.synthetic ? 300 : 0;
      const reach = Math.max(1500, air * 3);
      return km < reach ? { body: info.name, km: Math.max(0, km), air, reach } : null;
    };
    // 표적 천체 기준 속도(km/s)와 진행 방향: 재생이 멈춰 있어도 궤적의 ±2초 차분으로 구한다
    const bodyVelocity = () => {
      const day = ctx.currentJd - t0;
      const a = sampleTrack(win.craft, day - 2 / 86400, [0, 0, 0]);
      const b = sampleTrack(win.craft, day + 2 / 86400, [0, 0, 0]);
      const v = V().set(b[0] - a[0], b[2] - a[2], -(b[1] - a[1])).multiplyScalar(1 / 4);
      return Number.isFinite(v.x) ? v : null;
    };
    const speedText = kms => (kms < 1 ? `${Math.round(kms * 1000).toLocaleString()} m/s` : `${kms.toFixed(2)} km/s`);
    w.readout = () => {
      if (gone()) return [["표적", info.name], ["상태", "디모르포스에 충돌"]];
      const alt = (range - 1) * R;
      const vel = bodyVelocity();
      const kms = vel ? vel.length() : speed;
      const up = V().copy(craftPos).normalize();
      const rows = [["표적", info.name], [alt > 0.05 ? (solidTarget ? "표면 위" : "1기압 높이에서") : "위치", alt > 0.05 ? `${alt < 100 ? alt.toFixed(2) : Math.round(alt).toLocaleString()} km` : "표면"]];
      if (kms > 0.0001 && kms < 100) rows.push([`속도(${info.name} 기준)`, speedText(kms)]);
      if (vel && alt > 0.05 && kms > 0.0001) rows.push(["수직 속도", speedText(vel.dot(up))]);
      return rows;
    };
    // 항법구(navball): 표적 천체 기준 위·북·동과 진행 방향. 기수는 모형 자세(없으면 진행 방향)
    const nose = V();
    w.attitude = () => {
      if (gone()) return null;
      const r = craftPos.length();
      if (!(r > 0)) return null;
      const up = V().copy(craftPos).normalize();
      let north = V().set(0, 1, 0).addScaledVector(up, -up.y);
      north = north.lengthSq() < 1e-8 ? V().set(1, 0, 0) : north.normalize();
      const east = V().crossVectors(north, up);
      const vel = bodyVelocity();
      const pro = vel && vel.lengthSq() > 1e-14 ? vel.clone().normalize() : null;
      nose.set(0, 1, 0).applyQuaternion(probe.quaternion);
      if (nose.lengthSq() < 1e-8 || !probe.visible) { if (pro) nose.copy(pro); else nose.copy(up); }
      const arr = v => [v.x, v.y, v.z];
      return { up: arr(up), north: arr(north), east: arr(east), nose: arr(nose.normalize()), pro: pro ? arr(pro) : null };
    };
    // 근접 통과·궤도 진입: 아이콘만 띄우지 않고 탐사선 곁에서 천체를 함께 본다.
    // 천체의 밤쪽만 보이는 챕터는 햇빛 드는 쪽 전경으로 둔다. 도중에 시점이 바뀌지 않게 챕터 한가운데 시각으로 정한다
    const besideChapters = new Map();
    const beside = () => {
      const c = ctx.chapter;
      if (!win.synthetic || !c || !(ctx.hasCraftModel || ctx.chapterModels[c.id])) return false;
      if (!besideChapters.has(c.id)) {
        const p = sampleTrack(win.craft, (c.startJd + c.endJd) / 2 - t0, [0, 0, 0]);
        besideChapters.set(c.id, V().set(p[0], p[2], -p[1]).normalize().dot(sunDir) > -0.45);
      }
      return besideChapters.get(c.id);
    };
    // 대기권 진입: 나아가는 방향의 옆에서 불꽃 꼬리가 다 보이게 하고, 낙하산을 펴면 원래 시점으로 옮긴다
    const beside3 = V();
    const entrySide = (dir, up) => {
      const { entryScene, uprightFrom } = probe.userData;
      if (!entryScene || landDay === null || !Number.isFinite(uprightFrom)) return dir;
      const weight = 1 - THREE.MathUtils.smoothstep((ctx.currentJd - t0 - landDay) * 86400, uprightFrom - 25, uprightFrom + 5);
      const pro = weight > 0 && bodyVelocity();
      if (!pro || pro.lengthSq() < 1e-14) return dir;
      pro.normalize();
      beside3.crossVectors(up, pro).normalize();
      if (beside3.dot(sunDir) < 0) beside3.negate(); // 햇빛 드는 쪽 옆
      beside3.addScaledVector(up, 0.3).addScaledVector(pro, 0.25).normalize();
      return dir.lerp(beside3, weight).normalize();
    };
    w.views = {
      window: () => {
        const r = craftPos.length();
        if (flybyFov) return encounterView(craftPos, V(), flybyFov, info.parent ? MOON_VIEW : 0);
        if (struck) {
          // DART: 접근은 아주 좁은 화각으로, 충돌 직전은 DRACO 카메라처럼 표적이 화면을 채워 오게 본다
          const { id } = ctx.chapter ?? {};
          if (id === "liciacube-flyby") return encounterView(craftPos, V(), 4);
          if (!gone()) return encounterView(craftPos, struck.pos, id === "impact" ? 0.6 : 0.03);
          // 충돌 뒤: 곁에서 분출물을 본다
          const incoming = V().set(win.impact.normal[0], win.impact.normal[2], -win.impact.normal[1]);
          const side = V().crossVectors(V().set(0, 1, 0), incoming).normalize();
          return { target: struck.pos.clone(), dist: 5, dir: side.addScaledVector(incoming, 0.35).add(V().set(0, 0.3, 0)).normalize(), fov: 42, cut: true, probe: false, lock: true };
        }
        // 소행성 표면 가까이: 실제 크기에 가까운 탐사선을 햇빛 드는 쪽에서 비껴 본다(반지름의 6% = 류구에서 약 27m)
        if (hovering && range < 1.6) {
          const up = craftPos.clone().normalize();
          const lit = sunDir.clone().addScaledVector(up, -sunDir.dot(up)).normalize();
          const side = V().crossVectors(up, lit).normalize();
          return { target: probe.position.clone(), dist: Math.max(0.06, (range - 1) * 2.4), dir: up.clone().multiplyScalar(0.42).add(side.multiplyScalar(0.8)).addScaledVector(lit, 0.45).normalize(), up, probe: true, lock: true, probeRadiusRatio: 0.13 };
        }
        // 소행성에서 조금 떨어져 놓아준 로봇: 바깥쪽에서 소행성을 뒤에 두고 본다
        if (hovering && ctx.chapter?.focusModel && ctx.chapterModels[ctx.chapter.id] && range < 8) {
          const up = craftPos.clone().normalize();
          const side = V().crossVectors(up, V().set(0, 1, 0)).normalize();
          return { target: craftPos.clone(), dist: 0.12, dir: up.addScaledVector(side, 0.4).addScaledVector(sunDir, 0.2).normalize(), up: V().set(0, 1, 0), probe: true, lock: true, probeRadiusRatio: 0.09 };
        }
        if (ctx.chapter?.focusModel && !(hovering && range > 1.6) && win.target !== "Mercury") {
          const up = craftPos.clone().normalize();
          const side = V().crossVectors(up, V().set(0, 1, 0)).normalize();
          // 거대 행성에서 멀리 있을 때는 행성을 등 뒤에 두고 햇빛 드는 쪽에서 본다(옆에서 보면 빈 우주에 뜬 점이 된다)
          if (GAS_GIANTS.has(String(win.target)) && r > 1.25) {
            const lit = sunDir.clone().addScaledVector(up, -sunDir.dot(up)).multiplyScalar(0.3);
            return { target: craftPos.clone(), dist: 0.035, dir: up.multiplyScalar(0.95).add(lit).normalize(), up: V().set(0, 1, 0), probe: true, lock: true, probeRadiusRatio: 0.11 };
          }
          // 천체에서 위로 난 방향을 화면 위쪽으로 삼아 지평선이 눕지 않게 한다
          return { target: craftPos.clone(), dist: Math.max(0.006, Math.min(0.035, Math.abs(r - 1) * 0.4)),
            dir: entrySide(up.clone().multiplyScalar(0.5).add(side.multiplyScalar(0.85)).normalize(), up), up, probe: true, lock: true,
            ...(probe.userData.entryScene && { probeRadiusRatio: 0.1 }) };
        }
        // 가까운 위성이 있으면 그쪽(하위헌스 → 타이탄)
        const near = moons.find(m => m.pos.distanceTo(craftPos) < m.radius * 40);
        if (near) {
          const rel = V().copy(craftPos).sub(near.pos);
          return { target: V().copy(near.pos).lerp(craftPos, 0.3), dist: Math.max(near.radius * 4, rel.length() * 2.2), dir: rel.normalize().add(V().set(0, 0.4, 0)).normalize(), probe: true, icon: true };
        }
        if (range < 1.25) {
          const upv = V().copy(craftPos).normalize();
          const side = V().crossVectors(upv, new THREE.Vector3(0, 1, 0)).normalize();
          return { target: craftPos.clone(), dist: Math.max(0.004, (r - 1) * 3 + 0.01), dir: entrySide(upv.clone().multiplyScalar(0.28).add(side.multiplyScalar(0.96)).normalize(), upv), up: upv, probe: true,
            // 진입·착륙 장비가 바뀌는 장면은 모형을 크게, 나아가는 방향에 맞춰 본다
            ...(probe.userData.entryScene && { probeRadiusRatio: 0.1, lock: true }) };
        }
        if (hovering && r > 8 || beside()) return encounterView(craftPos, V(), THREE.MathUtils.clamp(2 * Math.atan(2.6 / r) * 180 / Math.PI, 0.5, 42), hovering ? 0 : 1.6);
        const dir = V().copy(craftPos).normalize().add(V().set(0, 0.7, 0));
        // 밤쪽에서 보면 거의 안 보인다: 햇빛 드는 쪽으로 돌아가서 본다(대기 빛이 없는 작은 천체는 더 많이)
        dir.addScaledVector(sunDir, info.rocky ? 1.6 : 1.1);
        return { target: V().copy(craftPos).multiplyScalar(r > 6 ? 0.3 : 0.15), dist: Math.min(140, Math.max(3.2, r * 1.9)), dir: dir.normalize(), probe: true, icon: true };
      },
    };
    w.focusPoint = () => craftPos;
    windowWorlds.set(id, w);
    return w;
  }

  return windowWorld;
}
