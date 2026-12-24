// 큐브스피어: 정육면체 6면을 구로 부풀린다. 면 좌표 (u, v) ∈ [-1, 1]은 tan 보정으로 칸 크기를 고르게 한다.
// 패치(면, 단계 level, 칸 ix·iy)마다 GRID×GRID 칸의 지형 메시 자료를 만든다. 순수 함수(워커·메인 공용).
import { directionUv } from "./planetNoise.js";

export const GRID = 32;

// [법선, u축, v축]
export const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const QUARTER = Math.PI / 4;

// 면 좌표 → 단위 방향(out 배열에 쓴다)
export function faceDirection(face, u, v, out) {
  const [n, a, b] = FACES[face];
  const tu = Math.tan(u * QUARTER), tv = Math.tan(v * QUARTER);
  const x = n[0] + a[0] * tu + b[0] * tv;
  const y = n[1] + a[1] * tu + b[1] * tv;
  const z = n[2] + a[2] * tu + b[2] * tv;
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}

// 단위 방향 → { face, u, v }
export function directionFace(x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  const face = ax >= ay && ax >= az ? (x > 0 ? 0 : 1) : ay >= az ? (y > 0 ? 2 : 3) : (z > 0 ? 4 : 5);
  const [n, a, b] = FACES[face];
  const dn = x * n[0] + y * n[1] + z * n[2];
  const u = Math.atan((x * a[0] + y * a[1] + z * a[2]) / dn) / QUARTER;
  const v = Math.atan((x * b[0] + y * b[1] + z * b[2]) / dn) / QUARTER;
  return { face, u, v };
}

// 패치가 덮는 면 좌표 범위
export function patchBounds(level, ix, iy) {
  const size = 2 / 2 ** level;
  return { u0: -1 + ix * size, v0: -1 + iy * size, size };
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hexRgb(hex) { return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; }
function hash(a, b) {
  let h = Math.imul(a, 2654435761) ^ Math.imul(b, 1597334677);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// field: createHeightField 결과. textured: 표면 텍스처가 있으면 프리셋 색을 tint만큼만 덧칠한다.
// 반환 자료는 모두 반경 1 단위(천체 메시가 반경으로 확대된 단위 구라서), 정점은 패치 중심(origin) 기준.
export function buildPatch(field, { face, level, ix, iy }, textured = true, options = {}) {
  const { heightAt, preset, radiusMetres: R, paved = () => false } = field;
  const { u0, v0, size } = patchBounds(level, ix, iy);
  // super-low에서는 패치 격자를 16×16(홀수 전달 시 짝수 보정)으로 낮춰 패치당 삼각형과 CPU 빌드 시간을 ~75% 줄인다.
  const requestedGrid = Number.isInteger(options.grid) && options.grid >= 4 ? options.grid : GRID;
  const N = requestedGrid % 2 === 0 ? requestedGrid : requestedGrid + 1;
  // 초저사양에서는 근거리 바위 인스턴스 데이터 생성을 건너뛴다.
  const enableRocks = options.rocks !== false;
  const cellMetres = Math.max(0.5, (size / 2) * QUARTER * 2 * R / N); // 대략적인 칸 크기(m)
  const S = N + 3; // 법선 계산용 테두리 한 줄씩 더
  const dir = [0, 0, 0];
  const px = new Float64Array(S * S), py = new Float64Array(S * S), pz = new Float64Array(S * S);
  const hs = new Float64Array(S * S), dx = new Float64Array(S * S), dy = new Float64Array(S * S), dz = new Float64Array(S * S);
  let minH = Infinity, maxH = -Infinity;
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const k = j * S + i;
      faceDirection(face, u0 + (i - 1) / N * size, v0 + (j - 1) / N * size, dir);
      const h = heightAt(dir[0], dir[1], dir[2], cellMetres);
      const r = 1 + h / R;
      dx[k] = dir[0]; dy[k] = dir[1]; dz[k] = dir[2];
      px[k] = dir[0] * r; py[k] = dir[1] * r; pz[k] = dir[2] * r;
      hs[k] = h;
      if (i >= 1 && i <= N + 1 && j >= 1 && j <= N + 1) { minH = Math.min(minH, h); maxH = Math.max(maxH, h); }
    }
  }
  // 패치 중심(기준점)
  const c = (N / 2 + 1) * S + (N / 2 + 1);
  const ox = px[c], oy = py[c], oz = pz[c];
  const centerUv = directionUv(dx[c], dy[c], dz[c])[0];

  const inner = (N + 1) * (N + 1);
  const skirtCount = 4 * N;
  const vertexCount = inner + skirtCount;
  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const surface = new Float32Array(vertexCount * 3);
  const color = new Float32Array(vertexCount * 3);
  const low = hexRgb(preset.colors.low), high = hexRgb(preset.colors.high), rock = hexRgb(preset.colors.rock);
  const tint = textured ? preset.tint : 1;
  const midLum = Math.max(0.15, ((low[0] + high[0]) * 0.299 + (low[1] + high[1]) * 0.587 + (low[2] + high[2]) * 0.114) / 2);
  const span = Math.max(1, preset.dem ? 8000 : preset.relief);
  const write = (v, k, lift) => {
    const r = 1 + hs[k] / R - lift;
    position[v * 3] = dx[k] * r - ox; position[v * 3 + 1] = dy[k] * r - oy; position[v * 3 + 2] = dz[k] * r - oz;
    surface[v * 3] = dx[k] * r; surface[v * 3 + 1] = dy[k] * r; surface[v * 3 + 2] = dz[k] * r;
    // 법선: 이웃 네 점의 중심 차분
    const ax = px[k + 1] - px[k - 1], ay = py[k + 1] - py[k - 1], az = pz[k + 1] - pz[k - 1];
    const bx = px[k + S] - px[k - S], by = py[k + S] - py[k - S], bz = pz[k + S] - pz[k - S];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    let up = nx * dx[k] + ny * dy[k] + nz * dz[k];
    if (up < 0) { nx = -nx; ny = -ny; nz = -nz; up = -up; }
    normal[v * 3] = nx; normal[v * 3 + 1] = ny; normal[v * 3 + 2] = nz;
    let [tu, tv] = directionUv(dx[k], dy[k], dz[k]);
    if (tu - centerUv > 0.5) tu -= 1; else if (centerUv - tu > 0.5) tu += 1;
    uv[v * 2] = tu; uv[v * 2 + 1] = tv;
    // 색: 높을수록 high, 경사가 클수록 rock. 텍스처가 있으면 흰색(텍스처 그대로) 쪽으로 섞는다.
    const t = smoothstep(0, 1, (hs[k] - minH) / span * 1.5);
    const steep = smoothstep(0.08, 0.3, 1 - up);
    for (let ch = 0; ch < 3; ch++) {
      const base = low[ch] + (high[ch] - low[ch]) * t;
      const ramp = base + (rock[ch] - base) * steep;
      // 텍스처 위에 곱해지는 색: tint만큼 프리셋 색으로, 경사면은 더 어둡게
      color[v * 3 + ch] = textured ? (1 - tint) * (1 - steep * 0.35) + tint * ramp / midLum * 0.85 : ramp;
    }
  };
  let v = 0;
  for (let j = 1; j <= N + 1; j++) for (let i = 1; i <= N + 1; i++) write(v++, j * S + i, 0);
  // 치마(skirt): 가장자리 정점을 아래로 늘어뜨려 이웃 패치와의 틈을 가린다
  const skirtDrop = cellMetres * 3 / R;
  const edge = [];
  for (let i = 0; i < N; i++) edge.push([i, 0]);
  for (let j = 0; j < N; j++) edge.push([N, j]);
  for (let i = N; i > 0; i--) edge.push([i, N]);
  for (let j = N; j > 0; j--) edge.push([0, j]);
  for (const [i, j] of edge) write(v++, (j + 1) * S + (i + 1), skirtDrop);

  const index = new Uint32Array(N * N * 6 + skirtCount * 12);
  let n = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, cc = a + N + 1, e = cc + 1;
      index[n++] = a; index[n++] = b; index[n++] = cc;
      index[n++] = b; index[n++] = e; index[n++] = cc;
    }
  }
  // 바깥을 보는 면이 앞면이 되게: 첫 삼각형 방향으로 뒤집을지 정한다
  {
    const p = (q) => [position[q * 3], position[q * 3 + 1], position[q * 3 + 2]];
    const [a, b, cc] = [p(index[0]), p(index[1]), p(index[2])];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = cc[0] - a[0], wy = cc[1] - a[1], wz = cc[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * dx[S + 1] + ny * dy[S + 1] + nz * dz[S + 1] < 0) {
      for (let q = 0; q < n; q += 3) { const t = index[q + 1]; index[q + 1] = index[q + 2]; index[q + 2] = t; }
    }
  }
  const gridIndex = (i, j) => j * (N + 1) + i;
  for (let e = 0; e < skirtCount; e++) {
    const [i0, j0] = edge[e], [i1, j1] = edge[(e + 1) % skirtCount];
    const a = gridIndex(i0, j0), b = gridIndex(i1, j1), sa = inner + e, sb = inner + (e + 1) % skirtCount;
    // 양면으로 넣는다(방향 신경 쓰지 않게)
    index[n++] = a; index[n++] = b; index[n++] = sa;
    index[n++] = b; index[n++] = sb; index[n++] = sa;
    index[n++] = a; index[n++] = sa; index[n++] = b;
    index[n++] = b; index[n++] = sa; index[n++] = sb;
  }

  // 흩뿌림 바위: 작은 패치(가까이)에서만. 위치는 패치 칸에 고정된 해시라 다시 만들어도 같은 자리.
  let rocks = null;
  const patchMetres = cellMetres * N;
  if (enableRocks && patchMetres < 900 && preset.rocks !== false && !(preset.sea && maxH <= 31)) {
    const count = Math.min(48, Math.round(patchMetres * patchMetres / 400));
    const seed = (face * 73856093) ^ (level * 19349663) ^ (ix * 83492791) ^ (iy * 2654435);
    const list = [];
    for (let r = 0; r < count; r++) {
      const fu = hash(seed, r * 3), fv = hash(seed, r * 3 + 1), fs = hash(seed, r * 3 + 2);
      faceDirection(face, u0 + fu * size, v0 + fv * size, dir);
      if (paved(dir[0], dir[1], dir[2])) continue; // 비행장 안에는 바위가 없다
      const h = heightAt(dir[0], dir[1], dir[2], cellMetres);
      const scale = (0.4 + fs * fs * 3.2) / R; // 0.4~3.6 m
      const rr = 1 + h / R - scale * 0.35; // 30%쯤 묻힌다
      list.push(dir[0] * rr - ox, dir[1] * rr - oy, dir[2] * rr - oz, scale, hash(seed, r * 3 + 7) * 6.283, hash(seed, r * 3 + 9));
    }
    rocks = new Float32Array(list);
  }

  return {
    origin: [ox, oy, oz], position, normal, uv, surface, color, index: index.subarray(0, n), rocks,
    minH, maxH, cellMetres, grid: N,
  };
}
