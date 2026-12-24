import { HalfFloatType, LinearEncoding, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";

// 워프 렌즈: 워프 중 바깥 장면(천체·집중선)을 텍스처로 그린 뒤 화면 전체에 왜곡해서 다시 그린다.
// 조종석·기체는 그 뒤에 그대로 그려 왜곡되지 않는다. amount가 0이면 아무것도 하지 않는다(평소 비용 없음).
//  - 터널: 가장자리일수록 바깥 화면을 안쪽으로 끌어와(r² 비례) 시야가 좁아지고 늘어나 보인다
//  - 프리즘: R·G·B를 서로 다른 배율로 읽어 가장자리로 갈수록 색이 크게 갈라진다
//  - 방사 흐림: 중심 방향으로 몇 번 더 읽어 섞어 속도감을 준다
//  - 비네트: 가장자리를 어둡게
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform float amount;
  uniform vec2 aspect;
  uniform vec2 center;
  varying vec2 vUv;
  // three r140은 렌더 타깃에 그릴 때 sRGB가 아니라 선형 색으로 쓴다(XR 타깃 제외). 화면에 옮길 때 sRGB로 바꾼다
  vec3 toSrgb(vec3 c) {
    c = max(c, 0.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  vec3 tap(vec2 c, float scale, float prism) {
    vec2 base = c * scale;
    float r = texture2D(map, base * (1.0 + prism) + center).r;
    float g = texture2D(map, base + center).g;
    float b = texture2D(map, base * (1.0 - prism) + center).b;
    return vec3(r, g, b);
  }
  void main() {
    // 왜곡 중심 = 함선 기수가 가리키는 화면 위치(시선을 돌려도 함선 앞에 남는다)
    vec2 c = vUv - center;
    // 화면 비율을 맞춘 반경(0 = 중심, 가장자리 ≈ 1)
    float r = length(c * aspect) * 2.0 / length(aspect);
    float edge = r * r;
    float tunnel = 1.0 - amount * 0.22 * edge;
    float prism = amount * 0.045 * edge;
    vec3 color = vec3(0.0);
    // 방사 흐림: 바깥일수록 더 길게
    for (int i = 0; i < 5; i++) {
      float k = float(i) / 4.0;
      color += tap(c, tunnel * (1.0 - amount * 0.05 * edge * k), prism);
    }
    color /= 5.0;
    color *= 1.0 - amount * 0.35 * smoothstep(0.45, 1.25, r);
    gl_FragColor = vec4(toSrgb(color), 1.0);
  }
`;

export function createWarpLens(renderer, { samples = 4 } = {}) {
  const size = new Vector2();
  // 선형 색을 담으므로 8비트면 어두운 곳에 띠가 생긴다: 반정밀도 부동소수 타깃을 쓴다
  const target = new WebGLRenderTarget(1, 1, { samples, type: HalfFloatType });
  target.texture.encoding = LinearEncoding;
  const material = new ShaderMaterial({
    uniforms: { map: { value: target.texture }, amount: { value: 0 }, aspect: { value: new Vector2(1, 1) }, center: { value: new Vector2(0.5, 0.5) } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const lensScene = new Scene();
  lensScene.add(quad);
  const lensCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    // amount > 0이면 장면을 렌즈로 그리고 true, 아니면 아무것도 안 하고 false(호출한 쪽이 평소대로 그린다)
    render(scene, camera, amount, center = null) {
      if (!(amount > 0.002)) return false;
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      material.uniforms.amount.value = amount;
      if (center) material.uniforms.center.value.copy(center); else material.uniforms.center.value.set(0.5, 0.5);
      material.uniforms.aspect.value.set(size.x / Math.max(1, size.y), 1);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(lensScene, lensCamera);
      return true;
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
