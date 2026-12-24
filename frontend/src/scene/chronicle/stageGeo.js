import { SHUTTLE_BAY_OPEN, buildHubbleArrays, dressShuttle } from "./shuttleVisuals";
// 지구 중심 세계(geo): 발사 장면·지구–달 비행·지구 중심 굽힌 궤적. 1 = 1000 km
import * as THREE from "three";
import { gmst, jdOf, sampleTrack, sunDirection, trackIndexAt } from "../../utils/missionClock";
import { copyParts, loadChronicleModel, loadLauncherModel, loadISSChronology, mountVisual, prepareISS } from "./modelAssets";
import { launcherLayout, stationShrouds } from "./bakedMissionAssets";
import { buildSatellite } from "./satellites";
import { updatePayloadDeployment } from "./payloadDeployment";
import { loadHerschelPlanck, loadMirAssembly, loadTiangongAssembly, updateMirAssembly, updateTiangongAssembly } from "./bakedModelViews";
import { propellantOf, boosterPropellant, setPlumeAltitude, tickPlumes, plumeGround } from "./plumeStyles";
import { buildContrail, buildVaporCone } from "./launchClouds";
import { loadLuna17, poseLuna17Landing } from "./luna17";
import { loadLaunchPayload } from "./launchPayloadModels";
import { buildLaunchComplex, buildMarker, buildPayload, buildPlume, buildProbe, buildSmoke, buildStage, disposeObject, nozzleBoxes, replacePlume } from "./models";
import { EARTH_R, eclToScene, MOON_R, moonScene, moonSurface, samplePlan, siteAt } from "./paths";
import { falconRecoveryRig } from "./falconRecoveryRig";
import { buildRecoveryOcean } from "./recoveryOcean";
import { buildTouchdown } from "./landingScene";
import { buildCloudField, buildCloudShell } from "./weatherClouds";
import { touchdownOf, visitTouchdowns } from "../../data/chronicle/touchdowns";
import { entryOf } from "../../data/chronicle/entries";
import { buildEntry } from "./entryScene";
import { addSurfaceRegions } from "./surfaceRegions";
import { CSM, csmHalf, csmMiddle, dockingPose, foldLegs, isEngineShot, LM_PORT, SLA_SEAT, STACKED } from "./apolloStack";
import { createMoonwalk, fitLadder } from "./moonwalk";
import { createMoonGround, dustStrength, KNOWN_CRATERS, LM_ASCENT, LM_DESCENT, partsOf, sunlitBeside } from "./moonGround";
import { createGroundShadows } from "./groundShadows";
import { createSkyDome } from "./skyDome";
import { createVisitLaunches } from "./visitLaunch";
import { buildChallengerAccident, buildFoamStrike } from "./accidentScene";
import { CHALLENGER } from "../../data/chronicle/accidents";
import { buildPadRig, padRigOf } from "./padRigs";
import { encounterView } from "./encounters";
import { createFlightMap } from "./flightMap";
import { extendArrays, solarArrays } from "./panelRigs";
import { dockingFace, hasStationDocking, loadDockingStation, stationAttitude } from "./stationDocking";
import { VISITS, visitDistance } from "../../data/chronicle/visits";
import { M, V, toV, ease, trailLines, MOON_SOI, EARTH_SOI, EARTH_MU, MOON_MU, ORIGIN, buildFrameSegments, earthMaterial, atmosphere, shell, flameFlicker, fadeObject } from "./stageShared";

// 페어링 반쪽: 아래쪽 바깥 모서리를 경첩 삼아 꽃잎처럼 바깥으로 젖혀진 뒤(약 1.8초), 떨어져 나간다.
// hinge는 분리 전(부모 좌표) 반쪽의 아래 바깥 모서리. rest·restQ는 분리 전 자세.
const STOWED_STATIONS = new Set(["mir", "salyut-1", "iss"]);
const FAIRING_UP = new THREE.Vector3(0, 1, 0);
function fairingHinge(node, direction) {
  node.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(node);
  const parent = node.parent;
  if (parent) { parent.updateWorldMatrix(true, false); const inv = parent.matrixWorld.clone().invert(); box.applyMatrix4(inv); }
  const c = box.getCenter(new THREE.Vector3());
  const half = Math.abs(direction.x) * (box.max.x - box.min.x) / 2 + Math.abs(direction.z) * (box.max.z - box.min.z) / 2;
  return new THREE.Vector3(c.x, box.min.y, c.z).addScaledVector(direction, half);
}
// 정거장 본체를 발사축(+Y)에 세우고 바닥 가운데를 원점에 놓는 회전과 이동(m)
function launchSeat(payload) {
  const inverse = new THREE.Matrix4();
  payload.updateWorldMatrix(true, true);
  inverse.copy(payload.matrixWorld).invert();
  const boxIn = turn => {
    const box = new THREE.Box3();
    const toSeat = new THREE.Matrix4().makeRotationFromQuaternion(turn).multiply(inverse);
    // 페어링 속에서는 탑재체 자체가 숨겨져 있으므로 그 아래에서부터 보이는 것만 센다
    for (const child of payload.children) child.traverseVisible(node => {
      if (!node.isMesh) return;
      node.geometry.boundingBox ?? node.geometry.computeBoundingBox();
      box.union(node.geometry.boundingBox.clone().applyMatrix4(toSeat.clone().multiply(node.matrixWorld)));
    });
    return box;
  };
  const turn = new THREE.Quaternion();
  let box = boxIn(turn);
  const size = box.getSize(new THREE.Vector3());
  if (size.z > size.y || size.x > size.y) {
    turn.setFromUnitVectors(size.z >= size.x ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), FAIRING_UP);
    box = boxIn(turn);
  }
  if (box.isEmpty()) return { turn, shift: new THREE.Vector3() };
  const middle = box.getCenter(new THREE.Vector3());
  return { turn, shift: new THREE.Vector3(-middle.x, -box.min.y, -middle.z) };
}
function openFairing(piece, elapsed) {
  const { node, rest, direction, hinge } = piece;
  piece.restQ ??= node.quaternion.clone();
  const e = Math.max(0, elapsed);
  const a = Math.min(1, e / 1.8);
  const angle = a * a * (3 - 2 * a) * 1.25;
  const axis = new THREE.Vector3().crossVectors(FAIRING_UP, direction).normalize();
  const turn = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  node.position.copy(rest).sub(hinge).applyQuaternion(turn).add(hinge);
  node.quaternion.copy(turn).multiply(piece.restQ);
  // 다 젖혀진 뒤에는 바깥으로 밀려나며 뒤로 처진다
  const drift = Math.max(0, e - 1.2);
  node.position.addScaledVector(direction, drift * 3.2);
  node.position.y -= drift * drift * 1.2;
}

// 이륙 전 점화: 발사체마다 실제 점화 시점(T-초)에 1단 엔진이 켜지고 불꽃·소리가 이륙 순간까지 커진다.
// 액체 주엔진은 발사대에 묶인 채 정상 추력을 확인하고 놓아 주며, 고체 로켓은 T-0에 점화된다.
const IGNITION_LEADS = [
  [/새턴 V/, 8.9],                  // 점화 시퀀스 T-8.9초
  [/SLS/, 6.36],                    // RS-25 4기 T-6.36초, 고체 부스터 T-0
  [/우주왕복선|STS/, 6.6],          // SSME 3기 T-6.6초, SRB T-0
  [/아리안 5/, 7],                  // 불카인 H0, 부스터 H0+7초에 이륙
  [/아리안/, 3.4],                  // 바이킹 엔진, 약 3.4초 뒤 해제
  [/소유스|보스토크|보스호트|몰니야|스푸트니크|루나 8K72/, 15], // R-7: 예비 단계로 약 15초에 걸쳐 추력 상승
  [/팰컨 헤비/, 6.5],               // 시험비행 중계의 "Side booster ignition" 호출(T-6.5초)에 맞춘 측면 부스터 점화
  [/팰컨|슈퍼 헤비/, 3],
  [/아틀라스 V/, 2.7],              // RD-180
  [/아틀라스/, 2],
  [/델타 IV/, 7],                   // RS-68 T-7초(수소 연소)
  [/H-IIA/, 3],                     // LE-7A
  [/창정|프로톤|타이탄 II |코스모스|은하|사피르|나로|누리/, 2], // 하이퍼골릭·케로신 엔진: 1~3초
  [/레드스톤|주노 I|V-2|고다드|일렉트론/, 2],
  [/타이탄 III|타이탄 IV|델타 II|LVM3|GSLV|PSLV|람다|M-3|M-V|SLV-3|디아망|샤비트|토러스|블랙 애로/, 0], // 고체 부스터가 T-0에 점화
];
const ignitionLeadOf = name => {
  for (const [re, sec] of IGNITION_LEADS) if (re.test(name ?? "")) return Math.max(0.3, sec);
  return 3;
};
const igniteRamp = (age, lead) => {
  const x = Math.min(1, Math.max(0, (age + lead) / lead));
  return 0.08 + 0.92 * (1 - (1 - x) ** 2.2);
};
// 경사로 끝(from, m)에서 굴러 나오는 로버. 찬드라얀 3호는 실제로는 몇 시간 뒤지만 착륙 장면 안에서 보이도록 당겼다
const ROVER_ROLLOUT = { "change-4": { at: "2019-01-03 14:22", from: 3.3 }, "chandrayaan-3": { at: "2023-08-23 12:41", from: 3 } };

export function buildGeoWorld(ctx) {
  const { mission, data, fadeAfter, labels, camera, loader, texture, disposables, stage, craftName, craftColor, makeWorld, orbitDisplay, vec3, addProbe, addCraftIcon, apollo, baked, hardware, hangarLauncher, launcherKey, isSkylab, installModel, apolloCSM, apolloLM } = ctx;
  const PRE_IGNITION = ignitionLeadOf(ctx.mission.lineage?.launcher);
  // 팰컨 헤비: 측면 부스터가 먼저(T-6.5초), 중심 코어는 2초 뒤에 점화한다
  const CORE_IGNITION_DELAY = launcherKey === "falcon_heavy" ? 2 : 0;
  const BOOSTER_PRE_IGNITION = launcherKey === "falcon_heavy";
  // ───────────── geo
  let geo = null;
  if (data.launch || data.cislunar || (data.deep && data.geo)) {
    const w = makeWorld("geo");
    const shadows = createGroundShadows(w, camera, 1000 * M);
    const earthGroup = new THREE.Group();
    const { material: earthMat, surface: earthSurface } = earthMaterial(texture);
    {
      // 지나갈 지역의 상세 타일을 미리 받는다: 발사장 → 귀환지 → 저고도 비행 경로 순
      const points = [stage.launch?.site, stage.cislunar?.launchSite, touchdownOf(mission.id)?.site, ...visitTouchdowns(mission.id).map(([, spec]) => spec.site)].filter(Boolean);
      const latLon = (p, jd) => {
        const g = -gmst(jd);
        const x = p[0] * Math.cos(g) + p[2] * Math.sin(g), z = -p[0] * Math.sin(g) + p[2] * Math.cos(g);
        const r = Math.hypot(p[0], p[1], p[2]);
        return r < EARTH_R * 1.3 ? [Math.asin(p[1] / r) * 180 / Math.PI, Math.atan2(-z, x) * 180 / Math.PI] : null;
      };
      const plan = data.launch;
      if (plan?.craft && Number.isFinite(plan.t0)) {
        const tracks = [plan.craft, ...(plan.spent ?? []).flatMap(part => part.items ?? []).map(item => item.path).filter(Boolean)];
        for (const track of tracks) {
          for (let s = 0; s <= 1200; s += 30) {
            try { const point = latLon(track(plan.t0 + s / 86400), plan.t0 + s / 86400); if (point) points.push(point); } catch { break; }
          }
        }
      }
      earthSurface.prefetch(points);
    }
    const surfaceCamera = V();
    const surfaceSubject = V();
    let regionalEarth = false;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 256, 160), earthMat);
    const atmo = atmosphere(EARTH_R * 1.025);
    earthGroup.add(earth);
    w.far.add(earthGroup, atmo);
    const earthLabel = labels.add("지구", "body", "geo", out => out.set(0, EARTH_R * 1.15, 0));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 128, 80), new THREE.MeshStandardMaterial({ map: texture("assets/8k_moon.jpg"), roughness: 1, metalness: 0 }));
    const lunarSurface = addSurfaceRegions(moon.material, "Moon", texture, 8192);
    const moonGround = createMoonGround(KNOWN_CRATERS[mission.id]);
    moonGround.patch(moon.material);
    w.far.add(moon);
    const moonLabel = labels.add("달", "body", "geo", out => out.copy(moon.position).add(V().set(0, MOON_R * 1.3, 0)));
    const sun = V();
    const UP_AXIS = V().set(0, 1, 0);
    const SHADE = V();
    const moonPos = V();
    const craftPos = V();
    let dockingTarget = null;
    // 정거장 조립 방문: 새로 올라온 방문선(또는 스스로 날아오는 모듈)과 정거장 중심
    let visitFocus = null;
    // 방문선 발사 챕터: 지상의 다음 로켓(발사 → 상승 → 궤도 투입)
    let visitAscent = null;
    let stationSpan = () => 140;
    const stationMiddle = V(); // 정거장 원점에서 조립체 한가운데까지(장면 단위)
    const craftVel = V();
    const tmp = [0, 0, 0];
    let speed = 0;
    let craftLabel;
    let showMoon = !!data.cislunar || (!!data.deep && data.geo);
    const returnPos = V();
    let returnActive = false;
    const returnNose = V();
    const returnSide = V();
    let returnLength = 0;
    let returnFiring = false;
    let returnFraming = 0;
    const returnSites = [];
    const geoMarker = buildMarker(craftColor, 1.3);
    w.far.add(geoMarker);
    w.craftMarkers = [geoMarker];
    // 멀리서 본 지구–달 장면: 모형 대신 KSP식 아이콘
    addCraftIcon?.(w.name, () => flightMap?.craft ?? geoMarker.position);
    const geoOrbit = orbitDisplay(w, craftColor);
    geoOrbit.mark("escape", "⊘ 탈출", "지구 중력권 탈출");
    geoOrbit.mark("moon", "⊙ 달 접근", "달 중력권 진입");
    const moonOrbit = orbitDisplay(w, craftColor);
    moonOrbit.mark("escape", "⊘ 달 탈출", "달 중력권 이탈");
    // 점화 챕터의 궤도 지도(컷 연출이 있는 임무만)
    const flightMap = data.cislunar?.track ? createFlightMap(ctx, w, data.cislunar.track, moon.material.map) : null;
    let moonTrack = null;
    // 지구 중심 굽힌 궤적(다누리·아르테미스·JWST)
    let bakedTrail = null;
    let bakedProbe = null;
    let bakedLabel = null;
    if (data.deep && data.geo) {
      const d = data.deep;
      const pts = d.craft.map(p => eclToScene([p[1], p[2], p[3]]));
      bakedTrail = trailLines(pts, "#6f88b8", craftColor);
      moonTrack = d.bodies.Moon ?? null;
      bakedProbe = addProbe(w);
      if (stage.lagrange) {
        const l2 = buildMarker("#ffd28f", 0.8);
        w.far.add(l2);
        const l2pos = V();
        labels.add("L2", "region", "geo", out => out.copy(l2pos));
        w.onUpdate = (jd) => { toV(eclToScene(sunDirection(jd)), l2pos).multiplyScalar(-1500); l2.position.copy(l2pos); };
      }
    }
    // 발사 무대
    const launchParts = [];
    let launchState = null;
    let accident = null; // 챌린저·컬럼비아 발사 도중의 사고
    const usesLaunch = jd => !!w.updateLaunch && (!ctx.chapter || ctx.chapter.engine === "launch" ||
      (data.lunarStack && jd >= data.lunarStack.from && jd < data.lunarStack.to));
    // 불꽃 추진제: 비행 하드웨어·왕복선·새턴·라이브러리 발사체 순으로 발사체를 정한다
    const plumeLauncher = () => hardware?.launcher ?? ({ "sts-1": "shuttle", hubble: "shuttle", galileo: "shuttle", chandra: "shuttle", "sts-51l-challenger": "shuttle", "sts-107-columbia": "shuttle" }[mission.id])
      ?? (apollo ? "saturn" : launcherKey);
    const styleFor = index => name => propellantOf(plumeLauncher(), index, name);
    let launchOrbiter;
    const launchNear = new THREE.Group();
    const launchFar = new THREE.Group();
    w.near.add(launchNear);
    w.far.add(launchFar);
    let launchLabel = null;
    if (data.launch) {
      const plan = data.launch;
      const spec = stage.launch;
      const stack = new THREE.Group();
      launchNear.add(stack);
      let y = 0;
      const total = spec.stages.length;
      spec.stages.forEach((s, i) => {
        const group = buildStage({ ...s, noFairing: ["capsule", "dragon", "explorer", "none", "vostok", "voskhod"].includes(spec.payload?.kind) }, i, total);
        group.scale.setScalar(M);
        launchNear.add(group);
        // A short hop ends at ground contact; its final stage does not separate.
        const sep = plan.sepJd[i] ?? (i === total - 1 && spec.kind !== "hop" ? plan.insertJd ?? plan.endJd : null);
        const part = { group, offset: y, index: i, sep, length: s.length, radius: group.userData.radius };
        part.plume = buildPlume(part.radius * 0.9, s.length * 0.6, propellantOf(plumeLauncher(), i));
        part.plume.visible = false;
        group.add(part.plume);
        const spent = plan.spent.find(x => x.index === i);
        part.spent = spent?.items ?? [];
        part.boosters = [];
        for (const node of group.children.slice()) {
          if (node.userData.booster === undefined || hardware) continue;
          part.boosters[node.userData.booster] = node;
          node.userData.local = node.position.clone();
          node.userData.plume = replacePlume(node, null, nozzleBoxes(node), s.length * 0.4, boosterPropellant(plumeLauncher()));
        }
        launchParts.push(part);
        y += s.length * (s.shuttle ? 0.3 : 1);
      });
      const sts1 = mission.id === "sts-1";
      const chandra = mission.id === "chandra";
      const sts107 = mission.id === "sts-107-columbia";
      const shuttleKey = {
        "sts-1": "columbiaSts1", hubble: "discovery", galileo: "atlantis", chandra: "columbia_sts93",
        "sts-51l-challenger": "challenger", "sts-107-columbia": "columbia_sts93",
      }[mission.id];
      const columbia = chandra || sts1 || sts107;
      const saturn = apollo && total === 3;
      const stackHeight = apollo && saturn ? 110.64 : shuttleKey ? 56 : y;
      let proceduralPayload = true;
      let saturnRing, escapeTower, orbiter, bayPayload, stowedHubble, hubbleArrays, ius;
      let columbiaStackOffset = 0;
      let chandraTransfer;
      let flightPayload;
      let primaryPayload;
      let missionKick, kickHeight = 0, catalogProbe;
      let launchPayload;
      const launchPayloadSource = loadLaunchPayload(mission.id);
      const alternatePayloads = new Map();
      let stationedObservatories;
      let stationAssembly;
      let cupolaDragon;
      let unityAssembly;
      let shuttleReady = false;
      let padArms = [];
      let padRig = null;
      let padAligned = false;
      let issUpdate;
      let flightVisual;
      let workshopStates;
      let mirAssembly;
      let stowedArrays = null;
      let bakedPadStack;
      let libraryFlight;
      let launcherJettison;
      // STS-93 transfer-orbit evaluation, NASA report 20000032966.
      const chandraRelease = chandra ? jdOf("1999-07-23 11:47") : null;
      const chandraIusSeparation = chandra ? jdOf("1999-07-23 13:49") : null;
      const deployment = chandra ? chandraRelease - 85 / 86400 : mission.id === "hubble"
        ? jdOf(stage.chapters.find(c => c.id === "deploy")?.start ?? "1990-04-25 19:38")
        : plan.t0 + 6.5 / 24;
      let payload = buildPayload(spec.payload, null);
      // GLB가 없는 인공위성은 임무별 절차 모형으로
      if (!hardware?.payload && !baked.probe && !launchPayloadSource) {
        const satellite = buildSatellite(mission.id);
        if (satellite) { mountVisual(payload, satellite); disposables.push(satellite); }
      }
      payload.scale.setScalar(M);
      launchNear.add(payload);
      const payloadOnStack = ["capsule", "dragon", "explorer", "vostok", "voskhod"].includes(spec.payload?.kind);
      const station = stage.launch.dock ? buildPayload({ kind: "station", modules: [["1998", "zarya"], ["1998", "unity"], ["2000", "zvezda"], ["2001", "destiny"], ["2002", "s0"], ["2007", "harmony"], ["2008", "columbus"], ["2008", "kibo"], ["2009", "s6"], ["2010", "tranquility"]] }, null) : null;
      if (station) { station.scale.setScalar(M); launchNear.add(station); }
      let berth = null;
      if (station && hasStationDocking(mission.id)) installModel(loadDockingStation(mission.id).then(loaded => {
        berth = { contact: loaded.contact, outward: loaded.outward };
        return loaded.model;
      }), model => mountVisual(station, model));
      // 발사장: 둔덕·발사대·발사탑·점화 연기
      const [slat, slon] = spec.site;
      const towerKind = spec.tower ?? (stackHeight < 16 ? "none" : Math.abs(slat - 45.9) < 0.6 ? "tulip" : Math.abs(slat - 28.5) < 0.3 && Math.abs(slon + 80.6) < 0.3 ? "lattice" : "gantry");
      const fieldLaunch = mission.id === "goddard";
      const standFeet = [];
      const returningCores = [];
      const deck = V();
      const groundOffset = V();
      const groundNormal = V();
      const groundUp = V().setZ(1);
      const pad = buildLaunchComplex({ stackHeight, radius: launchParts[0].radius, tower: towerKind, naturalGround: fieldLaunch, site: spec.site });
      pad.scale.setScalar(M);
      launchNear.add(pad);
      w.nearLights.push(...pad.userData.lights ?? []);
      const field = pad.getObjectByName("launch_ground");
      let padGroundHeight = field.position.y * M;
      field.scale.setScalar(M);
      field.visible = false;
      // Paint over the globe before the near pass draws the pad and its foundation.
      launchFar.add(field);
      const recoverySites = new Map();
      const towerRecovery = launchParts.some(part => part.spent.some(item => item.facility?.tower));
      let catchHeight = 64.8;
      const catchArms = [];
      for (const part of launchParts) {
        for (const item of part.spent) {
          if (!item.facility) continue;
          if (item.facility.tower) {
            recoverySites.set(item, { holder: pad });
            continue;
          }
          const holder = new THREE.Group();
          holder.scale.setScalar(M);
          holder.visible = false;
          launchNear.add(holder);
          const ocean = item.facility.offshore ? buildRecoveryOcean(item.facility.elevation) : null;
          if (ocean) holder.add(ocean.mesh);
          const smoke = item.part === "booster" && launcherKey === "falcon_heavy" ? buildSmoke(0.24, 1500, true) : null;
          if (smoke) { smoke.points.visible = false; holder.add(smoke.points); }
          const site = { holder, ocean, smoke };
          recoverySites.set(item, site);
          installModel(loadChronicleModel(item.facility.model), model => {
            site.marker = model.getObjectByName("recovery_contact");
            holder.add(model);
          });
        }
      }
      if (baked.pad) installModel(loadChronicleModel(towerRecovery ? "mechazillaRecovery" : baked.pad), model => {
        for (const child of pad.children) {
          if (!child.isPoints && !child.isSprite && !child.isLight) child.visible = false;
        }
        if (!fieldLaunch) {
          // Authored pad elevations are relative to the vehicle attachment point.
          const bounds = new THREE.Box3().setFromObject(model);
          if (!bounds.isEmpty()) {
            const ground = padRigOf(baked.pad, mission.id)?.ground ?? Math.min(0, bounds.min.y) - 0.025;
            padGroundHeight = ground * M;
            pad.userData.setGround?.(ground);
          }
        }
        padAligned = !towerRecovery;
        padRig = buildPadRig(model, baked.pad, mission.id);
        pad.add(model);
        for (const [item, site] of recoverySites) {
          if (!item.facility.tower) continue;
          site.marker = model.getObjectByName("recovery_contact");
          for (const [name, side] of [["chopstick_L", 1], ["chopstick_R", -1]]) {
            const arm = model.getObjectByName(name);
            if (arm) catchArms.push({ arm, base: arm.quaternion.clone(), side });
          }
        }
        if (fieldLaunch) model.traverse(node => {
          if (node.isMesh && /^Ground_shoe/.test(node.name)) standFeet.push(node);
        });
        if (!padRig) padArms = Array.from({ length: 4 }, (_, i) => model.getObjectByName("support_arm_" + i)).filter(Boolean);
      });
      if (mission.id === "tiangong") installModel(loadTiangongAssembly(), model => {
        stationAssembly = mountVisual(payload, model);
      });
      if (baked.flight?.deployed) installModel(loadChronicleModel(baked.flight.deployed), model => {
        cupolaDragon = model;
        model.visible = false;
        payload.add(model);
      });
      if (mission.id === "mir") installModel(loadMirAssembly(), model => {
        mirAssembly = mountVisual(payload, model);
      });
      const shroud = stationShrouds[mission.id];
      if (!hardware && launcherKey) installModel(loadLauncherModel(towerRecovery && launcherKey === "ift5_starship_superheavy"
        ? "superHeavyRecovery" : launcherKey, shroud), model => {
        const layout = launcherLayout(mission.id, launcherKey, total);
        const hardpoint = model.getObjectByName("booster_catch_height");
        if (hardpoint) catchHeight = hardpoint.getWorldPosition(V()).y;
        const missing = layout.groups.flat().filter(name => !model.getObjectByName(name));
        // 재생 단과 GLB 노드가 맞지 않으면 발사대 위 전체 형상만 보여 준다
        if (layout.groups.length !== total || missing.length) {
          console.warn("Chronicle launcher layout mismatch", mission.id, { groups: layout.groups.length, total, missing });
          bakedPadStack = model;
          launchState.stackHeight = new THREE.Box3().setFromObject(model).max.y; // 축소 전(미터)에 잰다
          model.scale.setScalar(M);
          launchNear.add(model);
          return;
        }
        const anchor = model.getObjectByName("payload");
        for (const name of layout.hide) { const node = model.getObjectByName(name); if (node) node.visible = false; }
        const used = new Set([...layout.groups.flat(), ...layout.jettison.flatMap(j => j.nodes), ...layout.hide, ...layout.payload]);
        const attachments = [];
        model.traverse(node => {
          if (!used.has(node.name) && /^(booster_\d+|fairing_[LR]|dragon|hotstage_ring)$/.test(node.name)) attachments.push(node.name);
        });
        // 격납고 모형: 맨 위 노드의 나머지 자식(표식·탈출탑 등)은 모두 맨 윗단에 붙여 함께 난다
        if (hangarLauncher) for (const node of model.children[0]?.children ?? []) {
          if (node.name && node.name !== "payload" && !used.has(node.name) && !attachments.includes(node.name)) attachments.push(node.name);
        }
        // 탑재체 접합면: payload 노드가 없으면 맨 윗단(페어링 제외) 꼭대기
        const topStage = [...layout.groups].reverse().find(names => names.length);
        const stageTop = topStage ? Math.max(...topStage.map(name => new THREE.Box3().setFromObject(model.getObjectByName(name)).max.y)) : null;
        const payloadAnchor = anchor && !layout.onStage ? anchor.getWorldPosition(V()) : V().setY(stageTop ?? new THREE.Box3().setFromObject(model).max.y);
        const stageVisuals = layout.groups.map(names => copyParts(model, names));
        if (launcherKey === "hangar-eve_unity") {
          // 흰 도색이 낮 햇빛에 하얗게 날아가 모양이 안 보인다(재질은 캐시되므로 한 번만 낮춘다)
          model.traverse(({ material }) => {
            if (material?.name !== "Hangar paint" || material.userData.dimmed) return;
            material.color.multiplyScalar(0.62);
            material.userData.dimmed = true;
          });
          const [visual] = stageVisuals;
          const carrier = visual.getObjectByName("VMS_Eve");
          const spaceplane = visual.getObjectByName("VSS_Unity");
          const tail = spaceplane.getObjectByName("feather_tail");
          unityAssembly = {
            carrier, spaceplane, tail, carrierPose: spaceplane.position.clone(),
            flightPose: spaceplane.quaternion.clone(), tailPose: tail.quaternion.clone(),
          };
        }
        const coveredBoosters = [...used].filter(name => /^booster_\d+$/.test(name) && model.getObjectByName(name));
        const dropHolder = index => {
          const holder = launchParts[0].boosters[index];
          if (!holder) return;
          holder.removeFromParent();
          disposeObject(holder);
          delete launchParts[0].boosters[index];
        };
        for (const name of coveredBoosters) dropHolder(Number(name.split("_")[1]));
        // 부스터 수가 다른 파생형(델타 II 7426은 4개): 모형에 짝이 없는 임시 부스터를 치운다
        if (model.getObjectByName("booster_0")) launchParts[0].boosters.forEach((_, index) => {
          if (!model.getObjectByName("booster_" + index)) dropHolder(index);
        });
        const fitted = attachments.map(name => copyParts(model, [name]).children[0]);
        const head = launchParts.at(-1);
        const lower = launchParts[0];
        libraryFlight = { payloadAnchor, builtInPayload: fitted.find(node => node.name === "dragon") };
        const isFalcon = /^(falcon_9(?:_demo2)?|falcon_heavy)$/.test(launcherKey);
        stageVisuals.forEach((visual, i) => {
          const part = launchParts[i];
          // 모형에 따로 없는 단(작은 킥 모터 등)은 바로 아랫단 꼭대기에 둔다
          part.offset = visual.children.length ? Math.min(...visual.children.map(c => c.position.y)) : (launchParts[i - 1]?.offset ?? 0);
          visual.position.y = -part.offset;
          mountVisual(part.group, visual, [part.plume, ...(part.boosters ?? [])]);
          if (isFalcon && i === 0) part.recoveryRig = falconRecoveryRig(visual);
          // 유니티는 노즐 노드가 없어 모선 날개폭으로 불꽃이 잡힌다: 분사구 자리와 지름을 직접 준다
          const boxes = unityAssembly ? [Object.assign(new THREE.Box3(V().set(-0.53, 0, -0.53), V().set(0.53, 0.1, 0.53)), { engine: "" })]
            : nozzleBoxes(visual, [visual], visual.position);
          // 왕복선: 궤도선 주엔진은 SRB와 함께 발사 때부터 탄다
          const orbiterNode = visual.getObjectByName("orbiter");
          if (orbiterNode && i > 0) {
            const shift = V().copy(visual.position).setY(visual.position.y + part.offset - launchParts[0].offset);
            const lowerBoxes = nozzleBoxes(visual, [orbiterNode], shift);
            // 주엔진(SSME)은 발사체별 점화 시점에, SRB는 T-0에 켜지도록 불꽃을 나눈다
            launchParts[0].solidPlume = launchParts[0].plume;
            launchParts[0].plume = replacePlume(launchParts[0].group, null, lowerBoxes, launchParts[0].length * 0.6, "hydrolox");
          }
          part.plume = replacePlume(part.group, part.plume, boxes, part.length * 0.6, styleFor(i));
          part.plume.userData.boxes = boxes;
        });
        for (const node of fitted) {
          const booster = /^booster_(\d+)$/.exec(node.name);
          const index = booster ? Number(booster[1]) : null;
          let holder = index === null ? null : lower.boosters[index];
          if (index !== null && !holder) {
            holder = new THREE.Group();
            lower.group.add(holder);
            lower.boosters[index] = holder;
          }
          if (holder) {
            holder.position.copy(node.position).sub(V().setY(lower.offset));
            holder.userData.local = holder.position.clone();
            node.position.set(0, 0, 0);
            mountVisual(holder, node, [holder.userData.plume]);
            if (isFalcon) holder.userData.recoveryRig = falconRecoveryRig(node);
            holder.userData.plume = replacePlume(holder, holder.userData.plume, nozzleBoxes(holder, [node]), lower.length * 0.4, boosterPropellant(plumeLauncher()));
            continue;
          }
          const part = /^(booster_|hotstage_ring)/.test(node.name) ? lower : head;
          node.position.y -= part.offset;
          part.group.add(node);
        }
        // 단과 따로 떨어지는 부품: 기체 좌표(발사체 원점 = craftPos)를 따라가다 정해진 시각에 바깥으로 밀려난다
        const shell = new THREE.Group();
        shell.scale.setScalar(M);
        launchNear.add(shell);
        const firstSep = plan.sepJd[0] ? (plan.sepJd[0] - plan.t0) * 86400 : spec.flightSec * 0.3;
        const pieces = layout.jettison.flatMap(({ nodes, sec, after }) => nodes.filter(name => model.getObjectByName(name)).map(name => {
          sec ??= firstSep + (after ?? 0);
          const node = copyParts(model, [name]).children[0];
          const out = V().set(node.position.x, 0, node.position.z);
          const direction = out.lengthSq() > 1e-6 ? out.clone().normalize() : V().set(1, 0, 0);
          const hinge = /^fairing/i.test(name) ? fairingHinge(node, direction) : null;
          shell.add(node);
          const plume = /^booster_/.test(name) ? replacePlume(node, null, nozzleBoxes(node), 9, boosterPropellant(plumeLauncher())) : null;
          return { node, sec, plume, rest: node.position.clone(), direction, hinge };
        }));
        launcherJettison = { shell, pieces };
        const fairings = pieces.filter(piece => /fairing/i.test(piece.node.name)).map(piece => piece.sec);
        // 페어링이 갈라지기 시작하는 순간부터 탑재체를 보인다: 그때는 반쪽들이 아직 덮고 있어서,
        // 벌어지는 틈으로 위성이 자연스럽게 드러난다(벌어진 뒤에 띄우면 빈 속이 보이다 갑자기 생긴다)
        if (fairings.length) {
          libraryFlight.fairingSec = Math.min(...fairings);
          launchState.fairingSec = libraryFlight.fairingSec;
          // 전용 비행 데이터가 없는 임무도 페어링 분리 소리를 낼 수 있게 시각을 알린다
          w.fairingJd = plan.t0 + libraryFlight.fairingSec / 86400;
        }
        if (layout.payload.length) {
          const visual = copyParts(model, layout.payload, payloadAnchor);
          // 캡슐에 달린 탈출탑은 위에서 따로 그리므로 캡슐 쪽에서는 뺀다(남겨 두면 떨어져 나간 뒤에도 붙어 있다)
          for (const { nodes } of layout.jettison) for (const name of nodes) visual.getObjectByName(name)?.removeFromParent();
          for (const child of payload.children) child.visible = false;
          if (mission.id === "gemini-8") payload.userData.capsuleNose = new THREE.Box3().setFromObject(visual).max.y;
          payload.add(visual);
        } else if (hangarLauncher) libraryFlight.hideFallback = true; // 탑재체는 페어링 속: 분리 전에는 절차 모형을 숨긴다
        launchState.stackHeight = new THREE.Box3().setFromObject(model).max.y;
        if (libraryFlight.builtInPayload) {
          const dragon = libraryFlight.builtInPayload;
          const independent = dragon.clone();
          independent.position.set(0, 0, 0);
          mountVisual(payload, independent);
          libraryFlight.orbitPayload = independent;
        }
      });
      if (launchPayloadSource && !hardware) installModel(launchPayloadSource, model => {
        launchPayload = mountVisual(payload, model);
      });
      if (!launchPayloadSource && !hardware?.payload && baked.probe && !["curiosity", "perseverance", "mir", "iss"].includes(mission.id)
          && !["crew-dragon-demo2", "inspiration4"].includes(mission.id)) {
        if (baked.flight?.pairedObservatories) {
          installModel(loadHerschelPlanck(), model => {
            stationedObservatories = mountVisual(payload, model);
          });
        } else {
          const base = loadChronicleModel(baked.probe);
          const stowed = baked.flight?.stowed ? loadChronicleModel(baked.flight.stowed) : null;
          installModel(stowed ? Promise.all([base, stowed]).then(([deployed, folded]) => {
            const visual = new THREE.Group();
            visual.name = deployed.name;
            visual.add(deployed, folded);
            return visual;
          }) : base, model => {
            primaryPayload = mountVisual(payload, model);
            if (stowed) flightPayload = model.children;
          });
        }
      }
      for (const [chapter, key] of Object.entries(baked.flight?.orbitChapters ?? {})) {
        installModel(loadChronicleModel(key), model => {
          alternatePayloads.set(chapter, model);
          model.visible = false;
          payload.add(model);
        });
      }
      if (baked.flight?.kick) installModel(loadChronicleModel(baked.flight.kick), model => {
        missionKick = model;
        const box = new THREE.Box3().setFromObject(model);
        if (hardware?.catalogProbe) {
          model.position.y = -box.min.y;
          kickHeight = box.max.y - box.min.y;
        } else model.position.y = -box.max.y;
        payload.add(model);
      });
      if (hardware?.launcher) {
        const sources = [loadChronicleModel(hardware.launcher)];
        if (hardware.catalogProbe) sources.push(buildProbe(mission.id));
        else if (hardware.payload) sources.push(loadChronicleModel(hardware.payload));
        else if (launchPayloadSource) sources.push(launchPayloadSource);
        if (isSkylab) sources.push(...["skylabLoss", "skylabParasol", "skylabDeployed"].map(loadChronicleModel));
        ctx.track(Promise.all(sources)).then(([model, ...payloadModels]) => {
          if (ctx.disposed) { [model, ...payloadModels].forEach(disposeObject); return; }
          disposables.push(model, ...payloadModels);
          const stages = launchParts.map((_, i) => copyParts(model, ["stage" + (i + 1)]));
          const payloadAnchor = model.getObjectByName("payload").getWorldPosition(V());
          payloadAnchor.y += hardware.payloadLift ?? 0;
          const fairing = copyParts(model, ["fairing_L", "fairing_R"]);
          const boosters = Array.from({ length: hardware.boosterCount }, (_, i) => copyParts(model, ["booster_" + i]).children[0]);
          const workshop = isSkylab ? copyParts(model, ["skylab_workshop", "fixed_airlock_shroud"]) : null;
          // Use physical model interfaces for placement. The trajectory's stage table still supplies event times.
          const shell = new THREE.Group();
          launchNear.add(shell);
          shell.scale.setScalar(M);
          shell.add(fairing, ...boosters);
          if (workshop) shell.add(workshop);
          const shells = fairing.children.map((node, i) => { const direction = V().set(i ? -1 : 1, 0, 0); return { node, rest: node.position.clone(), direction, hinge: fairingHinge(node, direction) }; });
          const solids = boosters.map(node => {
            const plume = replacePlume(node, null, nozzleBoxes(node), 13, boosterPropellant(plumeLauncher()));
            return { node, plume, rest: node.position.clone(), direction: V().set(node.position.x, 0, node.position.z).normalize() };
          });
          if (hardware.catalogProbe) {
            catalogProbe = payloadModels[0];
            const bottom = new THREE.Box3().setFromObject(catalogProbe).min.y;
            catalogProbe.children[0].position.y -= bottom;
          }
          if (launchPayloadSource) launchPayload = payloadModels[0];
          const payloadHeight = hardware.payloadRevealAfterFairing || launchPayload
            ? new THREE.Box3().setFromObject(payloadModels[0]).max.y
            : 0;
          flightVisual = { shell, payloadAnchor, payloadHeight, shells, solids, workshop };
          stages.forEach((visual, i) => {
            const part = launchParts[i];
            const anchor = visual.children[0].position.y;
            visual.position.y = -anchor;
            part.offset = anchor;
            mountVisual(part.group, visual, [part.plume]);
            part.plume = replacePlume(part.group, part.plume, nozzleBoxes(visual, [visual], visual.position), part.length * 0.6, styleFor(i));
          });
          launchState.stackHeight = new THREE.Box3().setFromObject(model).max.y;
          if (isSkylab) {
            workshopStates = payloadModels;
            for (const visual of workshopStates) { visual.visible = false; payload.add(visual); }
            for (const fallback of payload.children.filter(c => !workshopStates.includes(c))) fallback.visible = false;
          } else if (hardware.payload || catalogProbe || launchPayload) {
            mountVisual(payload, payloadModels[0], missionKick ? [missionKick] : []);
          }
        }).catch(error => { if (!ctx.disposed) console.warn("Chronicle flight hardware unavailable", error); });
      }
      if (saturn) {
        installModel(loadChronicleModel("saturn"), model => {
          const names = [["stage1"], ["stage2", "interstage12"], ["stage3", "adapter"]];
          const visuals = names.slice(0, total).map((parts, i) => copyParts(model, parts, V().setY(launchParts[i].offset)));
          visuals.forEach((visual, i) => {
            const part = launchParts[i];
            mountVisual(part.group, visual, [part.plume]);
            part.plume = replacePlume(part.group, part.plume, nozzleBoxes(visual, [visual], visual.position), part.length * 0.6, styleFor(i));
          });
          saturnRing = visuals[1].getObjectByName("interstage12");
          if (apollo) {
            escapeTower = copyParts(model, ["les"], V().setY(y));
            launchNear.add(escapeTower);
            escapeTower.scale.setScalar(M);
          }
          if (apolloLM) installModel(apolloLM, lm => {
            const stowed = lm.clone();
            stowed.position.y = 89.94 - launchParts[2].offset;
            for (const [index, axis] of [V().set(1, 0, 0), V().set(0, 0, -1), V().set(-1, 0, 0), V().set(0, 0, 1)].entries()) {
              stowed.getObjectByName("leg_" + index)?.quaternion.setFromAxisAngle(axis, .65);
            }
            visuals[2].add(stowed);
          });
        });
        const fallback = payload.children.slice();
        if (apolloCSM) installModel(apolloCSM, csm => {
          fallback.forEach(child => { child.visible = false; });
          const csmOnStack = csm.clone();
          csmOnStack.position.y = 97.15 - y;
          payload.add(csmOnStack);
          proceduralPayload = false;
        });
      }
      if (shuttleKey) {
        installModel(loadChronicleModel(shuttleKey), model => {
          dressShuttle(model, mission.timelineDate);
          const boosters = copyParts(model, ["booster_0", "booster_1"]);
          const tank = copyParts(model, ["et"], V().setY(launchParts[1].offset));
          const orbiterOrigin = model.getObjectByName("orbiter").getWorldPosition(V()).y;
          orbiter = copyParts(model, ["orbiter"], V().setY(columbia ? orbiterOrigin : 18));
          if (columbia) columbiaStackOffset = orbiterOrigin;
          launchOrbiter = orbiter;
          orbiter.scale.setScalar(M);
          launchNear.add(orbiter);
          for (const holder of launchParts[0].boosters) {
            if (!holder) continue;
            holder.removeFromParent();
            disposeObject(holder);
          }
          launchParts[0].boosters.length = 0;
          mountVisual(launchParts[0].group, boosters, [launchParts[0].plume]);
          mountVisual(launchParts[1].group, tank, [launchParts[1].plume]);
          // 불꽃은 SRB 노즐과 궤도선 주엔진(SSME)에서. SRB가 붙어 있는 동안에는 둘 다 탄다
          const ssme = part => nozzleBoxes(model, [model.getObjectByName("orbiter")], V().setY(-part.offset));
          const srb = nozzleBoxes(model, [model.getObjectByName("booster_0"), model.getObjectByName("booster_1")], V().setY(-launchParts[0].offset));
          // SSME는 T-6.6초에 먼저, SRB는 T-0에 점화한다
          launchParts[0].plume = replacePlume(launchParts[0].group, launchParts[0].plume, ssme(launchParts[0]), launchParts[0].length * 0.6, "hydrolox");
          if (launchParts[0].solidPlume) { launchParts[0].solidPlume.parent?.remove(launchParts[0].solidPlume); }
          launchParts[0].solidPlume = replacePlume(launchParts[0].group, null, srb, launchParts[0].length * 0.6, "solid");
          launchParts[1].plume = replacePlume(launchParts[1].group, launchParts[1].plume, ssme(launchParts[1]), launchParts[1].length * 0.5, "hydrolox");
          shuttleReady = true;
          if (shuttleKey === "challenger") {
            // 사고 장면에서 따로 날아갈 두 부스터
            const solids = ["booster_0", "booster_1"].map(name => {
              const group = new THREE.Group();
              group.add(copyParts(model, [name]));
              return { group, plume: replacePlume(group, null, nozzleBoxes(model, [model.getObjectByName(name)], V()), launchParts[0].length * 0.6, "solid") };
            });
            accident = buildChallengerAccident({ plan, site: spec.site, parent: launchNear, solids });
          } else if (sts107) accident = buildFoamStrike(launchNear);
          bayPayload = orbiter.getObjectByName("orbiter");
          if (shuttleKey === "discovery") installModel(loadChronicleModel("hubble"), hst => {
            stowedHubble = hst;
            hst.position.set(0, 11, .34);
            hubbleArrays = buildHubbleArrays(hst);
            bayPayload.add(hst);
          });
          if (chandra) {
            ius = bayPayload.getObjectByName("ius");
            chandraTransfer = ius.clone();
            chandraTransfer.name = "chronicle-model:chandra_ius_transfer";
            chandraTransfer.position.set(0, 0, 0);
            chandraTransfer.visible = false;
            payload.add(chandraTransfer);
          }
          // STS-107 화물칸에는 찬드라용 상단이 없다
          if (sts107) {
            const upper = bayPayload.getObjectByName("ius");
            if (upper) upper.visible = false;
          }
          if (shuttleKey === "atlantis") installModel(loadChronicleModel("ius"), upper => {
            ius = upper;
            upper.position.set(0, 9.97, .34);
            bayPayload.add(upper);
          });
        });
      }
      if (saturn || isSkylab || shuttleKey) installModel(loadChronicleModel(saturn || isSkylab ? "saturnPad" : sts1 ? "lc39a_sts1" : "shuttlePad"), model => {
        // Keep the existing launch smoke and hide only the procedural pad meshes.
        for (const child of pad.children) if (!child.isPoints && !child.isSprite && !child.isLight) child.visible = false;
        if (shuttleKey) model.position.z = -7.12;
        pad.add(model);
        padArms = (saturn || isSkylab
          ? Array.from({ length: 9 }, (_, i) => "swing_arm_" + i)
          : ["orbiter_access_arm", "gox_vent_arm"])
          .map(name => model.getObjectByName(name)).filter(Boolean);
      });
      if (mission.id === "iss") {
        loadISSChronology().then(chronology => {
          if (ctx.disposed) return;
          installModel(loadChronicleModel("iss"), model => {
            issUpdate = prepareISS(model, chronology);
            model.rotation.set(Math.PI / 2, 0, 0);
            mountVisual(payload, model);
          });
        }).catch(error => { if (!ctx.disposed) console.warn("ISS chronology unavailable", error); });
      }
      const trailPts = samplePlan(plan);
      const trail = trailLines(trailPts.map(p => p.slice(1)), "#7c8db3", craftColor);
      trail.future.visible = trail.past.visible = !spec.prelude;
      // 발사 궤적선도 예측 궤도선처럼, 확대해서 기체가 보이면 흐려져 사라진다
      (w.fadeLines ??= []).push(trail.future, trail.past);
      launchLabel = labels.add(craftName, "craft", "geo", out => out.copy(launchState?.center ?? craftPos)); // 라벨은 남은 기체의 가운데(무게중심 근사)에
      craftLabel = launchLabel;
      const q = new THREE.Quaternion();
      const yAxis = new THREE.Vector3(0, 1, 0);
      const dirV = V();
      // 분리된 단: 분리 순간 자세에서 비행축을 따라 뒤로 처지며(backAccel) 옆으로 밀리고, 멈추지 않고 천천히
      // 계속 텀블링하다가 25~40초에 흐려지며 사라진다. 고체 부스터가 둘 이상 붙은 단(우주왕복선 SRB)은
      // 한 덩어리로 스택 축을 돌면 중앙 탱크를 뚫으므로, 각 부스터를 바깥쪽으로 밀어내고 제자리에서 굴린다
      const SPENT_FADE = [25, 40];
      const spentSolids = part => {
        if (!part.solidNodes) part.solidNodes = ["booster_0", "booster_1"].map(name => part.group.getObjectByName(name)).filter(Boolean)
          .map(node => ({ node, rest: node.position.clone(), restQ: node.quaternion.clone() }));
        return part.solidNodes;
      };
      const restSpent = part => {
        for (const { node, rest, restQ } of part.solidNodes ?? []) { node.position.copy(rest); node.quaternion.copy(restQ); }
      };
      const driftSpent = (part, dt, sideLocal, sideSpeed, backSpeed = null) => {
        dt = Math.max(0, dt);
        if (dt > SPENT_FADE[1]) { part.group.visible = false; restSpent(part); return false; }
        // 각속도가 0에서 약 0.2 rad/s까지 서서히 올라 그대로 유지(180°에서 멈추지 않음)
        const tumble = 0.2 * (dt - 5 * (1 - Math.exp(-dt / 5)));
        const back = (backSpeed ?? 1.5) * dt + (backSpeed == null ? 4.5 * dt * dt : 0);
        part.group.visible = true;
        part.group.position.copy(craftPos)
          .addScaledVector(dirV, (part.offset - back) * M)
          .addScaledVector(V().copy(sideLocal).applyQuaternion(q), (sideSpeed * dt + 0.02 * dt * dt) * M);
        const solids = spentSolids(part);
        part.group.quaternion.copy(q);
        if (solids.length > 1) {
          for (const [i, { node, rest, restQ }] of solids.entries()) {
            const out = V().set(rest.x, 0, rest.z);
            if (out.lengthSq() < 1e-6) out.set(i ? 1 : -1, 0, 0);
            out.normalize();
            node.position.copy(rest).addScaledVector(out, 2.2 * dt + 0.05 * dt * dt);
            const axis = V().crossVectors(yAxis, out).normalize();
            node.quaternion.setFromAxisAngle(axis, tumble).multiply(restQ);
          }
        } else part.group.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V().copy(sideLocal).cross(yAxis).normalize(), tumble));
        part.plume.visible = false;
        if (part.solidPlume) part.solidPlume.visible = false;
        part.boosters?.forEach(b => { if (b.parent === part.group) b.visible = false; });
        fadeAfter(part.group, dt, ...SPENT_FADE);
        return true;
      };
      launchState = { plan, stack, payload, pad, trail, trailPts, stackHeight, station, nose: dirV };
      // ── 방문선: 다른 우주선이 다가와 도킹하거나 모듈을 싣고 와 붙인다
      const visitPlan = VISITS[mission.id] ?? {};
      const vehicles = new Map();
      let visitState = null;
      const vehicleModel = (kind, flight, craft) => {
        const key = craft ?? { agena: "gemini_8_gatv", shuttle: flight?.model ?? "atlantis", soyuz: "soyuz_ms", progress: "progress_ms", dragon: "crew_dragon", csm: "csm" }[kind];
        const id = kind === "shuttle" ? flight?.name ?? kind : key ?? kind; // 셔틀은 비행마다 기체와 표식이 다르다
        if (vehicles.has(id)) return vehicles.get(id);
        const holder = new THREE.Group();
        holder.scale.setScalar(M);
        holder.visible = false;
        launchNear.add(holder);
        vehicles.set(id, holder);
        if (kind !== "agena") holder.add(buildPayload({ kind: "capsule" }, null));
        if (key) installModel(loadChronicleModel(key), model => {
          const visual = kind === "shuttle" ? copyParts(model, ["orbiter"]) : model;
          if (kind === "shuttle") {
            dressShuttle(visual, flight?.at);
            const upper = visual.getObjectByName("ius"); // 컬럼비아 모형의 화물칸에는 찬드라가 실려 있다
            if (upper) upper.visible = false;
            visual.children[0].position.set(0, 0, 0);
            const left = visual.getObjectByName("bay_door_L");
            const right = visual.getObjectByName("bay_door_R");
            if (left) left.rotation.y = -SHUTTLE_BAY_OPEN;
            if (right) right.rotation.y = SHUTTLE_BAY_OPEN;
          }
          if (kind === "agena") holder.userData.dockingNose = new THREE.Box3().setFromObject(visual).max.y;
          // 소유스는 형식마다 길이가 다르다: 원점에서 도킹 면까지를 모형의 dock 노드에서 읽는다
          const face = kind === "soyuz" && visual.getObjectByName("dock");
          if (face) { visual.updateMatrixWorld(true); holder.userData.dockFace = face.getWorldPosition(V()).y; }
          mountVisual(holder, visual);
        });
        return holder;
      };
      if (visitPlan.dock?.vehicle === "agena") vehicleModel("agena");
      // 실제 모형을 받으면 기본 모형은 숨긴 채 남는다. 보이는 쪽에서 먼저 찾아야 숨긴 원통을 움직이지 않는다
      const findNode = name => {
        if (!name) return null;
        const within = root => root.getObjectByName(name) ?? root.getObjectByName("chronicle-model:" + name);
        for (const child of payload.children.slice().reverse()) {
          const found = child.visible && within(child);
          if (found) return found;
        }
        return within(payload) ?? null;
      };
      // 정거장 화면 크기: 지금까지 조립된 만큼의 폭(m). 모듈 두세 개짜리 초기 정거장이 점처럼 보이지 않게 한다
      let spanAt = -Infinity, spanSeen = 0, spanChapter = null, spanGoal = 140, span = null;
      const middleGoal = V(), middle = V();
      stationSpan = () => {
        // 모듈이 늘거나 모형이 바뀌는 것을 1초마다 살피고, 거리는 서서히 맞춘다. 챕터가 바뀌면 바로 맞춘다
        const now = performance.now();
        const follow = 1 - Math.exp(-(now - spanSeen) / 350);
        spanSeen = now;
        const settle = () => {
          stationMiddle.copy(middle.lerp(middleGoal, follow)).applyQuaternion(payload.quaternion).multiplyScalar(M);
          return span += (spanGoal - span) * follow;
        };
        const chapter = ctx.chapter?.id;
        if (now - spanAt < 1000 && chapter === spanChapter) return settle();
        spanAt = now;
        // 가까운 장면은 렌더링 때 배율이 걸리므로 정거장 자체 좌표(m)로 잰다
        const box = new THREE.Box3();
        payload.updateMatrixWorld(true);
        const toLocal = new THREE.Matrix4().copy(payload.matrixWorld).invert();
        const place = new THREE.Matrix4();
        payload.traverseVisible(o => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.union(o.geometry.boundingBox.clone().applyMatrix4(place.multiplyMatrices(toLocal, o.matrixWorld)));
        });
        // 정거장은 원점 한쪽으로 자라므로 조립체 한가운데를 보고, 그 둘레가 화면에 들어오게 한다
        if (!box.isEmpty()) {
          box.getCenter(middleGoal);
          spanGoal = THREE.MathUtils.clamp(box.getSize(V()).length() * 0.62, 22, 140);
        }
        if (span === null || chapter !== spanChapter) { middle.copy(middleGoal); span = spanGoal; }
        spanChapter = chapter;
        return settle();
      };
      // 정거장 원점에서 축 방향 앞 끝(도킹 포트)까지의 거리(m). 옆으로 붙은 망원경·전지판은 뺀다
      const dockingReach = axis => {
        const along = V().fromArray(axis).normalize();
        payload.updateMatrixWorld(true);
        const toLocal = new THREE.Matrix4().copy(payload.matrixWorld).invert();
        let far = 0;
        payload.traverseVisible(o => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const box = o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, o.matrixWorld));
          const center = box.getCenter(V());
          const depth = center.dot(along);
          if (center.addScaledVector(along, -depth).length() > 0.6) return;
          far = Math.max(far, depth + box.getSize(V()).dot(V().set(Math.abs(along.x), Math.abs(along.y), Math.abs(along.z))) / 2);
        });
        return far || 8;
      };
      const endVisit = () => {
        dockingTarget = null;
        visitFocus = null;
        if (!visitState) return;
        if (visitState.node && visitState.rest) {
          visitState.node.position.copy(visitState.rest);
          // 도착 전으로 되감았을 때만 다시 숨긴다(도착한 뒤에는 조립 연표대로 남는다)
          if (ctx.currentJd < visitState.startJd) for (const object of visitState.shown) object.visible = false;
        }
        if (visitState.vehicle) visitState.vehicle.visible = false;
        visitState = null;
      };
      const updateVisits = jd => {
        const visit = ctx.chapter && visitPlan[ctx.chapter.id];
        if (!visit || visit.mode === "berthed" || !payload.visible || jd < ctx.chapter.startJd || jd > ctx.chapter.endJd) { endVisit(); return; }
        if (visitState && (visitState.chapter !== ctx.chapter.id || visitState.models !== payload.children.length || (visitState.node && !visitState.node.parent))) endVisit();
        if (!visitState) {
          const node = findNode(visit.module);
          visitState = { chapter: ctx.chapter.id, startJd: ctx.chapter.startJd, models: payload.children.length, shown: new Set(), placed: null, node, rest: node ? node.position.clone() : null, port: findNode(visit.port), vehicle: visit.vehicle ? vehicleModel(visit.vehicle, visit.launch, visit.craft) : null };
        }
        const f = (jd - ctx.chapter.startJd) / Math.max(1e-9, ctx.chapter.endJd - ctx.chapter.startJd);
        const docking = visit.vehicle === "agena";
        const finalApproach = docking
          ? THREE.MathUtils.clamp((ctx.chapter.eventJd - jd) * 960, 0, 1) : 0;
        const { module: dm, vehicle: dv } = docking
          ? { module: 0, vehicle: finalApproach * 24 } : visitDistance(visit, f);
        payload.updateMatrixWorld(true);
        const center = payload.getWorldPosition(V());
        const { node, rest, port, vehicle } = visitState;
        // 붙는 자리(세계 좌표)와 바깥쪽 방향
        let anchor;
        // 조립 연표가 그사이 모듈을 옮겼으면 그 자리를 새 도착점으로 삼는다
        if (node && visitState.placed && !node.position.equals(visitState.placed)) rest.copy(node.position);
        if (node) { node.position.copy(rest); node.updateMatrixWorld(true); anchor = node.getWorldPosition(V()); }
        else if (port) anchor = port.getWorldPosition(V());
        else anchor = center.clone();
        let dir = V().subVectors(anchor, center);
        if (dir.lengthSq() < 1e-16) dir = V().fromArray(visit.axis ?? [0, 1, 0]).applyQuaternion(payload.getWorldQuaternion(new THREE.Quaternion()));
        dir.normalize();
        if (node && dm > 0) {
          const moved = node.parent.worldToLocal(anchor.clone().addScaledVector(dir, dm * M));
          node.position.copy(moved);
        }
        // 조립 연표가 도킹 날짜 전이라 숨긴 모듈도 날아오는 동안에는 보여 준다
        if (node) {
          visitState.placed = (visitState.placed ?? V()).copy(node.position);
          for (let object = node; object && object !== payload; object = object.parent) {
            if (!object.visible) { object.visible = true; visitState.shown.add(object); }
          }
        }
        if (vehicle) {
          let standoff = { shuttle: 16, soyuz: 4, progress: 4, csm: 6, agena: 5, dragon: 4 }[visit.vehicle] ?? 5;
          const dockFace = vehicle.userData.dockFace ?? 5.81; // 소유스 원점에서 도킹 면까지(m)
          // 기존 모듈에 붙는 방문(port): 모듈 중심이 아니라 접근 방향 쪽 끝까지(모듈 상자를 그 방향으로 투영)
          let portReach = 0;
          if (!node && port) {
            const box = new THREE.Box3().setFromObject(port);
            for (let c = 0; c < 8; c++) {
              const corner = V().set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z);
              portReach = Math.max(portReach, corner.sub(anchor).dot(dir) / M);
            }
            // 태양 전지판처럼 옆으로 뻗은 부분 때문에 과하게 멀어지지 않게
            portReach = Math.min(portReach, 20);
            // 모형에 포트 노드가 있으면 접합면끼리 정확히 맞댄다
            if (visit.vehicle === "soyuz") for (const child of port.children) {
              if (!/^port_/.test(child.name)) continue;
              const out = child.getWorldPosition(V()).sub(anchor).divideScalar(M);
              const along = out.dot(dir);
              if (along > 0 && out.addScaledVector(dir, -along).length() < 1.5) { portReach = along; standoff = dockFace; }
            }
          }
          let axisReach = 8;
          const nose = { soyuz: dockFace, csm: 7.26 }[visit.vehicle]; // 모형 원점에서 도킹 면까지(m)
          if (!node && !port && visit.axis && nose) {
            axisReach = visitState.axisReach ??= dockingReach(visit.axis);
            standoff = nose;
          }
          const reach = node ? new THREE.Box3().setFromObject(node).getSize(V()).length() / M * 0.35 : port ? portReach : visit.axis ? axisReach : 0;
          vehicle.visible = true;
          const mountDistance = docking
            ? (payload.userData.capsuleNose ?? 4) + (vehicle.userData.dockingNose ?? 4)
            : standoff + reach;
          vehicle.position.copy(anchor).addScaledVector(dir, (dv + mountDistance) * M);
          if (visit.vehicle === "agena") dockingTarget = vehicle.position;
          // 셔틀은 화물칸(+Z)을, 나머지는 기수(+Y)를 정거장 쪽으로
          vehicle.quaternion.setFromUnitVectors(visit.vehicle === "shuttle" ? V().set(0, 0, 1) : V().set(0, 1, 0), dir.clone().negate());
        }
        // 접근하는 기체와 도킹 표적을 모두 화면에 둔다.
        const arriving = vehicle ?? (node && dm > 0 ? node.getWorldPosition(V()) : null);
        visitFocus = arriving && !docking ? { at: vehicle ? vehicle.position.clone() : arriving, center, size: vehicle ? { shuttle: 37, soyuz: 10, progress: 10, dragon: 9, csm: 11 }[visit.vehicle] ?? 10 : 14 } : null;
        // 붙어 있는 동안에는 정거장 전체를 보여 준다(0 = 방문선 쪽, 1 = 정거장 전체)
        const step = THREE.MathUtils.smoothstep;
        if (visitFocus) visitFocus.whole = visit.mode === "undock" ? 1 - step(f, 0.28, 0.4)
          : step(f, 0.56, 0.68) * (visit.depart ? 1 - step(f, 0.76, 0.84) : 1);
      };
      const visitLaunches = createVisitLaunches({ ctx, launchNear, launchFar, installModel, earthSurface, vehicleModel, findNode,
        ignitionLead: ignitionLeadOf, hinge: fairingHinge, openFairing, imagery: () => regionalEarth, sun, nearLights: w.nearLights, stationModels: () => payload.children.length });
      const rocketName = mission.lineage?.launcher;
      // 발사 구름: 상승 비행운(대기 중 1단·부스터 배기)과 음속 돌파 응결 원뿔
      const firstBurnSec = ((plan.sepJd[0] ?? plan.insertJd ?? plan.endJd) - plan.t0) * 86400;
      const secondBurnSec = plan.sepJd[1] ? (plan.sepJd[1] - plan.t0) * 86400 : firstBurnSec;
      const contrail = spec.kind === "hop" ? null : buildContrail({
        craftAt: sec => toV(plan.craft(plan.t0 + sec / 86400)),
        altitudeAt: sec => (toV(plan.craft(plan.t0 + sec / 86400)).length() - EARTH_R) * 1000,
        emitters: sec => {
          if (sec < firstBurnSec) return [...new Set([propellantOf(plumeLauncher(), 0), boosterPropellant(plumeLauncher())])];
          if (sec < secondBurnSec) return [propellantOf(plumeLauncher(), 1)];
          return [];
        },
        maxSec: shuttleKey === "challenger" ? CHALLENGER.breakup : Math.min(240, Math.max(30, secondBurnSec)),
        step: shuttleKey === "challenger" ? 0.1 : 0.5,
      });
      if (contrail) launchNear.add(contrail.points);
      const vapor = spec.kind === "hop" ? null : buildVaporCone();
      if (vapor) launchNear.add(vapor.mesh);
      w.updateLaunch = jd => {
        const t0 = plan.t0;
        // 발사 전에는 탑재체 대신 발사체 이름을 띄운다
        if (rocketName) { const text = jd < t0 ? rocketName : craftName; if (launchLabel.el.textContent !== text) launchLabel.el.textContent = text; }
        toV(plan.craft(jd), craftPos);
        const ahead = toV(plan.craft(jd + 2 / 86400));
        craftVel.subVectors(ahead, craftPos);
        speed = craftVel.length() * 1000 / 2;
        const radial = V().copy(craftPos).normalize();
        // 자세는 지면 기준 속도로: 지구 자전 속도(동쪽 약 0.4 km/s)를 빼고, 처음 12초는 수직 상승
        const spin = V().set(0, 1, 0).cross(craftPos).multiplyScalar(2 * Math.PI / 86164.1 * 2);
        const groundVel = V().subVectors(craftVel, spin);
        const groundSpeed = groundVel.length() * 1e6 / 2; // m/s
        const age = (jd - t0) * 86400;
        const k = Math.min(1, Math.max(0, (age - 12) / 90));
        dirV.copy(radial).lerp(groundVel.lengthSq() > 0 ? groundVel.normalize() : radial, k).normalize();
        q.setFromUnitVectors(yAxis, dirV);
        // 발사장 지면: 지구와 함께 회전
        const [lat, lon] = spec.site;
        const padPos = toV(siteAt(lat, lon, jd));
        const padUp = V().copy(padPos).normalize();
        pad.position.copy(padPos);
        // 발사탑과 연기가 카메라(동쪽)에서 옆으로 보이도록: X=북쪽, Y=연직, Z=동쪽
        const east = V().crossVectors(yAxis, padUp).normalize();
        const north = V().crossVectors(padUp, east).normalize();
        pad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(north, padUp, east));
        if (saturn || isSkylab || shuttleKey || fieldLaunch || padAligned) q.setFromUnitVectors(padUp, dirV).multiply(pad.quaternion);
        const fieldLanding = fieldLaunch && jd >= plan.endJd;
        if (fieldLanding) q.multiply(new THREE.Quaternion().setFromAxisAngle(V().setZ(1), Math.PI / 2));
        const near = camera.position.distanceTo(padPos) < 0.08;
        pad.visible = near;
        if (near) {
          const age = (jd - t0) * 86400;
          const firstSep = launchParts[0].sep ?? plan.insertJd ?? plan.endJd;
          pad.userData.update?.(age, jd >= t0 - PRE_IGNITION / 86400 && jd < firstSep, M, ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360)), PRE_IGNITION);
          padRig?.(age);
          pad.userData.setNight?.(padUp.dot(sun), M, age);
          padArms.forEach((arm, i) => {
            const start = shuttleKey ? (i ? -15 : -28) : -7 + i * .45;
            arm.rotation.y = Math.PI * .43 * ease(THREE.MathUtils.clamp((age - start) / 9, 0, 1));
          });
        }
        if (unityAssembly) {
          const { carrier, spaceplane, tail, carrierPose, flightPose, tailPose } = unityAssembly;
          const released = age >= 0;
          carrier.visible = !released;
          spaceplane.position.copy(carrierPose);
          spaceplane.quaternion.copy(flightPose);
          tail.quaternion.copy(tailPose);
          if (released) {
            // 기수(+Z)를 진행 방향(+Y)으로 세워 오른 뒤, 정점 무렵부터는 배를 아래로 한 수평 자세로 떨어진다
            const powered = ease(THREE.MathUtils.clamp(age / 6, 0, 1));
            const level = ease(THREE.MathUtils.clamp((age - 96) / 40, 0, 1));
            spaceplane.position.set(0, 6 * powered * (1 - level), 0); // 분사구가 단 밑면에 오도록
            spaceplane.rotateX(-Math.PI / 2 * powered);
            const nose = north.clone().addScaledVector(radial, -0.1).normalize();
            const wing = V().crossVectors(radial, nose).normalize();
            const belly = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wing, V().crossVectors(nose, wing), nose));
            spaceplane.quaternion.slerp(q.clone().invert().multiply(belly), level);
            const feather = ease(THREE.MathUtils.clamp((age - 96) / 14, 0, 1))
              * (1 - ease(THREE.MathUtils.clamp((age - 390) / 30, 0, 1)));
            tail.rotateX(-Math.PI / 3 * feather);
          } else {
            q.copy(pad.quaternion);
          }
        }
        returnActive = false;
        returnFiring = false;
        returnFraming = 0;
        returnSites.length = 0;
        for (const [item, site] of recoverySites) {
          if (!item.facility.tower) site.holder.visible = false;
        }
        for (const { arm, base, side } of catchArms) {
          arm.quaternion.copy(base);
          arm.rotateY(side * THREE.MathUtils.degToRad(48));
        }
        returningCores.length = 0;
        if (accident) for (const name of ["booster_0", "booster_1"]) { const node = launchParts[0].group.getObjectByName(name); if (node) node.visible = true; }
        for (const part of launchParts) {
          const attached = part.sep === null || jd < part.sep;
          const lowest = launchParts.find(p => p.sep === null || jd < p.sep) === part;
          const cutoff = spec.stages[part.index].cutoffSec;
          const burnEnd = spec.kind === "orbit" ? Math.min(part.sep ?? plan.insertJd, t0 + (cutoff ?? Infinity) / 86400) : t0 + (spec.stages[0].burnSec ?? spec.flightSec * 0.25) / 86400;
          const ignition = hardware?.ignition?.[part.index] ??
            (part.index === 0 ? hardware?.coreIgnitionSec : hardware?.upperIgnitionSec);
          const upper = part.index === total - 1;
          const coast = upper && hardware?.upperCoast;
          const firing = age >= (ignition ?? 0) &&
            (!coast || age < coast[0] || age >= coast[1]) &&
            (age < ((upper ? hardware?.upperCutoffSec : hardware?.coreCutoffSec) ?? Infinity));
          // 점화 시퀀스: 1단은 발사체별 실제 시점에 점화해 불꽃이 점점 커진다(발사대에 묶인 채 추력을 올린다)
          const coreLead = PRE_IGNITION - CORE_IGNITION_DELAY;
          const preIgnite = part.index === 0 && !(ignition > 0) && age >= -coreLead && age < 0;
          part.plume.visible = attached && lowest && (jd >= t0 || preIgnite) && jd < burnEnd && (firing || preIgnite);
          if (part.plume.visible) {
            const g = age < 0 ? igniteRamp(age, part.index === 0 ? coreLead : PRE_IGNITION) : 1;
            part.plume.scale.set(g, g * flameFlicker(), g);
          }
          if (part.solidPlume) {
            part.solidPlume.visible = part.plume.visible && age >= 0;
            if (part.solidPlume.visible) part.solidPlume.scale.set(1, flameFlicker(), 1);
          }
          if (attached) {
            part.recoveryRig?.();
            fadeObject(part.group, 1);
            restSpent(part);
            part.group.visible = jd < plan.endJd || spec.kind !== "orbit";
            part.group.position.copy(craftPos).add(V().set(0, part.offset * M, 0).applyQuaternion(q));
            if (fieldLanding) part.group.position.addScaledVector(radial, 0.07 * M);
            part.group.quaternion.copy(q);
            part.boosters?.forEach(b => {
              fadeObject(b, 1);
              b.visible = true;
              // Attached boosters have their own burn window; detached recoveries are updated below.
              const plume = b.userData.plume;
              const cutoff = spec.stages[part.index].boosterCutoffSec ?? Infinity;
              if (plume) {
                plume.visible = age >= (BOOSTER_PRE_IGNITION ? -PRE_IGNITION : 0) && age < cutoff && (part.sep == null || jd < part.sep);
                const g = age < 0 ? igniteRamp(age, PRE_IGNITION) : 1;
                if (plume.visible) plume.scale.set(g, g * flameFlicker(), g);
              }
              b.userData.recoveryRig?.();
              if (b.parent !== part.group) {
                part.group.add(b);
                b.position.copy(b.userData.local);
                b.quaternion.identity();
                b.scale.setScalar(1);
              }
            });
            continue;
          }
          // 분리된 단
          let shown = false;
          part.boosters?.forEach(b => { b.visible = false; });
          for (const item of part.spent) {
            const end = item.land ?? item.fade;
            if (jd > end + (item.land ? 0.004 : 0)) continue;
            const pos = toV(item.path(Math.min(jd, end)));
            const recovery = item.pose?.(jd);
            const nose = recovery && toV(recovery.nose);
            const sinceSeparation = (jd - part.sep) * 86400;
            const untilTouchdown = item.land ? (item.land - jd) * 86400 : Infinity;
            const site = recoverySites.get(item);
            const landingBlend = 1 - THREE.MathUtils.smootherstep(untilTouchdown, 0, 18);
            if (site) {
              const tower = item.facility.tower;
              const surface = toV(siteAt(...item.target, jd));
              const up = surface.clone().normalize();
              const holder = site.holder;
              if (!tower) {
                const east = V().crossVectors(yAxis, up).normalize();
                const north = V().crossVectors(up, east).normalize();
                holder.position.copy(surface).addScaledVector(up, item.facility.elevation * M);
                holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(north, up, east));
                holder.visible = untilTouchdown < 120 && camera.position.distanceTo(surface) < 0.12;
              } else {
                const closure = 1 - THREE.MathUtils.smootherstep(untilTouchdown, 0, 7);
                for (const { arm, base, side } of catchArms) {
                  arm.quaternion.copy(base);
                  arm.rotateY(side * THREE.MathUtils.degToRad(THREE.MathUtils.lerp(48, 22, closure)));
                }
              }
              const contact = site.marker?.getWorldPosition(V()) ?? (tower
                ? holder.localToWorld(V().set(3.6, 74.33, -2)) : holder.position.clone());
              if (tower) contact.addScaledVector(up, -catchHeight * M);
              if (untilTouchdown <= 0) {
                pos.copy(contact);
                nose.copy(up);
              } else {
                const altitude = Math.max(0, pos.length() - EARTH_R);
                const approach = item.part === "booster" ? 0 : 1 - THREE.MathUtils.smootherstep(untilTouchdown, 4, 24);
                pos.lerp(surface.clone().addScaledVector(up, altitude), approach);
                pos.addScaledVector(contact.clone().sub(surface), landingBlend);
              }
              if (site.smoke) {
                // 착지 16초 전, 착륙 점화 직후부터 연기가 피어올라 착지 순간 패드를 덮는다
                const elapsed = 16 - untilTouchdown;
                site.smoke.points.visible = elapsed >= 0 && elapsed < 55;
                if (site.smoke.points.visible) {
                  const pxScale = ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360));
                  site.smoke.update(elapsed - 1.2, M, pxScale);
                }
              }
              if (untilTouchdown < 120) {
                const view = tower ? V().set(-0.28, 0, -1).applyQuaternion(holder.quaternion) : null;
                returnSites.push({ contact, tower, view });
              }
            }
            if (recovery) {
              if (item.part === "booster") {
                const outward = (item.index === 0 ? -1 : 1) * 12 * M;
                const fade = THREE.MathUtils.smootherstep(untilTouchdown, 28, 73);
                pos.addScaledVector(toV(plan.plane.normal), outward * fade);
              }
              returningCores.push(pos);
              if (!returnActive) {
                returnFraming = 1 - THREE.MathUtils.smootherstep(untilTouchdown, 4, 32);
                returnPos.copy(pos);
                returnNose.copy(nose);
                returnSide.copy(toV(plan.plane.normal));
                returnLength = part.length;
                returnFiring = recovery.firing;
                returnActive = true;
              }
            }
            const o = item.part === "booster" ? part.boosters[item.index] : part.group;
            if (item.land) fadeObject(o, 1);
            else if (item.part === "booster") fadeAfter(o, (jd - end) * 86400, -25, 0);
            if (item.part === "booster") {
              launchNear.add(o);
              o.visible = true;
              o.scale.setScalar(M);
              o.position.copy(pos);
              o.quaternion.setFromUnitVectors(yAxis, nose);
              o.userData.plume.visible = recovery.firing;
              if (recovery.firing) o.userData.plume.scale.set(1, flameFlicker(), 1);
              o.userData.recoveryRig?.(sinceSeparation, untilTouchdown);
            } else if (!item.land) {
              shown = driftSpent(part, (jd - part.sep) * 86400, V().set(1, 0, 0), 0.25);
            } else {
              part.group.visible = true;
              part.group.position.copy(pos);
              part.group.quaternion.setFromUnitVectors(yAxis, nose);
              if (item.facility?.tower) part.group.quaternion.slerp(pad.quaternion, landingBlend);
              part.plume.visible = recovery.firing;
              part.recoveryRig?.(sinceSeparation, untilTouchdown);
              part.boosters?.forEach(b => { if (b.parent === part.group) b.visible = false; });
              shown = true;
            }
          }
          // 우주왕복선 외부 연료탱크도 단 분리와 같은 방식: 궤도선 반대쪽(탱크 배 쪽)으로 밀려나며 계속 텀블링하고 흐려진다
          if (!shown && shuttleKey && part.sep && part === launchParts.at(-1) && jd >= part.sep) {
            shown = driftSpent(part, (jd - part.sep) * 86400, V().set(0, 0, -1), 1.2, 0.6);
          }
          if (!shown) part.group.visible = false;
        }
        launchState.firing = launchParts.some(p => p.plume.visible) && jd >= t0 - PRE_IGNITION / 86400;
        launchState.throttle = age < 0 ? igniteRamp(age, PRE_IGNITION) : 1;
        // 고도가 오르면 불꽃이 부풀고 연기·충격파가 사라진다
        const altKm = (craftPos.length() - EARTH_R) * 1000;
        setPlumeAltitude(altKm);
        const pxScale = ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360));
        if (contrail) {
          contrail.points.visible = age > 0 && age < 900;
          if (contrail.points.visible) contrail.update(age, pad.position, M, pxScale, V().copy(pad.position).normalize().dot(sun));
        }
        if (vapor) {
          vapor.update(age > 0 ? groundSpeed : 0, altKm, performance.now() / 1000);
          if (vapor.mesh.visible) {
            const height = launchState.stackHeight ?? 40;
            const radius = Math.max(3, (launchParts[0].radius ?? 2) * 1.5);
            vapor.mesh.position.copy(craftPos).addScaledVector(dirV, height * 0.68 * M);
            vapor.mesh.quaternion.copy(q);
            vapor.mesh.scale.set(radius * M, height * 0.4 * M, radius * M);
          }
        }
        tickPlumes(performance.now() / 1000);
        // 카메라 중심: 아래 단이 떨어지면 남은 기체의 가운데로 옮긴다(부드럽게)
        {
          const lowestAttached = launchParts.find(p => p.sep === null || jd < p.sep);
          const top = launchState.stackHeight;
          const bottom = lowestAttached ? lowestAttached.offset : top;
          const columbiaVisible = columbia && shuttleReady;
          const visibleBottom = columbiaVisible ? (lowestAttached?.index === 1 ? columbiaStackOffset : 0) : bottom;
          const exposedPayload = flightVisual?.payloadHeight > 0 && age >= hardware.fairingSec;
          const attachedKick = catalogProbe && age < hardware.spacecraftReleaseSec ? kickHeight : 0;
          const payloadHeight = (flightVisual?.payloadHeight ?? 0) + attachedKick;
          const visibleTop = columbiaVisible && !lowestAttached ? 37.24 : exposedPayload
            ? flightVisual.payloadAnchor.y + payloadHeight : top;
          const want = lowestAttached || columbiaVisible ? (visibleBottom + visibleTop) / 2
            : exposedPayload ? payloadHeight / 2 : 0;
          const remain = lowestAttached || columbiaVisible ? Math.max(4, visibleTop - visibleBottom)
            : exposedPayload ? payloadHeight : null;
          const releasedPayload = exposedPayload && !lowestAttached;
          launchState.centerOff = launchState.centerOff === undefined || jd < t0 || releasedPayload
            ? want : launchState.centerOff + (want - launchState.centerOff) * 0.06;
          launchState.remain = remain;
          launchState.catalogPayloadHeight = catalogProbe && exposedPayload ? payloadHeight : 0;
          launchState.center = V().copy(craftPos).add(V().set(0, launchState.centerOff * M, 0).applyQuaternion(q));
        }
        if (saturnRing) saturnRing.visible = age < 192.3;
        if (escapeTower) {
          escapeTower.visible = age < 197.9;
          escapeTower.position.copy(craftPos).add(V().setY(y * M).applyQuaternion(q));
          escapeTower.quaternion.copy(q);
        }
        if (orbiter) {
          const deploying = jd >= deployment;
          const onStack = columbia ? jd < (launchParts.at(-1).sep ?? plan.endJd) : age < 510;
          orbiter.visible = sts1 || sts107 || jd < deployment + 0.06;
          orbiter.position.copy(craftPos).add(V().setY(onStack ? (columbia ? columbiaStackOffset : 18) * M : 0).applyQuaternion(q));
          orbiter.quaternion.copy(q);
          // 탱크 분리 뒤 자세 전환을 한순간에 하지 않고 30초에 걸쳐 돌린다
          if (age >= 510) orbiter.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(yAxis, Math.PI * .32 * THREE.MathUtils.smootherstep(age, 510, 540)));
          const progress = Math.min(1, Math.max(0, (jd - deployment) * 86400 / 85));
          const angle = deploying ? SHUTTLE_BAY_OPEN * ease(progress) : 0;
          const left = orbiter.getObjectByName("bay_door_L");
          const right = orbiter.getObjectByName("bay_door_R");
          if (left) left.rotation.y = -angle;
          if (right) right.rotation.y = angle;
          const arm = orbiter.getObjectByName("rms_shoulder_pitch");
          if (arm && !sts107) arm.rotation.x = -1.18 * ease(progress);
          const lift = Math.max(0, (progress - .5) * 2);
          if (stowedHubble) {
            const released = (jd - deployment) * 86400 - 85;
            stowedHubble.position.z = .34 + lift * 5;
            const parent = released < 0 ? bayPayload : payload;
            if (stowedHubble.parent !== parent) {
              parent.add(stowedHubble);
              for (const child of payload.children) if (child !== stowedHubble) child.visible = false;
            }
            if (released >= 0) stowedHubble.position.set(0, -6.63, 0);
            else stowedHubble.position.y = 11;
            hubbleArrays(ease(Math.max(0, Math.min(1, (released - 12) / 50))));
          }
          if (ius) {
            ius.position.z = (chandra ? 0 : .34) + lift * 5;
            ius.visible = jd < deployment + 85 / 86400;
          }
        }
        // 탑재체
        const lastSep = launchParts.at(-1).sep;
        const free = lastSep !== null && jd >= lastSep;
        const decayed = spec.decay && jd > jdOf(spec.decay) + 0.02;
        geoMarker.userData.gone = !!decayed;
        payload.visible = !decayed && (payloadOnStack || free || spec.kind !== "orbit") && spec.payload?.kind !== "none";
        if (shuttleReady) payload.visible = (mission.id === "hubble" ? !!stowedHubble : chandra) && jd >= deployment + 85 / 86400;
        if (cupolaDragon) {
          const cupola = ctx.chapter?.id === "cupola" && free;
          cupolaDragon.visible = cupola;
          if (libraryFlight?.orbitPayload) libraryFlight.orbitPayload.visible = !cupola;
        }
        if (missionKick) missionKick.visible = age < (hardware?.spacecraftReleaseSec ?? baked.flight.cutoff);
        if (catalogProbe) catalogProbe.position.y = missionKick?.visible ? kickHeight : 0;
        if (chandraTransfer) {
          chandraTransfer.visible = jd >= chandraRelease && (jd < chandraIusSeparation || !primaryPayload);
          if (primaryPayload) primaryPayload.visible = jd >= chandraIusSeparation;
        }
        if (flightPayload) {
          const [deployed, folded] = flightPayload;
          deployed.visible = free;
          folded.visible = !free;
        }
        const observatoriesAttached = stationedObservatories && age < 1573;
        if (stationedObservatories) {
          const { herschel, planck, sylda, upper, lower } = stationedObservatories.userData.assembly;
          herschel.position.copy(upper);
          planck.position.copy(lower);
          sylda.visible = age < 1709;
          if (age >= 1663) sylda.position.x = Math.min(9, (age - 1663) * 0.12);
          else sylda.position.x = 0;
          herschel.position.x -= Math.min(14, Math.max(0, age - 1573) * 0.32);
          planck.position.x += Math.min(10, Math.max(0, age - 1709) * 0.36);
        }
        if (!free || (saturn && !proceduralPayload)) payload.position.copy(craftPos).add(V().set(0, (saturn || shuttleKey ? y : stackHeight) * M, 0).applyQuaternion(q));
        else payload.position.copy(craftPos);
        if (orbiter?.visible && payload.visible) payload.position.add(V().set(0, 0, 9 * M).applyQuaternion(orbiter.quaternion));
        payload.quaternion.copy(q);
        if (stowedHubble && payload.visible) {
          const releaseAge = Math.max(0, (jd - deployment) * 86400 - 85);
          payload.quaternion.copy(orbiter.quaternion);
          payload.position.copy(orbiter.position).add(V().set(0, 17.63, 5.34 + Math.min(75, releaseAge * 0.28)).multiplyScalar(M).applyQuaternion(payload.quaternion));
        }
        // Only the launch payload is hidden by an authored pad-only stack.
        if (flightVisual) {
          const { shell, payloadAnchor, shells, solids, workshop } = flightVisual;
          shell.position.copy(craftPos);
          shell.quaternion.copy(q);
          if (free && isSkylab) shell.position.addScaledVector(V().copy(payloadAnchor).applyQuaternion(q), -M);
          for (const [pieces, separation] of [[shells, hardware.fairingSec], [solids, hardware.boosterSec]]) {
            for (const [index, piece] of pieces.entries()) {
              const { node, rest, direction, plume } = piece;
              const when = Array.isArray(separation) ? separation[index] : separation;
              const elapsed = age - (when ?? (lastSep - t0) * 86400);
              const shellPiece = !!piece.hinge;
              node.visible = elapsed < (shellPiece ? 8 : 7);
              if (elapsed > 0) fadeAfter(node, elapsed, shellPiece ? 3 : 1.5, shellPiece ? 8 : 7); else fadeObject(node, 1);
              if (plume) plume.visible = age >= 0 && elapsed < 0;
              if (shellPiece) { openFairing(piece, elapsed); continue; }
              node.position.copy(rest).addScaledVector(direction, Math.max(0, elapsed) * 3.8);
              if (elapsed > 0) node.position.y -= elapsed * 1.9;
            }
          }
          // 고체 부스터만 타는 구간(타이탄 IIIE처럼 코어가 공중 점화)에도 엔진 소리가 나도록
          if (solids.some(s => s.plume?.visible)) launchState.firing = true;
          if (workshop) {
            workshop.visible = age < hardware.fairingSec + 7;
            workshop.getObjectByName("meteoroid_shield").visible = age < hardware.shieldLossSec;
            workshop.getObjectByName("stowed_wing_2").visible = age < hardware.wingLossSec;
            const repair = jdOf("1973-05-26");
            const release = jdOf("1973-06-07");
            const selected = jd < repair ? 0 : jd < release ? 1 : 2;
            workshopStates.forEach((visual, i) => { visual.visible = i === selected; });
            const atm = workshopStates[selected].getObjectByName("atm");
            const motion = THREE.MathUtils.clamp((age - hardware.atmDeploySec) / 90, 0, 1);
            atm.rotation.x = (1 - motion) * Math.PI / 2;
            atm.position.z = -3.35 * motion;
            for (let index = 0; index < 4; index++) {
              atm.getObjectByName("atm_array_" + index).visible = age >= hardware.atmArraysSec;
            }
            payload.visible = !decayed && !workshop.visible;
          } else if (hardware.payload || catalogProbe || launchPayload) {
            payload.visible = !decayed && (!(hardware.payloadRevealAfterFairing || launchPayload) || age >= hardware.fairingSec);
            if (!free) payload.position.copy(craftPos).addScaledVector(V().copy(payloadAnchor).applyQuaternion(q), M);
            const module = payload.getObjectByName("propulsion_module");
            if (module) {
              const elapsed = age - hardware.payloadModuleSec;
              module.visible = elapsed < 7;
              module.position.y = -Math.max(0, elapsed) * 2;
            }
          }
        }
        if (bakedPadStack) {
          // 점화(T-3초)부터는 불꽃을 단 비행 모형으로 바꾼다
          const onPad = age < -PRE_IGNITION;
          bakedPadStack.visible = onPad;
          if (onPad) {
            bakedPadStack.position.copy(pad.position);
            bakedPadStack.quaternion.copy(pad.quaternion);
            launchParts.forEach(part => { part.group.visible = false; });
            payload.visible = false;
          }
        }
        if (launcherJettison) {
          const { shell, pieces } = launcherJettison;
          shell.position.copy(craftPos);
          shell.quaternion.copy(q);
          for (const piece of pieces) {
            const { node, sec, plume, rest, direction } = piece;
            const elapsed = age - sec;
            node.visible = elapsed < 8 && jd < plan.endJd;
            if (elapsed > 0) fadeAfter(node, elapsed, piece.hinge ? 3 : 2, 8); else fadeObject(node, 1);
            if (plume) { plume.visible = age >= 0 && elapsed < 0; if (plume.visible) plume.scale.y = flameFlicker(); }
            if (piece.hinge) { openFairing(piece, elapsed); continue; }
            node.position.copy(rest).addScaledVector(direction, Math.max(0, elapsed) * 3.8);
            if (elapsed > 0) node.position.y -= elapsed * elapsed * 1.2;
          }
        }
        if (libraryFlight && !free) {
          const { builtInPayload, payloadAnchor } = libraryFlight;
          if (builtInPayload || libraryFlight.hideFallback) payload.visible = false;
          else if (payload.visible) payload.position.copy(craftPos).addScaledVector(V().copy(payloadAnchor).applyQuaternion(q), M);
        }
        const modelled = launchPayload || payload.children.some(child => /^chronicle-(model|satellite):/.test(child.name));
        if (modelled && spec.payload?.kind === "none" && !flightVisual) payload.visible = free && !decayed;
        // 페어링이 열리면 그 안의 위성이 윗단 위에 드러난다
        if (libraryFlight && !free && !libraryFlight.builtInPayload && libraryFlight.fairingSec !== undefined && (shroud || age >= libraryFlight.fairingSec)
            && !decayed && (spec.payload?.kind !== "none" || modelled)) {
          payload.visible = true;
          payload.position.copy(craftPos).addScaledVector(V().copy(libraryFlight.payloadAnchor).applyQuaternion(q), M);
        }
        if (launchPayload) {
          launchState.launchPayloadSize = launchPayload.userData.size;
          const exposed = free || age >= (hardware?.fairingSec ?? libraryFlight?.fairingSec ?? Infinity);
          launchState.exposedLaunchPayload = exposed && payload.visible;
        }
        if (spec.payload?.kind === "station") {
          const date = new Date((jd - 2440587.5) * 864e5).toISOString().slice(0, 10);
          const count = (spec.payload.modules ?? []).filter(([dd]) => dd <= date).length;
          if (issUpdate) issUpdate(date);
          else if (mirAssembly) updateMirAssembly(mirAssembly, date);
          else if (stationAssembly) updateTiangongAssembly(stationAssembly, jd, free);
          else if (primaryPayload) primaryPayload.visible = count > 0;
          else if (count !== payload.userData.moduleCount) {
            payload.removeFromParent();
            disposeObject(payload);
            payload = buildPayload(spec.payload, date);
            payload.scale.setScalar(M);
            launchNear.add(payload);
            launchState.payload = payload;
            payload.position.copy(craftPos);
            payload.quaternion.copy(q);
            payload.visible = free;
          }
          // 정거장 본체의 전지판은 궤도에 오른 뒤에 편다
          if (STOWED_STATIONS.has(mission.id)) {
            const since = (jd - (plan.insertJd ?? plan.t0)) * 86400;
            if (since < 30 || stowedArrays) {
              if (stowedArrays?.of !== payload.children.length) {
                const list = solarArrays(payload);
                extendArrays(list, 0);
                stowedArrays = { of: payload.children.length, list, ...launchSeat(payload) };
              }
              const open = THREE.MathUtils.smootherstep(since, 8, 26);
              extendArrays(stowedArrays.list, open);
              // 조립 자세 대신 발사축에 세워 3단 위에 얹고, 전지판을 펴는 동안 조립 자세로 돌아온다
              const turn = new THREE.Quaternion().slerp(stowedArrays.turn, 1 - open);
              payload.position.addScaledVector(V().copy(stowedArrays.shift).applyQuaternion(q), (1 - open) * M);
              payload.quaternion.copy(q).multiply(turn);
              if (since >= 30) stowedArrays = null;
            }
          }
        }
        if (alternatePayloads.size) {
          const active = alternatePayloads.get(ctx.chapter?.id);
          for (const model of alternatePayloads.values()) model.visible = model === active;
          if (primaryPayload) primaryPayload.visible = !active;
          if (active) updatePayloadDeployment(active, ctx.chapter.id, age, jd);
        }
        if (primaryPayload) updatePayloadDeployment(primaryPayload, mission.id, age, jd);
        if (station) {
          const docked = jd >= plan.dock && jd <= plan.undock;
          const approach = jd >= plan.dock - 0.08 && jd < plan.dock;
          station.visible = docked || approach || (jd > plan.undock && jd < plan.undock + 0.03);
          // 멀리서는 빠르게, 닿기 직전에는 천천히 다가간다
          const gap = docked ? 0 : approach ? 4000 * ((plan.dock - jd) / 0.08) ** 1.6 : 3000 * ((jd - plan.undock) / 0.03) ** 1.6;
          launchState.docking = null;
          if (station.visible && berth) {
            // 정거장은 비행 방향을 앞으로 두고, 우주선은 도킹 포트를 마주 본다
            const attitude = stationAttitude(V().set(0, 1, 0).applyQuaternion(q), V().copy(craftPos).normalize());
            const outward = berth.outward.clone().applyQuaternion(attitude);
            const nose = outward.clone().negate();
            payload.quaternion.setFromUnitVectors(V().set(0, 1, 0), nose);
            const contact = payload.position.clone().addScaledVector(nose, (dockingFace(payload, 5.81) + gap) * M);
            station.quaternion.copy(attitude);
            station.position.copy(contact).sub(berth.contact.clone().applyQuaternion(attitude).multiplyScalar(M));
            const minute = 1 / 1440;
            const whole = jd < plan.undock ? THREE.MathUtils.smoothstep(jd, plan.dock + 2 * minute, plan.dock + 9 * minute)
              : 1 - THREE.MathUtils.smoothstep(jd, plan.undock + minute, plan.undock + 7 * minute);
            launchState.docking = { gap, whole, outward, forward: V().set(0, 1, 0).applyQuaternion(attitude), up: V().set(0, 0, -1).applyQuaternion(attitude), middle: station.position.clone().addScaledVector(V().set(0, 1, 0).applyQuaternion(attitude), 8 * M) };
          } else {
            station.position.copy(craftPos).add(V().set(0, (gap + 12) * M, 0).applyQuaternion(q));
            station.quaternion.copy(q);
          }
        }
        visitLaunches.update(jd);
        visitAscent = visitLaunches.current;
        // 같은 발사장에서 다음 로켓이 올라갈 때 본 임무의 발사대가 겹치지 않게 한다
        if (visitAscent) pad.visible = false;
        updateVisits(jd);
        trail.setProgress(trailPts.findLastIndex?.(p => p[0] <= jd) ?? 0);
        launchLabel.visible = payload.visible || jd < (lastSep ?? Infinity);
        if (accident) {
          accident.update(jd, { sun, pxScale, craftPos, quaternion: q });
          if (accident.loose()) {
            // 지지대가 풀린 뒤에는 두 부스터를 사고 장면이 움직인다
            for (const name of ["booster_0", "booster_1"]) { const node = launchParts[0].group.getObjectByName(name); if (node) node.visible = false; }
            if (launchParts[0].solidPlume) launchParts[0].solidPlume.visible = false;
          }
          earthLabel.visible = !(accident.close?.() > 0.2) && !accident.over() && !accident.loose(); // 가까이 볼 때는 글자가 장면을 가린다
          if (!earthLabel.visible) launchLabel.visible = false;
          if (accident.over()) {
            for (const part of launchParts) part.group.visible = false;
            orbiter.visible = payload.visible = launchLabel.visible = false;
            if (vapor) vapor.mesh.visible = false;
            launchState.firing = false;
            craftPos.copy(accident.position);
          }
        }
      };
      w.updateLaunchShadows = () => {
        if (visitAscent) {
          field.visible = false;
          visitLaunches.castShadows(shadows, plumeGround);
          return;
        }
        // The globe's render pass clears depth before nearby models. Draw the
        // local sea with the barge so water can cover the submerged hull.
        for (const { holder, ocean } of recoverySites.values()) {
          if (ocean && holder.visible) ocean.update(holder, camera.position, sun, (ctx.currentJd - plan.t0) * 86400);
        }
        const h = launchState.stackHeight;
        const visibleStack = launchParts.some(part => part.group.visible) || bakedPadStack?.visible || launchOrbiter?.visible;
        const returnGround = boosterFocused();
        const groundAnchor = returnGround ? returnPos : pad.position;
        groundNormal.copy(groundAnchor).normalize();
        field.position.copy(groundNormal).multiplyScalar(returnGround ? EARTH_R : EARTH_R + padGroundHeight);
        field.quaternion.setFromUnitVectors(groundUp, groundNormal);
        const cameraRange = camera.position.distanceTo(field.position);
        const useEarthSurface = returnGround && returnSites.length > 0;
        const showImagery = regionalEarth && !fieldLaunch;
        const opacity = useEarthSurface ? 0 : 1 - THREE.MathUtils.smoothstep(cameraRange,
          showImagery ? 0.00035 : 0.002, showImagery ? 0.0018 : 0.008);
        field.visible = opacity > 0;
        field.material.opacity = opacity;
        const exhaustPosition = returnGround ? returnPos : craftPos;
        plumeGround.enabled = field.visible || exhaustPosition.distanceToSquared(field.position) < 0.03 ** 2;
        plumeGround.parent = launchNear;
        plumeGround.fade = 1.5 * M;
        plumeGround.local.setFromNormalAndCoplanarPoint(groundNormal, field.position);
        const padNearby = !returnGround && pad.visible && cameraRange < Math.max(120, h * 24) * M;
        if (padNearby) {
          deck.copy(pad.position);
          if (fieldLaunch) {
            for (const foot of standFeet) {
              foot.getWorldPosition(groundOffset);
              shadows.cast(groundOffset, field.position, 0, 0.14 * M, 0, 0.9, true);
            }
            shadows.cast(pad.position, field.position, 0, 0.75 * M, 1.7 * M, 0.32, true);
          } else {
            const platform = Math.max(2, h * 0.2) * M;
            shadows.cast(pad.position, field.position, 0, platform, h * 0.34 * M, 0.55, true);
          }
        }
        if (visibleStack || payload.visible) {
          const onDeck = padNearby && craftPos.distanceTo(pad.position) < Math.max(3, h * 0.45) * M;
          const fieldLanding = fieldLaunch && ctx.chapter?.id === "landing";
          const width = fieldLaunch ? (fieldLanding ? 0.44 : 0.26) : Math.max(0.7, h * (visibleStack ? 0.085 : 0.055));
          const height = fieldLanding ? 1.6 : visibleStack ? h : width;
          const overPad = field.visible && !returnGround;
          const ground = onDeck ? deck : overPad ? field.position : ORIGIN;
          shadows.cast(craftPos, ground, EARTH_R, width * M, height * M, 1, overPad || onDeck);
        }
        const width = Math.max(1.2, h * 0.058) * M;
        for (const core of returningCores) {
          if (core.distanceToSquared(craftPos) <= width * width) continue;
          const flat = returnGround && field.visible;
          shadows.cast(core, flat ? field.position : ORIGIN, EARTH_R, width, h * 0.6 * M, 1, flat);
        }
      };
    }
    // 지구–달 무대
    let lander = null;
    let apolloLander = null;
    let extractionStage = null;
    const extractionPanels = [];
    if (data.lunarStack) installModel(loadChronicleModel("saturn"), model => {
      const upper = model.getObjectByName("stage3");
      const adapter = model.getObjectByName("adapter");
      if (!upper || !adapter) return;
      const offset = new THREE.Box3().setFromObject(adapter).min.y;
      if (!Number.isFinite(offset)) return;
      extractionStage = copyParts(model, ["stage3", "adapter"], V().setY(offset));
      extractionStage.visible = false;
      w.near.add(extractionStage);
      const panels = extractionStage.getObjectByName("adapter").children;
      for (const node of panels) {
        const center = new THREE.Box3().setFromObject(node).getCenter(V());
        const direction = center.setY(0).normalize();
        extractionPanels.push({ node, rest: node.position.clone(), direction, hinge: fairingHinge(node, direction) });
      }
    });
    let surfaceRover;
    let luna17;
    let lunaAscentStage;
    let slimRovers;
    let surfaceRelay;
    const landerKey = {
      "luna-16": "luna_16", "surveyor-1": "surveyor_1", "luna-9": "luna_9", "change-3": "change_3", "change-4": "change_4", "chandrayaan-3": "vikram",
      "lunokhod-1": "luna_17", "change-5": "change_5_surface", "change-6": "change_6_surface", slim: "slim_surface",
    }[mission.id];
    let relay = null;
    let lunarRing = null;
    let proximityView = null;
    let lunarProbe;
    const photographing = () => mission.id === "luna-3" && ctx.chapter?.id === "photos";
    const roverShadowPosition = V();
    const cisFar = new THREE.Group();
    w.far.add(cisFar);
    const cisLabels = [];
    // 이글의 엔진 불꽃: 하강 엔진(동력 하강)과 상승 엔진(이륙). 착륙선 추진제는 진공에서 거의 투명하므로 옅게 그린다
    let landerEngines = null;
    let leftBehind = null;
    let moonwalk = null; // 첫 달 산책(우주비행사, 발자국, 성조기)
    const MOONWALK = new Set(["egress", "eva"]);
    // 이글이 서 있거나 나는 자세: 기체 위쪽은 up, 창과 사다리가 있는 앞쪽(+Z)은 나아가는 쪽이다. 착륙하면 앞이 서쪽을 본다
    const eagleAttitude = (up, out) => {
      const x = eagleNormal(data.cislunar.track.eagle);
      x.addScaledVector(up, -x.dot(up)).normalize();
      return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, V().crossVectors(x, up)));
    };
    const addLanderEngines = (holder, model) => {
      const flame = (names, radius) => {
        const nodes = names.map(name => model.getObjectByName(name)).filter(Boolean);
        const plume = nodes.length ? replacePlume(holder, null, nozzleBoxes(holder, nodes).slice(0, 1), 5, "hypergolic") : null;
        return plume && { plume, radius };
      };
      landerEngines = { descent: flame(["engine_descent"]), ascent: flame(["lm_ascent_nozzle_interior"]) };
      // 이륙한 뒤 달에 남는 하강단
      leftBehind = new THREE.Group();
      leftBehind.add(model.clone());
      leftBehind.getObjectByName("lm_ascent").visible = false;
      leftBehind.scale.setScalar(M);
      leftBehind.visible = false;
      w.near.add(leftBehind);
    };
    const poseLanderEngines = (jd, flown) => {
      if (!landerEngines) return;
      const eagle = data.cislunar.track.eagle, since = (jd - eagle.pdi) * 86400;
      const risen = jd >= eagle.liftoff;
      const base = lander.getObjectByName("lm_descent");
      if (base) base.visible = !risen;
      leftBehind.visible = risen && ctx.chapter?.id === "ascent";
      if (leftBehind.visible) {
        leftBehind.position.copy(toV(moonSurface(...stage.cislunar.landingSite, jd)));
        const stand = V().subVectors(leftBehind.position, moonPos).normalize();
        eagleAttitude(stand, leftBehind.quaternion);
        leftBehind.position.addScaledVector(stand, 3.62 * M);
      }
      const { descent, ascent } = landerEngines;
      if (descent) {
        descent.plume.visible = flown?.phase === "descent" && since > 0;
        // 처음 26초는 10% 추력이다
        const power = since < 26 ? 0.45 : 1;
        if (descent.plume.visible) descent.plume.scale.set(power, power * flameFlicker(), power);
      }
      if (ascent) {
        ascent.plume.visible = flown?.phase === "ascent";
        if (ascent.plume.visible) ascent.plume.scale.y = flameFlicker();
      }
    };
    if (data.cislunar) {
      const plan = data.cislunar;
      const segments = buildFrameSegments(plan);
      const moonFrame = new THREE.Group();
      cisFar.add(moonFrame);
      const trails = segments.map(seg => {
        const t = trailLines(seg.points, "#7c8db3", craftColor);
        return { seg, t };
      });
      // 구간 이음매: 앞 구간의 끝과 뒤 구간의 시작에 같은 아이콘을 둔다(달 기준 점은 지금의 달 위치에 붙는다)
      const holder = addProbe(w);
      lunarProbe = holder;
      const cisLabel = labels.add(craftName, "craft", "geo", out => out.copy(craftPos));
      cisLabels.push(cisLabel);
      if (!craftLabel) craftLabel = cisLabel;
      const landerPath = plan.lander ?? (landerKey && plan.mode === "landing" ? plan.craft : null);
      if (landerPath) {
        lander = buildPayload({ kind: "satellite" }, null);
        lander.scale.setScalar(M);
        w.near.add(lander);
        if (landerKey) installModel(landerKey === "luna_17" ? loadLuna17() : loadChronicleModel(landerKey), model => {
          mountVisual(lander, model);
          if (landerKey === "luna_17") luna17 = model;
          if (mission.id === "luna-16") lunaAscentStage = model.getObjectByName("ascent_stage");
          if (mission.id === "slim") slimRovers = ["lev_1", "lev_2"].map(name => {
            const node = model.getObjectByName(name);
            return { node, rest: node.position.clone() };
          });
        });
        const roverKey = { "apollo-17": "apollo_17_lunar_roving_vehicle", "change-4": "yutu_2", "chandrayaan-3": "pragyan" }[mission.id];
        if (roverKey) installModel(loadChronicleModel(roverKey), model => {
          surfaceRover = model;
          model.visible = false;
          model.position.set(6, mission.id === "apollo-17" ? -3.62 : 0, 1);
          if (ROVER_ROLLOUT[mission.id]) model.rotation.y = -Math.PI / 2; // 바퀴는 X로 구르고 경사로는 +Z로 나 있다
          lander.add(model);
        });
        if (apolloLM) installModel(apolloLM.then(model => model.clone()), model => {
          apolloLander = mountVisual(lander, model);
          if (plan.track?.eagle) {
            fitLadder(model);
            addLanderEngines(lander, model);
            moonwalk = createMoonwalk();
            moonwalk.group.visible = false;
            lander.add(moonwalk.group);
            disposables.push(moonwalk.group);
          }
        });
        cisLabels.push(labels.add("착륙선", "craft", "geo", out => (lander.visible && !flightMap?.visible ? out.copy(lander.position) : null)));
      }
      if (plan.relayL2) {
        if (mission.id === "change-4") installModel(loadChronicleModel("queqiao"), model => {
          surfaceRelay = model;
          model.visible = false;
          model.scale.setScalar(M);
          w.near.add(model);
        });
        relay = buildMarker("#9fe7ff", 0.8);
        cisFar.add(relay);
        labels.add("췌차오(L2 중계)", "craft", "geo", out => out.copy(relay.position));
      }
      const ringPts = [];
      for (let i = 0; i <= 128; i++) ringPts.push([Math.cos(i / 128 * Math.PI * 2), 0, Math.sin(i / 128 * Math.PI * 2)]);
      const flash = buildMarker("#fff1c4", 4);
      flash.visible = false;
      cisFar.add(flash);
      // 아폴로 근접 기동: 전환·도킹·추출(extract), 분리(undock), 랑데부 도킹(dock)과, 결합한 채로 하는 점화(mcc2, loi 등).
      // 사령선 중심을 궤적 위에 두고 착륙선을 상대 위치에 놓는다. 간격은 두 모형의 결합면 사이를 잰다(apolloStack.js)
      const VISUAL = 0.00023; // 모형 1 m의 화면 크기. 두 기체에 똑같이 쓴다
      let burnPlumes = null;
      const addBurnPlumes = () => {
        const main = holder.getObjectByName("engine_sps"), quads = [0, 1, 2, 3].map(i => holder.getObjectByName(`rcs_${i}`));
        if (!main || quads.includes(undefined)) return;
        const sps = replacePlume(holder, null, nozzleBoxes(holder, [main]).slice(0, 1), 5, "hypergolic");
        // 뒤쪽으로 뿜는 추력기 넷(묶음마다 하나). 노즐이 작아 불꽃 크기를 줄이고, 선체에 묻히지 않게 바깥으로 조금 뗀다
        const rcs = quads.map(node => {
          const at = holder.worldToLocal(node.getWorldPosition(V()));
          const out = 1 + 0.45 / Math.max(0.1, Math.hypot(at.x, at.z));
          const box = new THREE.Box3().setFromCenterAndSize(at.set(at.x * out, at.y - 0.33, at.z * out), V().set(0.8, 0.02, 0.8));
          const plume = replacePlume(holder, null, [box], 10, "hypergolic");
          plume.children[0].scale.multiplyScalar(0.55);
          return plume;
        });
        burnPlumes = { sps: [sps], rcs };
      };
      // 엔진이 미는 방향: 짧은 수정은 속도가 달라진 방향, 달에서는 나아가는 쪽(귀환)이나 그 반대(궤도 진입)
      const burnNose = new Map();
      const noseOf = (id, jd) => {
        const { track } = plan;
        const burn = track.burns.find(b => b.id === id);
        if (id === "mcc2" || id === "mcc5") {
          if (!burnNose.has(id)) {
            const before = track.state(burn.from).v, after = track.state(burn.to).v;
            burnNose.set(id, V().set(...after.map((x, i) => x - before[i])).normalize());
          }
          return burnNose.get(id).clone();
        }
        const v = track.state(jd).v, u = track.moonVelocity(jd);
        return V().set(v[0] - u[0], v[1] - u[1], v[2] - u[2]).normalize().multiplyScalar(id === "loi" ? -1 : 1);
      };
      const showPlumes = (list, on) => { for (const plume of list) { plume.visible = on; if (on) plume.scale.y = flameFlicker(); } };
      const poseBurn = jd => {
        const { id } = ctx.chapter, burn = plan.track.burns.find(b => b.id === id);
        const nose = noseOf(id, jd), radial = V().subVectors(craftPos, moonPos).normalize();
        holder.quaternion.setFromUnitVectors(V().setY(1), nose);
        holder.position.copy(craftPos).addScaledVector(nose, -csmMiddle * VISUAL);
        const paired = STACKED.has(id) && apolloLander;
        if (paired) {
          // 기수에 착륙선의 위쪽 해치를 맞대고 있다
          lander.scale.setScalar(VISUAL);
          lander.quaternion.setFromUnitVectors(V().setY(1), V().copy(nose).negate());
          lander.position.copy(holder.position).addScaledVector(nose, (CSM.nose + LM_PORT) * VISUAL);
          foldLegs(apolloLander, true);
        }
        if (lander) lander.visible = !!paired;
        const firing = jd >= burn.from && jd < burn.to;
        if (!burnPlumes) addBurnPlumes();
        if (burnPlumes) {
          showPlumes(burnPlumes.sps, firing && id !== "mcc5");
          showPlumes(burnPlumes.rcs, firing && id === "mcc5");
        }
        proximityView = () => {
          // 기체를 옆으로 눕혀 엔진과 불꽃까지 한 화면에 담는다. 달 곁에서는 달을 발밑에, 먼 우주에서는 지구를 뒤에 둔다
          const low = radial.dot(nose) < 0.9 && craftPos.distanceTo(moonPos) < 12;
          const side = V();
          if (low) side.crossVectors(nose, radial).normalize();
          else side.copy(craftPos).normalize().addScaledVector(nose, -craftPos.dot(nose) / craftPos.length()).normalize();
          if (low && side.dot(sun) < 0) side.negate();
          const upward = low ? radial.clone() : V().crossVectors(side, nose).normalize();
          const dir = side.clone().multiplyScalar(0.9).addScaledVector(nose, 0.3).addScaledVector(upward, low ? 0.3 : 0.16).normalize();
          // 착륙선이 앞에 있으면 묶음의 가운데가 앞으로 옮겨 간다. 불꽃이 나올 뒤쪽도 비워 둔다
          return { target: craftPos.clone().addScaledVector(nose, (paired ? 1 : -4) * VISUAL), dist: id === "mcc5" ? 0.024 : 0.031, fov: 25, dir, up: upward, lock: true, probe: true };
        };
      };
      const apolloProximity = jd => {
        const id = ctx.chapter?.id;
        const engineShot = !!plan.track && isEngineShot(ctx.chapter, ctx.shot);
        const active = !!(apolloLander && lander && ["extract", "undock", "dock"].includes(id) && holder.children.length);
        holder.userData.ownAttitude = active || engineShot;
        if (extractionStage) extractionStage.visible = active && id === "extract";
        holder.userData.fixedVisualScale = active || engineShot ? VISUAL : null;
        proximityView = null;
        if (burnPlumes && !engineShot) { showPlumes(burnPlumes.sps, false); showPlumes(burnPlumes.rcs, false); }
        if (engineShot) { poseBurn(jd); return; }
        const descent = apolloLander?.getObjectByName("lm_descent");
        if (!active) {
          if (lander && lander.scale.x !== M) lander.scale.setScalar(M);
          if (apolloLander) foldLegs(apolloLander, false);
          if (descent && !descent.visible && id !== "ascent" && id !== "dock") descent.visible = true;
          return;
        }
        // 근접 기동 중에는 두 기체가 함께 보이도록 가까이서 옆으로 본다(모형은 화면 크기 배율이라 거리와 무관하게 보인다)
        proximityView = () => {
          const f = craftVel.lengthSq() > 0 ? V().copy(craftVel).normalize() : V().set(1, 0, 0);
          const side = V().crossVectors(f, craftPos).normalize();
          const framed = extractionStage?.visible;
          // 분리·도킹에서는 멀어진 착륙선까지 한 화면에 담는다
          const other = framed ? extractionStage.position : lander.position;
          const target = V().copy(craftPos).lerp(other, 0.5);
          const dist = Math.max(framed ? 0.055 : 0.032, craftPos.distanceTo(other) * 3.5);
          return { target, dist, fov: 25, dir: side.multiplyScalar(0.9).addScaledVector(V().copy(craftPos).normalize(), 0.35).normalize(), lock: true, probe: true };
        };
        const pose = dockingPose(mission.id, ctx.chapter, jd);
        const f = craftVel.lengthSq() > 0 ? V().copy(craftVel).normalize() : V().set(1, 0, 0);
        let side = V().crossVectors(f, craftPos).normalize();
        if (side.lengthSq() < 0.5) side = V().set(0, 0, 1);
        const base = new THREE.Quaternion().setFromUnitVectors(V().setY(1), f);
        const qc = new THREE.Quaternion().setFromAxisAngle(side, Math.PI * pose.turn).multiply(base);
        holder.quaternion.copy(qc);
        holder.position.copy(craftPos).addScaledVector(V().setY(1).applyQuaternion(qc), -csmMiddle * VISUAL);
        // 착륙선의 위쪽 해치는 늘 사령선 쪽(+f)을 본다
        const port = V().copy(craftPos).addScaledVector(f, -(csmHalf + pose.gap) * VISUAL);
        lander.scale.setScalar(VISUAL);
        lander.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(f, pose.spin).multiply(base));
        lander.position.copy(port).addScaledVector(f, -LM_PORT * VISUAL);
        foldLegs(apolloLander, pose.stowed);
        lander.visible = true;
        holder.visible = true;
        if (descent) descent.visible = !pose.ascentOnly;
        if (extractionStage?.visible) {
          extractionStage.scale.setScalar(VISUAL);
          extractionStage.quaternion.copy(base);
          extractionStage.position.copy(lander.position).addScaledVector(f, -(SLA_SEAT + pose.out) * VISUAL);
          for (const panel of extractionPanels) {
            openFairing(panel, Math.min(30, pose.open));
            panel.node.visible = pose.open < 20;
          }
        }
      };
      w.updateCislunar = jd => {
        toV(plan.craft(jd), craftPos);
        craftVel.subVectors(toV(plan.craft(jd + 30 / 86400)), craftPos);
        speed = craftVel.length() * 1000 / 30;
        holder.position.copy(craftPos);
        if (mission.id === "luna-3") {
          // 사진을 찍는 동안 카메라가 있는 위쪽(+Y)은 달을, 반대쪽은 태양을 향했다
          holder.userData.ownAttitude = photographing();
          if (photographing()) holder.quaternion.setFromUnitVectors(UP_AXIS, SHADE.subVectors(moonPos, craftPos).normalize());
        }
        const impacted = plan.impactJd && jd > plan.impactJd;
        holder.userData.flightVisible = !impacted;
        holder.visible = !impacted;
        geoMarker.userData.gone = !!impacted;
        flash.visible = !!plan.impactJd && Math.abs(jd - plan.impactJd) < 0.004;
        if (flash.visible) flash.position.copy(toV(plan.craft(plan.impactJd)));
        if (plan.event && jd > plan.event.at && jd < plan.event.at + 0.01) { flash.visible = true; flash.position.copy(craftPos); }
        if (lander) {
          const p = landerPath(jd);
          lander.visible = !!p && (Boolean(plan.lander) || ["landing", "landing-descent", "sampling", "lev-release", "rover"].includes(ctx.chapter?.id));
          if (lunaAscentStage) lunaAscentStage.visible = jd < jdOf("1970-09-21 07:43");
          if (luna17) poseLuna17Landing(luna17, jd);
          if (lander.visible && ctx.chapter?.id === "landing" && mission.id === "slim") {
            lander.visible = jd >= jdOf(stage.cislunar.landing);
          }
          if (lander.visible && !plan.lander) holder.visible = false;
          if (p) {
            lander.position.copy(toV(p));
            if (slimRovers) {
              const separating = ctx.chapter?.id === "lev-release";
              const remaining = Math.max(0, Math.min(5, (plan.landingJd - jd) * 86400));
              if (separating) lander.position.sub(moonPos).setLength(MOON_R + remaining * M).add(moonPos);
              for (const { node, rest } of slimRovers) {
                node.position.copy(rest);
                if (!separating) continue;
                const stowed = V().set(0, -0.65 * (5 - remaining), 0);
                node.position.lerp(stowed, remaining / 5);
              }
            }
            if (landerKey) lander.quaternion.setFromUnitVectors(V().setY(1), V().subVectors(lander.position, moonPos).normalize());
            if (apolloLander) {
              const localUp = V().subVectors(lander.position, moonPos).normalize();
              // 계산한 경로가 있으면 기체는 엔진이 미는 방향으로 기울고, 없으면 늘 서 있다
              const flown = plan.track?.eagle?.state(jd);
              if (flown?.up) localUp.set(...flown.up).normalize();
              if (plan.track?.eagle) eagleAttitude(localUp, lander.quaternion);
              else lander.quaternion.setFromUnitVectors(V().setY(1), localUp);
              lander.position.addScaledVector(localUp, 3.62 * M);
            }
          }
          if (plan.track?.eagle) poseLanderEngines(jd, plan.track.eagle.state(jd));
          if (moonwalk) {
            moonwalk.group.visible = MOONWALK.has(ctx.chapter?.id);
            if (moonwalk.group.visible) {
              moonwalk.update(jd);
              const sunAt = V().copy(sun).applyQuaternion(lander.quaternion.clone().invert());
              for (const person of moonwalk.people) person.lit = sunlitBeside(person.group.position, sunAt);
            }
          }
        }
        const rollout = ROVER_ROLLOUT[mission.id];
        if (surfaceRover) surfaceRover.visible = lander.visible && ["landing", "rover"].includes(ctx.chapter?.id) && jd >= (rollout ? jdOf(rollout.at) : plan.landingJd);
        if (surfaceRover && rollout) surfaceRover.position.set(0, 0, rollout.from + 4 * THREE.MathUtils.smoothstep((jd - jdOf(rollout.at)) * 86400, 0, 180));
        holder.userData.velocity = craftVel;
        apolloProximity(jd);
        if (relay) {
          relay.position.copy(moonPos).add(V().copy(moonPos).normalize().multiplyScalar(64.5));
          if (surfaceRelay) {
            surfaceRelay.visible = ctx.chapter?.id === "relay";
            surfaceRelay.position.copy(relay.position);
          }
        }
        moonFrame.position.copy(moonPos);
        for (const { seg, t } of trails) t.setProgress(seg.times.findLastIndex(x => x <= jd));
      };
      lunarRing = ringPts;
    }
    w.update = jd => {
      geoMarker.userData.gone = false;
      const g = gmst(jd);
      earthGroup.rotation.y = g;
      toV(eclToScene(sunDirection(jd)), sun);
      earthMat.uniforms.sunDir.value.copy(sun);
      atmo.material.uniforms.sunDir.value.copy(sun);
      w.setSun(sun);
      if (moonTrack && data.deep) toV(eclToScene(sampleTrack(moonTrack, jd - data.deep.t0Jd, tmp)), moonPos);
      else toV(moonScene(jd), moonPos);
      moon.position.copy(moonPos);
      // 달 표면 가까이에서는 사진기처럼 노출을 맞춘다: 낮은 해에 비스듬히 비친 땅이 새까맣게 묻히지 않게 한다
      const overMoon = V().subVectors(lander?.visible ? lander.position : craftPos, moonPos);
      const sunHeight = overMoon.dot(sun) / (overMoon.length() || 1);
      const close = sunHeight > 0 ? 1 - THREE.MathUtils.smoothstep(overMoon.length() - MOON_R, 0.02, 0.15) : 0;
      w.sunFar.intensity = 1.6 * (1 + close * (THREE.MathUtils.clamp(0.42 / Math.max(sunHeight, 0.06), 1, 3.2) - 1));
      // 조석 고정: 경도 0이 지구를 향한다
      const x = V().copy(moonPos).negate().normalize();
      const z = V().copy(toV(moonScene(jd + 0.01))).sub(moonPos).cross(x).normalize();
      const yv = V().crossVectors(z, x);
      moon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, yv.negate()));
      moon.visible = showMoon || camera.position.length() > 100;
      moonLabel.visible = moon.visible;
      if (flightMap) earthLabel.visible = ctx.shot?.view !== "map";
      // 발사 구간(발사 챕터)과 그 뒤 구간의 물체는 서로 겹치지 않게 번갈아 보인다
      const launchActive = usesLaunch(jd);
      if (lunarProbe) lunarProbe.userData.flightVisible = !launchActive;
      launchNear.visible = launchFar.visible = launchActive;
      if (launchLabel && !launchActive) launchLabel.visible = false;
      if (launchActive) { craftLabel = launchLabel; w.updateLaunch(jd); }
      cisFar.visible = !launchActive;
      if (lander && launchActive) lander.visible = false;
      if (leftBehind && ctx.chapter?.id !== "ascent") leftBehind.visible = false;
      if (extractionStage && launchActive) extractionStage.visible = false;
      if (surfaceRelay && launchActive) surfaceRelay.visible = false;
      for (const item of cisLabels) item.visible = !launchActive;
      if (w.updateCislunar && !launchActive) {
        craftLabel = cisLabels.find(l => l.kind === "craft") ?? craftLabel;
        w.updateCislunar(jd);
      }
      if (bakedTrail) bakedTrail.future.visible = bakedTrail.past.visible = !launchActive;
      if (bakedTrail && !launchActive) {
        const d = data.deep;
        const day = jd - d.t0Jd;
        toV(eclToScene(sampleTrack(d.craft, day, tmp)), craftPos);
        craftVel.subVectors(toV(eclToScene(sampleTrack(d.craft, day + 0.01, [0, 0, 0]))), craftPos);
        speed = craftVel.length() * 1000 / 864;
        bakedProbe.position.copy(craftPos);
        bakedProbe.userData.velocity = craftVel;
        if (mission.id === "jwst") { // 햇빛 가리개(-Y)는 늘 태양을 향한다
          bakedProbe.userData.ownAttitude = true;
          bakedProbe.quaternion.setFromUnitVectors(UP_AXIS, SHADE.copy(sun).negate());
        }
        bakedTrail.setProgress(trackIndexAt(d.craft, day));
        if (!bakedLabel) bakedLabel = labels.add(craftName, "craft", "geo", out => out.copy(craftPos));
        craftLabel = bakedLabel;
      }
      if (bakedLabel) bakedLabel.visible = !launchActive;
      ctx.updateProbeHardware?.(jd);
      w.onUpdate?.(jd);
      // 예측 궤도: 지구 중력권(약 92만 km) 안은 지구, 달 중력권(6.6만 km) 안은 달 기준
      const craftAt = launchActive ? data.launch.craft
        : w.updateCislunar ? data.cislunar.craft
          : bakedTrail ? (j => eclToScene(sampleTrack(data.deep.craft, j - data.deep.t0Jd, [0, 0, 0]))) : null;
      const moonAt = j => (moonTrack && data.deep ? eclToScene(sampleTrack(moonTrack, j - data.deep.t0Jd, [0, 0, 0])) : moonScene(j));
      const hidden = !craftAt || (geoMarker.userData.gone ?? false);
      let orbitState = null;
      if (!hidden) {
        const hs = launchActive ? 1 : 30;
        const a = craftAt(jd - hs / 86400);
        const b = craftAt(jd + hs / 86400);
        const vel = [(b[0] - a[0]) / (2 * hs), (b[1] - a[1]) / (2 * hs), (b[2] - a[2]) / (2 * hs)];
        const rel = V().subVectors(craftPos, moonPos);
        const inMoon = (showMoon || !!data.cislunar) && !launchActive && rel.length() < MOON_SOI;
        if (inMoon) {
          const ma = moonAt(jd - hs / 86400);
          const mb = moonAt(jd + hs / 86400);
          const mv = [(mb[0] - ma[0]) / (2 * hs), (mb[1] - ma[1]) / (2 * hs), (mb[2] - ma[2]) / (2 * hs)];
          orbitState = moonOrbit.update(vec3(rel), [vel[0] - mv[0], vel[1] - mv[1], vel[2] - mv[2]], MOON_MU, { minR: MOON_R, maxR: MOON_SOI }, moonPos);
          geoOrbit.hide();
        } else if (craftPos.length() < EARTH_SOI) {
          const lunar = (showMoon || !!data.cislunar) && !launchActive;
          orbitState = geoOrbit.update(vec3(craftPos), vel, EARTH_MU, { minR: EARTH_R, maxR: EARTH_SOI }, ORIGIN,
            lunar ? (point, t) => {
              const m = moonAt(jd + t / 86400);
              return Math.hypot(point[0] - m[0], point[1] - m[1], point[2] - m[2]) < MOON_SOI ? "moon" : null;
            } : null);
          moonOrbit.hide();
        } else { geoOrbit.hide(); moonOrbit.hide(); }
      } else { geoOrbit.hide(); moonOrbit.hide(); }
      void orbitState;
      if (flightMap) {
        flightMap.update(jd, ctx.shot?.view === "map");
      }
      geoMarker.position.copy(craftPos);
      geoMarker.visible = (craftLabel?.visible ?? true) && !geoMarker.userData.gone;
      if (flightMap?.visible) {
        geoOrbit.hide();
        moonOrbit.hide();
        // 지도는 겹치지 않는 자리에 큰 이름을 따로 단다
        for (const item of [craftLabel, moonLabel]) if (item) item.visible = false;
      }
    };
    // 달 중력권 안(계산한 경로가 있는 임무): 수치를 모두 달 기준으로 낸다. 착륙과 이륙 챕터에서는 이글을 본다
    const EAGLE_CHAPTERS = new Set(["pdi", "landing", "egress", "eva", "ascent"]);
    const lunarSubject = () => {
      const track = data.cislunar?.track, jd = ctx.currentJd;
      if (!track?.covers(jd) || usesLaunch(jd)) return null;
      const flown = EAGLE_CHAPTERS.has(ctx.chapter?.id) ? track.eagle?.state(jd) : null;
      const { r, v } = flown ?? track.state(jd), m = moonScene(jd), u = track.moonVelocity(jd);
      const at = V().set(r[0] - m[0], r[1] - m[1], r[2] - m[2]);
      if (at.length() > MOON_SOI) return null;
      const move = V().set(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
      // 이글의 속도는 땅에 대한 속도다: 달의 자전(적도에서 초속 4.6 m)을 빼야 착륙했을 때 0이 된다
      if (flown) {
        const a = toV(moonScene(jd - 60 / 86400)).normalize(), b = toV(moonScene(jd + 60 / 86400)).normalize();
        move.sub(V().crossVectors(a, b).divideScalar(120).cross(at));
      }
      return { flown, at, move, km: Math.max(0, (at.length() - MOON_R) * 1000), upward: flown?.up ? V().set(...flown.up).normalize() : null };
    };
    const lunarReadout = ({ flown, at, move, km }) => {
      const rows = [["보는 기체", flown ? "이글" : "컬럼비아"], ["고도", flown?.phase === "ground" ? "달 표면" : km < 10 ? `${Math.round(km * 1000).toLocaleString()} m` : kmText(km)]];
      if (flown?.phase === "ground") return [...rows, ["속도(달 기준)", "0 m/s"], ["수직 속도", "0 m/s"]];
      const speedNow = move.length() * 1000, up = V().copy(at).normalize();
      rows.push(["속도(달 기준)", speedText(speedNow)], ["수직 속도", speedText(move.dot(up) * 1000)]);
      if (flown?.phase === "descent") {
        const site = toV(moonSurface(...stage.cislunar.landingSite, ctx.currentJd)).sub(moonPos).normalize();
        const left = Math.acos(Math.min(1, site.dot(up))) * MOON_R * 1000;
        rows.push(["착륙 지점까지", left < 1 ? `${Math.round(left * 1000)} m` : left < 10 ? `${left.toFixed(1)} km` : kmText(left)]);
      } else if (flown?.phase !== "ascent") {
        const energy = move.lengthSq() / 2 - MOON_MU / at.length();
        const h = V().crossVectors(at, move).length(), p = h * h / MOON_MU, e = Math.sqrt(Math.max(0, 1 + 2 * energy * p / MOON_MU));
        const low = (p / (1 + e) - MOON_R) * 1000;
        if (low > 0) rows.push(["가장 낮은 곳", kmText(low)]);
        if (e < 1) rows.push(["가장 높은 곳", kmText((p / (1 - e) - MOON_R) * 1000)]);
      }
      return rows;
    };
    // 고도계: 발사(지구 저고도)와 달 착륙 때만
    w.altitude = () => {
      if (boosterFocused()) return { body: "지구", km: Math.max(0, (returnPos.length() - EARTH_R) * 1000), air: 100, reach: 3000 };
      const near = lunarSubject();
      if (near) return near.km < 3000 ? { body: "달", km: near.km, air: 0, reach: 3000 } : null;
      if (lander?.visible) {
        const km = (lander.position.distanceTo(moonPos) - MOON_R) * 1000;
        return km < 3000 ? { body: "달", km: Math.max(0, km), air: 0, reach: 3000 } : null;
      }
      const km = (craftPos.length() - EARTH_R) * 1000;
      return km < 3000 ? { body: "지구", km: Math.max(0, km), air: 100, reach: 3000 } : null;
    };
    // 주요 발사장의 지표 해발 고도(m): 지구를 매끈한 구로 그리므로 지표 고도는 여기서 뺀다
    const SITE_ELEVATION = [[28.5, -80.6, 3], [45.9, 63.3, 90], [34.7, -120.6, 112], [62.9, 40.6, 130], [40.9, 100.3, 1000],
      [28.2, 102.0, 1830], [30.4, 131.0, 20], [5.2, -52.8, 10], [34.4, 127.5, 20], [13.7, 80.2, 10], [26.0, -97.2, 2], [19.6, 110.9, 5], [51.9, 128.3, 180]];
    const siteElevationKm = (() => {
      const [lat, lon] = stage.launch?.site ?? [];
      const hit = lat === undefined ? null : SITE_ELEVATION.find(([a, b]) => Math.abs(a - lat) < 1 && Math.abs(b - lon) < 1);
      return (hit?.[2] ?? 0) / 1000;
    })();
    const kmText = km => (Math.abs(km) < 10 ? `${km.toFixed(2)} km` : `${Math.round(km).toLocaleString()} km`);
    const speedText = v => (Math.abs(v) < 5 ? `${Math.round(v * 1000).toLocaleString()} m/s` : `${v.toFixed(2)} km/s`);
    const periodText = sec => (sec < 3 * 3600 ? `${(sec / 60).toFixed(1)}분` : sec < 3 * 86400 ? `${(sec / 3600).toFixed(1)}시간` : `${(sec / 86400).toFixed(1)}일`);
    // 되돌아오는 부스터를 보는 챕터에서는 정보창도 부스터 값을 보여 준다(속도는 직전 표본과의 차이로)
    let boosterSample = null;
    let boosterVel = null; // km/s, 마지막으로 구한 값(정보창을 매 프레임 그려도 흔들리지 않게 0.2초 이상 간격으로만 갱신)
    const boosterFocused = () => returnActive && /boost|land|catch/.test(ctx.chapter?.id ?? "");
    w.readout = () => {
      if (boosterFocused()) {
        const now = { pos: returnPos.clone(), jd: ctx.currentJd };
        const prev = boosterSample;
        const dt = prev ? (now.jd - prev.jd) * 86400 : 0;
        if (!prev || Math.abs(dt) >= 0.2) {
          boosterVel = prev && dt > 0 && dt < 30 ? V().subVectors(now.pos, prev.pos).multiplyScalar(1000 / dt) : null;
          boosterSample = now;
        }
        const bAlt = (now.pos.length() - EARTH_R) * 1000;
        const rows = [["보는 기체", "1단 부스터"], ["고도(해발)", bAlt < 0.05 ? "지상" : kmText(bAlt)]];
        if (bAlt >= 0.002 && boosterVel) {
          const vel = boosterVel;
          const radial = V().copy(now.pos).normalize();
          const surface = V().set(0, 1, 0).cross(V().copy(now.pos).multiplyScalar(1000)).multiplyScalar(2 * Math.PI / 86164.1);
          rows.push(["속도(지면)", speedText(V().subVectors(vel, surface).length())], ["수직 속도", speedText(vel.dot(radial))]);
        }
        if (stage.launch?.site) {
          const site = toV(siteAt(stage.launch.site[0], stage.launch.site[1], ctx.currentJd)).normalize();
          rows.push(["발사장에서", kmText(Math.acos(Math.min(1, Math.max(-1, site.dot(V().copy(now.pos).normalize())))) * 6371)]);
        }
        return rows;
      }
      boosterSample = null;
      boosterVel = null;
      const near = lunarSubject();
      if (near) return lunarReadout(near);
      const r = craftPos.length();
      const alt = (r - EARTH_R) * 1000;
      const m = craftPos.distanceTo(moonPos) * 1000;
      const rows = [];
      const grounded = alt < 0.05;
      if (alt >= 50000) {
        rows.push(["지구까지", `${Math.round(r * 1000).toLocaleString()} km`]);
      } else if (grounded) {
        rows.push(["고도", "지상"]);
      } else {
        rows.push(["고도(해발)", kmText(alt)]);
        // 발사장 지표에서 잰 높이: 발사 직후에만 의미가 있다
        if (siteElevationKm && alt < 50) rows.push(["고도(지표)", kmText(Math.max(0, alt - siteElevationKm))]);
      }
      if (showMoon) rows.push(["달까지", `${Math.round(m).toLocaleString()} km`]);
      if (grounded || !(speed > 0.0005 && speed < 30) || craftVel.lengthSq() === 0) return rows;
      // 속도 벡터(km/s)와 위치(km)로 궤도 요소를 구한다(지구 중심, 장면 +Y = 자전축)
      const rv = V().copy(craftPos).multiplyScalar(1000);
      const vv = V().copy(craftVel).normalize().multiplyScalar(speed);
      const radial = V().copy(rv).normalize();
      const omega = 2 * Math.PI / 86164.1;
      const surface = V().set(0, 1, 0).cross(rv).multiplyScalar(omega);
      rows.push(["속도(관성계)", speedText(speed)]);
      if (alt < 300) rows.push(["속도(지면)", speedText(V().subVectors(vv, surface).length())]);
      rows.push(["수직 속도", speedText(vv.dot(radial))]);
      const ascentPlan = launchState?.plan;
      if (ascentPlan && stage.launch?.site && ctx.currentJd < (ascentPlan.insertJd ?? ascentPlan.endJd) + 600 / 86400) {
        const site = toV(siteAt(stage.launch.site[0], stage.launch.site[1], ctx.currentJd)).normalize();
        const downrange = Math.acos(Math.min(1, Math.max(-1, site.dot(radial)))) * 6371;
        if (downrange > 0.5 && downrange < 20000) rows.push(["발사장에서", kmText(downrange)]);
      }
      if (r * 1000 > 900000 || alt < 20) return rows;
      const mu = 398600.4418;
      const rk = rv.length();
      const energy = speed * speed / 2 - mu / rk;
      const h = V().crossVectors(rv, vv);
      const ev = V().crossVectors(vv, h).divideScalar(mu).sub(radial);
      const e = ev.length();
      const inc = Math.acos(Math.min(1, Math.max(-1, h.y / h.length()))) * 180 / Math.PI;
      if (energy < 0) {
        const a = -mu / (2 * energy);
        const rp = a * (1 - e) - 6371;
        rows.push(["근지점", rp < 0 ? `지표 아래 (${kmText(rp)})` : kmText(rp)]);
        rows.push(["원지점", kmText(a * (1 + e) - 6371)]);
        if (rp > 0) rows.push(["공전 주기", periodText(2 * Math.PI * Math.sqrt(a ** 3 / mu))]);
      } else {
        rows.push(["궤도", `탈출 (C3 ${(2 * energy).toFixed(1)} km²/s²)`]);
      }
      rows.push(["궤도 경사", `${inc.toFixed(1)}°`]);
      return rows;
    };
    // 내비볼: 지역 수평면(위·북·동) 기준의 기수 방향과 진행 방향(프로그레이드)
    w.attitude = () => {
      // 부스터를 보는 챕터: 부스터 위치·자세·속도로
      const booster = boosterFocused();
      const near = booster ? null : lunarSubject();
      const at = near ? near.at : booster ? returnPos : craftPos;
      const r = at.length();
      if (!(r > 0)) return null;
      const up = V().copy(at).normalize();
      let north = V().set(0, 1, 0).addScaledVector(up, -up.y);
      if (north.lengthSq() < 1e-8) north = V().set(1, 0, 0);
      north.normalize();
      const east = V().crossVectors(north, up);
      const alt = (r - EARTH_R) * 1000;
      let pro = null;
      if (booster) {
        if (boosterVel && alt >= 0.002) {
          pro = V().copy(boosterVel).sub(V().set(0, 1, 0).cross(V().copy(at).multiplyScalar(1000)).multiplyScalar(2 * Math.PI / 86164.1));
          pro = pro.lengthSq() > 1e-10 ? pro.normalize() : null;
        }
        const arr = v => (v ? [v.x, v.y, v.z] : null);
        return { up: arr(up), north: arr(north), east: arr(east), nose: arr(returnNose), pro: arr(pro) };
      }
      if (near) {
        const arr = v => (v ? [v.x, v.y, v.z] : null);
        pro = near.move.lengthSq() > 1e-12 ? near.move.clone().normalize() : null;
        return { up: arr(up), north: arr(north), east: arr(east), nose: arr(near.flown ? near.upward ?? up : pro ?? up), pro: near.flown?.phase === "ground" ? null : arr(pro) };
      }
      if (craftVel.lengthSq() > 0) {
        pro = V().copy(craftVel).normalize().multiplyScalar(speed || 1);
        if (alt < 70) pro.sub(V().set(0, 1, 0).cross(V().copy(craftPos).multiplyScalar(1000)).multiplyScalar(2 * Math.PI / 86164.1));
        pro = pro.lengthSq() > 1e-10 ? pro.normalize() : null;
      }
      const launchOn = launchNear.visible && launchState?.nose && launchState.nose.lengthSq() > 0;
      const nose = launchOn ? V().copy(launchState.nose).normalize() : pro ?? V().copy(up);
      const arr = v => (v ? [v.x, v.y, v.z] : null);
      return { up: arr(up), north: arr(north), east: arr(east), nose: arr(nose), pro: arr(pro) };
    };
    // 구 메시의 면은 평평한 삼각형이라 실제 구면보다 안쪽으로 꺼져 있다(256×160 지구에서 최대 수백 m, 달도 비슷).
    // 발사대·착륙 지점은 진짜 구면(반지름 R) 위에 놓이므로, 가까이서 보면 발사대와 연기가 땅 위에 떠 보였다.
    // 보고 있는 지점 바로 아래 면의 실제 반지름을 재서, 그 자리에서 면이 정확히 R이 되도록 구 메시를 살짝 키운다.
    const facetRay = new THREE.Raycaster();
    const facetCache = new Map();
    const fitFacet = (mesh, radius, localPoint, near) => {
      if (!near || localPoint.lengthSq() === 0) { mesh.scale.setScalar(1); return; }
      const dir = V().copy(localPoint).normalize();
      const key = `${Math.round(dir.x * 2e4)},${Math.round(dir.y * 2e4)},${Math.round(dir.z * 2e4)}`;
      let factor = facetCache.get(key);
      if (factor === undefined) {
        facetRay.set(V().copy(dir).multiplyScalar(radius * 1.01), V().copy(dir).negate());
        const saved = mesh.matrixWorld.clone();
        mesh.matrixWorld.identity();
        const hit = facetRay.intersectObject(mesh, false)[0];
        mesh.matrixWorld.copy(saved);
        const r = hit ? radius * 1.01 - hit.distance : radius;
        factor = r > radius * 0.99 && r <= radius ? radius / r : 1;
        if (facetCache.size > 256) facetCache.clear();
        facetCache.set(key, factor);
      }
      mesh.scale.setScalar(factor);
    };
    // 착륙지 가까이의 크레이터, 착륙선 그림자, 엔진이 쓸어 내는 먼지
    const updateMoonGround = () => {
      moonGround.reset();
      const site = stage.cislunar?.landingSite, jd = ctx.currentJd;
      if (!site || !moon.visible || !(lander?.visible || leftBehind?.visible)) return;
      const eagle = data.cislunar.track?.eagle, flown = eagle?.state(jd);
      const parts = [];
      if (apolloLander && lander.visible) parts.push(...partsOf(lander, flown?.phase === "ascent" ? LM_ASCENT : [...LM_ASCENT, ...LM_DESCENT]));
      if (moonwalk?.group.visible) parts.push(...partsOf(lander, moonwalk.shadowParts()));
      if (leftBehind?.visible) parts.push(...partsOf(leftBehind, LM_DESCENT));
      const up = V().subVectors(lander.position, moonPos);
      const height = (up.length() - MOON_R) / M - 3.62;
      const burning = flown?.phase === "descent" || flown?.phase === "ascent";
      moonGround.update({
        at: (lat, lon) => toV(moonSurface(lat, lon, jd)), site, moon: moonPos, camera, sun, parts,
        width: ctx.pixelWidth, height: ctx.pixelHeight,
        dust: eagle ? dustStrength({ height, burning, sinceCutoff: (jd - eagle.landing) * 86400 }) : 0,
        dustAt: lander.position, time: eagle ? (jd - (flown?.phase === "ascent" ? eagle.liftoff : eagle.landing)) * 86400 : 0,
      });
    };
    w.updateGroundShadows = () => {
      const subject = boosterFocused() ? returnPos : craftPos;
      {
        const anchor = boosterFocused() ? returnPos : launchState?.pad?.visible ? launchState.pad.position : subject;
        const local = earthGroup.worldToLocal(V().copy(anchor));
        fitFacet(earth, EARTH_R, local, local.length() < EARTH_R + 0.2);
        if (moon.visible) {
          const lunar = moon.worldToLocal(V().copy(lander?.visible ? lander.position : craftPos)).multiply(moon.scale);
          fitFacet(moon, MOON_R, lunar, lunar.length() < MOON_R + 0.2);
        }
      }
      // 지구본은 발밑 면에 맞춰 살짝 키워 두기 때문에 땅 가까이에서는 먼 곳이 눈높이 위로 올라온다. 평지가 다 덮은 동안에는 그리지 않는다
      earth.visible = !(camera.position.length() - EARTH_R < 0.0006
        && [...(launchFar.visible ? launchFar.children : []), ...w.far.children].some(o => o.name === "launch_ground" && o.visible && o.material.opacity > 0.995));
      regionalEarth = earthSurface.update(earthGroup.worldToLocal(surfaceCamera.copy(camera.position)), EARTH_R,
        earthGroup.worldToLocal(surfaceSubject.copy(subject)));
      if (moon.visible) lunarSurface.update(moon.worldToLocal(surfaceCamera.copy(camera.position)), MOON_R,
        moon.worldToLocal(surfaceSubject.copy(lander?.visible ? lander.position : craftPos)));
      updateMoonGround();
      shadows.begin();
      if (launchNear.visible) w.updateLaunchShadows?.();
      else if (lander?.visible) {
        if (!moonGround.shadowed) shadows.cast(lander.position, moonPos, MOON_R, 3.1 * M, 1.8 * M);
        if (surfaceRover?.visible) {
          shadows.cast(surfaceRover.getWorldPosition(roverShadowPosition), moonPos, MOON_R, 1.4 * M, 0.8 * M);
        }
      } else if (!geoMarker.userData.gone) {
        const probe = bakedProbe ?? lunarProbe;
        if (probe?.visible) {
          const width = Math.min(probe.userData.visualRadius, 14 * M);
          shadows.cast(probe.position, ORIGIN, EARTH_R, width, width);
          if (moon.visible) shadows.cast(probe.position, moonPos, MOON_R, width, width);
        }
      }
      shadows.end();
    };
    const up = new THREE.Vector3(0, 1, 0);
    const launchHeight = () => (launchState ? launchState.stackHeight : 20);
    // 실제 크기로 그리는 발사 장면 물체의 길이(m). 모형이 화면에서 몇 픽셀인지 재는 데 쓴다
    w.engineLevel = dist => {
      const focused = boosterFocused();
      if (!launchNear.visible || !(focused ? returnFiring : launchState?.firing)) return 0;
      const h = (focused ? returnLength : launchHeight()) * M;
      // 점화 직후에는 소리도 불꽃과 함께 커진다
      return (focused ? 0.75 : launchState.throttle ?? 1) / (1 + Math.max(0, dist / (h * 6) - 1) * 0.6);
    };
    // 기체 주변 공기 비율(지상 1 → 진공 0). 대기 척도 높이 약 8.5km를 조금 늘려 전환을 완만하게 잡는다
    w.engineAir = () => {
      if (!launchState) return 1;
      const km = Math.max(0, ((boosterFocused() ? returnPos : craftPos).length() - EARTH_R) * 1000);
      return Math.exp(-km / 12);
    };
    w.craftSize = () => {
      if (!launchNear.visible || !launchState) return null;
      const free = launchState.payload.visible && launchParts.every(p => !p.group.visible);
      return free ? Math.max(4, launchState.payload.userData.size ?? 8) * M : launchHeight() * M;
    };
    // 로켓에서 떨어져 혼자 도는 위성의 길이(m). 모형이 바뀔 때만 잰다
    const solo = { model: null, size: 0 };
    const soloSize = payload => {
      const model = payload.children.find(child => child.visible && /^chronicle-(model|satellite):/.test(child.name));
      if (!model) return payload.userData.size;
      if (solo.model !== model) {
        model.updateWorldMatrix(true, true); // 방금 붙은 모형은 부모 행렬이 아직 옛값이다
        const box = new THREE.Box3().setFromObject(model).getSize(V());
        solo.model = model;
        solo.size = Math.max(box.x, box.y, box.z) / M;
      }
      return solo.size;
    };
    // 되돌아오는 1단(부스터)을 따라간다: 높을 땐 옆에서, 낮아지면 착륙장 쪽에서
    const returnView = () => {
      const upv = V().copy(returnPos).normalize();
      const alt = Math.max(0, returnPos.length() - EARTH_R);
      const target = V().copy(returnPos).addScaledVector(returnNose, returnLength * M / 2);
      const dir = V().copy(returnSide).addScaledVector(upv, 0.22).normalize();
      let dist = returnLength * 3.2 * M + alt * 0.002;
      if (returnFraming > 0 && returnSites.length) {
        const midpoint = returnSites.reduce((center, site) => center.add(site.contact), V()).divideScalar(returnSites.length);
        const spread = Math.max(...returnSites.map(site => site.contact.distanceTo(midpoint)));
        const tower = returnSites[0].tower;
        midpoint.addScaledVector(upv, (tower ? 60 : 17) * M);
        const separationDir = returnSites.length > 1
          ? V().crossVectors(upv, V().subVectors(returnSites[1].contact, returnSites[0].contact)).normalize()
          : returnSites[0].view ?? returnSide;
        dir.lerp(V().copy(separationDir).addScaledVector(upv, tower ? 0.15 : 0.45).normalize(), returnFraming).normalize();
        const facilityDist = returnSites.length > 1 ? 2.1 * spread + 150 * M : (tower ? 245 : 165) * M;
        dist = THREE.MathUtils.lerp(dist, Math.max(dist, facilityDist), returnFraming);
        // 기체가 아직 높이 있으면 착륙장으로 다 내려가지 않는다(기체가 화면 위로 벗어난다)
        const gap = Math.max(1e-12, target.distanceTo(midpoint));
        target.lerp(midpoint, Math.min(0.8 * returnFraming, 0.24 * dist / gap));
      }
      return { target, dist, dir, up: upv, lock: true };
    };
    // 웹 망원경 전개 장면은 기체를 가까이서 본다. 거울 장면은 거울이 보이는 앞쪽(+Z)에서 본다
    const WEBB_CLOSEUPS = { "deploy-start": -1, mcc1a: -1, sunshield: 1, secondary: 1, "mirror-left": 1, "mirror-right": 1 };
    const webbPanelCloseup = () => mission.id === "jwst" && WEBB_CLOSEUPS[ctx.chapter?.id] && bakedProbe;
    // 이글이 도는 면의 수직 방향(달 기준)
    let eaglePlane = null;
    const eagleNormal = eagle => {
      if (!eaglePlane) {
        const { r, v } = eagle.state(eagle.pdi), m = moonScene(eagle.pdi), u = data.cislunar.track.moonVelocity(eagle.pdi);
        eaglePlane = V().set(r[0] - m[0], r[1] - m[1], r[2] - m[2]).cross(V().set(v[0] - u[0], v[1] - u[1], v[2] - u[2])).normalize();
      }
      return eaglePlane.clone();
    };
    w.departureView = () => {
      if (webbPanelCloseup() || surfaceRelay?.visible) return null;
      const jd = ctx.currentJd;
      if (proximityView && ["extract", "undock", "dock"].includes(ctx.chapter?.id)) return null;
      const lunarBurn = data.lunarDeparture !== null && jd >= data.lunarDeparture - 2 / 1440 && jd < data.lunarDeparture + 90 / 1440;
      const geoOutbound = data.geo && ctx.chapter?.id !== "departure-cruise" && data.deepDeparture !== null && jd >= data.deepDeparture && jd < data.deepDeparture + 2;
      if (data.cislunar && ctx.chapter?.id === "raise" && jd < data.lunarDeparture) {
        const radial = V().copy(craftPos).normalize();
        const normal = V().crossVectors(craftPos, craftVel).normalize();
        return { target: ORIGIN, dist: Math.max(23, craftPos.length() * 2.4),
          dir: normal.addScaledVector(radial, 0.32).normalize(), lock: true, icon: true };
      }
      const explicit = ctx.chapter?.view === "departure";
      if (!explicit && !lunarBurn && !geoOutbound) return null;
      if (!explicit && (ctx.chapter?.engine === "launch" || ctx.chapter?.id === "parking")) return null;
      const radial = V().copy(craftPos).normalize();
      const forward = V().copy(craftVel).normalize();
      const side = V().crossVectors(forward, radial).normalize();
      const dir = side.addScaledVector(forward, -0.5).addScaledVector(radial, 0.22).normalize();
      const altitude = Math.max(0, craftPos.length() - EARTH_R);
      const stack = usesLaunch(jd);
      const dist = stack ? Math.max(18 * M, (launchState.remain ?? launchHeight()) * 2.6 * M) : Math.max(0.015, Math.min(1.3, altitude * 0.14));
      const target = stack ? launchState.center ?? craftPos : craftPos;
      const tangentUp = V().copy(radial).addScaledVector(dir, -radial.dot(dir)).normalize();
      return { target, dist, dir, up: tangentUp, fov: 39, lock: true, probe: !stack };
    };
    w.views = {
      pad: () => {
        const spec = stage.launch;
        if (returnActive && /boost|land|catch/.test(ctx.chapter?.id ?? "")) return returnView();
        const p = toV(siteAt(spec.site[0], spec.site[1], ctx.currentJd));
        const upv = V().copy(p).normalize();
        const east = V().crossVectors(up, upv).normalize();
        const h = launchHeight();
        const rocketUp = craftPos.distanceTo(p) * 1e6;
        const target = V().copy(craftPos).add(V().copy(upv).multiplyScalar(h * 0.45 * M));
        if (mission.id === "goddard") {
          return { target, dist: h * 1.85 * M,
            dir: east.addScaledVector(V().crossVectors(upv, east), 0.36).addScaledVector(upv, 0.14).normalize(),
            lock: true, up: upv };
        }
        // 모선은 날개폭이 43 m라 키로 정한 거리에서는 화면을 벗어난다
        if (mission.id === "unity-22") return { target: craftPos.clone().addScaledVector(upv, 3 * M), dist: 72 * M,
          dir: east.addScaledVector(V().crossVectors(upv, east), 0.55).addScaledVector(upv, 0.22).normalize(), lock: true, up: upv };
        // 발사 장면은 자동 줌을 하지 않는다(사용자 줌을 방해하지 않도록 거리 고정)
        return { target, dist: h * 3.4 * M, dir: east.multiplyScalar(0.9).add(V().copy(upv).multiplyScalar(0.1 + Math.min(0.5, rocketUp / (h * 8)))).normalize(), lock: true, up: upv };
      },
      ascent: () => {
        if (returnActive && /boost|land|catch/.test(ctx.chapter?.id ?? "")) return returnView();
        const alt = (craftPos.length() - EARTH_R);
        const v = V().copy(craftVel).normalize();
        const upv = V().copy(craftPos).normalize();
        const side = V().crossVectors(v, upv).normalize();
        const follow = side.multiplyScalar(0.8).add(V().copy(upv).multiplyScalar(0.25)).sub(v.multiplyScalar(0.35)).normalize();
        // 발사 직후(고도 3km 아래)는 발사대 화면처럼 동쪽 옆에서 올려다본다
        const east = V().crossVectors(up, upv).normalize();
        const low = east.multiplyScalar(0.9).add(V().copy(upv).multiplyScalar(0.18)).normalize();
        const f = Math.min(1, Math.max(0, alt / 0.003));
        const blend = f * f * (3 - 2 * f);
        const h = launchHeight();
        if (mission.id === "goddard" && ctx.chapter?.id === "landing") {
          const target = craftPos.clone().addScaledVector(upv, 0.32 * M)
            .addScaledVector(V().crossVectors(east, upv).normalize(), h * 0.5 * M);
          return { target, dist: h * 1.9 * M, dir: low, lock: true, up: upv };
        }
        const stagingZoom = hardware?.payloadRevealAfterFairing && launchState.remain
          ? THREE.MathUtils.smoothstep((ctx.currentJd - launchParts[0].sep) * 86400, 0, 8)
          : 0;
        const viewHeight = THREE.MathUtils.lerp(h, Math.max(8, launchState?.remain ?? h), stagingZoom);
        let dist = viewHeight * (mission.id === "unity-22" ? 9 : 3.4) * M; // 유니티는 키보다 길이(18 m)가 길다
        const target = launchState?.center ? launchState.center.clone() : V().copy(craftPos).addScaledVector(upv, h * 0.5 * M * (1 - blend));
        if (launchState.exposedLaunchPayload) {
          const { payload, launchPayloadSize } = launchState;
          const age = (ctx.currentJd - launchState.plan.t0) * 86400;
          const fairing = hardware?.fairingSec ?? launchState.fairingSec;
          const last = (launchParts.at(-1).sep - launchState.plan.t0) * 86400;
          const closeup = THREE.MathUtils.smoothstep(age, fairing ?? last, (fairing ?? last) + 12);
          target.lerp(payload.position.clone().add(V().setY(launchPayloadSize * .62 * M).applyQuaternion(payload.quaternion)), closeup);
          dist = THREE.MathUtils.lerp(dist, Math.max(12, launchPayloadSize * 7) * M, closeup);
        }
        if (launchState.catalogPayloadHeight && launchState.payload.visible) {
          const { payload, catalogPayloadHeight: payloadHeight } = launchState;
          const age = (ctx.currentJd - launchState.plan.t0) * 86400;
          const closeup = THREE.MathUtils.smoothstep(age, hardware.fairingSec + 7, hardware.separation[0]);
          target.lerp(payload.position.clone().add(V().setY(payloadHeight * M / 2).applyQuaternion(payload.quaternion)), closeup);
          dist = THREE.MathUtils.lerp(dist, Math.max(10, payloadHeight * 3.4) * M, closeup);
        }
        return { target, dist, dir: low.lerp(follow, blend).normalize(), lock: false, up: upv };
      },
      orbit: () => {
        if (ctx.chapter?.id === "orion-solar-array-deploy" && launchState?.payload.visible) {
          const { payload } = launchState;
          const up = V().setY(1).applyQuaternion(payload.quaternion);
          return { target: payload.position.clone().addScaledVector(up, -.5 * M),
            dist: 39 * M, dir: V().set(.7, .35, 1).applyQuaternion(payload.quaternion).normalize(), up, lock: false };
        }
        // 위성을 놓지 않는 유인 비행: 궤도에서도 궤도선이 주인공이다
        const sts1 = ["sts-1", "sts-107-columbia"].includes(mission.id);
        if (launchOrbiter?.visible && (sts1 || ["deploy", "shuttle-deploy"].includes(ctx.chapter?.id))) {
          const attitude = launchOrbiter.quaternion;
          return {
            target: launchOrbiter.position.clone().add(V().set(0, sts1 ? 18 * M : 0, sts1 ? 0 : 3 * M).applyQuaternion(attitude)),
            dist: 77 * M,
            dir: V().set(.54, .28, 1).applyQuaternion(attitude).normalize(),
            up: V().setY(1).applyQuaternion(attitude),
            lock: false,
          };
        }
        const v = V().copy(craftVel).normalize();
        const upv = V().copy(craftPos).normalize();
        const size = launchState?.exposedLaunchPayload ? Math.max(4, launchState.launchPayloadSize * 2.8)
          : stage.launch?.payload?.kind === "station" ? stationSpan() : ["hubble", "galileo"].includes(mission.id) ? 42 : 18;
        if (dockingTarget && mission.id === "gemini-8" && ctx.chapter?.id === "dock") {
          return { target: craftPos.clone().lerp(dockingTarget, 0.2),
            dist: Math.max(size * M * 2.6, craftPos.distanceTo(dockingTarget) * 1.7),
            dir: V().copy(upv).addScaledVector(v, -0.4).normalize(), lock: false, up: upv };
        }
        if (launchState?.docking) {
          // 도킹: 햇빛이 드는 옆 앞쪽에서 우주선을 보다가, 붙은 뒤에는 정거장 전체를 보여 준다
          const { gap, whole, outward, forward, up, middle } = launchState.docking;
          const side = V().crossVectors(forward, up);
          if (side.dot(sun) < 0) side.negate();
          return { target: craftPos.clone().addScaledVector(outward, -(6 + Math.min(gap, 40) * 0.3) * M).lerp(middle, whole),
            dist: THREE.MathUtils.lerp(48 + Math.min(gap, 40) * 0.8, 165, whole) * M,
            dir: side.addScaledVector(forward, 0.45).addScaledVector(up, sun.dot(up) < -0.2 ? 0.1 : 0.4).normalize(), lock: false, up };
        }
        if (visitAscent) {
          // 방문선 발사: 발사대 옆에서 올려다보다가 고도가 오르면 뒤를 따라간다
          const { center, pos, vel, padPos, height } = visitAscent;
          const upv = V().copy(pos).normalize();
          const alt = pos.length() - EARTH_R;
          const eastV = V().crossVectors(V().set(0, 1, 0), upv).normalize();
          const low = eastV.multiplyScalar(0.9).add(V().copy(upv).multiplyScalar(0.18)).normalize();
          const follow = V().copy(upv).multiplyScalar(0.35).sub(V().copy(vel).normalize().multiplyScalar(0.9)).normalize();
          const b = THREE.MathUtils.smoothstep(alt, 0, 0.003);
          return { target: center.clone(), dist: height * 3.4 * M * (1 + b * 0.4), dir: low.lerp(follow, b).normalize(), lock: false, up: upv, padPos };
        }
        if (visitFocus) {
          const gap = visitFocus.at.distanceTo(visitFocus.center);
          // 랑데부 중 포커스는 지금 올라와 다가가는 기체 쪽(정거장은 화면 가장자리에 걸치게)
          const whole = mission.id === "hubble" ? 0 : visitFocus.whole; // 허블은 셔틀이 훨씬 커서 그대로 둔다
          const span = whole > 0 ? stationSpan() : size;
          return { target: visitFocus.at.clone().lerp(visitFocus.center, 0.2)
            .lerp(craftPos.clone().add(stationMiddle).lerp(visitFocus.at, 0.2), whole),
            dist: THREE.MathUtils.lerp(Math.max(visitFocus.size * M * 3.2, gap * 1.85), (span + visitFocus.size * 0.5) * M * 2.6, whole),
            dir: V().copy(upv).multiplyScalar(0.45).sub(v.clone().multiplyScalar(0.8)).normalize(), lock: false, up: upv };
        }
        const target = craftPos.clone();
        if (stage.launch?.payload?.kind === "station" && !launchState?.exposedLaunchPayload) target.add(stationMiddle);
        // 혼자 도는 작은 위성은 크기에 맞춰 다가간다
        const alone = size === 18 && launchState?.payload.visible && launchParts.every(p => !p.group.visible) && soloSize(launchState.payload);
        return { target, dist: (alone ? THREE.MathUtils.clamp(alone * 1.8, 1.5, 18) : size) * M * 2.6, dir: V().copy(upv).multiplyScalar(0.55).sub(v.multiplyScalar(0.8)).normalize(), lock: false, up: upv };
      },
      globe: () => {
        if (mission.id === "unity-22" && ["space", "glide"].includes(ctx.chapter?.id)) return w.views.orbit();
        const r = Math.max(craftPos.length(), EARTH_R * 1.05);
        const dir = r > EARTH_R * 1.02 ? V().copy(craftPos).normalize().add(V().set(0, 0.35, 0)).normalize() : V().set(0.5, 0.45, 0.7).normalize();
        return { target: V(), dist: Math.max(EARTH_R * 3.6, r * 2.4), dir, lock: false };
      },
      system: () => {
        const r = Math.max(moonPos.length(), craftPos.length());
        return { target: V().copy(moonPos).multiplyScalar(0.35), dist: r * 2.1, dir: V().set(0.15, 1, 0.35).normalize(), lock: false };
      },
      craft: () => {
        if (webbPanelCloseup()) {
          const attitude = bakedProbe.quaternion;
          const up = V().set(0, 1, 0).applyQuaternion(attitude);
          return {
            target: craftPos.clone().addScaledVector(up, 4 * M),
            dist: 90 * M,
            dir: V().set(.72, .24, WEBB_CLOSEUPS[ctx.chapter.id]).applyQuaternion(attitude).normalize(),
            up, fov: 37, lock: true, probe: true, probeRadiusRatio: .29,
          };
        }
        if (proximityView) return proximityView();
        const dEarth = craftPos.length();
        const v = V().copy(craftVel).normalize();
        const fromMoon = V().subVectors(craftPos, moonPos);
        const lunarHeight = fromMoon.length() - MOON_R;
        if (lunarHeight < 12) {
          // 달 곁: 고도보다 가까이 붙어 달을 배경으로 본다(멀어지면 모형 대신 아이콘만 남는다)
          const side = fromMoon.normalize().multiplyScalar(0.55).addScaledVector(v, -0.7).addScaledVector(up, 0.2).normalize();
          side.addScaledVector(sun, Math.max(0, 0.6 - side.dot(sun))).normalize();
          return { target: craftPos.clone(), dist: THREE.MathUtils.clamp(lunarHeight * 0.8, 0.02, 1.2), dir: side, lock: false, probe: true, probeRadiusRatio: 0.1 };
        }
        const dir = V().copy(craftPos).normalize().multiplyScalar(0.4).sub(v.multiplyScalar(0.7)).add(up.clone().multiplyScalar(0.3)).normalize();
        dir.addScaledVector(sun, Math.max(0, 0.6 - dir.dot(sun))).normalize(); // 그늘진 쪽에서 보면 기체가 검게 묻힌다
        return { target: craftPos.clone(), dist: Math.max(0.02, Math.min(1.2, dEarth * 0.12)), dir, lock: false, probe: true };
      },
      moon: () => {
        if (proximityView) return proximityView();
        if (photographing()) return encounterView(craftPos, moonPos, 9, 0, 0.015);
        if (surfaceRelay?.visible) return { target: surfaceRelay.position.clone(), dist: 24 * M,
          dir: V().set(.8, .32, 1).normalize().addScaledVector(sun, 1.2).normalize(), lock: false };
        if ((apolloLander || landerKey) && lander?.visible && ["pdi", "landing", "landing-descent", "lev-release", "rover", ...(apolloLander ? ["ascent"] : []), ...(data.cislunar?.track?.eagle ? ["egress", "eva"] : [])].includes(ctx.chapter?.id)) {
          const localUp = V().subVectors(lander.position, moonPos).normalize();
          const eagle = data.cislunar?.track?.eagle;
          if (moonwalk?.group.visible) {
            const { target, dist, dir } = moonwalk.view();
            return { target: target.multiplyScalar(M).applyQuaternion(lander.quaternion).add(lander.position), dist: dist * M, dir: dir.applyQuaternion(lander.quaternion), up: localUp, lock: true };
          }
          if (eagle) {
            // 나아가는 쪽이 화면 옆이 되게 옆에서 본다: 눕혀서 속도를 줄이다가 일어서는 모습이 보인다
            const normal = eagleNormal(eagle);
            const forward = V().crossVectors(normal, localUp).normalize();
            return { target: lander.position.clone(), dist: 28 * M,
              dir: normal.multiplyScalar(0.9).addScaledVector(forward, -0.42).addScaledVector(localUp, 0.24).normalize(), up: localUp, lock: false };
          }
          const side = V().crossVectors(up, localUp).normalize();
          return { target: lander.position.clone(), dist: 28 * M,
            dir: side.addScaledVector(localUp, .29).normalize(), up: localUp, lock: false };
        }
        const rel = V().copy(craftPos).sub(moonPos);
        const close = rel.length() < 12;
        const site = lander?.visible ? V().copy(lander.position) : craftPos;
        const target = close ? V().copy(moonPos).lerp(site, 0.5) : moonPos.clone();
        return { target, dist: close ? Math.max(MOON_R * 3.2, rel.length() * 1.8) : MOON_R * 6, dir: (rel.lengthSq() > 0 ? rel.normalize() : V().set(0, 0, 1)).add(V().set(0, 0.4, 0)).addScaledVector(sun, 0.9).normalize(), lock: false, probe: close }; // 햇빛 드는 쪽으로 돌아가서 본다
      },
      ...(flightMap ? { map: () => flightMap.view(ctx.shot) } : {}),
      earthrise: () => {
        const fromMoon = V().copy(moonPos).normalize();
        const side = V().crossVectors(fromMoon, up).normalize();
        const camPos = V().copy(moonPos).sub(V().copy(fromMoon).multiplyScalar(MOON_R * 1.06)).add(side.multiplyScalar(MOON_R * 0.35));
        // 지구를 바라보는 자리: 달 가장자리 바로 위
        return { target: V(), dist: camPos.length(), dir: camPos.normalize(), lock: true, fov: 18 };
      },
    };
    w.views.window = w.views.moon;
    // 사고 장면: 챌린저는 불꽃이 난 뒤부터 사고 시점, 컬럼비아는 단열재가 떨어지는 동안만 다가간다
    const ascentView = w.views.ascent;
    w.views.ascent = () => {
      if (!accident) return ascentView();
      return accident.close ? accident.view(ascentView()) : ctx.chapter?.id === "ascent" ? ascentView() : accident.view();
    };
    const flightReadout = w.readout, flightAttitude = w.attitude;
    w.readout = () => (accident?.over() ? [["보는 기체", craftName], ["상태", "기체 분해"]] : flightReadout());
    w.attitude = () => (accident?.over() ? null : flightAttitude());
    const skyDome = createSkyDome({ earthRadius: EARTH_R });
    w.far.add(skyDome.mesh);
    const skyUp = V();
    const SKY_BOUNCE = new THREE.Color("#8d8672");
    w.sunLevel = w.sunNear.intensity;
    // 카메라 위치의 하늘을 그리고, 낮 하늘이 별을 가리는 정도(0~1)를 돌려준다
    w.sky = position => {
      const height = position.length() - EARTH_R;
      // 진입 장면에서는 바깥에서 보는 대기 껍질 대신 하늘 돔이 지평선의 얇은 공기층을 그린다
      atmo.visible = height > (ctx.chapter?.view === "entry" ? 0.3 : 0.06);
      const daylight = skyDome.update(position, sun, ctx.chapter?.view === "entry");
      // 땅과 바다 앞에 낀 푸른 공기: 없으면 낮에도 바다가 검다. 낮게 날 때는 사이에 낀 공기가 얇다
      earthMat.uniforms.air.value = ctx.chapter?.view === "entry" ? 1 - THREE.MathUtils.smoothstep(height, 0.1, 0.3)
        : THREE.MathUtils.lerp(0.8, 1, THREE.MathUtils.smoothstep(height, 0.002, 0.02)) * (1 - THREE.MathUtils.smoothstep(height, 0.08, 0.2));
      // 지상에서는 해가 지평선 아래로 내려가면 햇빛이 닿지 않고, 낮에는 하늘빛이 그늘을 밝힌다
      const up = skyUp.copy(position).normalize();
      const risen = THREE.MathUtils.smoothstep(up.dot(sun) + Math.sqrt(Math.max(0, 2 * height / EARTH_R)), -0.05, 0.05);
      const lit = ctx.chapter?.view === "touchdown" ? 1 : ctx.chapter?.view === "entry" ? THREE.MathUtils.lerp(0.26, 0.55, risen) : THREE.MathUtils.lerp(risen, 1, THREE.MathUtils.smoothstep(height, 0.02, 0.1));
      w.sunNear.intensity = w.sunLevel * lit;
      w.skyNear.position.copy(up);
      w.skyNear.intensity = 0.25 + 0.55 * daylight;
      w.skyNear.groundColor.set("#1b1f28").lerp(SKY_BOUNCE, daylight);
      return daylight;
    };
    w.focusPoint = () => craftPos;
    // 근접 착륙 장면(view: touchdown): 다른 장면 물체를 가리고 착륙지의 실제 모형을 보여 준다
    // 방문선 귀환 챕터(touchdownOf)는 그 방문선의 착륙 사양을 쓴다. 장면은 처음 쓸 때 만든다
    if (touchdownOf(mission.id) || visitTouchdowns(mission.id).length) {
      const touches = new Map();
      let touchSpec = null;
      let touch = null;
      const touchFor = spec => {
        if (!touches.has(spec)) {
          const made = buildTouchdown(spec, installModel);
          w.near.add(made.holder);
          if (made.field) w.far.add(made.field);
          touches.set(spec, made);
        }
        return touches.get(spec);
      };
      const touching = () => ctx.chapter?.view === "touchdown" && !!touch;
      const sunBase = w.sunLevel;
      const hidden = new Set();
      const base = { update: w.update, readout: w.readout, altitude: w.altitude, attitude: w.attitude, engineLevel: w.engineLevel, craftSize: w.craftSize };
      w.update = jd => {
        // 가렸던 물체를 먼저 돌려놓고 원래 갱신이 다시 정하게 한다
        for (const object of hidden) object.visible = true;
        hidden.clear();
        base.update(jd);
        touchSpec = ctx.chapter?.view === "touchdown" ? touchdownOf(mission.id, ctx.chapter) : null;
        touch = touchSpec ? touchFor(touchSpec) : null;
        for (const other of touches.values()) if (other !== touch) other.hide();
        w.sunLevel = touching() && touchSpec.kind === "runway" ? sunBase * 0.64 : sunBase;
        if (!touching()) return;
        for (const object of [...w.near.children, launchFar, cisFar]) {
          if (object === touch.holder || object.isLight || !object.visible) continue;
          object.visible = false;
          hidden.add(object);
        }
        geoOrbit.hide();
        moonOrbit.hide();
        geoMarker.visible = false;
        for (const label of [craftLabel, launchLabel, bakedLabel, ...cisLabels]) if (label) label.visible = false;
        touch.update(jd, camera, sun, ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360)));
        craftPos.copy(touch.position);
      };
      w.views.touchdown = () => (touch ?? touchFor(touchdownOf(mission.id, ctx.chapter) ?? touchdownOf(mission.id) ?? visitTouchdowns(mission.id)[0][1])).view();
      w.readout = () => {
        if (!touching()) return base.readout();
        const { height, speed, climb, t } = touch.state;
        const rows = [["보는 기체", touchSpec.name]];
        rows.push(["고도", t >= 0 || height < 0.5 ? (touchSpec.sea ? "수면" : "지상") : height < 1000 ? `${Math.round(height)} m` : kmText(height / 1000)]);
        rows.push([touchSpec.kind === "runway" ? "속도(지면)" : "강하 속도", speedText(speed / 1000)]);
        if (t < 0 && touchSpec.kind === "runway") rows.push(["수직 속도", speedText(climb / 1000)]);
        rows.push([t < 0 ? "접지까지" : "접지 후", `${Math.abs(t).toFixed(0)}초`]);
        return rows;
      };
      w.altitude = () => (touching() ? { body: "지구", km: Math.max(0, touch.state.height / 1000), air: 100, reach: 3000 } : base.altitude());
      w.attitude = () => {
        if (!touching()) return base.attitude();
        const upv = touch.upWorld();
        let north = V().set(0, 1, 0).addScaledVector(upv, -upv.y);
        north = north.lengthSq() < 1e-8 ? V().set(1, 0, 0) : north.normalize();
        const east = V().crossVectors(north, upv);
        const arr = v => [v.x, v.y, v.z];
        return { up: arr(upv), north: arr(north), east: arr(east), nose: arr(touch.noseWorld()), pro: null };
      };
      w.engineLevel = dist => (touching() ? (touch.state.firing ? 0.8 : 0) : base.engineLevel?.(dist) ?? 0);
      w.craftSize = () => (touching() ? null : base.craftSize?.() ?? null);
    }
    // 대기권 진입 장면(view: entry): 우주에서 불꽃이 꺼질 때까지 기체 곁에서 본다
    if (stage.chapters.some(chapter => chapter.view === "entry")) {
      const scenes = new Map();
      let entry = null;
      const entryFor = chapter => {
        const spec = entryOf(mission.id, chapter);
        if (!spec) return null;
        const key = spec.scene ?? spec; // 이어지는 챕터(컬럼비아)는 장면 하나를 함께 쓴다
        if (!scenes.has(key)) {
          const made = buildEntry(spec, installModel);
          w.near.add(made.holder);
          w.nearLights.push(...made.lights);
          scenes.set(key, made);
        }
        const scene = scenes.get(key);
        if (scene.spec !== spec) scene.use(spec);
        return scene;
      };
      const entering = () => ctx.chapter?.view === "entry" && !!entry;
      const hidden = new Set();
      const base = { update: w.update, readout: w.readout, altitude: w.altitude, attitude: w.attitude, engineLevel: w.engineLevel, craftSize: w.craftSize };
      w.update = jd => {
        for (const object of hidden) object.visible = true;
        hidden.clear();
        base.update(jd);
        entry = ctx.chapter?.view === "entry" ? entryFor(ctx.chapter) : null;
        for (const other of scenes.values()) if (other !== entry && other.holder.visible) other.hide();
        if (!entering()) return;
        for (const object of [...w.near.children, launchFar, cisFar]) {
          if (object === entry.holder || object.isLight || !object.visible) continue;
          object.visible = false;
          hidden.add(object);
        }
        geoOrbit.hide();
        moonOrbit.hide();
        geoMarker.visible = false;
        for (const label of [craftLabel, launchLabel, bakedLabel, ...cisLabels]) if (label) label.visible = false;
        entry.update(jd, sun);
        craftPos.copy(entry.position);
      };
      w.views.entry = () => (entry ?? entryFor(ctx.chapter)).view();
      w.readout = () => {
        if (!entering()) return base.readout();
        const { spec, state } = entry;
        const rows = [["보는 기체", spec.name], ["고도", kmText(Math.max(0, state.height))], ["속도(대기 기준)", speedText(state.speed)]];
        if (spec.lostAt && state.t >= spec.lostAt) rows.push(["교신", "끊김"]);
        if (state.broken) rows.push(["상태", spec.accident ? "기체 분해" : "부서져 타는 중"]);
        else {
          rows.push(["감속", state.g < 0.05 ? "거의 없음" : `중력의 ${state.g.toFixed(1)}배`]);
          // 복사 평형: 온도는 가열률의 네제곱근에 비례한다
          if (spec.peakC && state.load > 0.02) rows.push(["방열판 온도", `약 ${Math.round(((spec.peakC + 273) * state.load ** 0.25 - 273) / 50) * 50}℃`]);
        }
        return rows;
      };
      w.altitude = () => (entering() ? { body: "지구", km: Math.max(0, entry.state.height), air: 100, reach: 3000 } : base.altitude());
      w.attitude = () => {
        if (!entering()) return base.attitude();
        const upv = entry.upWorld();
        const north = V().set(0, 1, 0).addScaledVector(upv, -upv.y).normalize();
        const east = V().crossVectors(north, upv);
        const arr = v => [v.x, v.y, v.z];
        return { up: arr(upv), north: arr(north), east: arr(east), nose: arr(entry.noseWorld()), pro: arr(entry.forwardWorld()) };
      };
      w.engineLevel = dist => (entering() ? 0 : base.engineLevel?.(dist) ?? 0);
      w.craftSize = () => (entering() ? null : base.craftSize?.() ?? null);
    }
    w.setShowMoon = v => { showMoon = v; };
    // 구름: 궤도에서는 지구 구름 껍질, 발사장·착륙지 근처 저고도에서는 입체 구름장
    {
      const cloudShell = buildCloudShell(texture);
      earthGroup.add(cloudShell.mesh);
      const hash = text => [...text].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
      const sites = [stage.launch?.site, stage.cislunar?.launchSite, touchdownOf(mission.id)?.site, ...visitTouchdowns(mission.id).map(([, spec]) => spec.site)].filter(Boolean)
        .filter((site, i, all) => all.findIndex(o => Math.abs(o[0] - site[0]) < 0.3 && Math.abs(o[1] - site[1]) < 0.3) === i);
      const cover = 0.2 + (hash(mission.id) % 100) / 400;
      const fields = sites.map((site, i) => {
        const field = buildCloudField(hash(mission.id + ":" + i), { cover });
        w.near.add(field.group);
        return { site, field };
      });
      const basis = new THREE.Matrix4();
      const inverse = new THREE.Quaternion();
      const eye = V();
      const cloudBase = w.update;
      w.update = jd => {
        cloudBase(jd);
        const cameraAlt = camera.position.length() - EARTH_R;
        cloudShell.update(sun, cameraAlt);
        const pxScale = ctx.height / (2 * Math.tan(camera.fov * Math.PI / 360));
        for (const { site, field } of fields) {
          const surface = toV(siteAt(site[0], site[1], jd));
          const shown = cameraAlt < 0.08 && camera.position.distanceTo(surface) < 0.16;
          field.group.visible = shown;
          if (!shown) continue;
          const upv = V().copy(surface).normalize();
          const east = V().crossVectors(V().set(0, 1, 0), upv).normalize();
          basis.makeBasis(V().crossVectors(upv, east), upv, east);
          field.group.position.copy(surface);
          field.group.quaternion.setFromRotationMatrix(basis);
          inverse.copy(field.group.quaternion).invert();
          eye.subVectors(camera.position, surface).applyQuaternion(inverse).multiplyScalar(1 / M);
          field.update(eye, sun.dot(upv), pxScale, 1 - THREE.MathUtils.smoothstep(cameraAlt, 0.04, 0.08));
        }
      };
    }
    geo = w;
  }

  return geo;
}
