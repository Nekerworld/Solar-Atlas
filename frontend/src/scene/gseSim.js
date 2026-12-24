// 가이아-엔켈라두스가 젊은 우리 은하에 떨어지며 찢기는 과정(제한 N체).
// 우리 은하는 납작한 원반(미야모토-나가이) + 둥근 헤일로(플러머)의 고정 퍼텐셜이라 궤도면이 조금씩 돌고(세차),
// 그래서 벗겨진 별들이 한 평면에 머물지 않고 공간에 퍼진다. 왜소은하는 움직이는 플러머 퍼텐셜이다.
// 왜소은하의 질량은 아직 묶여 있는 별의 비율만큼만 남고(벗겨진 별은 더 이상 붙잡지 않음),
// 역학적 마찰로 궤도가 점점 줄어든다. 그래서 가까워질수록 바깥 별부터 앞뒤로 길게 벗겨져 꼬리가 되고,
// 꼬리는 길쭉한 궤도를 따라 헤일로에 퍼진다(가이아 위성이 본 '소시지' 모양).
// 미리 한 번 적분해 일정 간격의 위치를 저장하고, 재생 위치(0~1)에 맞춰 두 저장본 사이를 잇는다.
export const GSE = {
  M: 1, eps: 0.25, // 마찰 계산용 대표 질량·크기
  Md: 0.45, a: 0.3, b: 0.06, // 원반: 질량, 반지름 척도, 두께 척도(젊은 원반 크기에 맞춘 단위)
  Mh: 0.75, epsH: 0.45, // 헤일로
  m: 0.1, epsD: 0.18, rMax: 0.45, conc: 1.2, // 왜소은하: 느슨하게 묶인 큰 왜소은하(바깥 별은 다가오는 동안 이미 벗겨진다)
  start: [1.6, 0.92, 0.96], vel: [-0.315, -0.09, 0.15], // 비스듬히 떨어지는, 이심률이 큰 궤도
  strip: 7, // 조석 가열로 묶인 질량이 줄어드는 빠르기(지나온 곳의 밀도를 쌓은 양에 비례)
  fric: 1, dt: 0.005, steps: 3200, frames: 160, bindR: 0.3,
};

// 궁수자리 왜소은하: 작고 단단한 왜소은하가 원반에 거의 수직인 궤도로 돈다.
// 근점을 지날 때마다 앞뒤로 꼬리가 길어지지만 중심 덩어리는 아직 남아 있다.
// 속도 분산이 작아야(가볍고 퍼진 왜소은하) 벗겨진 별이 흩뿌려지지 않고 궤도를 따라 가는 꼬리가 된다.
export const SGR = { ...GSE, m: 0.01, epsD: 0.1, rMax: 0.2, conc: 2, start: [0, 1.6, 0.25], vel: [0.58, 0, 0.08], strip: 0.1, fric: 0 };

export const createGseSim = (n, seedStart = 9, opt = GSE) => gseView(integrateGse(n, seedStart, opt));

// 적분만 한다(워커에서도 부른다). 결과는 그대로 옮길 수 있는 배열들
export function integrateGse(n, seedStart = 9, opt = GSE) {
  let seed = seedStart;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const c = [...opt.start];
  const cv = [...opt.vel];
  for (let i = 0; i < n; i++) {
    // 가운데로 진한 공 모양: 반지름 분포 ∝ u^2, 궤도면은 제각각(둥근 왜소은하)
    const r = 0.03 + rnd() ** (opt.conc ?? 2) * opt.rMax;
    const z = rnd() * 2 - 1, ph = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const nx = s * Math.cos(ph), ny = z, nz = s * Math.sin(ph);
    // 반지름 방향에 수직인 아무 방향
    let tx = -ny, ty = nx, tz = 0;
    if (Math.abs(nz) > 0.9) { tx = 0; ty = -nz; tz = ny; }
    const tl = Math.hypot(tx, ty, tz);
    const a = rnd() * Math.PI * 2;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const ux = (tx / tl) * Math.cos(a) + (bx / tl) * Math.sin(a);
    const uy = (ty / tl) * Math.cos(a) + (by / tl) * Math.sin(a);
    const uz = (tz / tl) * Math.cos(a) + (bz / tl) * Math.sin(a);
    const v = Math.sqrt(opt.m * r * r / (r * r + opt.epsD * opt.epsD) ** 1.5) * (0.8 + 0.2 * rnd());
    pos.set([c[0] + nx * r, c[1] + ny * r, c[2] + nz * r], i * 3);
    vel.set([cv[0] + ux * v, cv[1] + uy * v, cv[2] + uz * v], i * 3);
  }
  const every = opt.steps / opt.frames;
  const frames = new Float32Array((opt.frames + 1) * n * 3);
  const centers = new Float32Array((opt.frames + 1) * 3);
  const bound = new Float32Array(opt.frames + 1);
  frames.set(pos, 0);
  centers.set(c, 0);
  bound[0] = 1;
  const e2 = opt.eps * opt.eps, d2 = opt.epsD * opt.epsD, b2 = opt.bindR * opt.bindR;
  const h2 = opt.epsH * opt.epsH, bb = opt.b * opt.b;
  // 우리 은하 중력 가속도(y가 원반에 수직): 원반 + 헤일로
  const acc = (x, y, z, out) => {
    const zb = Math.sqrt(y * y + bb);
    const az = opt.a + zb;
    const D = x * x + z * z + az * az;
    const kd = opt.Md / (D * Math.sqrt(D));
    const q = x * x + y * y + z * z + h2;
    const kh = opt.Mh / (q * Math.sqrt(q));
    out[0] = -x * (kd + kh); out[1] = -y * (kd * az / zb + kh); out[2] = -z * (kd + kh);
  };
  const g = [0, 0, 0];
  let mFrac = 1;
  let exposure = 0;
  for (let s = 1; s <= opt.steps; s++) {
    const dt = opt.dt;
    const m = opt.m * mFrac;
    let inside = 0;
    for (let i = 0; i < n * 3; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      acc(x, y, z, g);
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const rr = dx * dx + dy * dy + dz * dz;
      if (rr < b2) inside++;
      const qd = rr + d2;
      const kd = m / (qd * Math.sqrt(qd));
      vel[i] += (g[0] - dx * kd) * dt; vel[i + 1] += (g[1] - dy * kd) * dt; vel[i + 2] += (g[2] - dz * kd) * dt;
      pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt;
    }
    // 아직 묶인 비율(조금씩만 줄게: 한 번 벗겨진 질량은 돌아오지 않음)
    const q = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] + e2;
    // 은하 안쪽을 지날 때마다 조석 가열로 묶인 질량이 줄어, 결국 덩어리째 남지 않고 다 풀린다
    exposure += opt.M / (q * Math.sqrt(q)) * dt;
    mFrac = Math.min(mFrac, inside / n / 0.78, Math.exp(-opt.strip * exposure));
    acc(c[0], c[1], c[2], g);
    // 역학적 마찰: 은하 안쪽(밀도가 높은 곳)일수록, 무거울수록 크다
    const f = opt.fric * mFrac * (opt.eps ** 3) / (q * Math.sqrt(q)) * 8;
    for (let j = 0; j < 3; j++) { cv[j] += (g[j] - f * cv[j]) * dt; c[j] += cv[j] * dt; }
    if (s % every === 0) {
      const fi = s / every;
      frames.set(pos, fi * n * 3);
      centers.set(c, fi * 3);
      bound[fi] = mFrac;
    }
  }
  // 첫 근점(가장 가까워진 때)과 그때까지 벗겨진 정도: 원반이 흔들려 두꺼워지는 때를 맞춘다
  let peri = 0, best = Infinity;
  for (let fi = 0; fi <= opt.frames; fi++) {
    const d = Math.hypot(centers[fi * 3], centers[fi * 3 + 1], centers[fi * 3 + 2]);
    if (d < best) { best = d; peri = fi; } else if (d > best * 1.5 && best < 1) break;
  }
  return { n, frames, centers, bound, count: opt.frames, periP: peri / opt.frames };
}

export function gseView({ n, frames, centers, bound, count, periP }) {
  // p(0~1)에서의 위치를 out에 쓴다
  function at(p, out) {
    const t = Math.min(1, Math.max(0, p)) * count;
    const f0 = Math.min(count - 1, Math.floor(t));
    const w = t - f0;
    const a = f0 * n * 3, b = a + n * 3;
    for (let i = 0; i < n * 3; i++) out[i] = frames[a + i] + (frames[b + i] - frames[a + i]) * w;
  }
  const centerAt = p => {
    const fi = Math.round(Math.min(1, Math.max(0, p)) * count);
    return [centers[fi * 3], centers[fi * 3 + 1], centers[fi * 3 + 2]];
  };
  return { n, at, centerAt, periP, bound, frames: count };
}
