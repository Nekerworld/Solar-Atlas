// 두 은하 충돌: 툼리 형제(1972)의 제한 N체 방식.
// 두 은하의 중심(암흑 물질 헤일로)은 연화된 점질량(플러머)이고, 별 입자는 그 둘의 중력만 받는 시험 입자다.
// 헤일로가 겹칠 때 생기는 역학적 마찰은 겹친 정도에 비례하는 상대 속도 감속으로 흉내 낸다.
// 반은하 원반의 회전 방향이 궤도 방향과 같은(순행) 우리 은하 쪽에서 조석 꼬리가 길게 생긴다.
// 적분은 고정 dt의 반암시적 오일러(심플렉틱)라 같은 입력이면 언제나 같은 결과가 나오고,
// 일정 간격으로 저장한 체크포인트에서 다시 적분하면 되감기도 같은 모습이 된다.
export const MERGER = {
  D0: 8, vr: 0.45, vt: 0.4, // 처음 거리, 다가오는 속도, 옆으로 비켜 가는 속도
  fric: 0.3, fricR: 2, // 마찰 세기, 겹침 반지름
  // 우리 은하·안드로메다 질량과 연화 길이. 연화 길이가 커서 회전 곡선이 바깥까지 완만하다(덜 감긴다).
  M1: 1, M2: 1.3, eps1: 0.5, eps2: 0.575,
  dt: 0.02, steps: 2000, every: 100, // 첫 스침 ≈ 0.31(간격 2.6), 멀어짐 ≈ 0.46(3.1), 다시 만남 ≈ 0.68, 합쳐짐 ≈ 0.89
};

// gals: [{ disk: Float32Array(r, angle, height × n), radius, M, eps, rot: THREE.Matrix3 같은 elements(열 우선 9개) }]
export function createMergerSim(gals, opt = MERGER) {
  const n = gals.reduce((s, g) => s + g.disk.length / 3, 0);
  const M = opt.M1 + opt.M2;
  const e2 = opt.eps1 ** 2 + opt.eps2 ** 2;
  const relX = opt.D0;
  const relVx = -opt.vr;
  const relVz = opt.vt;
  // 질량 중심 좌표계: 우리 은하는 -x, 안드로메다는 +x에서 출발한다
  const c0 = new Float64Array([
    -opt.M2 / M * relX, 0, 0, -opt.M2 / M * relVx, 0, -opt.M2 / M * relVz,
    opt.M1 / M * relX, 0, 0, opt.M1 / M * relVx, 0, opt.M1 / M * relVz,
  ]);
  const pos0 = new Float32Array(n * 3);
  const vel0 = new Float32Array(n * 3);
  const owner = new Uint8Array(n);
  let o = 0;
  gals.forEach((g, gi) => {
    const m = g.rot;
    const cx = c0[gi * 6];
    const cvx = c0[gi * 6 + 3];
    const cvz = c0[gi * 6 + 5];
    const mass = gi ? opt.M2 : opt.M1;
    const eps = gi ? opt.eps2 : opt.eps1;
    for (let i = 0; i < g.disk.length / 3; i++, o++) {
      const r = g.disk[i * 3] * g.radius;
      const a = g.disk[i * 3 + 1];
      const h = g.disk[i * 3 + 2] * (0.02 + 0.07 * Math.exp(-r * 5)) * g.radius;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const v = Math.sqrt(mass * r * r / (r * r + eps * eps) ** 1.5);
      const lvx = -Math.sin(a) * v;
      const lvz = Math.cos(a) * v;
      pos0[o * 3] = m[0] * lx + m[3] * h + m[6] * lz + cx;
      pos0[o * 3 + 1] = m[1] * lx + m[4] * h + m[7] * lz;
      pos0[o * 3 + 2] = m[2] * lx + m[5] * h + m[8] * lz;
      vel0[o * 3] = m[0] * lvx + m[6] * lvz + cvx;
      vel0[o * 3 + 1] = m[1] * lvx + m[7] * lvz;
      vel0[o * 3 + 2] = m[2] * lvx + m[8] * lvz + cvz;
      owner[o] = gi;
    }
  });

  const makeState = () => ({ step: 0, pos: pos0.slice(), vel: vel0.slice(), c: c0.slice() });
  const copy = (dst, src) => { dst.step = src.step; dst.pos.set(src.pos); dst.vel.set(src.vel); dst.c.set(src.c); };

  function advance(s) {
    const { pos, vel, c } = s;
    const dt = opt.dt;
    const c1x = c[0], c1y = c[1], c1z = c[2], c2x = c[6], c2y = c[7], c2z = c[8];
    const ee1 = opt.eps1 * opt.eps1, ee2 = opt.eps2 * opt.eps2, M1 = opt.M1, M2 = opt.M2;
    for (let i = 0; i < n * 3; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const ax1 = x - c1x, ay1 = y - c1y, az1 = z - c1z;
      const ax2 = x - c2x, ay2 = y - c2y, az2 = z - c2z;
      const q1 = ax1 * ax1 + ay1 * ay1 + az1 * az1 + ee1;
      const q2 = ax2 * ax2 + ay2 * ay2 + az2 * az2 + ee2;
      const k1 = M1 / (q1 * Math.sqrt(q1));
      const k2 = M2 / (q2 * Math.sqrt(q2));
      const vx = vel[i] - (ax1 * k1 + ax2 * k2) * dt;
      const vy = vel[i + 1] - (ay1 * k1 + ay2 * k2) * dt;
      const vz = vel[i + 2] - (az1 * k1 + az2 * k2) * dt;
      vel[i] = vx; vel[i + 1] = vy; vel[i + 2] = vz;
      pos[i] = x + vx * dt; pos[i + 1] = y + vy * dt; pos[i + 2] = z + vz * dt;
    }
    const dx = c2x - c1x, dy = c2y - c1y, dz = c2z - c1z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const inv = 1 / ((d2 + e2) * Math.sqrt(d2 + e2));
    const f = opt.fric * Math.exp(-d2 / (opt.fricR * opt.fricR));
    const rvx = c[9] - c[3], rvy = c[10] - c[4], rvz = c[11] - c[5];
    c[3] += (M2 * dx * inv + M2 / M * f * rvx) * dt;
    c[4] += (M2 * dy * inv + M2 / M * f * rvy) * dt;
    c[5] += (M2 * dz * inv + M2 / M * f * rvz) * dt;
    c[9] += (-M1 * dx * inv - M1 / M * f * rvx) * dt;
    c[10] += (-M1 * dy * inv - M1 / M * f * rvy) * dt;
    c[11] += (-M1 * dz * inv - M1 / M * f * rvz) * dt;
    for (let k = 0; k < 3; k++) { c[k] += c[k + 3] * dt; c[k + 6] += c[k + 9] * dt; }
    s.step++;
  }

  // 체크포인트: 처음부터 every 걸음마다 저장. bg 상태가 미리(조금씩) 계산해 둔다.
  const checkpoints = [makeState()];
  const bg = makeState();
  const live = makeState();
  function computeAhead(budgetMs, untilStep = opt.steps) {
    const t0 = performance.now();
    while (bg.step < Math.min(untilStep, opt.steps)) {
      advance(bg);
      if (bg.step % opt.every === 0) checkpoints[bg.step / opt.every] = { step: bg.step, pos: bg.pos.slice(), vel: bg.vel.slice(), c: bg.c.slice() };
      if (performance.now() - t0 > budgetMs) return false;
    }
    return true;
  }

  // 목표 걸음(소수)까지 live 상태를 옮긴다. 뒤로 가거나 멀리 앞서면 가까운 체크포인트에서 다시 적분.
  function seek(target) {
    const goal = Math.max(0, Math.min(opt.steps, target));
    const whole = Math.floor(goal);
    if (whole < live.step || whole - live.step > opt.every) {
      const ci = Math.floor(whole / opt.every);
      if (!checkpoints[ci]) computeAhead(Infinity, ci * opt.every);
      copy(live, checkpoints[ci]);
    }
    while (live.step < whole) advance(live);
    return goal - whole;
  }

  // 다른 곳(워커)에서 계산한 체크포인트를 받는다. 이어서 계산할 자리도 거기로 옮긴다
  const checkpoint = k => checkpoints[k];
  function accept(c) {
    checkpoints[c.step / opt.every] ??= c;
    if (c.step > bg.step) copy(bg, c);
  }

  return { n, owner, live, seek, computeAhead, checkpoint, accept, done: () => bg.step >= opt.steps, opt };
}
