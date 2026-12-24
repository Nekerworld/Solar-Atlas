// 오디세이 이스터에그 앵커: 태양계 곳곳(과 숨은 구역)에 놓인 이스터에그 모델과 발견·상호작용 규칙.
//
// 좌표: 비행 좌표(km, 지구 중심 기준 프레임). 천체는 공전하지 않으므로 앵커 위치는 시작 때 한 번 정한다.
import {
  AdditiveBlending, AnimationMixer, Box3, BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry,
  Line, LineBasicMaterial, LoopOnce, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { DRACOLoader, GLTFLoader } from "three-stdlib";
import { disposeEggModel } from "../eggModelResources";
import { assetUrl } from "../../assetUrl";
import {
  ares3Egg, borgEgg, deathStarEgg, discoverSurfaceEgg, enterpriseEgg, haloEgg, heartOfGoldEgg, hermesEgg,
  isUndiscoveredSurfaceEgg, lGateEgg, lunarMonolith, massRelayEgg, multivacEgg, sandwormEgg, spaceCoreEgg, teapotEgg, tyankiEgg,
} from "../../data/easterEggs";
import { latLonDirection } from "./odysseyMissions";

const AU = 1.495978707e8;
const away = (from, to) => to.clone().sub(from).normalize();
const along = (origin, direction, km) => origin.clone().addScaledVector(direction, km);
const sideOf = (direction, up = new Vector3(0, 1, 0)) => new Vector3().crossVectors(up, direction).normalize();
const surface = (body, lat, lon, lift = 0) => body.position.clone()
  .addScaledVector(latLonDirection(lat, lon).applyQuaternion(body.base), body.radius + lift);

// ───────────────────────────────────────────── 앵커 정의
// kind: approach(다가가면) · dwell(머물면) · land(근처에 착륙하면) · 그 밖은 behavior가 직접 처리
// listed: 비행 목록 "미확인 신호"에 ???로 올려 워프로 찾아갈 수 있게 할지(지표 이스터에그는 직접 탐사)
// revealed(found): 이 조건이 참일 때만 존재(보이고·발견 가능). found는 발견한 기록 id 집합
const ANCHORS = [
  // ── 달·화성·태양계
  { record: lunarMonolith, kind: "land", radiusKm: 15, sizeKm: 0.004, proxy: "monolith", scaleNode: "monolith",
    position: ({ Moon }) => Moon && surface(Moon, -42.1, -7.6, 0.002),
    found: () => "▲ 모노리스에 햇빛이 닿았다 — 강한 전파 신호가 목성 쪽으로 발사되었습니다" },
  { record: ares3Egg, kind: "land", radiusKm: 10, sizeKm: 0.03, proxy: "hab",
    position: ({ Mars }) => Mars && surface(Mars, 31.2, -28.5, 0.005),
    found: () => "🥔 감자밭을 조사했다 — 아레스 3 거주 모듈" },
  { record: sandwormEgg, kind: "dwell", dwell: 4, radiusKm: 40, sizeKm: 0.4, proxy: "worm", behavior: "worm",
    // 지금은 화성 올림피아 사구에 둔다. 오디세이에 가상 사막 행성이 생기면 그 행성으로 옮길 것.
    position: ({ Mars }) => Mars && surface(Mars, 80.5, 175, -0.1),
    found: () => "〰 모래 능선이 움직였다… 모래벌레!" },
  { record: hermesEgg, kind: "approach", radiusKm: 60, sizeKm: 0.26, proxy: "hermes", listed: true, spin: 0.25,
    position: ({ Mars }, sun) => Mars && along(Mars.position, sideOf(away(sun, Mars.position)), Mars.radius * 2.5),
    found: () => "◇ 화성 궤도의 반사광 — 헤르메스호" },
  { record: teapotEgg, kind: "approach", radiusKm: 2, sizeKm: 0.00025, proxy: "teapot", listed: true,
    position: ({ Earth, Mars }) => Earth && Mars && Earth.position.clone().lerp(Mars.position, 0.5).add(new Vector3(0, 0.002 * AU, 0)),
    found: () => "☕ 이름 없는 반사점의 정체 — 찻주전자" },

  // ── 오디세이 조우
  { record: enterpriseEgg, kind: "approach", radiusKm: 400, sizeKm: 0.64, proxy: "enterprise", listed: true, behavior: "enterprise",
    position: ({ Neptune }, sun) => Neptune && along(sun, away(sun, Neptune.position).applyAxisAngle(new Vector3(0, 1, 0), 0.35), 34 * AU),
    found: () => "📡 교신: \"여기는 연방 우주선 엔터프라이즈.\"" },
  { record: borgEgg, kind: "dwell", dwell: 2.5, radiusKm: 300, sizeKm: 3, proxy: "cube", listed: true, behavior: "borg",
    revealed: found => found.has(enterpriseEgg.id),
    position: (_, sun, anchors) => anchors.get(enterpriseEgg.id) && along(anchors.get(enterpriseEgg.id).home, sideOf(away(sun, anchors.get(enterpriseEgg.id).home)), 3 * AU),
    found: () => "◈ 스캔 완료 — 큐브 쪽에서도 이쪽을 스캔하고 있습니다. 저항은 무의미하다." },
  { record: deathStarEgg, kind: "approach", radiusKm: 1200, sizeKm: 160, proxy: "deathstar", listed: true,
    position: ({ Pluto }, sun) => Pluto && along(Pluto.position, sideOf(away(sun, Pluto.position)), Pluto.radius * 14),
    found: () => "◐ 저건 달이 아니야 — 데스스타" },
  { record: tyankiEgg, kind: "dwell", dwell: 3, radiusKm: 4000, sizeKm: 80, proxy: "tyanki", listed: true, behavior: "tyanki",
    position: ({ Saturn }, sun) => Saturn && along(Saturn.position, sideOf(away(sun, Saturn.position)), Saturn.radius * 3.4),
    found: () => "〰 몸을 튼 거대한 그림자 — 티얀키" },
  { record: spaceCoreEgg, kind: "approach", radiusKm: 30, sizeKm: 0.0006, proxy: "core", listed: true, behavior: "core",
    // 지구-달 L2(오래된 중계 위성 자리) 근처
    position: ({ Earth, Moon }) => Earth && Moon && along(Moon.position, away(Earth.position, Moon.position), 64000),
    found: () => "우주입니다. ✅" },
  { record: heartOfGoldEgg, kind: "approach", radiusKm: 500, sizeKm: 0.15, proxy: "heartofgold", listed: true, behavior: "improbable",
    // 10분 중 2분만 나타나는 이상 신호
    revealed: () => (Date.now() / 1000) % 600 < 120,
    position: ({ Jupiter, Saturn }) => Jupiter && Saturn && Jupiter.position.clone().lerp(Saturn.position, 0.5),
    found: () => "✦ 무한 불가능 확률 추진기 작동! 당황하지 마세요." },

  // ── 발견 뒤 열리는 목적지
  { record: massRelayEgg, kind: "approach", radiusKm: 3000, sizeKm: 24, proxy: "relay", listed: true, behavior: "relay", spin: 0.15,
    position: ({ Neptune }, sun) => Neptune && along(sun, away(sun, Neptune.position).applyAxisAngle(new Vector3(0, 1, 0), -1.1), 36 * AU),
    found: () => "◎ 매스 릴레이 점등 — 중심 코어에 머물면 발견한 다른 곳으로 던져집니다" },
  { record: lGateEgg, kind: "gate", radiusKm: 120, sizeKm: 60, proxy: "lgate", listed: true, behavior: "gate",
    position: (bodies, sun) => along(sun, new Vector3(0.3, 1, 0.2).normalize(), 30 * AU),
    found: () => "⊙ 플라스마 안정 — 문이 열렸습니다" },
  { record: haloEgg, kind: "approach", radiusKm: 40000, sizeKm: 20000, proxy: "halo", listed: true, spin: 0.002,
    revealed: found => found.has(lGateEgg.id),
    position: () => HIDDEN_ZONE.clone(),
    found: () => "◯ 숨은 항성계 — 고리 안쪽에 바다와 산맥이 있다" },
  { record: multivacEgg, kind: "approach", radiusKm: 20, sizeKm: 2, proxy: "multivac", listed: true, behavior: "multivac",
    // 소행성대 한가운데(2.75 AU): 세레스에서 공전 방향으로 조금 떨어진 바위들 사이
    position: ({ Ceres }, sun) => along(sun, (Ceres ? away(sun, Ceres.position) : new Vector3(1, 0, 0.3).normalize())
      .applyAxisAngle(new Vector3(0, 1, 0), 0.6), 2.75 * AU),
    found: () => "▤ 숨은 시설 — 멀티백 조작석에 접속합니다" },
];
// L-게이트 너머 숨은 구역(태양계 지도 밖)
const HIDDEN_ZONE = new Vector3(-1, 0.25, 0.6).normalize().multiplyScalar(900 * AU);

// ───────────────────────────────────────────── 임시 모형(모델이 없을 때만)
const mat = (color, emissive = 0x000000, extra = {}) => new MeshStandardMaterial({ color, emissive, roughness: 0.6, metalness: 0.3, ...extra });
const glow = color => new MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false });
function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}
const PROXIES = {
  monolith: () => mesh(new BoxGeometry(0.25, 2.25, 1), mat(0x050505, 0, { roughness: 0.1 })),
  hab: () => { const g = new Group(); g.add(mesh(new CylinderGeometry(1, 1, 0.6, 24), mat(0xeeeeee))); g.add(mesh(new SphereGeometry(0.35, 12, 8), mat(0x88cc66, 0x224411), 0, 0.3, 0)); return g; },
  worm: () => mesh(new CylinderGeometry(0.3, 0.5, 2, 16, 1, true), mat(0x9a7a55)),
  hermes: () => { const g = new Group(); g.add(mesh(new CylinderGeometry(0.06, 0.06, 2, 8), mat(0xcccccc))); const ring = mesh(new TorusGeometry(0.5, 0.06, 8, 32), mat(0xdddddd)); ring.name = "ring"; g.add(ring); return g; },
  teapot: () => mesh(new SphereGeometry(0.5, 16, 12), mat(0xf4efe6, 0, { roughness: 0.2 })),
  enterprise: () => { const g = new Group(); g.add(mesh(new CylinderGeometry(0.5, 0.5, 0.08, 32), mat(0xd8dde4)), mesh(new CylinderGeometry(0.12, 0.12, 0.7, 12), mat(0xd8dde4), 0, -0.2, 0.45)); g.children[1].rotation.x = Math.PI / 2; return g; },
  cube: () => mesh(new BoxGeometry(1, 1, 1), mat(0x1a1d1a, 0x0b3a12)),
  deathstar: () => mesh(new SphereGeometry(0.5, 32, 24), mat(0x8a8f96)),
  tyanki: () => mesh(new ConeGeometry(0.4, 1, 6), mat(0x3a4048)),
  core: () => { const g = new Group(); g.add(mesh(new SphereGeometry(0.5, 20, 14), mat(0xdde2e8)), mesh(new SphereGeometry(0.18, 12, 8), glow(0xffd24a), 0, 0, -0.42)); return g; },
  heartofgold: () => mesh(capsuleLike(), mat(0xffffff, 0x222222)),
  relay: () => { const g = new Group(); const a = mesh(new TorusGeometry(0.45, 0.04, 8, 48), mat(0x6b7280, 0x1b3a6b)); a.name = "ring_a"; const b = a.clone(); b.name = "ring_b"; b.rotation.y = Math.PI / 2; g.add(a, b, mesh(new SphereGeometry(0.12, 16, 12), glow(0x6fb8ff))); return g; },
  lgate: () => { const g = new Group(); g.add(mesh(new ConeGeometry(0.12, 0.3, 8), mat(0x555a66), 0, 0.45, 0), mesh(new ConeGeometry(0.12, 0.3, 8), mat(0x555a66), 0, -0.45, 0)); g.children[1].rotation.z = Math.PI; const plasma = mesh(new SphereGeometry(0.15, 16, 12), glow(0xff9a3c)); plasma.name = "plasma"; plasma.visible = false; g.add(plasma); return g; },
  halo: () => { const g = new Group(); g.add(mesh(new TorusGeometry(0.5, 0.012, 6, 128), mat(0x9aa4ae, 0x0d1a22))); g.children[0].rotation.x = Math.PI / 2; g.add(mesh(new SphereGeometry(0.02, 16, 12), glow(0xfff2c0))); return g; },
  multivac: () => { const g = new Group(); for (let i = -2; i <= 2; i++) g.add(mesh(new BoxGeometry(0.15, 0.4, 0.1), mat(0x3b3f45, 0x331100), i * 0.2, 0, 0)); return g; },
};
// 하트 오브 골드 임시 모형: 둥근 캡슐(운동화 대신)
function capsuleLike() { return new IcosahedronGeometry(0.5, 2).scale(1, 0.4, 0.6); }

// ───────────────────────────────────────────── 앵커 생성·갱신
/**
 * @param scene three 장면(카메라 원점 기준으로 위치를 옮겨 그림)
 * @param space flightSpace(mapBodies, sunPosition)
 * @param hooks { onEvent(event), teleport(km Vector3), landedNear(position, radiusKm) }
 */
export function createEggAnchors(scene, space, hooks) {
  const bodies = {};
  for (const entry of space.mapBodies) {
    bodies[entry.body.name] = { position: entry.position, radius: entry.body.radius, base: entry.base };
  }
  const sun = space.sunPosition;
  const anchors = new Map();
  let disposed = false;
  const draco = new DRACOLoader().setDecoderPath(assetUrl("/assets/models/draco/"));
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const found = new Set();
  const refreshFound = () => { for (const spec of ANCHORS) if (!isUndiscoveredSurfaceEgg(spec.record)) found.add(spec.record.id); };
  refreshFound();

  for (const spec of ANCHORS) {
    const position = spec.position(bodies, sun, anchors);
    if (!position) continue;
    const root = new Group();
    root.name = spec.record.id;
    const host = bodies[spec.record.body];
    if (host) root.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), away(host.position, position));
    const proxy = PROXIES[spec.proxy]?.() ?? mesh(new SphereGeometry(0.5, 12, 8), mat(0xffffff));
    proxy.scale.setScalar(spec.sizeKm);
    root.add(proxy);
    root.visible = false;
    scene.add(root);
    const anchor = { spec, id: spec.record.id, home: position, position: position.clone(), root, proxy, model: null, dwell: 0, state: {} };
    anchors.set(anchor.id, anchor);
    loadModel(anchor);
  }
  // 엔터프라이즈가 남긴 워프 흔적: 보그 큐브 쪽을 가리키는 희미한 선
  const trailMaterial = new LineBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false });
  const trail = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]), trailMaterial);
  trail.visible = false;
  trail.frustumCulled = false;
  scene.add(trail);

  function loadModel(anchor) {
    const url = anchor.spec.model ?? anchor.spec.record.model;
    if (!url) return;
    loader.loadAsync(assetUrl(url)).then(({ scene: model, animations }) => {
      if (disposed) {
        disposeEggModel(model);
        return;
      }
      // 지정된 본체 또는 전체 에셋의 가장 긴 변을 sizeKm에 맞춘다.
      model.updateMatrixWorld(true);
      const box = new Box3().setFromObject(model.getObjectByName(anchor.spec.scaleNode) ?? model);
      const size = box.getSize(new Vector3());
      model.position.sub(box.getCenter(new Vector3()));
      const holder = new Group();
      holder.add(model);
      holder.scale.setScalar(anchor.spec.sizeKm / (Math.max(size.x, size.y, size.z) || 1));
      anchor.root.remove(anchor.proxy);
      disposeEggModel(anchor.proxy);
      anchor.root.add(holder);
      anchor.model = holder;
      const dunes = model.getObjectByName("dunes");
      if (dunes) {
        const groundLift = bodies.Mars.radius - anchor.home.distanceTo(bodies.Mars.position);
        dunes.position.y += (groundLift - model.position.y * holder.scale.y) / holder.scale.y;
      }
      if (animations.length) {
        anchor.mixer = new AnimationMixer(model);
        anchor.clips = new Map(animations.map(clip => [clip.name, clip]));
        playClip(anchor, "idle");
        if (anchor.state.turned) playClip(anchor, "turn");
        if (anchor.state.rising) playClip(anchor, "rise");
        if (anchor.state.phase === "warp") playClip(anchor, "warp");
      }
      const plasma = model.getObjectByName("plasma");
      if (plasma) plasma.visible = Boolean(anchor.state.top && anchor.state.bottom);
    }).catch(() => { /* 모델이 아직 없으면 임시 모형 유지 */ });
  }

  function playClip(anchor, name) {
    const clip = anchor.clips?.get(name);
    if (!clip) return;
    const action = anchor.mixer.clipAction(clip);
    if (name === "rise" || name === "warp") action.setLoop(LoopOnce, 1);
    action.reset().play();
  }

  const exists = anchor => !anchor.spec.revealed || anchor.spec.revealed(found);
  const node = (anchor, name) => (anchor.model ?? anchor.proxy).getObjectByName(name);

  async function discover(anchor, extra = {}) {
    if (found.has(anchor.id) && !extra.repeat) return;
    found.add(anchor.id);
    await discoverSurfaceEgg(anchor.spec.record);
    hooks.onEvent({ type: "egg", id: anchor.id, text: anchor.spec.found(), ...extra });
  }

  // 머문 시간·거리 판정 뒤 행동
  function behave(anchor, distance, dt, now) {
    const { spec, state } = anchor;
    const near = distance < spec.radiusKm;
    switch (spec.behavior) {
      case "enterprise": {
        if (state.phase === "gone") return;
        if (near && !state.phase) {
          state.phase = "escort"; state.t = 0;
          discover(anchor);
        }
        if (state.phase === "escort") {
          state.t += dt;
          if (state.t > 6) {
            state.phase = "warp";
            state.t = 0;
            playClip(anchor, "warp");
            hooks.onEvent({ type: "egg-note", text: "✧ 엔터프라이즈가 워프로 사라졌다 — 흔적이 남았다" });
          }
        } else if (state.phase === "warp") {
          state.t += dt;
          // 앞(-Z 대신 태양 반대 방향)으로 급가속하며 사라진다
          anchor.position.addScaledVector(away(sun, anchor.home), 2e5 * state.t * dt);
          if (state.t > 1.6) { state.phase = "gone"; anchor.root.visible = false; }
        }
        return;
      }
      case "borg": {
        if (!near) { anchor.dwell = 0; return; }
        anchor.dwell += dt;
        // 가까이 오면 패널이 구역별로 켜진다(모델의 panels_* 노드)
        (anchor.model ?? anchor.proxy).traverse(child => { if (/^panels_/.test(child.name)) child.visible = anchor.dwell > Number(child.name.split("_")[1] ?? 0) * 0.3; });
        if (anchor.dwell >= spec.dwell) discover(anchor, { effect: "borg-scan" });
        return;
      }
      case "worm": {
        if (!near) { anchor.dwell = 0; return; }
        anchor.dwell += dt;
        if (anchor.dwell >= spec.dwell && !state.rising) {
          state.rising = now;
          playClip(anchor, "rise");
          discover(anchor, { repeat: true });
        }
        return;
      }
      case "tyanki":
      case "core": {
        if (spec.kind === "dwell") {
          anchor.dwell = near ? anchor.dwell + dt : 0;
          if (anchor.dwell >= spec.dwell && !state.turned) {
            state.turned = now;
            playClip(anchor, "turn");
            discover(anchor);
          }
        } else if (near) { state.turned = state.turned ?? now; discover(anchor); }
        return;
      }
      case "improbable": {
        if (near && !state.done) { state.done = true; discover(anchor, { effect: "improbability", repeat: true }); }
        if (!near) state.done = false;
        return;
      }
      case "relay": {
        if (near) discover(anchor);
        // 중심 코어 근처에 머물면 발견한 다른 목적지로 던진다
        const core = distance < Math.max(spec.sizeKm * 2, 60);
        anchor.dwell = core && found.has(anchor.id) ? anchor.dwell + dt : 0;
        if (anchor.dwell > 2) {
          anchor.dwell = 0;
          const target = [...anchors.values()].filter(other => other !== anchor && found.has(other.id) && exists(other) && other.spec.listed).pop();
          if (target) {
            hooks.teleport(target.position.clone().add(new Vector3(0, target.spec.radiusKm * 0.6 + target.spec.sizeKm, 0)));
            hooks.onEvent({ type: "egg-note", text: `◎ 질량 효과장 가속 → ${target.spec.record.displayName}` });
          } else hooks.onEvent({ type: "egg-note", text: "◎ 릴레이가 연결할 목적지가 없습니다 — 다른 신호를 먼저 찾아보세요" });
        }
        return;
      }
      case "gate": {
        // 위·아래 방출기를 각각 지나가며 켜고, 가운데로 들어가면 숨은 구역으로
        const top = along(anchor.position, new Vector3(0, 1, 0), spec.sizeKm * 0.45);
        const bottom = along(anchor.position, new Vector3(0, -1, 0), spec.sizeKm * 0.45);
        const ship = hooks.shipKm();
        for (const [key, point, label] of [["top", top, "위"], ["bottom", bottom, "아래"]]) {
          if (!state[key] && ship.distanceTo(point) < spec.sizeKm * 0.3) {
            state[key] = true;
            hooks.onEvent({ type: "egg-note", text: `⊙ ${label}쪽 방출기 점화 (${Number(!!state.top) + Number(!!state.bottom)}/2)` });
          }
        }
        const plasma = node(anchor, "plasma");
        if (plasma) plasma.visible = Boolean(state.top && state.bottom);
        if (state.top && state.bottom && distance < spec.sizeKm * 0.2) {
          state.top = state.bottom = false;
          discover(anchor).then(() => {
            const halo = anchors.get(haloEgg.id);
            if (halo) hooks.teleport(along(halo.position, new Vector3(0, 0.3, 1).normalize(), halo.spec.sizeKm * 1.6));
          });
        }
        return;
      }
      case "multivac": {
        // 다가가면 조작석만 연다. 발견은 모든 질문을 마친 뒤의 "빛이 있으라" 연출 끝에(MultivacConsole)
        if (near && !state.open) { state.open = true; hooks.onEvent({ type: "egg-note", id: anchor.id, text: spec.found(), effect: "multivac" }); }
        if (!near) state.open = false;
        return;
      }
      default:
        if (spec.kind === "dwell") {
          anchor.dwell = near ? anchor.dwell + dt : 0;
          if (anchor.dwell >= spec.dwell) discover(anchor);
        } else if (spec.kind === "land") {
          if (near && hooks.landed()) discover(anchor);
        } else if (near) discover(anchor);
    }
  }

  let last = performance.now();
  return {
    // cameraOffset: 카메라 원점(km), 매 프레임
    update(cameraOffset) {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const ship = hooks.shipKm();
      for (const anchor of anchors.values()) {
        const alive = exists(anchor) && anchor.state.phase !== "gone";
        const distance = ship.distanceTo(anchor.position);
        // 크기의 2만 배 안에서만 그린다(그보다 멀면 점보다 작다)
        anchor.root.visible = alive && distance < Math.max(anchor.spec.sizeKm * 2e4, 50);
        if (alive) behave(anchor, distance, dt, now);
        if (!anchor.root.visible) continue;
        anchor.root.position.copy(anchor.position).sub(cameraOffset);
        anchor.mixer?.update(dt);
        if (anchor.spec.spin && !anchor.clips?.has("idle")) {
          (node(anchor, "ring") ?? node(anchor, "ring_a") ?? anchor.root).rotation.y += anchor.spec.spin * dt;
        }
        if (anchor.spec.behavior === "worm") {
          // 모래벌레: 솟아올랐다가(3초) 다시 잠긴다(3초)
          const t = anchor.state.rising ? (now - anchor.state.rising) / 1000 : -1;
          const lift = t < 0 || t > 6 ? -1 : Math.sin(Math.PI * t / 6);
          const worm = node(anchor, "worm_body");
          const height = anchor.spec.sizeKm * (lift * 1.2 - 0.2);
          if (worm) {
            worm.position.y = height / anchor.model.scale.y;
            const dunes = node(anchor, "dunes");
            if (dunes) dunes.scale.y = t < 0 && anchor.dwell > 0 ? 1 + 0.27 * Math.sin(anchor.dwell * 5) : 1;
          }
          else anchor.root.position.addScaledVector(away(bodies.Mars?.position ?? sun, anchor.position), height);
          if (t > 6) anchor.state.rising = 0;
        }
        if (anchor.state.turned && ["tyanki", "core"].includes(anchor.spec.behavior)) {
          const t = Math.min(1, (now - anchor.state.turned) / 2500);
          anchor.root.rotation.y = t * Math.PI * (anchor.spec.behavior === "core" ? 2 : 0.6);
        }
      }
      const enterprise = anchors.get(enterpriseEgg.id);
      const borg = anchors.get(borgEgg.id);
      trail.visible = Boolean(enterprise?.state.phase === "gone" && borg && !found.has(borg.id));
      if (trail.visible) {
        trail.geometry.setFromPoints([enterprise.home.clone().sub(cameraOffset), borg.position.clone().sub(cameraOffset)]);
      }
    },
    // 비행 목록 "미확인 신호": 존재하는 앵커를 ???(발견 전) 또는 이름으로
    catalog() {
      refreshFound();
      const items = [...anchors.values()].filter(anchor => anchor.spec.listed && exists(anchor) && anchor.state.phase !== "gone")
        .map(anchor => ({ id: anchor.id, name: found.has(anchor.id) ? anchor.spec.record.displayName : "???", kind: "미확인 신호" }));
      return items.length ? [{ title: "미확인 신호", items }] : [];
    },
    targetById(id) {
      const anchor = anchors.get(id);
      if (!anchor || !exists(anchor)) return null;
      return { id, position: anchor.position, radiusKm: Math.max(anchor.spec.radiusKm * 0.5, anchor.spec.sizeKm * 4), name: found.has(id) ? anchor.spec.record.displayName : "???" };
    },
    // 코덱스 "위치로 이동": 앵커 근처의 대기 지점(km). 지표 이스터에그는 그 천체 위쪽, 나머지는 태양 쪽 앞.
    standoff(id) {
      const anchor = anchors.get(id);
      if (!anchor || !exists(anchor)) return null;
      const host = anchor.spec.record.body && bodies[anchor.spec.record.body];
      const dir = host ? away(host.position, anchor.position) : away(anchor.position, sun);
      const gap = host ? Math.max(40, anchor.spec.radiusKm * 4) : Math.max(anchor.spec.radiusKm * 2.5, anchor.spec.sizeKm * 6);
      return along(anchor.position, dir, gap);
    },
    dispose() {
      disposed = true;
      for (const anchor of anchors.values()) {
        anchor.mixer?.stopAllAction();
        disposeEggModel(anchor.root);
        scene.remove(anchor.root);
      }
      scene.remove(trail);
      trail.geometry.dispose();
      trailMaterial.dispose();
      draco.dispose();
    },
  };
}
