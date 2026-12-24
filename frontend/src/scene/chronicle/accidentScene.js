// 발사 도중의 사고: 챌린저(이음매의 불꽃, 73초의 분해)와 컬럼비아(단열재 충돌).
// 모든 모습을 발사 뒤 흐른 시간만으로 정해 되감아도 같다. 승무원실은 따로 그리지 않는다.
import * as THREE from "three";
import { jdOf } from "../../utils/missionClock";
import { CHALLENGER, COLUMBIA_FOAM } from "../../data/chronicle/accidents";
import { createStreaks, randomFrom } from "./entryBreakup";
import { NOISE } from "./entryHeat";
import { siteAt } from "./paths";
import { M, flameFlicker, toV } from "./stageShared";

const smooth = THREE.MathUtils.smoothstep, { lerp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 저항을 받아 느려지는 물체가 나아간 거리(처음 속도 1 m/s, tau: 느려지는 시간)
const coast = (s, tau) => tau * (1 - Math.exp(-s / tau));

/** 햇빛을 받는 울퉁불퉁한 연기 뭉치들. put(자리, 지름, 진하기, 색, 불빛, 씨앗) */
function createSmokePuffs(count) {
  const geometry = new THREE.BufferGeometry();
  const make = (name, size) => {
    const attribute = new THREE.BufferAttribute(new Float32Array(count * size), size);
    geometry.setAttribute(name, attribute);
    return attribute;
  };
  const position = make("position", 3), color = make("tint", 3), shape = make("shape", 4); // 지름, 진하기, 불빛, 씨앗
  const uniforms = { pxScale: { value: 500 }, sun: { value: vec(0, 1, 0) } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
    vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec3 tint; attribute vec4 shape; uniform float pxScale; uniform vec3 sun;
    varying vec3 vTint; varying vec3 vShape; varying vec3 vSun;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = min(1000.0, shape.x * length(modelViewMatrix[0].xyz) * pxScale / max(1e-12, -mv.z));
      vTint = tint; vShape = shape.yzw;
      // 카메라 바로 앞의 뭉치는 화면을 흐린 원판으로 덮으므로 옅게 한다
      vShape.x *= smoothstep(0.6, 2.0, -mv.z / max(1e-12, shape.x * length(modelViewMatrix[0].xyz))); vSun = normalize(mat3(viewMatrix) * sun);
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `#include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec3 vTint; varying vec3 vShape; varying vec3 vSun;
    ${NOISE}
    void main(){
      #include <logdepthbuf_fragment>
      vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
      float r = length(p);
      float lump = 0.5 * ehNoise(vec3(p * 1.9 + vShape.z * 3.1, vShape.z)) + 0.32 * ehNoise(vec3(p * 5.3, vShape.z + 7.0)) + 0.18 * ehNoise(vec3(p * 12.0, vShape.z + 3.0));
      float a = (1.0 - smoothstep(0.35, 0.95, r + (0.5 - lump) * 1.15)) * (1.0 - smoothstep(0.85, 1.0, r)) * vShape.x;
      if (a < 0.004) discard;
      vec3 n = vec3(p + (lump - 0.5) * 0.9, sqrt(max(0.05, 1.0 - r * r)));
      float light = 0.66 + 0.42 * dot(normalize(n), vSun);
      vec3 c = vTint * light * (0.8 + 0.4 * lump);
      vec3 fire = mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.86, 0.52), smoothstep(0.35, 0.8, lump * (1.25 - r * 0.5)));
      gl_FragColor = vec4(mix(c, fire, vShape.y * (0.55 + 0.45 * lump)), a);
    }` }));
  points.name = "accident_smoke";
  points.frustumCulled = false;
  let used = 0;
  return {
    points,
    begin(pxScale, sun) { used = 0; uniforms.pxScale.value = pxScale; uniforms.sun.value.copy(sun); },
    put(at, size, alpha, tint, fire, seed) {
      if (used >= count || alpha < 0.005) return;
      position.setXYZ(used, at.x, at.y, at.z);
      color.setXYZ(used, tint[0], tint[1], tint[2]);
      shape.setXYZW(used++, size, Math.min(1, alpha), fire, seed);
    },
    end() {
      geometry.setDrawRange(0, used);
      points.visible = used > 0;
      position.needsUpdate = color.needsUpdate = shape.needsUpdate = true;
    },
  };
}

/** 발사대에 붙은 좌표(X 북쪽, Y 위, Z 동쪽, m)로 본 기체의 자리와 자세. 공기와 함께 도는 좌표라 연기가 제자리에 머문다 */
function padFrame(plan, site) {
  const t0 = plan.t0;
  const frames = new Map();
  const frameAt = sec => {
    const jd = t0 + sec / 86400;
    const origin = toV(siteAt(site[0], site[1], jd));
    const up = origin.clone().normalize();
    const east = vec().crossVectors(UP, up).normalize();
    return { origin, quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec().crossVectors(up, east), up, east)) };
  };
  const at = sec => {
    const { origin, quaternion } = frameAt(sec);
    return toV(plan.craft(t0 + sec / 86400)).sub(origin).applyQuaternion(quaternion.invert()).divideScalar(M);
  };
  const pose = sec => {
    if (!frames.has(sec)) {
      const position = at(sec), velocity = at(sec + 0.5).sub(at(sec - 0.5));
      // stageGeo의 updateLaunch와 같은 자세: 처음 12초는 곧게 오르고 차츰 나아가는 쪽으로 눕는다
      const nose = UP.clone().lerp(velocity.clone().normalize(), Math.min(1, Math.max(0, (sec - 12) / 90))).normalize();
      if (frames.size > 400) frames.clear();
      frames.set(sec, { position, velocity, nose, quaternion: new THREE.Quaternion().setFromUnitVectors(UP, nose) });
    }
    return frames.get(sec);
  };
  return { frameAt, pose };
}

const WHITE = [0.94, 0.94, 0.95], GREY = [0.13, 0.12, 0.12], BROWN = [0.72, 0.42, 0.24], EXHAUST = [0.9, 0.88, 0.85];
const JOINT = vec(5.0, 12.4, -8.9);   // 오른쪽 부스터 뒤쪽 이음매에서 탱크를 비스듬히 보는 쪽
const PIVOT = vec(4.2, 34, -7.1);     // 부스터를 탱크에 잡아 두는 위쪽 지지대
const CAMERA = [[-15, 150], [0, 105], [0.25, 260], [0.8, 520], [2.5, 1500], [6, 2700], [14, 5200], [26, 9500], [38, 14000], [60, 17000]];

/** 챌린저 STS-51-L. solids: [왼쪽, 오른쪽] 부스터 { group(원점이 기체 밑면), plume } */
export function buildChallengerAccident({ plan, site, parent, solids }) {
  const T = CHALLENGER;
  const frame = padFrame(plan, site);
  const last = frame.pose(T.breakup);
  const holder = new THREE.Group();
  holder.name = "accident";
  holder.scale.setScalar(M);
  parent.add(holder);
  const puffs = createSmokePuffs(3600);
  holder.add(puffs.points);
  const flames = createStreaks(24, "burnup");
  holder.add(flames);
  for (const { group } of solids) { group.visible = false; holder.add(group); }

  // 분해 순간의 진행 방향(forward)과 그 옆
  const center = vec(0, 26, -5).applyQuaternion(last.quaternion).add(last.position);
  const speed = last.velocity.length();
  const forward = last.velocity.clone().normalize();
  const side = vec(1, 0, 0).addScaledVector(forward, -forward.x).normalize();
  const lift = vec().crossVectors(side, forward);
  const rnd = randomFrom(51);
  const ball = () => { let v; do v = vec(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (v.lengthSq() > 1); return v; };
  // 터진 연료가 만든 큰 구름
  const cloud = Array.from({ length: 300 }, (_, i) => ({ from: ball().multiply(vec(8, 24, 8)).applyQuaternion(last.quaternion), after: i < 190 ? rnd() * 0.35 : rnd() * 1.6, out: ball().multiplyScalar(70 + 150 * rnd()), tau: 0.35 + 1.5 * rnd() ** 1.6, size: 46 + 95 * rnd(), seed: rnd() * 40, brown: rnd() < 0.09, glow: 0.7 + 1.5 * rnd() }));
  // 흰 꼬리를 끌며 포물선을 그리는 조각들
  const debris = Array.from({ length: 36 }, () => ({ out: ball().multiplyScalar(95), tau: 1.8 + 8 * rnd() ** 2, size: 7 + 12 * rnd(), seed: rnd() * 40, smoke: 5 + 13 * rnd() }));
  const spot = vec(), from = vec();
  const gasAt = (out, piece, s) => out.copy(center).add(piece.from).addScaledVector(forward, speed * coast(s, piece.tau)).addScaledVector(piece.out, coast(s, 1.3));
  const debrisAt = (out, piece, s) => {
    out.copy(center).addScaledVector(forward, speed * coast(s, piece.tau)).addScaledVector(piece.out, coast(s, 3.5));
    out.y -= 2300 * Math.log(Math.cosh(s * 9.8 / 150)); // 떨어지는 속도는 초속 150 m쯤에서 더 늘지 않는다
    return out;
  };
  // 두 부스터: 구름을 뚫고 나와 엇갈린 뒤 V자로 갈라진다
  const solidAt = (out, i, s) => {
    const sign = i ? 1 : -1;
    return out.copy(center).addScaledVector(forward, speed * s * 0.86 - 5 * s * s)
      .addScaledVector(side, sign * (6 - 34 * coast(s, 6) * smooth(s, 0, 2) - (i ? 1.75 : 1.25) * s * s))
      .addScaledVector(lift, sign * 26 * Math.sin(s * 0.42) * smooth(s, 0.5, 5) - (i ? 1.1 : 0.2) * s * s);
  };
  const trails = solids.map((_, i) => Array.from({ length: Math.ceil((T.destruct - T.breakup) / 0.085) }, (_, k) => ({ s: k * 0.085, at: solidAt(vec(), i, k * 0.085), seed: rnd() * 40 })));
  const smokeAt = T.smoke.map(sec => { const { position, quaternion } = frame.pose(sec + 0.02); return JOINT.clone().applyQuaternion(quaternion).add(position); });

  const focus = vec(), local = vec(), away = vec(), rolled = new THREE.Quaternion(), turn = new THREE.Quaternion();
  let now = -Infinity;
  const place = (group, i, position, quaternion) => {
    // group의 원점은 기체 밑면이다: 부스터 가운데가 position에 오게 놓는다
    local.set(i ? 6.1 : -6.1, 22, -7.1).applyQuaternion(quaternion);
    group.position.copy(position).sub(local);
    group.quaternion.copy(quaternion);
    group.visible = true;
  };
  const focusAt = s => {
    if (s <= 0) return center.clone();
    const gas = center.clone().addScaledVector(forward, speed * coast(s, 1.1));
    const pair = solidAt(vec(), 0, Math.min(s, 40)).add(solidAt(vec(), 1, Math.min(s, 40))).multiplyScalar(0.5);
    return gas.lerp(pair, 0.52 * smooth(s, 2, 16));
  };

  return {
    /** 기체가 부서진 뒤인가 */
    over: () => now >= T.breakup,
    loose: () => now >= T.strut,
    position: vec(),
    update(jd, { sun, pxScale }) {
      const sec = (jd - plan.t0) * 86400;
      now = sec;
      const { origin, quaternion } = frame.frameAt(sec);
      holder.position.copy(origin);
      holder.quaternion.copy(quaternion);
      holder.updateMatrix();
      holder.visible = sec > 0 && sec < 400;
      for (const { group } of solids) group.visible = false;
      if (!holder.visible) return;
      puffs.begin(pxScale, sun);
      flames.begin();
      // 이륙 직후의 검은 연기
      T.smoke.forEach((at, i) => {
        const old = sec - at;
        if (old < 0 || old > 5) return;
        spot.copy(smokeAt[i]).add(away.set(2.2, 0.8, -1.6).multiplyScalar(coast(old, 1.4)));
        puffs.put(spot, 1.8 + 4.2 * coast(old, 1.6), 0.75 * smooth(old, 0, 0.12) * (1 - smooth(old, 0.8, 5)), GREY, 0, i * 3.7);
      });
      const pose = frame.pose(Math.min(sec, T.breakup));
      const s = sec - T.breakup;
      if (sec >= T.flame && s < 0) {
        // 이음매의 불기둥: 공기 흐름에 밀려 뒤로 눕고, 탱크에서 수소가 새면 더 크고 밝아진다
        const grown = sec < T.plume ? 0.25 + 0.2 * smooth(sec, T.flame, T.plume) : lerp(0.5, 1, smooth(sec, T.plume, T.leak));
        const fed = smooth(sec, T.leak, T.leak + 2.5);
        flames.flow.set(0.1, -1, -0.24).normalize().applyQuaternion(pose.quaternion);
        for (let i = 0; i < 7; i++) {
          const wave = 0.8 + 0.2 * Math.sin(sec * (31 + i * 7) + i * 2.1);
          spot.copy(JOINT).add(away.set(Math.sin(i * 2.4) * 0.35, -i * 0.5, Math.cos(i * 1.7) * 0.35)).applyQuaternion(pose.quaternion).add(pose.position);
          flames.put(spot, (0.45 + 0.75 * grown + 0.9 * fed) * (1 - i * 0.06), (7 + 11 * grown + 18 * fed) * wave * (1 - 0.35 * (i % 2)), 0.95 * wave);
        }
        if (fed > 0) for (let i = 0; i < 5; i++) {
          spot.set(2.4 - i * 0.9, 11 - i * 0.6, -9.4).applyQuaternion(pose.quaternion).add(pose.position);
          flames.put(spot, 1.5 + 1.1 * fed, (15 + 17 * fed) * (0.85 + 0.15 * Math.sin(sec * 23 + i * 1.3)), 0.6 * fed);
        }
        // 분해 직전 탱크 아래에서 뿜어 나온 흰 증기
        const vapor = smooth(sec, 72.95, T.breakup);
        for (let i = 0; i < 16 && vapor > 0; i++) {
          spot.set(Math.sin(i * 2.4) * 4.5, 12 - vapor * 9 * (i / 8), -7 + Math.cos(i * 2.4) * 4.5).applyQuaternion(pose.quaternion).add(pose.position);
          puffs.put(spot, 5 + 11 * vapor, 0.7 * vapor, WHITE, 0.25 * vapor, i * 2.3);
        }
      }
      if (sec >= T.strut && sec < T.destruct) {
        const swing = 0.11 * smooth(sec, T.strut, T.breakup);
        solids.forEach(({ group, plume }, i) => {
          if (s < 0) {
            // 아래쪽이 풀린 오른쪽 부스터는 위쪽 지지대를 축으로 돈다
            turn.setFromAxisAngle(away.set(0, 0, 1), i ? swing : 0);
            local.copy(PIVOT).applyQuaternion(turn).sub(PIVOT).negate().applyQuaternion(pose.quaternion);
            group.position.copy(pose.position).add(i ? local : local.set(0, 0, 0));
            group.quaternion.copy(pose.quaternion).multiply(turn);
            group.visible = true;
          } else {
            solidAt(spot, i, s);
            solidAt(from, i, s + 0.2).sub(spot).normalize();
            turn.setFromUnitVectors(away.copy(UP).applyQuaternion(pose.quaternion), from);
            rolled.copy(turn).multiply(pose.quaternion);
            place(group, i, spot, rolled);
          }
          if (plume) { plume.visible = true; plume.scale.set(1, flameFlicker(), 1); }
        });
      }
      if (s >= 0) {
        for (const piece of cloud) {
          const old = s - piece.after;
          if (old < 0) continue;
          gasAt(spot, piece, old).addScaledVector(forward, speed * piece.after * 0.5);
          spot.x -= old * 6; spot.z += old * 9; // 높은 곳의 바람
          const fire = Math.exp(-old / (0.55 * piece.glow));
          puffs.put(spot, piece.size * (0.16 + 0.19 * smooth(old, 0, 0.25) + 1.5 * coast(old, 1.6) / 1.6 + 0.028 * old), 0.85 * smooth(old, 0, 0.08) * lerp(1, 0.5, smooth(old, 8, 60)), piece.brown ? BROWN : WHITE, fire, piece.seed);
        }
        for (const piece of debris) {
          for (let k = 0; k < 34; k++) {
            const when = piece.smoke * (k / 34) ** 2; // 빠른 처음에는 촘촘히 잇는다
            if (when > s) break;
            const old = s - when;
            debrisAt(spot, piece, when);
            spot.x -= old * 6; spot.z += old * 9;
            puffs.put(spot, piece.size * (0.7 + 0.28 * old ** 0.7) * (0.5 + 0.5 * smooth(old, 0, 1)), 0.42 * (1 - k / 40) * Math.exp(-old / 30), WHITE, 0.8 * Math.exp(-old / 0.3) * Math.exp(-when / 1.5), piece.seed + k);
          }
        }
        for (const trail of trails) for (const point of trail) {
          const old = s - point.s;
          if (old < 0.03) break;
          spot.copy(point.at);
          spot.x -= old * 6; spot.z += old * 9;
          puffs.put(spot, 34 + 20 * Math.sqrt(old) + 1.2 * old, 0.62 * smooth(old, 0, 0.25) * Math.exp(-old / 90), EXHAUST, 0.55 * Math.exp(-old / 0.18), point.seed);
        }
        // 지상 명령으로 두 부스터를 터뜨린다
        const burst = sec - T.destruct;
        if (burst >= 0) solids.forEach((_, i) => {
          solidAt(from, i, T.destruct - T.breakup);
          for (let k = 0; k < 26; k++) {
            const { out, seed } = cloud[k + i * 26];
            spot.copy(from).addScaledVector(out, 0.9 * coast(burst, 1.2)).addScaledVector(forward, 160 * coast(burst, 0.9));
            puffs.put(spot, 40 + 120 * coast(burst, 1.4), 0.8 * smooth(burst, 0, 0.06), EXHAUST, Math.exp(-burst / 0.7), seed);
          }
        });
      }
      puffs.end();
      flames.end();
      focus.copy(focusAt(s));
      if (s > 0) this.position.copy(focus).applyMatrix4(holder.matrix);
    },
    /** 불꽃이 난 뒤쪽에서 보다가, 부서진 뒤에는 멀리 물러나 하늘에 남은 자취를 함께 담는다 */
    view() {
      const s = now - T.breakup;
      const pose = frame.pose(Math.min(now, T.breakup));
      const joint = vec(3, 15, -7).applyQuaternion(pose.quaternion).add(pose.position);
      const middle = vec(0, 24, -6).applyQuaternion(pose.quaternion).add(pose.position);
      const target = s > 0 ? focusAt(s) : joint.lerp(middle, smooth(now, 68, 73));
      if (s > 0) target.lerp(middle, 1 - smooth(s, 0, 0.8));
      const i = Math.max(1, CAMERA.findIndex(([at]) => at > s));
      const [a, near] = CAMERA[i - 1], [b, far] = CAMERA[i];
      const dist = Math.exp(lerp(Math.log(near), Math.log(far), THREE.MathUtils.clamp((s - a) / (b - a), 0, 1)));
      // 처음에는 이음매가 보이는 탱크 뒤쪽, 나중에는 케이프 커내버럴에서 올려다보듯 서쪽 아래
      const close = vec(0.5, -0.16, -0.85).applyQuaternion(pose.quaternion).normalize();
      const dir = close.lerp(vec(-0.42, -0.34, -0.84), smooth(s, 0.4, 7)).normalize();
      const { quaternion } = holder;
      return { target: target.applyMatrix4(holder.matrix), dist: dist * M, dir: dir.applyQuaternion(quaternion), up: UP.clone().applyQuaternion(quaternion), lock: true, follow: true, fov: 42 };
    },
  };
}

const BIPOD = vec(-1.0, 35.2, -2.4), WING = vec(-5.3, 24.4, -1.5);
/** 컬럼비아 STS-107: 외부 연료탱크에서 떨어진 단열재가 왼쪽 날개 앞전에 부딪힌다. 좌표는 기체에 붙은 m */
export function buildFoamStrike(parent) {
  const T = COLUMBIA_FOAM;
  const t0 = jdOf(T.liftoff);
  const holder = new THREE.Group();
  holder.name = "accident";
  holder.scale.setScalar(M);
  parent.add(holder);
  const shape = new THREE.IcosahedronGeometry(0.36, 1);
  const { position } = shape.attributes;
  const rnd = randomFrom(107);
  const bumps = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => v.toFixed(3)).join();
    if (!bumps.has(key)) bumps.set(key, 0.72 + 0.5 * rnd());
    position.setXYZ(i, position.getX(i) * bumps.get(key) * 1.25, position.getY(i) * bumps.get(key) * 0.8, position.getZ(i) * bumps.get(key) * 0.4);
  }
  shape.computeVertexNormals();
  const foam = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: "#d9924a", roughness: 1, flatShading: true }));
  foam.name = "foam";
  holder.add(foam);
  const puffs = createSmokePuffs(80);
  holder.add(puffs.points);
  const dust = Array.from({ length: 70 }, () => ({ out: vec(-2 - 9 * rnd(), -50 - 130 * rnd(), -4 - 16 * rnd()), size: 0.25 + 0.9 * rnd() ** 2, seed: rnd() * 40 }));
  const spot = vec();
  let now = -Infinity;
  return {
    over: () => false,
    loose: () => false,
    close: () => smooth(now, 74, 80) * (1 - smooth(now, 85, 90)),
    update(jd, { sun, pxScale, craftPos, quaternion }) {
      now = (jd - t0) * 86400;
      holder.position.copy(craftPos);
      holder.quaternion.copy(quaternion);
      holder.updateMatrix();
      holder.visible = now > T.shed && now < T.hit + 3;
      if (!holder.visible) return;
      // 떨어진 순간부터 바람을 받아 점점 빨라진다
      const f = (now - T.shed) / (T.hit - T.shed);
      foam.visible = f <= 1;
      foam.position.copy(BIPOD).lerp(WING, f * f);
      foam.rotation.set(f * 9, f * 5, f * 3);
      puffs.begin(pxScale, sun);
      const old = now - T.hit;
      if (old >= 0) for (const { out, size, seed } of dust) {
        spot.copy(WING).addScaledVector(out, coast(old, 0.7));
        puffs.put(spot, size * (1 + 9 * old), 0.75 * Math.exp(-old / 0.35), [0.93, 0.72, 0.48], 0, seed);
      }
      puffs.end();
    },
    /** 왼쪽 날개와 탱크 사이가 보이는 자리에서 떨어지는 조각을 따라가다가, 부딪히는 순간 날개 앞전으로 바짝 다가간다 */
    view(base) {
      const k = this.close();
      if (!k) return base;
      const chase = smooth(now, 81.6, 81.78), hit = smooth(now, 81.85, 82.0);
      const f = THREE.MathUtils.clamp((now - T.shed) / (T.hit - T.shed), 0, 1);
      const target = vec(-3.6, 26.6, -1.8).lerp(BIPOD.clone().lerp(WING, f * f), chase).lerp(WING, hit).applyMatrix4(holder.matrix);
      const dir = vec(-0.95, 0.3, -0.1).lerp(vec(-0.84, 0.36, -0.4), hit).applyQuaternion(holder.quaternion).normalize();
      const dist = lerp(lerp(38, 21, chase), 11, hit);
      return { ...base, target: base.target.lerp(target, k), dist: Math.exp(lerp(Math.log(base.dist), Math.log(dist * M), k)), dir: base.dir.lerp(dir, k).normalize(), lock: true };
    },
  };
}
