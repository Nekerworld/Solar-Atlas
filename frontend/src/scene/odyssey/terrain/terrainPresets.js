// 천체별 지형 프리셋. 값은 실제 자료(최대 고저차, 충돌구 많고 적음, 표면 종류)를 대략 따른다.
//   relief        큰 지형(대륙·산맥)의 최대 높이(m)
//   continents    대륙 잡음 비중(0~1), ridges 능선 산맥 비중, warp 비틀기 세기(골짜기 굴곡)
//   cracks        얼음 균열(유로파 등), volcanoes 화산 봉우리(이오 등)
//   craters       { sizes: 칸 크기(m) 큰 것부터, density: 칸마다 있을 확률, depth: 깊이/반지름 }
//   detail        가까이서만 보이는 잔디테일 높이(m)
//   dem           실제 고도 자료가 있으면 그것을 큰 지형으로 쓴다(잡음 대륙·산맥 대신). sea: 0 m 아래는 평평한 바다
//   colors        low·high·rock(경사면) 색, tint: 표면 텍스처 위에 덧칠하는 정도(0 = 텍스처만, 1 = 프리셋 색만)
const MIN_CRATER_METRES = 150;
const CRATERED = (scale = 1, density = 0.35) => ({
  sizes: [60000, 18000, 5000, 1400, 400, 110, 30].map((size) => size * scale),
  density,
  depth: 0.4,
});

const PRESETS = {
  Earth: {
    dem: true, sea: true, relief: 0, detail: 18, craters: null,
    colors: { low: 0x6b7a4a, high: 0xb8b2a4, rock: 0x6e665c }, tint: 0.25,
  },
  Moon: {
    dem: true, relief: 0, detail: 8, craters: CRATERED(0.5, 0.45),
    colors: { low: 0x77746f, high: 0xb6b3ac, rock: 0x5c5a56 }, tint: 0.2,
  },
  Mars: {
    // MOLA 자료에 올림푸스산·마리네리스 협곡이 이미 들어 있다. 잡음은 충돌구와 잔디테일만 더한다.
    dem: true, relief: 0, detail: 12, craters: CRATERED(0.5, 0.3),
    colors: { low: 0x8a4a2c, high: 0xc98a5a, rock: 0x5e3426 }, tint: 0.3,
  },
  Mercury: {
    relief: 4000, continents: 0.5, ridges: 0.25, warp: 0.4, detail: 8, craters: CRATERED(1, 0.5),
    colors: { low: 0x6f6a64, high: 0xa9a39a, rock: 0x4d4944 }, tint: 0.45,
  },
  Venus: {
    // 낮은 용암 평원과 띄엄띄엄 솟은 화산
    relief: 3000, continents: 0.35, ridges: 0.15, warp: 0.8, volcanoes: 0.6, detail: 10, craters: { sizes: [30000, 9000], density: 0.05, depth: 0.25 },
    colors: { low: 0x7a5a32, high: 0xb08a52, rock: 0x4e3a24 }, tint: 0.5,
  },
  Io: {
    relief: 4000, continents: 0.35, ridges: 0.2, warp: 0.6, volcanoes: 1, detail: 8, craters: null,
    colors: { low: 0xc8b048, high: 0xe8d890, rock: 0x6a4a22 }, tint: 0.5,
  },
  Europa: {
    relief: 400, continents: 0.3, ridges: 0, warp: 1.2, cracks: 1, detail: 4, craters: { sizes: [8000, 1200, 200], density: 0.08, depth: 0.25 },
    colors: { low: 0xb8a690, high: 0xe9e4dc, rock: 0x8a6a50 }, tint: 0.5,
  },
  Ganymede: {
    relief: 2000, continents: 0.45, ridges: 0.15, warp: 0.9, cracks: 0.5, detail: 6, craters: CRATERED(0.8, 0.3),
    colors: { low: 0x6e6658, high: 0xb0a898, rock: 0x4e4840 }, tint: 0.45,
  },
  Callisto: {
    relief: 2500, continents: 0.4, ridges: 0.1, warp: 0.4, detail: 6, craters: CRATERED(0.8, 0.6),
    colors: { low: 0x4e4a42, high: 0x8e887a, rock: 0x36332e }, tint: 0.45,
  },
  Titan: {
    relief: 1000, continents: 0.6, ridges: 0.25, warp: 1.4, detail: 6, craters: { sizes: [20000], density: 0.04, depth: 0.2 },
    colors: { low: 0x5a4224, high: 0xa47a42, rock: 0x3e2c18 }, tint: 0.5,
  },
  Enceladus: {
    relief: 800, continents: 0.3, warp: 1, cracks: 1, detail: 3, craters: CRATERED(0.3, 0.3),
    colors: { low: 0xd6dde4, high: 0xf4f7fa, rock: 0x9aa6b2 }, tint: 0.5,
  },
  Pluto: {
    relief: 3000, continents: 0.5, ridges: 0.35, warp: 1, detail: 6, craters: CRATERED(0.6, 0.25),
    colors: { low: 0x8a6a52, high: 0xe4d6c4, rock: 0x5a4434 }, tint: 0.45,
  },
};

// 이름에 없는 천체: 분류와 크기로 고른다. 작은 천체(소행성·작은 위성)는 반경에 맞춰 줄인 충돌구 지형.
export function presetFor(body) {
  const known = PRESETS[body.name];
  const base = known ?? {
    relief: Math.min(6000, Math.max(60, body.radius * 1000 * 0.004)),
    continents: 0.5, ridges: 0.2, warp: 0.5, detail: 6,
    craters: CRATERED(Math.min(1, Math.max(0.01, body.radius / 1500)), 0.4),
    colors: { low: 0x6a645c, high: 0xa49c90, rock: 0x48443e }, tint: 0.4,
  };
  const preset = { continents: 0, ridges: 0, warp: 0, cracks: 0, volcanoes: 0, detail: 0, dem: false, sea: false, ...base };
  // 언덕 높이(m): 정하지 않았으면 큰 지형의 8%(고도 자료 천체는 150 m). 잔디테일은 최소 20 m.
  preset.hills ??= preset.dem ? (preset.sea ? 60 : 150) : Math.max(40, preset.relief * 0.08);
  // 착륙·활주가 되도록 조금 평탄하게(2026-12): 잔디테일 바닥을 20 m → 8 m로 낮추고,
  // 150 m보다 작은 충돌구(달은 15·55 m짜리가 수십 m마다 있었다)는 없애며, 남은 충돌구도 25% 덜 만든다.
  preset.detail = Math.max(preset.detail * 0.6, preset.sea ? 6 : 8);
  if (preset.craters) {
    const sizes = preset.craters.sizes.filter((size) => size >= MIN_CRATER_METRES);
    preset.craters = sizes.length ? { ...preset.craters, sizes, density: preset.craters.density * 0.75 } : null;
  }
  return preset;
}
