import * as THREE from "three";

// '태양계의 탄생' 행성 무늬: 이미지 파일 없이 캔버스로 그리는 가벼운 절차적 텍스처(등장방형 2:1).
//   거대 행성: 위도 띠 + 띠를 따라 흐르는 얼룩, 목성 대적점 · 해왕성 대암점
//   암석 행성: 값 잡음으로 얼룩진 지면 + 크레이터, 지구는 바다·대륙·구름·극관, 화성은 어두운 지역·극관
//   녹은 원시 지구: 용암 균열, 토성 고리: 픽셀마다 계산하는 셰이더
const W = 256, H = 128;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
}
// 경도 방향으로 이어지는(이음매 없는) 값 잡음
function noise2(seed, cellsX, cellsY) {
  const r = rng(seed);
  const grid = Array.from({ length: (cellsY + 1) * cellsX }, () => r());
  const at = (i, j) => grid[(j * cellsX) + ((i % cellsX) + cellsX) % cellsX];
  const fade = t => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cellsX, y = v * cellsY;
    const i = Math.floor(x), j = Math.min(cellsY - 1, Math.floor(y));
    const fx = fade(x - i), fy = fade(y - j);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function fbm(seed, base = 4, octaves = 4) {
  const layers = Array.from({ length: octaves }, (_, k) => noise2(seed + k * 101, base << k, (base << k) / 2));
  return (u, v) => { let s = 0, a = 0.5, n = 0; for (const f of layers) { s += f(u, v) * a; n += a; a *= 0.5; } return s / n; };
}
const mix = (a, b, t) => a + (b - a) * t;
const lerpColor = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

function paint(fn, w = W, h = H) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d");
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b, a = 255] = fn(x / w, y / h);
    const i = (y * w + x) * 4;
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = a;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

// 거대 행성: 띠 색 목록을 위도에 따라 깔고, 잡음으로 띠 경계를 흔든다. spot: 타원 얼룩 { u, v, ru, rv, c }
function banded({ seed, bands, turbulence = 0.06, contrast = 1, spots = [] }) {
  const warp = fbm(seed, 6, 4);
  // 얼룩은 바람을 따라 동서로 길게 늘어난다(가로 칸은 적게, 세로 칸은 촘촘하게)
  const streak = noise2(seed + 7, 5, 22), fine = noise2(seed + 13, 11, 48);
  const cols = bands.map(hex);
  return paint((u, v) => {
    const lat = v + (warp(u, v) - 0.5) * turbulence;
    const f = Math.min(cols.length - 1.001, Math.max(0, lat * (cols.length - 1)));
    const i = Math.floor(f);
    let c = lerpColor(cols[i], cols[i + 1], (f - i) ** 2 * (3 - 2 * (f - i)));
    const g = (streak(u, v) * 0.6 + fine(u, v) * 0.4 - 0.5) * 34 * contrast;
    c = c.map(x => x + g);
    for (const s of spots) {
      let du = Math.abs(u - s.u); du = Math.min(du, 1 - du);
      const d = (du / s.ru) ** 2 + ((v - s.v) / s.rv) ** 2;
      if (d < 1) c = lerpColor(c, hex(s.c), (1 - d) ** 0.6 * (s.a ?? 0.9));
    }
    return c;
  });
}

// 암석 지면: 두 색 사이 얼룩 + 크레이터
function rocky({ seed, low, high, craters = 40, scale = 5, poles = null }) {
  const n = fbm(seed, scale, 5);
  const r = rng(seed + 3);
  const cr = Array.from({ length: craters }, () => ({ u: r(), v: 0.12 + r() * 0.76, s: 0.008 + r() ** 3 * 0.05 }));
  const lo = hex(low), hi = hex(high);
  return paint((u, v) => {
    let c = lerpColor(lo, hi, Math.min(1, Math.max(0, (n(u, v) - 0.3) * 2)));
    for (const k of cr) {
      let du = Math.abs(u - k.u); du = Math.min(du, 1 - du);
      const d = Math.hypot(du * 2 * Math.sin(Math.PI * Math.max(0.15, v)), v - k.v) / k.s;
      if (d < 1.25) c = c.map(x => x * (d < 0.85 ? 0.82 : d < 1 ? 1.12 : 1)); // 어두운 바닥 + 밝은 테두리
    }
    if (poles) { const p = Math.min(v, 1 - v); if (p < poles + (n(u, v) - 0.5) * 0.04) c = lerpColor(c, [240, 240, 245], 0.85); }
    return c;
  });
}

function earthTexture() {
  const land = fbm(11, 4, 5), cloud = fbm(29, 6, 5), green = fbm(53, 8, 3);
  return paint((u, v) => {
    const lat = Math.abs(v - 0.5) * 2;
    const h = land(u, v);
    let c = h > 0.53
      ? lerpColor(lerpColor(hex(0x5f8a3e), hex(0xb79a62), Math.min(1, Math.max(0, 1 - lat * 2.2 + (green(u, v) - 0.5)))), hex(0x6d5a3f), Math.min(1, (h - 0.53) * 3))
      : lerpColor(hex(0x1a3f7a), hex(0x2f6fb4), Math.min(1, (h - 0.25) * 3));
    if (lat > 0.84 + (h - 0.5) * 0.1) c = [236, 240, 246];
    const cl = Math.max(0, (cloud(u, v) - 0.52) * 3.2);
    return lerpColor(c, [250, 250, 252], Math.min(0.85, cl));
  });
}

function lavaTexture() {
  const n = fbm(71, 6, 5), crack = fbm(83, 14, 3);
  return paint((u, v) => {
    const k = Math.abs(crack(u, v) - 0.5);
    const glow = Math.max(0, 1 - k * 14);
    const base = lerpColor(hex(0x3a1c14), hex(0x6a2a16), n(u, v));
    return lerpColor(base, hex(0xffa040), glow * 0.9);
  });
}

// 토성 고리: 그림 대신 픽셀마다 띠를 계산한다. 경계는 화면 한 픽셀 폭(fwidth)만큼 섞어, 가까이서도 멀리서도 계단이 지지 않는다.
//   안쪽부터 C 고리(어둡고 옅음) · B 고리(가장 밝음) · 카시니 간극 · A 고리(엥케 간극 포함). RingGeometry의 평면 UV를 쓴다
export function saturnRingMaterial(Material, options = {}) {
  const material = new Material({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, ...options });
  material.defines = { ...material.defines, USE_UV: "" };
  material.extensions = { derivatives: true };
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", /* glsl */ `
        float ringHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        // 촘촘한 잔고리. 한 픽셀보다 가늘어지면 평균값으로 사라지게 해 물결무늬(모아레)를 막는다
        float ringlet(float t, float cells, float w) {
          float x = t * cells, i = floor(x), f = x - i;
          float n = mix(ringHash(i + cells), ringHash(i + 1.0 + cells), f * f * (3.0 - 2.0 * f)) - 0.5;
          return n * (1.0 - smoothstep(0.35, 1.0, w * cells));
        }
        void main() {`)
      .replace("#include <map_fragment>", /* glsl */ `
        float ringT = (length(vUv - 0.5) * 2.0 - 0.55) / 0.45;
        float ringW = max(fwidth(ringT), 0.0025);
        #define RING_EDGE(e) smoothstep((e) - ringW, (e) + ringW, ringT)
        float ringA = 0.25 * RING_EDGE(0.012);
        ringA = mix(ringA, 0.95, RING_EDGE(0.18));
        ringA = mix(ringA, 0.06, RING_EDGE(0.62));
        ringA = mix(ringA, 0.7, RING_EDGE(0.68));
        ringA = mix(ringA, 0.15, RING_EDGE(0.88) - RING_EDGE(0.9));
        ringA *= 1.0 - smoothstep(0.985 - 2.0 * ringW, 0.985, ringT);
        ringA *= 0.875 + 0.2 * ringlet(ringT, 40.0, ringW) + 0.16 * ringlet(ringT, 110.0, ringW) + 0.1 * ringlet(ringT, 260.0, ringW);
        diffuseColor.rgb *= mix(vec3(0.62, 0.61, 0.62), vec3(0.92, 0.89, 0.85), clamp(ringT, 0.0, 1.0));
        diffuseColor.a *= clamp(ringA, 0.0, 1.0);`);
  };
  return material;
}

const MAKERS = {
  수성: () => rocky({ seed: 3, low: 0x5e5853, high: 0xa59c92, craters: 70, scale: 6 }),
  금성: () => banded({ seed: 9, bands: [0xd9b87a, 0xe8cf98, 0xdcc08a, 0xe9d4a4, 0xd5b47c], turbulence: 0.35, contrast: 0.6 }),
  지구: earthTexture,
  화성: () => rocky({ seed: 17, low: 0x6e3222, high: 0xc8693f, craters: 25, scale: 4, poles: 0.07 }),
  목성: () => banded({ seed: 23, bands: [0xc9b9a3, 0xe8dcc5, 0xb08060, 0xeee3cf, 0xa9724e, 0xe9dcc4, 0xb9845f, 0xeadfca, 0xb88a66, 0xe5d8c0, 0xc4b6a2], turbulence: 0.05,
    spots: [{ u: 0.3, v: 0.62, ru: 0.06, rv: 0.035, c: 0xc0573a }] }),
  토성: () => banded({ seed: 31, bands: [0xb39a68, 0xd9c391, 0xc4a870, 0xe6d2a0, 0xcdb27a, 0xf0e0b6, 0xc9ae78, 0xe2cd9b, 0xbfa56f, 0xd6bf8c, 0xae9563], turbulence: 0.02, contrast: 0.6 }),
  천왕성: () => banded({ seed: 37, bands: [0x9fd6dc, 0xaee0e4, 0xa4dade, 0xb2e2e6, 0x9cd3da], turbulence: 0.02, contrast: 0.25 }),
  해왕성: () => banded({ seed: 41, bands: [0x3f63c8, 0x4e74d8, 0x3a5cc0, 0x5a80e0, 0x4468cc], turbulence: 0.06, contrast: 0.6,
    spots: [{ u: 0.62, v: 0.6, ru: 0.05, rv: 0.03, c: 0x22388a }, { u: 0.66, v: 0.56, ru: 0.03, rv: 0.008, c: 0xe8eefc, a: 0.7 }] }),
  달: () => rocky({ seed: 61, low: 0x6f6c68, high: 0xb8b4ad, craters: 80, scale: 5 }),
  // 테이아: 화성만 한 원시행성. 크레이터 많은 회색 달과 구분되게 붉은 갈색 현무암 평원·밝은 고지
  테이아: () => rocky({ seed: 67, low: 0x4a2f24, high: 0xb07a55, craters: 6, scale: 3, poles: null }),
  용암: lavaTexture,
};

export function createPlanetTextures() {
  const cache = new Map();
  return {
    get(name) {
      if (!MAKERS[name]) return null;
      if (!cache.has(name)) cache.set(name, MAKERS[name]());
      return cache.get(name);
    },
    dispose() { for (const t of cache.values()) t.dispose(); cache.clear(); },
  };
}
