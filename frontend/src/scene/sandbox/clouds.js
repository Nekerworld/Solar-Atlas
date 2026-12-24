// 입자 구름의 처음 배치. GPU(particles.js)와 떨어져 있어 Node에서도 시험할 수 있다.
// 천체에 cloud를 달면 그 천체를 도는 입자가 생긴다:
//   { type: "galaxy" | "elliptical" | "ring" | "belt", inner, outer, thickness, normal, seed, color }
// 위치·속도는 모두 주인 천체 기준(AU, AU/yr)이다.
import { G } from "../../data/sandbox/presets";

export const CLOUD_TYPES = ["galaxy", "elliptical", "ring", "belt"];
const finite = value => Number.isFinite(value);
export function validCloud(cloud) {
  return Boolean(cloud) && CLOUD_TYPES.includes(cloud.type) && finite(cloud.outer) && cloud.outer > 0 && cloud.outer <= 100 &&
    finite(cloud.inner) && cloud.inner >= 0 && cloud.inner < cloud.outer && Array.isArray(cloud.normal) && cloud.normal.length === 3 &&
    cloud.normal.every(finite) && Math.hypot(...cloud.normal) > 1e-6 && Number.isInteger(cloud.seed) &&
    (cloud.color === undefined || /^#[0-9a-f]{6}$/i.test(cloud.color));
}

export function seeded(seed) {
  let state = (seed * 2654435761 + 1013904223) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 헤일로에 퍼진 질량(플러머)의 원궤도 속력. halo가 0이면 점질량과 같다
export function cloudSpeed(mass, halo, radius) {
  return Math.sqrt(G * mass * radius * radius / (radius * radius + halo * halo) ** 1.5);
}
// 구름에서 가장 빠른 궤도의 한 바퀴(년). 입자 적분 간격을 정하는 데 쓴다
export function cloudPeriod(mass, halo, inner) {
  const radius = Math.max(inner, 1e-9);
  return 2 * Math.PI * Math.sqrt((radius * radius + halo * halo) ** 1.5 / (G * mass));
}

// y축을 normal로 돌리는 회전을 적용한다
function tilt(normal) {
  const length = Math.hypot(...normal);
  const [nx, ny, nz] = normal.map(value => value / length);
  const helper = Math.abs(ny) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  let ux = helper[1] * nz - helper[2] * ny, uy = helper[2] * nx - helper[0] * nz, uz = helper[0] * ny - helper[1] * nx;
  const uLength = Math.hypot(ux, uy, uz);
  ux /= uLength; uy /= uLength; uz /= uLength;
  // u × w = n 이 되도록 w = n × u 의 부호를 맞춘다: (x, y, z) → x·u + y·n + z·w, 오른손 좌표계 유지
  const wx = uy * nz - uz * ny, wy = uz * nx - ux * nz, wz = ux * ny - uy * nx;
  return (out, index, x, y, z) => {
    out[index] = x * ux + y * nx + z * wx;
    out[index + 1] = x * uy + y * ny + z * wy;
    out[index + 2] = x * uz + y * nz + z * wz;
  };
}

// look: 입자마다 (색 섞임 0~1, 크기, 밝기). 색 섞임의 뜻은 종류마다 다르다(particles.js의 팔레트)
export function createCloud(cloud, { mass, halo = 0 }, count) {
  const random = seeded(cloud.seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const position = new Float32Array(count * 4);
  const velocity = new Float32Array(count * 4);
  const look = new Float32Array(count * 3);
  const place = tilt(cloud.normal);
  const { inner, outer, type } = cloud;
  const thickness = cloud.thickness ?? 0.01;
  const direction = () => {
    const height = random() * 2 - 1;
    const angle = random() * 2 * Math.PI;
    const flat = Math.sqrt(1 - height * height);
    return [Math.cos(angle) * flat, height, Math.sin(angle) * flat];
  };
  for (let i = 0; i < count; i++) {
    let x, y, z, vx, vy, vz, hue, size = 0.6 + 0.8 * random() ** 3, light = 0.5 + random() ** 4 * 2.5;
    const round = type === "elliptical" || type === "galaxy" && i % 100 < 16;
    if (round) {
      // 팽대부·타원은하: 가운데로 몰린 공 모양. 방향이 제각각인 궤도라 전체로는 돌지 않는다
      const reach = type === "elliptical" ? outer * 0.3 : outer * 0.085;
      let r;
      do r = reach / Math.sqrt(Math.max(1e-6, random() ** (-2 / 3) - 1)); while (r > (type === "elliptical" ? outer : outer * 0.4));
      const place3 = direction();
      const move = direction();
      const speed = cloudSpeed(mass, halo, r);
      // 반지름과 수직인 성분을 주로 남겨 가운데로 곧장 떨어지지 않게 한다
      const along = move[0] * place3[0] + move[1] * place3[1] + move[2] * place3[2];
      const side = move.map((value, axis) => value - 0.55 * along * place3[axis]);
      const sideLength = Math.hypot(...side) || 1;
      [x, y, z] = [place3[0] * r, place3[1] * r * 0.8, place3[2] * r];
      [vx, vy, vz] = side.map(value => value / sideLength * speed * (0.85 + 0.3 * random()));
      hue = 0.08 * random();
      light *= type === "elliptical" ? 0.7 : 0.32;
    } else {
      let r, angle = random() * 2 * Math.PI;
      if (type === "galaxy") {
        // 바깥으로 갈수록 지수로 옅어지는 원반 + 두 갈래 나선팔
        const scale = outer * 0.27;
        do r = -scale * Math.log((1 - random()) * (1 - random())); while (r > outer || r < inner);
        light *= 0.45 + 0.75 * Math.min(1, r / (outer * 0.45)); // 가운데는 별이 겹쳐 저절로 밝아진다
        const arm = random() < 0.62;
        const wide = 0.2 + 0.25 * random();
        if (arm) angle = -2.4 * Math.log(r / outer) + (random() < 0.5 ? 0 : Math.PI) + gauss() * wide;
        hue = Math.min(1, 0.22 + 0.62 * Math.sqrt(r / outer) + (arm ? 0.14 : -0.1) + gauss() * 0.06);
        if (arm && i % 9 === 0) {
          // 팔을 따라 늘어선 성운: 크고 옅다. 일부는 갓 태어난 별이 밝힌 붉은 수소 구름
          size = 5 + 8 * random();
          light = 0.05 + 0.05 * random();
          hue = random() < 0.16 ? 2 : 0.95;
        }
      } else {
        // 고리·소행성대: 넓이에 고르게
        r = Math.sqrt(inner * inner + (outer * outer - inner * inner) * random());
        hue = random();
      }
      const speed = cloudSpeed(mass, halo, r);
      const spread = type === "galaxy" ? 0.045 : type === "belt" ? 0.05 : 0.004;
      const lift = gauss() * thickness * (type === "galaxy" ? outer : r);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const radial = gauss() * spread * speed;
      const around = speed * (1 + gauss() * spread * 0.5);
      // 각운동량이 normal 방향을 향한다(normal에서 내려다보면 반시계)
      [x, y, z] = [cos * r, lift, -sin * r];
      [vx, vy, vz] = [-sin * around + cos * radial, gauss() * spread * speed * 0.4, -cos * around - sin * radial];
    }
    place(position, i * 4, x, y, z);
    place(velocity, i * 4, vx, vy, vz);
    position[i * 4 + 3] = 1; // 살아 있음
    velocity[i * 4 + 3] = random();
    look.set([hue, size, light], i * 3);
  }
  return { position, velocity, look };
}

// 충돌 파편: 닿은 자리에서 비스듬히 튀어나간다. 느린 것은 다시 떨어지고, 빠른 것은 둘레를 돌거나 떠난다
export function createDebris({ mass, radius, direction, relative, ratio, seed }, count) {
  const random = seeded(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const position = new Float32Array(count * 4);
  const velocity = new Float32Array(count * 4);
  const look = new Float32Array(count * 3);
  const escape = Math.sqrt(2 * G * mass / radius);
  const n = direction;
  const along = relative.reduce((sum, value, axis) => sum + value * n[axis], 0);
  let t = relative.map((value, axis) => value - along * n[axis]);
  const tangential = Math.hypot(...t);
  if (tangential < 1e-9) t = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0];
  const tLength = Math.hypot(...t);
  t = t.map(value => value / tLength);
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  // 비스듬한 충돌일수록 파편이 한쪽으로 돌아 원반이 되기 쉽다
  const sweep = 0.15 + 0.6 * Math.min(1, tangential / escape);
  // 작은 충돌은 맞은 자리에서 원뿔로, 비슷한 크기끼리는 두 천체 사이에서 납작한 판으로 퍼진다
  const cap = Math.min(1.5, 0.25 + Math.cbrt(ratio) * 1.25);
  // 땅에서 튀어오른 조각은 한 바퀴를 돌기 전에 반드시 다시 떨어진다. 궤도에 남는 원반은 스치듯 부딪힐 때
  // 표면과 나란하게 끌려 나온 조각들이다(달을 만든 충돌처럼). 정면충돌이면 원반이 생기지 않는다
  const disk = Math.round(count * 0.55 * Math.min(1, tangential / escape));
  for (let i = 0; i < disk; i++) {
    const angle = gauss() * 0.45 + 0.3;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const r = radius * (1.06 + 0.75 * random() ** 1.4);
    const speed = Math.sqrt(G * mass / r) * (1.01 + 0.27 * random());
    const lift = gauss() * 0.07;
    for (let axis = 0; axis < 3; axis++) {
      position[i * 4 + axis] = r * (n[axis] * cos + t[axis] * sin + b[axis] * lift);
      velocity[i * 4 + axis] = speed * (t[axis] * cos - n[axis] * sin + b[axis] * gauss() * 0.05);
    }
    position[i * 4 + 3] = 1;
    velocity[i * 4 + 3] = random();
    look.set([random(), 0.35 + 3 * random() ** 9 + 0.5 * random(), 0.5 + random()], i * 3);
  }
  for (let i = disk; i < count; i++) {
    const turn = random() * 2 * Math.PI;
    const open = cap * random() ** (0.5 - 0.38 * Math.min(1, ratio));
    const out = [0, 1, 2].map(axis => n[axis] * Math.cos(open) + (t[axis] * Math.cos(turn) + b[axis] * Math.sin(turn)) * Math.sin(open));
    const side = [0, 1, 2].map(axis => t[axis] * Math.cos(turn) + b[axis] * Math.sin(turn));
    const speed = escape * (0.55 + 0.62 * random() ** 1.6);
    const rise = 0.55 + 0.35 * random();
    const flat = Math.sqrt(1 - rise * rise);
    const start = radius * (1.01 + 0.12 * random());
    for (let axis = 0; axis < 3; axis++) {
      position[i * 4 + axis] = out[axis] * start;
      velocity[i * 4 + axis] = speed * (out[axis] * rise * (1 - sweep * 0.5) + side[axis] * flat * (1 - sweep) + t[axis] * sweep);
    }
    position[i * 4 + 3] = 1;
    velocity[i * 4 + 3] = random();
    look.set([random(), 0.35 + 3.6 * random() ** 9 + 0.5 * random(), 0.5 + random()], i * 3);
  }
  return { position, velocity, look };
}
