// 천체 표면 높이 함수. 렌더(지형 패치를 만드는 워커)와 비행(착륙·충돌·고도계)이 같은 함수를 쓴다.
// 순수 함수만 둔다(three·DOM 없음): 메인 스레드와 Web Worker 양쪽에서 불러온다.
import { presetFor } from "./terrainPresets.js";

// ---------------------------------------------------------------- 3D 심플렉스 잡음 (Gustavson)
const GRAD = new Float64Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
const PERM = new Uint8Array(512);
{
  // 고정 순열(모든 천체 공통). 천체마다 다른 지형은 좌표 오프셋(시드)으로 만든다.
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 1337;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const F3 = 1 / 3, G3 = 1 / 6;

// 결과 범위 약 [-1, 1]
export function simplex(x, y, z) {
  const s = (x + y + z) * F3;
  const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
  const t = (i + j + k) * G3;
  const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
    else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
  } else if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
  else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
  else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
  const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
  const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
  const x3 = x0 - 1 + 0.5, y3 = y0 - 1 + 0.5, z3 = z0 - 1 + 0.5;
  const ii = i & 255, jj = j & 255, kk = k & 255;
  let n = 0;
  let c = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
  if (c > 0) { const g = (PERM[ii + PERM[jj + PERM[kk]]] % 12) * 3; c *= c; n += c * c * (GRAD[g] * x0 + GRAD[g + 1] * y0 + GRAD[g + 2] * z0); }
  c = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
  if (c > 0) { const g = (PERM[ii + i1 + PERM[jj + j1 + PERM[kk + k1]]] % 12) * 3; c *= c; n += c * c * (GRAD[g] * x1 + GRAD[g + 1] * y1 + GRAD[g + 2] * z1); }
  c = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
  if (c > 0) { const g = (PERM[ii + i2 + PERM[jj + j2 + PERM[kk + k2]]] % 12) * 3; c *= c; n += c * c * (GRAD[g] * x2 + GRAD[g + 1] * y2 + GRAD[g + 2] * z2); }
  c = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
  if (c > 0) { const g = (PERM[ii + 1 + PERM[jj + 1 + PERM[kk + 1]]] % 12) * 3; c *= c; n += c * c * (GRAD[g] * x3 + GRAD[g + 1] * y3 + GRAD[g + 2] * z3); }
  return 32 * n;
}

// 좌표는 m 단위 점 p와 파장(m). 파장이 표본 칸(cell)의 2배보다 짧은 옥타브는 흐리게 지운다(반짝임·겹침 방지).
function fade(wavelength, cell) {
  return Math.min(1, Math.max(0, wavelength / cell - 2) / 2);
}
function fbm(px, py, pz, wavelength, octaves, cell, gain = 0.5) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const w = fade(wavelength, cell);
    if (w <= 0) break;
    sum += simplex(px / wavelength, py / wavelength, pz / wavelength) * amp * w;
    norm += amp;
    amp *= gain;
    wavelength *= 0.5;
    px += 31.7; py -= 17.3; pz += 7.1; // 옥타브마다 조금씩 비켜 같은 격자 무늬가 겹치지 않게
  }
  return norm ? sum / norm : 0;
}
// 능선 잡음: 1 - |n|을 제곱해 날카로운 산등성이. 앞 옥타브 값으로 다음 옥타브를 눌러 골짜기는 매끈하게.
function ridged(px, py, pz, wavelength, octaves, cell) {
  let sum = 0, amp = 1, norm = 0, prev = 1;
  for (let o = 0; o < octaves; o++) {
    const w = fade(wavelength, cell);
    if (w <= 0) break;
    let n = 1 - Math.abs(simplex(px / wavelength, py / wavelength, pz / wavelength));
    n *= n;
    sum += n * amp * prev * w;
    norm += amp;
    prev = Math.min(1, n * 1.6);
    amp *= 0.5;
    wavelength *= 0.5;
    px -= 11.3; py += 5.9; pz += 23.4;
  }
  return norm ? sum / norm : 0;
}

// ---------------------------------------------------------------- 충돌구 (셀 잡음)
function hash3(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// cellSize(m) 칸마다 많아야 하나. 반지름은 칸의 15~42%. 반환: 높이 변화(m)
function craterLayer(px, py, pz, cellSize, density, depthRatio, seed) {
  const qx = px / cellSize, qy = py / cellSize, qz = pz / cellSize;
  const cx = Math.floor(qx), cy = Math.floor(qy), cz = Math.floor(qz);
  let total = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy, z = cz + dz;
    if (hash3(x, y, z, seed) > density) continue;
    const ox = x + hash3(x, y, z, seed + 1), oy = y + hash3(x, y, z, seed + 2), oz = z + hash3(x, y, z, seed + 3);
    const r = 0.15 + hash3(x, y, z, seed + 4) * 0.27;
    const ex = qx - ox, ey = qy - oy, ez = qz - oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) / r;
    if (d > 1.7) continue;
    const depth = r * cellSize * depthRatio;
    // 그릇 모양 바닥 + 둥근 테두리 + 바깥으로 낮아지는 분출물 띠
    const bowl = d < 1 ? (d * d - 1) * depth : 0;
    const rim = Math.exp(-(((d - 1) / 0.22) ** 2)) * depth * 0.35;
    total += bowl + rim;
  }
  return total;
}

// ---------------------------------------------------------------- 고도 자료(DEM) 표본
// 단위 방향(천체 로컬) → three SphereGeometry와 같은 등장방형 UV
export function directionUv(x, y, z) {
  const theta = Math.acos(Math.max(-1, Math.min(1, y)));
  let phi = Math.atan2(z, -x);
  if (phi < 0) phi += Math.PI * 2;
  return [phi / (Math.PI * 2), 1 - theta / Math.PI];
}
function sampleDem(map, x, y, z) {
  const [u, v] = directionUv(x, y, z);
  const fx0 = u * map.width - 0.5;
  const fy0 = Math.min(map.height - 1, Math.max(0, (1 - v) * map.height - 0.5));
  const x0 = Math.floor(fx0), y0 = Math.floor(fy0);
  const fx = fx0 - x0, fy = fy0 - y0;
  const w = map.width, h = map.height, data = map.data;
  const at = (xi, yi) => data[Math.min(h - 1, yi) * w + ((xi % w) + w) % w];
  // 부드러운 보간(smoothstep): 자료 칸 경계가 각진 줄로 보이지 않게
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
}

import { runwayGround } from "../../../data/odysseyAirports";

function seedOf(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
}

// 기준면 위로 띄우는 높이(m): 매끈한 천체 구(반경)와 겹쳐 깜빡이지 않게
export const BASE_LIFT = 30;

// body: { name, radius(km), category }. heightmap: { width, height, min, data(Int16Array) } 또는 null
// 반환 heightAt(x, y, z, cell): 단위 방향 → 반경 위 높이(m, 0 이상). cell은 표본 간격(m): 그보다 잘은 무늬는 뺀다.
export function createHeightField(body, heightmap = null) {
  const preset = presetFor(body);
  const R = body.radius * 1000;
  const seed = seedOf(body.name);
  const sx = (seed % 1000) * 7.31, sy = ((seed >>> 10) % 1000) * 3.17, sz = ((seed >>> 20) % 1000) * 5.03;
  const relief = preset.relief;
  const L0 = Math.min(R * 0.9, preset.continentWavelength ?? 1.6e6);
  const dem = preset.dem && heightmap ? heightmap : null;
  const craters = (preset.craters?.sizes ?? []).filter((size) => size < R * 0.6);

  function heightAt(x, y, z, cell = 1) {
    const runway = body.name === "Earth" ? runwayGround(x, y, z, R) : null;
    if (runway?.weight === 1) return runway.height;
    const px = x * R + sx, py = y * R + sy, pz = z * R + sz;
    let h = 0;
    if (dem) {
      const metres = sampleDem(dem, x, y, z);
      h = preset.sea ? Math.max(0, metres) : metres - dem.min;
      if (preset.sea && metres <= 0) return runway ? BASE_LIFT + (runway.height - BASE_LIFT) * runway.weight : BASE_LIFT; // 바다는 평평하게
    } else {
      // 비틀기(domain warp): 대륙·산맥 좌표를 저주파 잡음으로 밀어 강줄기 같은 굴곡을 만든다
      const warp = preset.warp * L0 * 0.25;
      const wx = px + fbm(px, py, pz, L0, 3, cell) * warp;
      const wy = py + fbm(py + 91, pz, px, L0, 3, cell) * warp;
      const wz = pz + fbm(pz - 47, px, py, L0, 3, cell) * warp;
      const continent = fbm(wx, wy, wz, L0, 5, cell);
      h += relief * preset.continents * (0.5 + 0.5 * continent);
      if (preset.ridges) {
        const mask = Math.min(1, Math.max(0, (continent + 0.15) * 2.2));
        h += relief * preset.ridges * ridged(wx, wy, wz, L0 * 0.3, 6, cell) * mask;
      }
      if (preset.cracks) {
        // 얼음 균열: 잡음의 0 근처를 따라 가는 줄(능선 + 가운데 홈)
        const n = Math.abs(fbm(wx, wy, wz, L0 * 0.35, 3, cell));
        const line = Math.max(0, 1 - n / 0.04);
        h += relief * preset.cracks * line * line * (1 - Math.max(0, 1 - n / 0.012) * 2);
      }
      if (preset.volcanoes) {
        // 화산: 드문 셀마다 넓은 원뿔과 꼭대기 분화구
        // 깊이 비율을 음수로 주면 그릇이 뒤집혀 봉우리가 된다. 봉우리 높이를 relief에 맞춘다.
        const size = L0 * 0.4;
        h += craterLayer(px, py, pz, size, 0.25, -0.2, seed + 50) * relief * preset.volcanoes / (size * 0.42 * 0.2);
      }
    }
    for (let i = 0; i < craters.length; i++) {
      const size = craters[i];
      if (size * 0.15 < cell * 1.5) break; // 너무 작아 칸 안에 묻히는 충돌구는 건너뛴다
      h += craterLayer(px, py, pz, size, preset.craters.density, preset.craters.depth, seed + i * 17) * Math.min(1, size * 0.15 / (cell * 3));
    }
    // 언덕: 수 km 파장의 능선 잡음. 가까이 내려왔을 때 지평선까지 기복이 보이게 한다
    if (preset.hills) h += preset.hills * ridged(px - 3.1, py + 8.7, pz, 7000, 6, cell);
    // 잔디테일: 수백 m부터 표본 칸 크기까지. 가까이(칸이 작을 때)만 더해진다.
    if (preset.detail) h += fbm(px, py, pz, 600, 9, cell, 0.48) * preset.detail;
    const natural = Math.max(0, h) + BASE_LIFT;
    return runway ? natural + (runway.height - natural) * runway.weight : natural;
  }
  // 비행장(활주로와 둘레 다듬은 땅) 위인지: 바위를 뿌리지 않는다
  const paved = body.name === "Earth" ? (x, y, z) => Boolean(runwayGround(x, y, z, R)) : () => false;
  return { heightAt, preset, radiusMetres: R, paved };
}
