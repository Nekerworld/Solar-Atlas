import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Points, Scene, ShaderMaterial,
} from "three";
import { isLowQuality, isSuperLowQuality, renderPixelRatio } from "../data/preferences";

// 먼 은하들이 흐릿하게 깔린 배경(딥 필드). 우리은하 밖(국부 은하군 이상)에서는 우리은하 안에서 본 은하수 하늘이
// 맞지 않으므로 이 배경으로 바꾼다. 방향만 쓰는 배경이라 원점 카메라(backgroundCamera)로 그린다.
// 은하는 결정적 난수로 하늘에 고르게(약간 뭉치게) 뿌리고, 타원·나선 모양 텍스처를 회전·납작함을 달리해 쓴다.

const COUNT = 2600;

function galaxyTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.55)");
  g.addColorStop(0.5, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/** 결정적 난수(mulberry32): 매번 같은 하늘 */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 하늘에 고르게 뿌린 방향(단위 벡터). 일부는 몇몇 중심 둘레로 뭉쳐 은하단처럼 보이게 한다 */
export function deepFieldDirections(count = COUNT, seed = 20261213) {
  const random = seededRandom(seed);
  const unit = () => {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    return [r * Math.cos(angle), r * Math.sin(angle), z];
  };
  const centers = Array.from({ length: 40 }, unit);
  const out = [];
  for (let i = 0; i < count; i++) {
    let [x, y, z] = unit();
    if (random() < 0.45) {
      const [cx, cy, cz] = centers[Math.floor(random() * centers.length)];
      const spread = 0.08 + random() * 0.12;
      x = cx + x * spread; y = cy + y * spread; z = cz + z * spread;
      const length = Math.hypot(x, y, z);
      x /= length; y /= length; z /= length;
    }
    out.push([x, y, z]);
  }
  return out;
}

export function createDeepFieldSky() {
  const random = seededRandom(7);
  // 딥필드 은하 점 개수를 super-low 800 · low 1400으로 줄여 외곽 배경 GPU 부하를 낮춘다.
  const targetCount = isSuperLowQuality() ? 800 : isLowQuality() ? 1400 : COUNT;
  const directions = deepFieldDirections(targetCount);
  const positions = [];
  const colors = [];
  const shapes = []; // [크기(px), 납작함, 회전]
  for (const [x, y, z] of directions) {
    positions.push(x * 10, y * 10, z * 10);
    // 먼 은하는 대부분 붉은 타원은하, 일부는 푸른 나선은하
    const blue = random() < 0.35;
    const tint = 0.55 + random() * 0.45;
    colors.push(...(blue ? [0.72 * tint, 0.82 * tint, 1 * tint] : [1 * tint, 0.86 * tint, 0.7 * tint]));
    shapes.push(1.4 + random() ** 3 * 4.5, 0.35 + random() * 0.65, random() * Math.PI);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("shape", new Float32BufferAttribute(shapes, 3));
  const material = new ShaderMaterial({
    uniforms: { map: { value: galaxyTexture() }, opacity: { value: 0 }, pixelRatio: { value: renderPixelRatio(2) } },
    vertexShader: `
      attribute vec3 color; attribute vec3 shape;
      uniform float pixelRatio;
      varying vec3 vColor; varying vec2 vShape;
      void main() {
        vColor = color; vShape = shape.yz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = shape.x * pixelRatio * 2.0;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform float opacity;
      varying vec3 vColor; varying vec2 vShape;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vShape.y), s = sin(vShape.y);
        p = vec2(c * p.x - s * p.y, (s * p.x + c * p.y) / vShape.x);
        if (abs(p.y) > 0.5) discard;
        float a = texture2D(map, p + 0.5).a * opacity;
        gl_FragColor = vec4(vColor * a, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  const scene = new Scene();
  scene.add(points);
  return {
    scene,
    get opacity() { return material.uniforms.opacity.value; },
    set opacity(value) { material.uniforms.opacity.value = value; },
    render(renderer, camera) {
      if (material.uniforms.opacity.value <= 0.001) return;
      // 품질·해상도 프리셋 변경 시 포인트 픽셀 비율을 즉시 맞춘다.
      material.uniforms.pixelRatio.value = renderPixelRatio(2);
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.uniforms.map.value.dispose();
      material.dispose();
    },
  };
}
