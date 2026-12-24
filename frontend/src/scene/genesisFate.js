import * as THREE from "three";
import { createLightWaves } from "./genesisDawn";
import { createAtom, createBodies, createField, createGrid, createHoles, createHome, createShatter, createSky, createSoup, createSun, createSystem, mix, smooth, SN_HOSTS, SYSTEM_WORLDS } from "./genesisFateParts";
import { createPlanetTextures } from "./genesisPlanetTextures";

// '우주의 끝' 3D 장면. 부품(genesisFateParts.js)마다 세기 w와 값을 모드·진행 p로 정한다.
//   expand      은하들이 멀어지고 먼 은하에서 초신성이 터짐      darkEnergy  격자가 점점 빠르게 늘어남
//   isolate     먼 은하가 붉고 어두워지며 사라짐                fade        무거운 별부터 꺼지고 기체가 줄어듦
//   redDwarf    마지막 적색왜성이 식음                          remnants    식어 가는 잔해와 갈색왜성의 충돌
//   eject       천체들이 은하 밖으로 튕겨 나감                  evaporate   블랙홀이 작은 것부터 증발함
//   empty       길게 늘어난 빛과 드문 입자                      heat        온도 차이가 사라짐
//   ripGalaxy / ripSystem / ripPlanet / ripAtom   큰 것부터 차례로 찢어짐
//   turn        팽창이 멈추고 되돌아섬                          crunch      은하들이 겹쳐 하나의 별 무리가 됨
//   melt        뜨거운 하늘에서 별이 끓어오름                    crunchEnd   뜨겁고 빽빽한 상태로 돌아감
//   closing     다시 지금의 우주
// 부품을 적지 않은 모드에서는 그 부품이 서서히 사라지고, 값은 마지막 모습 그대로 둔다.
const COOL = [0.36, 0.56, 1], HOT = [1, 0.52, 0.26], RIP = [1, 0.4, 0.34];
const lerp3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const ramp = (list, k) => { const x = Math.min(0.9999, Math.max(0, k)) * (list.length - 1), i = Math.floor(x); return lerp3(list[i], list[i + 1], x - i); };

// 은하장의 크기: 지금 1에서 시작해 점점 빨라진다
const growth = { expand: p => 1 + 0.3 * p, darkEnergy: p => 1.3 + 0.75 * p * p + 0.1 * p, isolate: p => 2.15 * 2 ** (p * 1.3) };
const TARGETS = {
  expand: p => ({ field: { w: 1, scale: growth.expand(p), red: 0.25, blue: 0, dim: 0 }, home: { w: 1, size: 0.62 }, grid: { w: 0.55, zoom: Math.log(growth.expand(p)) / Math.log(4), col: COOL }, nova: p }),
  darkEnergy: p => ({ field: { w: 1, scale: growth.darkEnergy(p), red: 0.35, blue: 0, dim: 0 }, home: { w: 1, size: 0.62 }, grid: { w: 1, zoom: Math.log(growth.darkEnergy(p)) / Math.log(4), col: COOL } }),
  isolate: p => ({ field: { w: 1, scale: growth.isolate(p), red: 0.4 + 1.5 * smooth(0, 0.6, p), blue: 0, dim: smooth(0.38, 0.95, p) }, home: { w: 1, size: mix(0.62, 0.95, smooth(0.35, 0.9, p)), ell: smooth(0.35, 0.8, p) }, grid: { w: 0.7 * (1 - 0.5 * p), zoom: Math.log(growth.isolate(p)) / Math.log(4), col: COOL } }),
  fade: p => ({ home: { w: 1.35, gas: 1 - smooth(0.06, 0.85, p), size: mix(1, 1.75, smooth(0, 0.6, p)), ell: 1, warm: 0.5, out: 0.8 * smooth(0.08, 0.96, p), cold: 0.4 } }),
  redDwarf: p => ({
    home: { w: 1.7, size: 3.2, ell: 1, warm: 0, out: 0.8 + 0.2 * smooth(0.15, 0.97, p), cold: 0.35 },
    // 태양 질량의 약 0.1배인 별은 거성으로 부풀지 않고, 잠시 푸르게 뜨거워진 뒤 백색왜성으로 식는 것으로 계산된다
    sun: { w: 1, radius: mix(0.62, 0.15, smooth(0.62, 0.86, p)), col: ramp([[1, 0.34, 0.14], [1, 0.36, 0.15], [1, 0.42, 0.19], [1, 0.6, 0.36], [0.82, 0.88, 1], [0.55, 0.56, 0.66], [0.15, 0.1, 0.1]], p), boil: 0, calm: smooth(0.6, 0.8, p), glow: mix(0.5, 0.05, smooth(0.7, 1, p)), spot: 1 - smooth(0.32, 0.6, p) },
  }),
  remnants: p => ({ home: { w: 0.7, size: 3, ell: 1, out: 1, cold: 1.1 }, bodies: { w: 1, cool: smooth(0, 0.85, p), hit: p }, holes: { w: 1, life: 0, many: 0, feed: 0 } }),
  eject: p => ({ home: { w: 1.15, size: 1.45, ell: 1, out: 1, cold: 2.6, eject: smooth(0.04, 1, p) }, holes: { w: 1, life: 0, many: 0, feed: 0.35 + 0.45 * smooth(0.2, 0.7, p) * (1 - smooth(0.85, 1, p)) } }),
  evaporate: p => ({ holes: { w: 1, life: p, many: 1, feed: 0 }, soup: { w: 0.28, zoom: 0.1 * p, frac: 0.12, diff: 0, rush: 0.15, hot: 0 } }),
  empty: p => ({ soup: { w: 0.75, zoom: 0.1 + 0.75 * p, frac: mix(0.24, 0.07, p), diff: 0, rush: 0.4, hot: 0 }, waves: { w: 0.55 * (1 - 0.55 * p), p: mix(0.45, 1, p) }, sky: { w: 0.5, col: [0.025, 0.03, 0.06], diff: 0, flow: 0.4 } }),
  heat: p => ({ soup: { w: 0.8, zoom: 0.85, frac: 0.22, diff: 1 - smooth(0.12, 0.8, p), rush: 1.6 * (1 - smooth(0.15, 0.9, p)), hot: 0 }, sky: { w: 0.7, col: [0.055, 0.065, 0.11], diff: 1 - smooth(0.12, 0.8, p), flow: 1 - smooth(0.2, 0.95, p) } }),
  ripGalaxy: p => ({ field: { w: 1, scale: 1.05 * 9 ** (1.35 * p * p), red: 0.35 + p, blue: 0, dim: 0 }, home: { w: 1.3, size: 1.15, rip: smooth(0.34, 1.12, p) }, grid: { w: 0.8, zoom: 1.4 * p * p, col: lerp3(COOL, RIP, p) } }),
  ripSystem: p => ({ system: { w: 1, p }, sun: { w: 1, radius: 0.19, col: [1.2, 1, 0.68], boil: 0, calm: 0, glow: 0.5 }, grid: { w: 0.75, zoom: 2.2 * p * p, col: RIP } }),
  ripPlanet: p => ({ shatter: { w: 1, p, size: 0.95, crack: smooth(0.22, 0.6, p), burst: smooth(0.46, 1.04, p) }, grid: { w: 0.7, zoom: 3.2 * p * p, col: RIP } }),
  ripAtom: p => ({ atom: { w: 1, p }, grid: { w: 0.8 * (1 - smooth(0.92, 1, p)), zoom: 5 * p * p, col: RIP } }),
  turn: p => ({ field: { w: 1, scale: 1.75 - 0.75 * ((p - 0.62) / 0.62) ** 2, red: 0.35 * (1 - smooth(0.4, 0.8, p)), blue: 0.22 * smooth(0.65, 1, p), dim: 0 }, home: { w: 1, size: 0.62 }, grid: { w: 0.9, zoom: Math.log(1.75 - 0.75 * ((p - 0.62) / 0.62) ** 2) / Math.log(4), col: lerp3(COOL, HOT, smooth(0.55, 1, p)) } }),
  crunch: p => { const s = 1.47 * 0.13 ** smooth(-0.35, 1, p) * 1.12; return { field: { w: 1 - 0.82 * smooth(0.45, 1, p), scale: s, red: 0, blue: 0.22 + 0.16 * p, dim: 0 }, home: { w: mix(0.8, 1.7, smooth(0.45, 0.9, p)), size: mix(0.62, 2.7, smooth(0.45, 1, p)), ell: smooth(0.3, 0.7, p), warm: 0 }, grid: { w: 0.8 * (1 - 0.5 * p), zoom: Math.log(s) / Math.log(4), col: HOT }, sky: { w: 0.7 * smooth(0.4, 1, p), col: [0.16, 0.05, 0.025], diff: 0, flow: 0.7 } }; },
  melt: p => ({ sky: { w: mix(0.7, 1, p), col: ramp([[0.16, 0.05, 0.025], [0.3, 0.1, 0.035], [0.48, 0.23, 0.09], [0.62, 0.42, 0.25]], p), diff: 0, flow: 0.9 }, sun: { w: 1, radius: mix(0.78, 0.34, smooth(0.45, 1, p)), col: [1.08, 0.82, 0.46], boil: smooth(0.3, 0.85, p), calm: 0, glow: 0.5 } }),
  crunchEnd: p => { const white = smooth(0.1, 0.72, p), out = smooth(0.86, 1, p); return { sky: { w: 1 - out, col: lerp3([0.62, 0.42, 0.25], [0.7, 0.6, 0.47], white), diff: 0, flow: 1 }, soup: { w: 1.1 * (1 - out), zoom: 30 - 2.6 * p * p - 0.4 * p, frac: mix(0.45, 1, p), diff: 0, rush: 1.2 + 2.4 * p, hot: 1 } }; },
  closing: p => ({ field: { w: 1, scale: 1.1 + 0.18 * p, red: 0.25, blue: 0, dim: 0 }, home: { w: 1.1, size: 0.62 + 0.3 * smooth(0, 0.9, p) }, grid: { w: 0.35, zoom: Math.log(1.1 + 0.18 * p) / Math.log(4), col: COOL } }),
};
// 오른쪽 패널의 암흑 에너지 조절 장치가 쓰는 이름
TARGETS.rip = p => TARGETS.ripGalaxy(p);
const BASE = {
  field: { w: 0, scale: 1, red: 0, blue: 0, dim: 0 }, home: { w: 0, size: 0.62, ell: 0, out: 0, cold: 0, eject: 0, rip: 0, warm: 0, gas: 0 }, grid: { w: 0, zoom: 0, col: COOL },
  sun: { w: 0, radius: 0.5, col: [1, 0.5, 0.2], boil: 0, calm: 0, glow: 0.5, spot: 0 }, bodies: { w: 0, cool: 0, hit: 0 }, holes: { w: 0, life: 0, many: 0, feed: 0 },
  soup: { w: 0, zoom: 0, frac: 1, diff: 0, rush: 0, hot: 0 }, sky: { w: 0, col: [0, 0, 0], diff: 0, flow: 0 }, waves: { w: 0, p: 0 },
  system: { w: 0, p: 0 }, shatter: { w: 0, p: 0, size: 1, crack: 0, burst: 0 }, atom: { w: 0, p: 0 },
};

export function createFate(glowTexture) {
  const group = new THREE.Group();
  const textures = createPlanetTextures();
  const parts = {
    sky: createSky(), grid: createGrid(), field: createField(), home: createHome(glowTexture), sun: createSun(glowTexture), bodies: createBodies(glowTexture),
    holes: createHoles(glowTexture), soup: createSoup(), waves: createLightWaves(), system: createSystem(textures), shatter: createShatter(textures, glowTexture), atom: createAtom(glowTexture),
  };
  for (const k in parts) group.add(parts[k].group);
  // 먼 은하에서 터지는 초신성 둘: 며칠 만에 밝아졌다가 몇 주에 걸쳐 어두워진다
  const novae = SN_HOSTS.map(p => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    group.add(s); return { s, p: new THREE.Vector3(...p).add(new THREE.Vector3(0.09, 0.05, 0.03)) };
  });
  let cur = null;
  return {
    group,
    // 예열 때 한 장씩 그려 둘 행성 무늬(장면이 바뀌는 순간에 한꺼번에 그리면 화면이 멈춘다)
    steps: SYSTEM_WORLDS.map(name => () => textures.get(name)),
    reset() { cur = null; },
    update({ mode, p = 0 }, time, dt, pix) {
      const target = (TARGETS[mode] ?? TARGETS.expand)(p);
      const first = !cur;
      cur ??= structuredClone(BASE);
      const slow = first ? 1 : 1 - Math.exp(-dt * 2.6), fast = first ? 1 : 1 - Math.exp(-dt * 7);
      for (const k in BASE) {
        const c = cur[k], t = target[k];
        if (!t) { c.w = mix(c.w, 0, slow); if (c.w < 0.004) c.w = 0; continue; }
        // 새로 나타나는 부품은 제 모습에서 시작한다(이전 장면의 값에서 끌려오지 않게)
        const snap = c.w < 0.02, goal = { ...BASE[k], ...t };
        for (const n in goal) {
          const rate = n === "w" ? slow : snap ? 1 : fast;
          c[n] = Array.isArray(goal[n]) ? lerp3(c[n], goal[n], rate) : mix(c[n], goal[n], rate);
        }
      }
      for (const k in parts) {
        if (k === "waves") parts.waves.update(cur.waves.w, cur.waves.p, time);
        else if (k === "grid") parts.grid.update(cur.grid);
        else parts[k].update(cur[k], time, pix);
      }
      novae.forEach(({ s, p: at }, i) => {
        const x = target.nova === undefined ? -1 : target.nova - (0.3 + i * 0.22);
        const f = x < 0 ? 0 : Math.min(1, x / 0.02) * Math.exp(-Math.max(0, x - 0.02) / 0.11);
        s.visible = f > 0.01; s.position.copy(at).multiplyScalar(cur.field.scale); s.scale.setScalar(0.16 + 0.34 * f); s.material.color.setRGB(0.92, 0.95, 1).multiplyScalar(f * cur.field.w);
      });
    },
    dispose() { for (const k in parts) parts[k].dispose(); novae.forEach(n => n.s.material.dispose()); textures.dispose(); },
  };
}
