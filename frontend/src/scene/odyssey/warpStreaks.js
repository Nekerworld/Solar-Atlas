import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from "three";

// 워프 집중선. 바깥 장면(천체와 같은 패스)에 그려서 조종석 모델이 항상 그 앞을 가린다.
// 카메라 공간에서 기수 방향 둘레로 퍼져 나가는 선분들이다.
//  - color를 주면(대기 안 바람결) 그 색 한 가지로 140개.
//  - 기본(워프)은 520개, 선마다 무작위 색. 색수차: 한 선을 R·G·B 세 줄로 나눠 바깥쪽일수록 빨강은 더 밖, 파랑은 더 안으로 어긋나게 그린다.
const WIND_COUNT = 140;
const WARP_COUNT = 520;
const ABERRATION = 0.035; // 반경에 대한 R/B 어긋남 비율

// color: 끝쪽 색(RGB 0~1). 기본은 워프(무작위 색 + 색수차), 대기 안 바람결은 흰빛으로 쓴다
export function createWarpStreaks({ color = null } = {}) {
  const warp = !color;
  const count = warp ? WARP_COUNT : WIND_COUNT;
  const channels = warp ? 3 : 1;
  const segments = count * channels;
  const positions = new Float32Array(segments * 6);
  const colors = new Float32Array(segments * 6);
  const hue = new Color();
  const seeds = Array.from({ length: count }, () => {
    // 무작위 색: 색상 전체에서 고르되 채도·밝기를 높여 가산 혼합에서 선명하게
    // 채도를 낮춰(0.85 → 0.35) 색이 은은하게 섞이게 한다. 흰빛에 가까울수록 덜 튄다
    hue.setHSL(Math.random(), 0.35, 0.7);
    return {
      angle: Math.random() * Math.PI * 2,
      phase: Math.random(),
      speed: 0.7 + Math.random() * 1.1,
      spread: 0.1 + Math.random() * 0.9,
      rgb: [hue.r, hue.g, hue.b],
    };
  });
  const geometry = new BufferGeometry();
  // three 0.140의 Float32BufferAttribute는 배열을 복사하므로 직접 만든 BufferAttribute로 같은 배열을 공유한다
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  const material = new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false, fog: false });
  const lines = new LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = 10;
  lines.visible = false;

  return {
    object: lines,
    // camera: 바깥 장면 카메라. strength 0~1 (설정의 집중선 세기)
    // orientation: 집중선이 향할 방향(함선 자세). 없으면 카메라 방향 — 시선을 돌려도 집중선은 함선 앞에 남는다
    update(camera, time, active, strength, orientation = null) {
      lines.visible = active && strength > 0;
      if (!lines.visible) return;
      lines.position.copy(camera.position);
      lines.quaternion.copy(orientation ?? camera.quaternion);
      // 카메라 근거리 평면 바로 뒤(1 km 앞)에 그린다
      const depth = -1;
      for (let index = 0; index < count; index++) {
        const seed = seeds[index];
        const t = (seed.phase + time * seed.speed) % 1;
        const inner = (0.03 + t * 1.6) * seed.spread;
        const outer = inner + (0.06 + t * 0.6) * seed.spread;
        const c = Math.cos(seed.angle);
        const s = Math.sin(seed.angle);
        const glow = Math.min(1, t * 2.4) * strength;
        if (!warp) {
          positions.set([c * inner, s * inner, depth, c * outer, s * outer, depth], index * 6);
          colors.set([color[0] * glow * 0.6, color[1] * glow * 0.6, color[2] * glow * 0.6, color[0] * glow, color[1] * glow, color[2] * glow], index * 6);
          continue;
        }
        // 색수차: 빨강은 바깥으로, 파랑은 안으로(중심에서 멀수록 크게) 어긋난다
        const [r, g, b] = seed.rgb;
        for (let channel = 0; channel < 3; channel++) {
          const shift = 1 + (1 - channel) * ABERRATION * (1 + t * 2);
          const at = (index * 3 + channel) * 6;
          positions.set([c * inner * shift, s * inner * shift, depth, c * outer * shift, s * outer * shift, depth], at);
          const tail = glow * 0.35;
          const head = glow * 0.9;
          const cr = channel === 0 ? r : 0, cg = channel === 1 ? g : 0, cb = channel === 2 ? b : 0;
          colors.set([cr * tail, cg * tail, cb * tail, cr * head, cg * head, cb * head], at);
        }
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
