// 대기권 진입 장면(view: "entry"): 우주에서 대기권으로 들어와 불꽃이 사그라들 때까지 기체 곁에서 본다.
// 고도·속도는 data/chronicle/entries.js의 곡선을 따르고, 지상 경로는 착륙지에서 거꾸로 그은 대권이다.
import * as THREE from "three";
import { jdOf } from "../../utils/missionClock";
import { copyParts, loadChronicleModel } from "./modelAssets";
import { loadMirAssembly, updateMirAssembly } from "./bakedModelViews";
import { dressShuttle } from "./shuttleVisuals";
import { createSmoke, createStreaks, lag, orderOrbiter, planBreakup, randomFrom, shatter } from "./entryBreakup";
import { buildWingBurn } from "./wingBurn";
import { aimEntryHeat, createDebris, createEntryHeat, setEntryHeat } from "./entryHeat";
import { siteAt } from "./paths";
import { M, V, toV } from "./stageShared";
import { entryHeading, entryTrack } from "../../data/chronicle/entries";

const clamp01 = x => Math.min(1, Math.max(0, x));
// a가 무한대(부서지지 않는 기체의 분해 시각)여도 0을 돌려준다
const smooth = (x, a, b) => { if (x <= a) return 0; const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const DOWN = new THREE.Vector3(0, -1, 0);
// 장면 좌표(m): x 왼쪽, y 위, z 진행 방향. 모형(+Y 기수, -Z 배)을 수평 비행 자세로 눕히는 회전
const LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(-1, 0, 0), V().set(0, 0, 1), V().set(0, 1, 0)));

// 캡슐: node만 남아 대기권을 통과하고, 함께 떨어져 나온 나머지(rest)는 뒤따라오며 탄다. GLTFLoader가 이름의 공백을 밑줄로 바꾼다
const VEHICLES = {
  vostok: { key: "vostok_3ka", node: "Spherical_return_capsule", rest: true },
  voskhod: { key: "voskhod_3kd", node: "Spherical_return_capsule", rest: true },
  mercury: { key: "mercury_redstone", node: "mercury_capsule", hide: /scape|bag/i },
  gemini: { key: "gemini4Capsule", node: "capsule" },
  dragon: { key: "crew_dragon", node: "capsule" },
  orion: { key: "orion_esm", node: "cm", hide: /uprighting/i, rest: ["esm"] },
  apollo: { key: "csm", node: "cm", hide: /docking_probe/i, rest: ["sm"] },
  shenzhou: { key: "shenzhou_5", node: "descent_module", rest: ["service_module"] },
  soyuz: { key: "soyuz_tma_12", node: "descent_module", rest: ["service_module"] },
};
// 대기권에서 먼저 뜯겨 나가는 약한 바깥 부품
const WEAK = /^(array|wing_L|wing_R|atm_array|hga|parasol|tagsam|sampler|launch_interface|antenna_|service_antenna|Telemetry|Swept|solar)/i;
// 부서지기 시작하고 이만큼 지나면 바다를 향해 흩어지는 조각들을 위에서 내려다본다(초)
const LOOK_DOWN = 82;
const CUTAWAY = 28; // 날개 겉면이 다 비쳐 보일 때까지(초). 갑자기 바뀌면 날개가 부서진 것으로 보인다

// 이름이 같은 노드들을 원래 자리에 둔 채 모은다
function gather(model, names) {
  const nodes = names.map(name => model.getObjectByName(name)).filter(Boolean);
  return copyParts(model, nodes.map(node => node.name));
}
// 숨긴 부품(탈출탑 등)은 빼고 보이는 것만 잰다
function visibleBox(object) {
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  object.updateMatrixWorld(true);
  object.traverseVisible(child => {
    if (!child.isMesh) return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    box.union(part.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld));
  });
  return box.isEmpty() ? box.setFromObject(object) : box;
}
function centered(object) {
  const box = visibleBox(object);
  const center = box.getCenter(V());
  const group = new THREE.Group();
  object.position.sub(center);
  group.add(object);
  return { group, size: box.getSize(V()) };
}

// 방열판에 끈으로 묶인 머큐리 역추진 장치
function retropack(radius) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#8a8f94", metalness: 0.6, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: "#2c2f33", metalness: 0.4, roughness: 0.7 });
  const add = (geometry, material, x, y, z) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); group.add(mesh); return mesh; };
  add(new THREE.CylinderGeometry(0.3, 0.36, 0.42, 24), metal, 0, -0.24, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    add(new THREE.CylinderGeometry(0.06, 0.11, 0.16, 16), dark, Math.cos(a) * 0.17, -0.5, Math.sin(a) * 0.17);
    const strap = add(new THREE.BoxGeometry(radius, 0.02, 0.09), metal, Math.cos(a) * radius * 0.55, -0.1, Math.sin(a) * radius * 0.55);
    strap.rotation.y = -a;
  }
  return group;
}

export function buildEntry(spec, install) {
  const holder = new THREE.Group();
  holder.name = "entry";
  holder.scale.setScalar(M);
  holder.visible = false;
  const track = entryTrack(spec.profile);
  const event = jdOf(spec.event.at) + spec.event.offset / 86400;
  const heading = entryHeading(spec) * DEG;
  const body = new THREE.Group(); // 기체: 원점이 무게중심
  holder.add(body);
  const lights = [];
  const state = { t: -Infinity, height: 0, speed: 0, g: 0, heat: 0, load: 0, range: 0, loaded: false, broken: false };
  const pose = { size: 4, span: 4 };
  const breakAt = spec.breakAt ?? Infinity;
  const winged = spec.kind === "shuttle" || spec.kind === "starship";
  // 모형마다 달아오르는 겉껍질: { root, heat }
  let hull = null;
  let model = null;
  let breakup = null; // 대기권에서 사라지는 기체의 조각들
  let wreck = null;   // 컬럼비아 사고: 녹는 날개와 떨어져 나간 조각의 불꽃 자취
  let companion = null;
  let pack = null;
  const options = { palette: spec.palette, ember: spec.burnup ? 1.8 : 1, sparks: spec.burnup ? 200 : 90 };

  const ready = (object, size, extra = {}) => {
    model = object;
    pose.size = Math.max(size.x, size.y, size.z);
    pose.span = Math.max(size.x, size.z);
    body.updateMatrixWorld(true);
    hull = createEntryHeat(body, { ...options, windward: DOWN, ...extra });
    state.loaded = true;
  };
  const follow = (object, size, at) => {
    const group = new THREE.Group();
    group.add(object);
    holder.add(group);
    group.updateMatrixWorld(true);
    const heat = createEntryHeat(group, { ...options, windward: Z, tail: 2, ember: 1.6, sparks: 160 });
    const longest = Math.max(size.x, size.y, size.z);
    const debris = createDebris(46, longest * 0.8, spec.palette);
    debris.rotation.x = Math.PI / 2; // +Y(불덩이 축)를 진행 방향(+Z)으로
    holder.add(debris);
    companion = { group, heat, debris, size: longest, length: size.y, at };
  };

  // 조각낸 기체를 준비한다: 부품이 떨어질 때마다 남은 모습으로 불꽃의 형상을 다시 굽는다
  const prepareBreakup = (extra, wing = null) => {
    const { pieces, panels } = shatter(body, wing ? { weak: /^bay_door_[LR]$/, size: pose.size, cell: 3.1, accept: mesh => !wing.owns(mesh) } : { weak: WEAK, size: pose.size });
    const own = pieces.slice();
    if (wing) for (const piece of wing.rest) { piece.panel = -1; pieces.push(piece); }
    const plan = planBreakup(pieces, panels, breakAt);
    if (wing) {
      Object.assign(plan, orderOrbiter(pieces, breakAt, wing.wound));
      for (const panel of panels) { panel.start = breakAt - 13; panel.end = breakAt; panel.flex = 0.14; }
    }
    const stage = new THREE.Group();
    body.add(stage);
    const weakAt = own.filter(piece => piece.panel >= 0).map(piece => piece.at).sort((a, b) => a - b);
    const hullAt = own.filter(piece => piece.panel < 0).map(piece => piece.at).sort((a, b) => a - b);
    const cuts = [weakAt[Math.floor(weakAt.length * 0.5)], weakAt.at(-1), hullAt[Math.floor(hullAt.length * 0.5)]].filter(at => at !== undefined);
    const phases = [{ heat: hull, from: -Infinity }];
    for (const from of cuts) {
      const left = own.filter(piece => piece.at > from + 0.01);
      if (!left.length) continue;
      const shape = new THREE.Group();
      stage.add(shape);
      for (const piece of left) shape.add(piece.group);
      phases.push({ heat: createEntryHeat(shape, { ...options, windward: DOWN, ...extra, sparks: 60, skin: false }), from });
      shape.remove(...left.map(piece => piece.group));
    }
    const loose = new THREE.Group();
    loose.visible = false;
    for (const piece of own) loose.add(piece.group);
    holder.add(loose);
    const streaks = createStreaks(pieces.length * 8, spec.palette);
    holder.add(streaks);
    const smoke = createSmoke(plan.heroes.length);
    holder.add(smoke);
    breakup = { ...plan, pieces, panels, phases, loose, streaks, smoke, middle: V(), reach: 0, dist: pose.size * 4 };
  };

  if (spec.kind === "shuttle") {
    install(loadChronicleModel(spec.vehicle), source => {
      dressShuttle(source, spec.touch?.at ?? spec.event.at);
      const orbiter = source.getObjectByName("orbiter").clone();
      orbiter.getObjectByName("ius")?.removeFromParent();
      orbiter.position.set(0, -20, 0);
      // 크기는 1e-6로 줄어든 holder에 넣기 전에 잰다
      const size = new THREE.Box3().setFromObject(orbiter).getSize(V());
      body.add(orbiter);
      ready(orbiter, size, { tail: 0.95, shock: 0, sparks: 26, halo: 2, glow: 5.5 });
      if (spec.accident) {
        const wing = buildWingBurn({ body, holder, shed: spec.accident.shed, size: pose.size, palette: spec.palette, attitudeAt });
        wreck = { ...prepareWreck(wing.wound), wing };
        prepareBreakup({ tail: 0.95, shock: 0, halo: 2, glow: 5.5 }, wing);
      }
    });
  } else if (spec.kind === "starship") {
    install(loadChronicleModel("ift5_starship_superheavy"), source => {
      const ship = copyParts(source, ["stage2"], V().set(0, 72.1 + 24.5, 0));
      const size = new THREE.Box3().setFromObject(ship).getSize(V());
      body.add(ship);
      ready(ship, size, { tail: 0.9, shock: 0, sparks: 26, halo: 0, glow: 8 });
    });
  } else {
    const def = VEHICLES[spec.vehicle];
    const source = spec.model === "mir" ? loadMirAssembly().then(root => { updateMirAssembly(root, "2001-03-23"); return root; }) : loadChronicleModel(def?.key ?? spec.model);
    install(source, whole => {
      whole.updateMatrixWorld(true);
      const node = def?.node ?? spec.node;
      const part = node ? gather(whole, [node]) : whole;
      const hide = def?.hide;
      if (hide) part.traverse(child => { if (hide.test(child.name)) child.visible = false; });
      const { group, size } = centered(part);
      if (spec.axis) group.quaternion.setFromUnitVectors(V().fromArray(spec.axis), DOWN);
      if (spec.retropack) {
        pack = retropack(size.x / 2);
        pack.position.y = -size.y / 2 + 0.05;
        group.add(pack);
      }
      body.add(group);
      // 바람받이 뒤로 길게 늘어난 불꽃: 작은 캡슐일수록 몸집에 비해 길다
      ready(group, size, spec.burnup ? { tail: 1.1, shock: 0.18, halo: 3, glow: 7 } : { tail: 2.1, shock: 1.35, glow: 8 });
      if (spec.burnup) prepareBreakup({ tail: 1.1, shock: 0.18, halo: 3, glow: 7 });
      if (spec.companion || def?.rest) {
        const names = Array.isArray(def?.rest) ? def.rest : null;
        const rest = names ? gather(whole, names) : whole.clone();
        if (!names) {
          for (const name of [spec.companion?.without, node, "return_capsule"]) rest.getObjectByName(name ?? "")?.removeFromParent();
        }
        const other = centered(rest);
        follow(other.group, other.size, spec.companion?.breakAt ?? track.peakAt * 0.72);
      }
    });
  }

  const glow = new THREE.PointLight("#ff8a3c", 0, 0, 2);
  glow.userData.range = 0;
  holder.add(glow);
  lights.push(glow);

  const up = V(), east = V(), north = V(), ground = V(), forward = V(), left = V(), surface = V();
  const basis = new THREE.Matrix4();
  const q = new THREE.Quaternion(), step = new THREE.Quaternion(), wind = V(), aimed = V();
  let windNow = V();

  function attitude(t, gamma, now = state) {
    q.setFromAxisAngle(X, -gamma); // 경로각만큼 기울인 바람 축
    if (winged) {
      const s = now.speed;
      if (spec.accident) {
        // 진입 318초에 오른쪽으로, 741초에 왼쪽으로 기울였다. 923초에 교신이 끊긴 뒤 기수가 들리고 배를 앞으로 한 채 초당 30~40도로 돌았다
        const roll = 57 * smooth(t, 318, 336) * (1 - 2 * smooth(t, 741, 766));
        const spun = Math.max(0, t - 932);
        q.multiply(step.setFromAxisAngle(Z, (roll - 35 * (spun < 8 ? spun * spun / 16 : spun - 4)) * DEG))
          .multiply(step.setFromAxisAngle(X, -lerp(40, 82, smooth(t, 928, 944)) * DEG)).multiply(LIE);
        return;
      }
      const alpha = spec.kind === "shuttle" ? lerp(14, 40, smooth(s, 1, 3.6)) : 70;
      // 양력이 남지 않게 좌우로 번갈아 기울인다(롤 리버설)
      const turn = spec.kind === "shuttle" ? -52 * smooth(t, 230, 330) * (1 - 2 * smooth(t, 620, 680) + 2 * smooth(t, 960, 1010) - 2 * smooth(t, 1200, 1240)) * lerp(0.6, 1, smooth(s, 1, 4))
        : 8 * Math.sin(t / 90);
      q.multiply(step.setFromAxisAngle(Z, turn * DEG)).multiply(step.setFromAxisAngle(X, -alpha * DEG)).multiply(LIE);
      return;
    }
    if (spec.burnup) {
      // 자세 제어가 없다: 느리게 뒤집히며 떨어진다
      q.multiply(step.setFromAxisAngle(V().set(0.3, 0.8, 0.5).normalize(), 0.5 + t * 0.011)).multiply(step.setFromAxisAngle(X, 1 + t * 0.017));
      return;
    }
    // 해치 쪽이 앞으로 간 진입(소유스 TMA-11): 추진 모듈이 떨어지면 방열판이 앞으로 돌아온다
    const flip = spec.noseFirst ? 1 - smooth(t, spec.noseFirst, spec.noseFirst + 14) : 0;
    const trim = (spec.kind === "ballistic" || spec.kind === "sample" ? 3 : 17) + 2.2 * Math.sin(t * 0.55) * (1 - now.load);
    q.multiply(step.setFromAxisAngle(X, (-90 + trim + 180 * flip) * DEG)).multiply(step.setFromAxisAngle(Y, t * (spec.kind === "ballistic" || spec.kind === "sample" ? 0.12 : 0.012)));
  }

  const climbAngle = now => Math.asin(Math.max(-1, Math.min(1, now.climb / Math.max(0.05, now.speed))));
  // 어느 때의 기체 자세(q를 잠시 빌려 쓰고 돌려놓는다)
  const saved = new THREE.Quaternion();
  function attitudeAt(t) {
    saved.copy(q);
    const now = track.at(t);
    attitude(t, climbAngle(now), now);
    const out = q.clone();
    q.copy(saved);
    return out;
  }
  const hinge = V(), lagged = V(), spot = V(), start = V();
  // 아직 붙어 있는 조각의 자리: 전지판은 뜯기기 전에 바람에 밀려 뒤로 휜다
  function attached(piece, t, pose, position, rotation) {
    const panel = breakup.panels[piece.panel];
    position.copy(piece.center);
    rotation.identity();
    if (panel) {
      const flex = smooth(t, panel.start - 26, panel.end);
      hinge.crossVectors(panel.outward, lagged.set(0, 0, -1).applyQuaternion(saved.copy(pose).invert()));
      if (hinge.lengthSq() > 1e-4) {
        const most = panel.flex ?? 0.5;
        rotation.setFromAxisAngle(hinge.normalize(), most * flex * (1 + 0.1 * Math.sin(t * 1.7 + piece.panel * 2)));
        position.sub(panel.root).applyQuaternion(rotation).add(panel.root);
      }
    }
    position.applyQuaternion(pose);
    rotation.premultiply(pose);
  }
  const BLOOM = 0.0004;
  // 돌던 기체에서 뜯긴 조각이 물려받는 속도(m/s)와 회전(축·초당 라디안): 떨어지기 직전 0.1초의 움직임으로 잰다
  const FLING = 1.7;
  const fling = piece => {
    const before = V(), turned = new THREE.Quaternion();
    attached(piece, piece.at - 0.1, attitudeAt(piece.at - 0.1), before, turned);
    piece.fling = piece.from.clone().sub(before).multiplyScalar(10);
    turned.invert().premultiply(piece.turn);
    if (turned.w < 0) turned.set(-turned.x, -turned.y, -turned.z, -turned.w);
    piece.whirl = 20 * Math.acos(Math.min(1, turned.w));
    piece.whirlAxis = V().set(turned.x, turned.y, turned.z);
    if (piece.whirlAxis.lengthSq() < 1e-9) piece.whirlAxis.set(0, 0, 1);
    piece.whirlAxis.normalize();
  };
  function moveBreakup(t, heat) {
    const { pieces, heroes, loose, streaks, smoke, first, last, phases, middle } = breakup;
    const apart = t >= first - 27;
    model.visible = !apart;
    loose.visible = apart;
    if (apart && wreck) for (const { group } of wreck.wing.rest) if (group.parent !== loose) loose.add(group);
    // 남은 모습에 맞는 불꽃 막으로 넘어간다
    const flare = 1 + 0.5 * smooth(t, breakAt - 25, breakAt);
    phases.forEach((phase, i) => {
      const next = phases[i + 1]?.from ?? last - 6;
      const share = (i ? smooth(t, phase.from - 3, phase.from + 2) : 1) * (1 - smooth(t, next - 3, next + (i === phases.length - 1 ? 8 : 2)));
      if (i) { aimEntryHeat(phase.heat, wind); setEntryHeat(phase.heat, clamp01(heat * flare) * share); }
      else phase.share = share;
    });
    // 떨어지는 길이 가팔라질수록 꼬리가 위로 비스듬히 뻗는다. 위에서 내려다볼 때는 거의 뒤로만 흐른다
    const above = wreck ? 0 : smooth(t, breakAt + LOOK_DOWN, breakAt + LOOK_DOWN + 30);
    const rise = 0.34 * smooth(t, breakAt - 30, breakAt + 25) * (1 - 0.7 * above);
    streaks.flow.set(0, rise, -1).normalize();
    smoke.flow.copy(streaks.flow);
    const drop = (s, light, spread) => {
      lag(lagged, pose.size, s, light, spread, BLOOM);
      lagged.y -= lagged.z * rise;
      return lagged;
    };
    streaks.begin();
    smoke.begin(above, wreck ? 0.55 : above, t * 0.11);
    middle.set(0, 0, 0);
    let count = 0, reach = 0;
    if (apart) {
      const fire = clamp01(0.15 + heat * 1.25);
      const thin = breakup.dist * 0.0022; // 멀리서도 점으로 사라지지 않는 굵기
      for (const piece of pieces) {
        const { group, at, life, radius, hero } = piece;
        const s = t - at;
        if (s < 0) {
          group.visible = true;
          group.scale.setScalar(1);
          attached(piece, t, q, group.position, group.quaternion);
          if (hero) { middle.add(group.position); count++; }
          continue;
        }
        if (!piece.from) {
          piece.from = V();
          piece.turn = new THREE.Quaternion();
          attached(piece, at, attitudeAt(at), piece.from, piece.turn);
          if (wreck) fling(piece);
        }
        // 떨어진 조각: 뒤로 밀리고 돌면서 타 줄어든다
        const left = hero ? lerp(1, 0.55, smooth(s, 20, 140)) : 1 - smooth(s, life * 0.3, life);
        group.visible = left > 0.04;
        if (group.visible) {
          group.position.copy(piece.from).add(drop(s, piece.light, piece.spread));
          group.quaternion.setFromAxisAngle(piece.axis, piece.rate * s * Math.min(1, s / 6));
          if (piece.fling) {
            const coast = 1 - Math.exp(-s / FLING);
            group.position.addScaledVector(piece.fling, FLING * coast);
            group.quaternion.multiply(step.setFromAxisAngle(piece.whirlAxis, piece.whirl * 2 * FLING * (1 - Math.exp(-s / (2 * FLING)))));
          }
          group.quaternion.multiply(piece.turn);
          group.scale.setScalar(0.25 + 0.75 * left);
          const lit = smooth(s, 0, 5) * (hero ? 1 : left);
          const wide = Math.max(thin * (hero ? 1.5 : 0.8), radius * (hero ? 0.95 : 0.6) * (0.35 + 0.65 * left));
          streaks.put(group.position, wide, (pose.size * (hero ? 1.1 : 0.6) + wide * 7) * lit * lerp(1, 0.7, above), fire * lit);
          if (hero) {
            middle.add(group.position);
            count++;
            // 오래 탄 조각일수록 자취가 길다
            const long = pose.size * (2 + 0.13 * s) * (0.75 + 0.5 * ((hero * 0.618) % 1));
            smoke.put(group.position, Math.max(thin * 1.7, wide * 0.5), long,
              smooth(s, 4, 30) * lerp(0.4, 0.9, above) * (1 - 0.7 * smooth(t, spec.to - 25, spec.to)) * lerp(1, 0.55, (hero * 0.37) % 1), hero * 2.7);
            // 곁에서 함께 떨어지는 가는 부스러기 다발
            for (let i = 0; i < (hero % 3) * 2 && above > 0; i++) {
              const a = hero * 1.7 + i * 2.1, gap = pose.size * (0.16 + 0.12 * i);
              spot.copy(group.position).add(start.set(Math.cos(a) * gap, Math.sin(a) * gap * 0.5, -gap * (0.8 + 1.4 * (i % 3))));
              streaks.put(spot, thin * 0.55, pose.size * (2.2 + 0.7 * ((i * 0.7) % 1)), fire * above * 0.75);
            }
          }
        }
        for (const crumb of piece.crumbs) {
          const since = s - crumb.after;
          if (since < 0 || since > crumb.life) continue;
          start.copy(piece.from).add(drop(crumb.after, piece.light, piece.spread));
          spot.copy(start).add(drop(since, crumb.light, crumb.spread));
          const fade = 1 - (since / crumb.life) ** 2;
          const wide = Math.max(thin * 0.5, radius * crumb.wide * 0.3 * (0.4 + 0.6 * fade));
          streaks.put(spot, wide, wide * 12 + pose.size * 0.5 * crumb.wide, fire * fade * 0.8);
        }
      }
      if (count) middle.divideScalar(count);
      for (const { group } of heroes) reach += group.position.distanceToSquared(middle);
      reach = Math.sqrt(reach / Math.max(1, heroes.length));
    }
    breakup.reach = reach;
    streaks.end();
    smoke.end();
  }

  // ── 컬럼비아 사고: 왼쪽 날개에서 새는 불꽃과 지상에서 목격된 시각마다 떨어져 나간 조각의 자취.
  // 기체가 갈라져 뜯겨 나가는 모습은 moveBreakup이 그린다
  function prepareWreck(wound) {
    const rnd = randomFrom(41);
    const wild = k => V().set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(k);
    const items = [];
    for (const [at, big] of spec.accident.shed) {
      const from = wound.clone().applyQuaternion(attitudeAt(at));
      items.push({ at, from, wide: 0.35 + 0.5 * big, long: 9 + 16 * big, life: 60 + 50 * big, light: 1.5, spread: wild(1.2) });
      for (let i = 0; i < 3; i++) items.push({ at: at + rnd() * 3, from, wide: 0.18 + 0.12 * rnd(), long: 5 + 5 * rnd(), life: 30 + 30 * rnd(), light: 1.9 + rnd(), spread: wild(2.4) });
    }
    const streaks = createStreaks(items.length + 12, spec.palette);
    holder.add(streaks);
    return { wound, items, streaks };
  }
  function moveWreck(t, heat) {
    const { wound, items, streaks, wing } = wreck;
    const inside = spec.cutaway ? smooth(t, spec.from + 3, spec.from + CUTAWAY) : 0;
    wing.update(t, inside, breakup.loose.visible);
    const flicker = performance.now() / 1000;
    streaks.begin();
    const leak = smooth(t, spec.accident.leakAt, spec.accident.leakAt + 160) * (1 - smooth(t, breakAt - 24, breakAt - 8));
    if (leak > 0) {
      start.copy(wound).applyQuaternion(q);
      for (let i = 0; i < 7; i++) {
        const wave = 0.75 + 0.25 * Math.sin(flicker * (9 + i * 2.3) + i * 1.9);
        spot.copy(start).add(lagged.set(Math.sin(i * 2.4) * 0.5, Math.cos(i * 1.7) * 0.35, -i * 0.5));
        streaks.put(spot, (0.4 + 0.9 * leak) * (1 - i * 0.07), (10 + 34 * leak) * wave * (0.55 + 0.45 * Math.cos(i * 1.3) ** 2), heat * leak * wave * 1.5 * (1 - 0.75 * inside));
      }
    }
    const thin = breakup.dist * 0.0014 * smooth(t, breakAt - 3, breakAt + 14);
    for (const item of items) {
      const s = t - item.at;
      if (s < 0 || s > item.life) continue;
      const fade = 1 - (s / item.life) ** 2;
      spot.copy(item.from).add(lag(lagged, pose.size, s, item.light, item.spread));
      const flash = 1 + 1.4 * Math.exp(-s / 2.5);
      // 멀리 물러나도 자취가 가늘게 사라지지 않게 굵기의 아래 한계를 둔다
      const wide = Math.max(thin * Math.min(1, 0.45 + item.wide * 0.4), item.wide * flash * (0.4 + 0.6 * fade));
      streaks.put(spot, wide, Math.max(wide * 18, item.long) * smooth(s, -2, 8) * (0.4 + 0.6 * fade), Math.max(heat, 0.6) * fade * lerp(1.5, 1, smooth(t, breakAt - 3, breakAt)));
    }
    streaks.end();
  }

  function moveCompanion(t) {
    if (!companion) return;
    const { group, heat, debris, size, length, at } = companion;
    const joined = spec.noseFirst && t < spec.noseFirst;
    const since = t - (spec.noseFirst ?? spec.from - 20);
    if (joined) {
      // 아직 매달려 있다: 캡슐의 방열판 쪽에 붙어 함께 돈다
      group.quaternion.copy(q);
      group.position.set(0, -(pose.size + length) * 0.47, 0).applyQuaternion(q);
    } else {
      const gap = spec.companion ? size * 0.62 : pose.size * 1.6 + size;
      const drift = since * size * (spec.companion ? 0.12 : 1); // 캡슐보다 훨씬 큰 본체는 멀어지면 화면을 벗어난다
      group.position.set(gap * 0.9 + drift * 0.03, -gap * 0.12 - drift * 0.006, -gap * 0.7 - drift * 0.055);
      group.quaternion.setFromAxisAngle(V().set(0.6, 0.3, 0.74).normalize(), 0.4 + since * 0.035).multiply(step.setFromAxisAngle(X, since * 0.021));
    }
    const whole = t < at;
    const track1 = track.at(t);
    // 방열판이 없어 더 일찍, 더 밝게 탄다
    const hot = clamp01(track1.heat * 1.25);
    wind.set(0, 0, 1).applyQuaternion(step.copy(group.quaternion).invert());
    aimEntryHeat(heat, wind);
    group.visible = whole;
    // 매달려 있는 동안은 앞에 선 캡슐의 불꽃 속에 들어가 있다
    setEntryHeat(heat, whole && !joined ? hot * (spec.noseFirst ? smooth(since, 0, 6) : 1) : 0, hot * (joined ? 0.5 : 1), smooth(t, track.peakAt * 0.35, at));
    debris.position.copy(group.position);
    debris.set(whole ? 0 : hot * (1 - smooth(t - at, 60, 110)), (t - at) * 0.7);
  }

  return {
    holder, spec, state, lights,
    // 같은 기체의 이어지는 챕터(컬럼비아)는 장면 하나를 나눠 쓴다
    use(next) { spec = this.spec = next; },
    position: V(),
    update(jd, sun) {
      const t = (jd - event) * 86400;
      const now = track.at(t);
      Object.assign(state, now, { t });
      toV(siteAt(spec.site[0], spec.site[1], jd), surface);
      up.copy(surface).normalize();
      east.crossVectors(Y, up).normalize();
      north.crossVectors(up, east).normalize();
      ground.copy(north).multiplyScalar(Math.cos(heading)).addScaledVector(east, Math.sin(heading));
      // 착륙지에서 남은 거리만큼 대권을 거슬러 올라간 곳
      const phi = now.range / 6371;
      forward.copy(ground).multiplyScalar(Math.cos(phi)).addScaledVector(up, Math.sin(phi)).normalize();
      up.multiplyScalar(Math.cos(phi)).addScaledVector(ground, -Math.sin(phi)).normalize();
      left.crossVectors(up, forward);
      basis.makeBasis(left, up, forward);
      holder.position.copy(up).multiplyScalar(surface.length() + now.height / 1000);
      holder.quaternion.setFromRotationMatrix(basis);
      holder.visible = true;
      this.position.copy(holder.position);

      const gamma = climbAngle(now);
      attitude(t, gamma);
      body.quaternion.copy(q);
      state.broken = t >= (wreck ? breakAt : breakup?.first ?? breakAt);
      const gone = t >= breakAt;
      // 표면은 불꽃보다 천천히 식는다
      const before = Math.max(track.at(t - 40).heat, track.at(t - 90).heat * 0.8);
      const skin = Math.max(now.heat, before * 0.75) ** 1.4 * (spec.burnup ? 1.3 : 0.8);
      if (hull) {
        wind.set(0, Math.sin(gamma), Math.cos(gamma)).applyQuaternion(step.copy(q).invert()).normalize();
        if (wind.distanceToSquared(windNow) > 1e-5) { windNow.copy(wind); aimEntryHeat(hull, wind); }
        // 부서지기 직전에 가장 밝고, 부서진 뒤에는 조각만 남는다
        const flare = spec.burnup ? 1 + 0.5 * smooth(t, breakAt - 25, breakAt) : 1 + 0.6 * smooth(t, breakAt - 12, breakAt);
        if (breakup) moveBreakup(t, now.heat);
        else model.visible = !gone;
        if (wreck) moveWreck(t, now.heat);
        setEntryHeat(hull, (breakup ? breakup.phases[0].share : gone ? 0 : 1) * clamp01(now.heat * flare) * (spec.cutaway ? 1 - 0.72 * smooth(t, spec.from + 3, spec.from + CUTAWAY) : 1), skin,
          winged ? 0 : 0.95 * smooth(t, track.peakAt * 0.45, track.peakAt * 1.25));
        if (pack) {
          // 역추진 장치는 끈이 끊어지며 조각나 날아간다
          const burnt = smooth(t, track.peakAt - 45, track.peakAt - 8);
          pack.scale.setScalar(Math.max(1e-3, 1 - burnt));
          pack.visible = burnt < 0.98;
        }
      }
      moveCompanion(t);
      // 불꽃이 기체를 비추는 빛: 바람받이 쪽 앞에 둔다
      glow.position.copy(aimed.set(0, Math.sin(gamma) - 0.25, 1)).multiplyScalar(pose.size * 0.8);
      glow.intensity = 2.4 * now.heat * (breakup ? 1 - smooth(t, breakAt, breakup.last) : gone ? 0 : 1);
      glow.userData.range = pose.size * 5 * M;
    },
    hide() {
      holder.visible = false;
      glow.intensity = 0;
      if (hull) setEntryHeat(hull, 0, 0);
      for (const phase of breakup?.phases ?? []) setEntryHeat(phase.heat, 0, 0);
      if (companion) setEntryHeat(companion.heat, 0, 0);
    },
    view() {
      const [first, last] = spec.arc ?? [spec.from, spec.to];
      const s = clamp01((state.t - first) / (last - first));
      // 옆 뒤에서 보며 천천히 돌아, 지구의 둥근 가장자리가 기체 뒤에 걸리게 한다
      const azimuth = lerp(winged ? 62 : 58, winged ? 128 : 118, s) * DEG;
      const tilt = winged ? lerp(0.02, -0.05, smooth(state.heat, 0.1, 0.7)) + 0.12 * smooth(s, 0.8, 1) : lerp(0.1, 0.16, s);
      const dir = V().set(Math.sin(azimuth) * (spec.accident ? 1 : -1), tilt, Math.cos(azimuth)); // 컬럼비아는 다친 왼쪽 날개 쪽에서 본다
      const heat = state.heat;
      const reach = winged ? 2.05 : spec.burnup ? lerp(3.1, 4.4, smooth(state.t, breakAt - 60, breakAt + 60)) : lerp(4.6, 6.4, heat);
      const target = V().set(0, 0, winged ? 0 : -pose.size * (spec.burnup ? lerp(0.1, 0.45, smooth(state.t, breakAt - 60, breakAt + 40)) : lerp(0.2, 0.9, heat))).applyMatrix4(holder.matrix);
      let dist = pose.size * reach * M;
      if (spec.companion && companion) {
        // 캡슐보다 훨씬 큰 본체가 부서질 때까지는 둘을 함께 담고, 그 뒤 캡슐로 다가간다
        const both = 1 - smooth(state.t, companion.at + 4, companion.at + 14);
        target.lerp(companion.group.position.clone().multiplyScalar(0.6).applyMatrix4(holder.matrix), both);
        dist = lerp(dist, companion.size * 2.5 * M, both);
      }
      if (wreck) {
        // 떨어져 나가는 조각이 함께 보이게 조금 물러난다. 부서지기 시작하면 다가갔다가, 흩어지는 조각을 따라 물러난다
        const wider = smooth(state.t, 440, 540), after = smooth(state.t, breakAt - 34, breakAt - 6);
        target.add(V().set(0, 0, -pose.size * 0.55 * wider * (1 - after)).applyMatrix4(holder.matrix).sub(holder.position));
        target.lerp(V().copy(breakup.middle).add(V().copy(breakup.streaks.flow).multiplyScalar(breakup.reach * 0.55)).applyMatrix4(holder.matrix), after);
        if (spec.cutaway) {
          // 왼쪽 날개를 등쪽 바깥에서 들여다본다
          target.copy(wreck.wing.center).applyQuaternion(q).applyMatrix4(holder.matrix);
          const look = V().set(-0.42, 0.34, 0.84).applyQuaternion(q).applyQuaternion(holder.quaternion).normalize();
          return { target, dist: 25 * M, dir: look, up: V().set(0, 1, 0).applyQuaternion(q).applyQuaternion(holder.quaternion), lock: true, fov: 40 };
        }
        breakup.dist = Math.max(pose.size * 1.9, breakup.reach * 3);
        dist = lerp(dist * (1 + 0.6 * wider), breakup.dist * M, after);
      }
      if (breakup && !wreck) {
        // 부서진 뒤: 검은 하늘을 배경으로 옆에서 보다가(지평선은 화면 아래), 위로 올라가 바다로 떨어지는 자취를 내려다본다
        const side = smooth(state.t, breakAt - 25, breakAt + 25), above = smooth(state.t, breakAt + LOOK_DOWN, breakAt + LOOK_DOWN + 34);
        dir.lerp(V().set(-0.86, -0.07, 0.48), side).normalize().lerp(V().set(-0.03, 0.84, -0.52), above).normalize();
        target.lerp(V().copy(breakup.middle).add(V().copy(breakup.streaks.flow).multiplyScalar(breakup.reach * lerp(0.35, 0.9, above))).applyMatrix4(holder.matrix), side);
        breakup.dist = Math.max(pose.size * reach, breakup.reach * lerp(2.7, 3.3, above));
        dist = lerp(dist, breakup.dist * M, side);
      }
      return { target, dist, dir: dir.applyQuaternion(holder.quaternion).normalize(), up: up.clone(), lock: true, fov: 40 };
    },
    noseWorld() { return V().copy(Y).multiplyScalar(winged ? 1 : -1).applyQuaternion(q).applyQuaternion(holder.quaternion).normalize(); },
    upWorld() { return up.clone(); },
    forwardWorld() { return forward.clone(); },
  };
}
