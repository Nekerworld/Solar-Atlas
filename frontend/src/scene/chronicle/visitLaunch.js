// 방문선 발사: launchOf 챕터에서 다음 로켓을 지상 발사대부터 궤도까지 따로 그린다.
// 실제 발사체·발사대·탑재체 모형을 쓰고, 모형이 없거나 노드가 다르면 절차 모형으로 대신한다.
import * as THREE from "three";
import { copyParts, loadChronicleModel, loadLauncherModel, mountVisual } from "./modelAssets";
import { launcherLayout, stationShrouds } from "./bakedMissionAssets";
import { buildLaunchComplex, buildPlume, buildStage, nozzleBoxes, replacePlume } from "./models";
import { boosterPropellant, propellantOf, setPlumeAltitude } from "./plumeStyles";
import { buildLaunchPlan, EARTH_R, siteAt } from "./paths";
import { buildPadRig, padRigOf } from "./padRigs";
import { extendArrays, solarArrays } from "./panelRigs";
import { dressShuttle } from "./shuttleVisuals";
import { VISITS, visitLaunchOf } from "../../data/chronicle/visits";
import { M, V, toV, flameFlicker } from "./stageShared";

const UP = new THREE.Vector3(0, 1, 0);
const DROP_SEC = 14; // 떨어져 나간 부품을 보여 주는 시간
const HANDOVER_SEC = 25; // 궤도 투입 뒤 로켓 꼭대기에서 방문선 자리로 시점을 옮기는 시간
const NOSE = ["fairing", "fairing_L", "fairing_R", "escape_tower", "les"];
const arraysOf = root => (root.userData.solarArrays?.length ? root.userData.solarArrays : root.userData.solarArrays = solarArrays(root)); // 모형을 받기 전에는 비어 있어 다시 찾는다
const VEHICLE_SIZE = { shuttle: 37, soyuz: 10, progress: 10, csm: 11 };

export function createVisitLaunches({ ctx, launchNear, launchFar, installModel, earthSurface, vehicleModel, findNode, ignitionLead, hinge, openFairing, imagery, sun, nearLights, stationModels }) {
  const { mission, labels, camera } = ctx;
  const plans = VISITS[mission.id] ?? {};
  const built = new Map();
  let current = null;

  // 단·부품을 모형에서 떼어 재생 단에 붙인다
  const fitRocket = (state, model) => {
    const { spec, parts } = state;
    model.updateMatrixWorld(true);
    const optional = names => names.filter(name => model.getObjectByName(name));
    const shuttle = spec.rocket === "shuttle";
    if (shuttle) dressShuttle(model, spec.at);
    const layout = shuttle ? { groups: [["booster_0", "booster_1"], ["et", "orbiter"]], jettison: [] }
      : launcherLayout(null, spec.model, parts.length); // 임무 전용 배치는 그 임무의 로켓에만 맞는다
    const nose = shuttle ? [] : optional(NOSE);
    const jettison = layout.jettison.flatMap(({ nodes, sec, after }) => optional(nodes)
      .map(name => ({ name, sec: sec ?? (spec.stages[0].separateSec + (after ?? 0)) })));
    const loose = new Set(jettison.map(item => item.name));
    const groups = layout.groups.map(names => optional(names).filter(name => !loose.has(name)));
    if (groups.length !== parts.length) throw new Error("stage count");
    groups[groups.length - 1].push(...nose.filter(name => !loose.has(name) && !groups.flat().includes(name)));
    if (groups.some(names => !names.length)) throw new Error("empty stage group");
    const visuals = groups.map(names => copyParts(model, names));
    visuals.forEach((visual, i) => {
      const box = new THREE.Box3().setFromObject(visual);
      const part = parts[i];
      part.offset = box.min.y;
      part.length = box.max.y - box.min.y;
      visual.position.y -= box.min.y;
      mountVisual(part.group, visual, [part.plume]);
      // 노즐 위치는 visual 안의 좌표다: 단 바닥에 맞추려고 내린 만큼 불꽃도 내린다
      part.plume = replacePlume(part.group, part.plume, nozzleBoxes(visual, [visual], visual.position.clone()), part.length * 0.6, propellantOf(spec.plume, i));
      part.plume.visible = false;
      part.boosters = [];
    });
    // 궤도에 오르면 따로 그리는 방문선으로 바뀌므로, 로켓에 달린 같은 부분은 그때 감춘다
    const last = parts.at(-1).group;
    state.handover = (shuttle ? ["orbiter"] : ["payload"]).map(name => last.getObjectByName(name)).filter(Boolean);
    for (const { name, sec } of jettison) {
      const node = copyParts(model, [name]).children[0];
      const box = new THREE.Box3().setFromObject(node);
      const direction = box.getCenter(V()).setY(0);
      if (direction.lengthSq() > 1e-4) direction.normalize(); else direction.set(1, 0, 0);
      const fairing = /^fairing/.test(name);
      const booster = /^booster_/.test(name);
      const plume = booster ? replacePlume(node, null, nozzleBoxes(node), 9, boosterPropellant(spec.plume)) : null;
      state.pieces.push({ node, sec, plume, direction, top: box.max.y, rest: node.position.clone(), restQ: node.quaternion.clone(), fairing, tower: /^(les|escape_tower)$/.test(name), hinge: fairing ? hinge(node, direction) : null });
      state.shell.add(node);
    }
    const anchor = model.getObjectByName("payload");
    const top = parts.at(-1).offset + parts.at(-1).length;
    const seat = anchor ? new THREE.Box3().setFromObject(anchor) : null;
    state.payloadY = shuttle ? model.getObjectByName("orbiter").getWorldPosition(V()).y
      : seat && !seat.isEmpty() ? seat.min.y : anchor ? anchor.getWorldPosition(V()).y : top;
    state.height = Math.max(...parts.map(part => part.offset + part.length), ...state.pieces.map(piece => piece.top));
    // 로켓 바닥을 발사점에 맞추므로, 원점이 바닥보다 위에 있는 만큼 발사대를 함께 옮긴다
    state.padLift = -parts[0].offset;
    state.padModel?.position.setY(state.padLift);
  };

  const fitPad = (state, model, key) => {
    const { pad } = state;
    for (const child of pad.children) if (!child.isPoints && !child.isLight) child.visible = false;
    // 왕복선 발사대 원점은 외부 탱크 축에 맞춰져 있다
    if (key === "shuttlePad") model.position.z = -7.12;
    const bounds = new THREE.Box3().setFromObject(model);
    if (!bounds.isEmpty()) state.groundY = padRigOf(key)?.ground ?? Math.min(0, bounds.min.y) - 0.025;
    model.position.y = state.padLift;
    pad.add(model);
    state.padModel = model;
    pad.userData.setGround?.(state.groundY);
    state.rig = buildPadRig(model, key);
    state.swing = state.rig ? [] : (key === "shuttlePad" ? ["orbiter_access_arm", "gox_vent_arm"] : ["support_arm_0", "support_arm_1", "support_arm_2", "support_arm_3"])
      .map(name => model.getObjectByName(name)).filter(Boolean);
  };

  const build = (visitId, spec) => {
    const plan = buildLaunchPlan({ epoch: spec.at, launch: spec }, mission.id);
    const root = new THREE.Group();
    root.visible = false;
    launchNear.add(root);
    const visit = plans[visitId];
    const separates = (!!visit?.vehicle && visit.vehicle !== "agena") || !!visit?.payload;
    const parts = [];
    let y = 0;
    spec.stages.forEach((s, i) => {
      const group = buildStage(s, i, spec.stages.length);
      group.scale.setScalar(M);
      root.add(group);
      // 떨어질 탑재체가 없으면 마지막 단을 끝까지 남긴다
      const sep = i === spec.stages.length - 1 && !separates ? null : plan.sepJd[i] ?? (i === spec.stages.length - 1 ? plan.insertJd : null);
      const length = s.length * (s.shuttle ? 0.3 : 1);
      const part = { group, offset: y, length, index: i, sep, radius: group.userData.radius, boosters: [] };
      part.plume = buildPlume(part.radius * 0.9, s.length * 0.6, propellantOf(spec.plume, i));
      part.plume.visible = false;
      group.add(part.plume);
      for (const node of group.children.slice()) {
        if (node.userData.booster === undefined) continue;
        part.boosters.push(node);
        node.userData.plume = replacePlume(node, null, nozzleBoxes(node), s.length * 0.4, boosterPropellant(spec.plume));
      }
      parts.push(part);
      y += length;
    });
    const height = spec.rocket === "shuttle" ? 56 : y;
    const [plat, plon] = spec.site;
    const tower = Math.abs(plat - 45.9) < 0.6 ? "tulip" : Math.abs(plat - 28.5) < 0.3 && Math.abs(plon + 80.6) < 0.3 ? "lattice" : "gantry";
    const pad = buildLaunchComplex({ stackHeight: height, radius: parts[0].radius, tower, site: spec.site });
    pad.scale.setScalar(M);
    root.add(pad);
    nearLights.push(...pad.userData.lights ?? []);
    const ground = pad.getObjectByName("launch_ground");
    const groundY = ground.position.y;
    ground.scale.setScalar(M);
    ground.visible = false;
    launchFar.add(ground);
    const shell = new THREE.Group();
    shell.scale.setScalar(M);
    root.add(shell);
    const state = { plan, spec, visit, root, parts, pad, ground, groundY, height, shell, pieces: [], handover: [], payloadY: height, padLift: 0, swing: [], cargo: null, lead: ignitionLead(spec.rocket === "soyuz" ? "소유스" : spec.name) };
    state.label = labels.add(spec.name, "craft", "geo", out => (root.visible ? out.copy(current?.center ?? root.position) : null));
    earthSurface.prefetch([spec.site]);
    const shroud = visit?.payload ? stationShrouds[visit.module] : null;
    state.exposed = !!shroud;
    if (spec.model) installModel(loadLauncherModel(spec.model, shroud), model => {
      try { fitRocket(state, model); } catch (error) { console.warn("Chronicle visit launcher model", spec.model, error); }
    });
    if (spec.pad) installModel(loadChronicleModel(spec.pad), model => fitPad(state, model, spec.pad));
    // 스스로 날아가는 모듈: 페어링 속에 실려 있다가 마지막 단에서 떨어져 나온다
    const addCargo = model => {
      const holder = new THREE.Group();
      holder.scale.setScalar(M);
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;
      holder.add(model);
      root.add(holder);
      state.cargo = { holder, size: box.max.y - box.min.y, spread: solarArrays(model) };
    };
    // 정거장 모형은 나중에 바뀔 수 있어(기본 → 실제 모형) 원본이 달라지면 다시 복사한다
    if (visit?.payload === "node") state.syncCargo = () => {
      if (state.cargoModels === stationModels()) return;
      state.cargoModels = stationModels();
      const source = findNode(visit.module);
      if (source && source !== state.cargoSource) {
        state.cargoSource = source;
        state.cargo?.holder.removeFromParent();
        const copy = source.clone();
        copy.position.set(0, 0, 0);
        copy.quaternion.identity();
        copy.traverse(node => { node.visible = true; });
        const wrap = new THREE.Group();
        wrap.add(copy);
        addCargo(wrap);
      }
    };
    else if (visit?.payload) {
      installModel(loadChronicleModel(visit.payload), addCargo);
    }
    built.set(visitId, state);
    return state;
  };

  const hide = () => {
    if (!current) return;
    current.state.root.visible = false;
    current.state.ground.visible = false;
    if (current.vehicle) {
      current.vehicle.visible = false;
      extendArrays(arraysOf(current.vehicle), 1);
    }
    current = null;
  };

  const update = jd => {
    const spec = visitLaunchOf(mission.id, ctx.chapter);
    if (!spec || jd < ctx.chapter.startJd || jd > ctx.chapter.endJd) { hide(); return; }
    const visitId = ctx.chapter.launchOf;
    const state = built.get(visitId) ?? build(visitId, spec);
    if (current && current.state !== state) hide();
    const { plan, parts, pad, root, visit } = state;
    root.visible = true;
    const pos = toV(plan.craft(jd));
    const ahead = toV(plan.craft(jd + 2 / 86400));
    const vel = V().subVectors(ahead, pos);
    const radial = V().copy(pos).normalize();
    const spin = V().copy(UP).cross(pos).multiplyScalar(2 * Math.PI / 86164.1 * 2);
    const groundVel = V().subVectors(vel, spin);
    const age = (jd - plan.t0) * 86400;
    const k = THREE.MathUtils.clamp((age - 12) / 90, 0, 1);
    const nose = V().copy(radial).lerp(groundVel.lengthSq() > 0 ? groundVel.normalize() : radial, k).normalize();
    const padPos = toV(siteAt(...state.spec.site, jd));
    const padUp = V().copy(padPos).normalize();
    const east = V().crossVectors(UP, padUp).normalize();
    const north = V().crossVectors(padUp, east).normalize();
    pad.position.copy(padPos);
    pad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(north, padUp, east));
    const range = camera.position.distanceTo(padPos);
    const nearPad = range < 0.08;
    pad.visible = nearPad;
    const firstSep = parts[0].sep ?? plan.insertJd;
    const lead = state.lead;
    if (nearPad) {
      pad.userData.update?.(age, age >= -lead && jd < firstSep, M, ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360)), lead);
      state.rig?.(age);
      pad.userData.setNight?.(padUp.dot(sun), M, age);
      state.swing.forEach((arm, i) => {
        const start = state.spec.rocket === "shuttle" ? (i ? -15 : -28) : -7 + i * 0.45;
        arm.rotation.y = Math.PI * 0.43 * THREE.MathUtils.smoothstep(age, start, start + 9);
      });
    }
    // 발사장 평지: 위성 영상이 있으면 가까이에서만, 없으면 조금 멀리까지 보인다
    const { ground } = state;
    ground.position.copy(padUp).multiplyScalar(EARTH_R + (state.groundY + state.padLift) * M);
    ground.quaternion.setFromUnitVectors(V().set(0, 0, 1), padUp);
    ground.material.opacity = 1 - THREE.MathUtils.smoothstep(range, imagery() ? 0.00035 : 0.002, imagery() ? 0.0018 : 0.008);
    ground.visible = ground.material.opacity > 0;

    const q = new THREE.Quaternion().setFromUnitVectors(padUp, nose).multiply(pad.quaternion);
    const lowest = parts.find(p => p.sep === null || jd < p.sep);
    const base = (lowest ?? parts.at(-1)).offset;
    const flying = visit?.vehicle && visit.vehicle !== "agena" ? vehicleModel(visit.vehicle, visit.launch, visit.craft) : null;
    const since = (jd - plan.insertJd) * 86400;
    const inserted = since >= 0;
    // 궤도 투입 순간 방문선은 로켓 꼭대기에 있다. 궤적 점까지 천천히 내려오게 해 튀지 않게 한다
    const lift = inserted ? (state.payloadY - parts.at(-1).offset) * (1 - THREE.MathUtils.smootherstep(since, 0, HANDOVER_SEC)) : 0;
    const at = V().copy(pos).addScaledVector(nose, lift * M);
    for (const part of parts) {
      const attached = part.sep === null || jd < part.sep;
      if (attached) {
        part.group.visible = true;
        part.group.position.copy(pos).addScaledVector(nose, (part.offset - base) * M);
        part.group.quaternion.copy(q);
        // 소유스처럼 1단(부스터)과 코어가 함께 타는 발사체는 바로 위 단도 같이 점화
        // (visible이 undefined면 three.js가 그대로 그리므로 반드시 참·거짓으로 만든다)
        const parallel = !!lowest && !!state.spec.stages[lowest.index].parallel && part.index === lowest.index + 1;
        const liquid = state.spec.rocket === "shuttle" ? part.index === 1 : true;
        const start = liquid ? -lead : 0;
        const burning = (part === lowest || parallel) && age >= start && jd < (part.sep ?? plan.insertJd) && !inserted;
        const g = age < 0 ? 0.08 + 0.92 * (1 - (1 - THREE.MathUtils.clamp((age + lead) / lead, 0, 1)) ** 2.2) : 1;
        part.plume.visible = burning;
        if (burning) part.plume.scale.set(g, g * flameFlicker(), g);
        for (const b of part.boosters) {
          b.visible = true;
          const plume = b.userData.plume;
          if (!plume) continue;
          plume.visible = age >= 0 && burning;
          if (plume.visible) plume.scale.set(1, flameFlicker(), 1);
        }
        continue;
      }
      // 분리된 단: 잠깐 뒤로 떨어지다 사라진다
      const gone = (jd - part.sep) * 86400;
      const final = part === parts.at(-1);
      part.plume.visible = false;
      part.group.visible = gone < (final ? HANDOVER_SEC : DROP_SEC);
      if (!part.group.visible) continue;
      if (final) {
        // 마지막 단은 방문선에서 스프링으로 밀려나 천천히 멀어진다
        // 왕복선 외부 탱크는 뒤가 아니라 궤도선 배 쪽으로 떨어진다
        const tank = state.spec.rocket === "shuttle";
        const away = 0.9 * gone + 0.03 * gone * gone;
        part.group.position.copy(at).addScaledVector(nose, (part.offset - state.payloadY - away * (tank ? 0.15 : 1)) * M);
        if (tank) part.group.position.addScaledVector(V().set(0, 0, -1).applyQuaternion(q), away * M);
        part.group.quaternion.copy(q);
      } else {
        const back = 4 * Math.min(1, gone / 1.5) + 1.5 * gone * gone;
        part.group.position.copy(pos).addScaledVector(nose, -(back + (base - part.offset)) * M).addScaledVector(radial, -0.3 * gone * M);
        part.group.quaternion.copy(q);
        part.group.rotateZ(gone * 0.05);
      }
    }
    for (const node of state.handover) node.visible = !inserted || !flying;
    // 부스터·탈출탑·페어링: 로켓 좌표를 따라가다 정해진 시각에 떨어진다
    state.shell.position.copy(pos).addScaledVector(nose, -base * M);
    state.shell.quaternion.copy(q);
    for (const piece of state.pieces) {
      const { node, sec, plume, rest, restQ, direction } = piece;
      const elapsed = age - sec;
      node.visible = elapsed < 8 && !inserted;
      if (!node.visible) continue;
      node.position.copy(rest);
      node.quaternion.copy(restQ);
      if (plume) {
        plume.visible = age >= 0 && elapsed < 0;
        if (plume.visible) plume.scale.set(1, flameFlicker(), 1);
      }
      if (elapsed <= 0) continue;
      if (piece.fairing) openFairing(piece, elapsed);
      else if (piece.tower) node.position.y += 9 * elapsed * elapsed + 4 * elapsed; // 탈출탑은 자체 모터로 앞으로 날아간다
      else node.position.addScaledVector(direction, 3 * elapsed + 0.8 * elapsed * elapsed).setY(rest.y - 2 * elapsed * elapsed);
    }
    // 방문선: 로켓에 실려 있는 동안에도 같은 모형을 쓴다. 전지판은 궤도에 오른 뒤 펼친다
    state.syncCargo?.();
    const cargo = state.cargo;
    const riding = flying && visit.vehicle !== "shuttle" && !state.handover.length;
    const covered = !state.exposed && state.pieces.some(piece => piece.fairing && age < piece.sec);
    const placeCarried = (holder, arrays) => {
      holder.visible = !covered || inserted;
      holder.position.copy(inserted ? at : pos).addScaledVector(nose, inserted ? 0 : (state.payloadY - base) * M);
      holder.quaternion.copy(q);
      const open = THREE.MathUtils.smootherstep(since, 8, 22);
      extendArrays(arrays, open);
    };
    if (cargo) placeCarried(cargo.holder, cargo.spread);
    if (flying) {
      flying.visible = inserted || riding;
      if (flying.visible) {
        if (visit.vehicle === "shuttle") {
          flying.position.copy(at);
          flying.quaternion.copy(q);
        } else {
          placeCarried(flying, riding ? arraysOf(flying) : []);
          // 원점이 기체 중간에 있는 모형은 아래 끝을 접합면에 맞춘다
          flying.userData.seat ??= flying.getObjectByName("service_module") ? 1.39 : flying.getObjectByName("sm") ? 2.85 : 0;
          flying.position.addScaledVector(nose, flying.userData.seat * M);
        }
      }
    }
    setPlumeAltitude((pos.length() - EARTH_R) * 1000);
    // 초점: 붙어 있는 단들의 가운데 → 궤도 투입 뒤에는 방문선
    const attached = parts.filter(p => p.sep === null || jd < p.sep);
    const tops = inserted ? [] : [...state.pieces.filter(piece => age < piece.sec).map(piece => piece.top), cargo || riding ? state.payloadY + (cargo?.size ?? 7) : 0];
    const remain = attached.length ? Math.max(...attached.map(p => p.offset + p.length), ...tops) - base : 0;
    const free = inserted && (flying || cargo);
    const size = flying ? VEHICLE_SIZE[visit.vehicle] ?? 12 : cargo?.size ?? 12;
    const blend = free ? THREE.MathUtils.smootherstep(since, 0, HANDOVER_SEC) : 0;
    const shown = free ? size : remain;
    const center = V().copy(free ? at : pos).addScaledVector(nose, shown * 0.5 * M);
    const lastLength = parts.at(-1).length;
    current = { state, pos, nose, vel, center, padPos, padUp, nearPad, age, vehicle: flying,
      height: free ? THREE.MathUtils.lerp(Math.max(size, lastLength * 0.9), size, blend) : Math.max(8, remain) };
  };

  // 배기가 퍼질 지면과 그림자: 본 임무 대신 지금 올라가는 로켓을 기준으로 한다
  const castShadows = (shadows, plumeGround) => {
    const { state, pos, padPos, padUp, nearPad } = current;
    const { ground, height } = state;
    plumeGround.enabled = ground.visible;
    plumeGround.parent = launchNear;
    plumeGround.fade = 1.5 * M;
    plumeGround.local.setFromNormalAndCoplanarPoint(padUp, ground.position);
    if (!nearPad) return;
    shadows.cast(padPos, ground.position, 0, Math.max(2, height * 0.2) * M, height * 0.34 * M, 0.55, true);
    const onDeck = pos.distanceTo(padPos) < Math.max(3, height * 0.45) * M;
    shadows.cast(pos, onDeck ? padPos : ground.position, EARTH_R, Math.max(0.7, height * 0.085) * M, height * M, 1, true);
  };

  return { update, castShadows, get current() { return current; } };
}
