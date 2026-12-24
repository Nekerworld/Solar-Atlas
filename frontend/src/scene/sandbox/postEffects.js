import * as THREE from "three";
import { isLowQuality } from "../../data/preferences";

// 후처리: 장면을 HDR(16비트 부동소수)로 그린 뒤, 1보다 밝은 빛만 여러 크기로 번지게 하고(블룸) 밝은 끝을 부드럽게 눌러 화면에 낸다.
// 샌드박스는 색 변환 없이 화면 값 그대로 다루므로(outputEncoding 없음), 0.8 이하 색은 바꾸지 않는다.
const LEVELS = 5;
const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({
  uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
});

export function createPostEffects(renderer) {
  const size = new THREE.Vector2();
  const options = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const frame = new THREE.WebGLRenderTarget(1, 1, { ...options, samples: isLowQuality() ? 0 : 4 });
  const levels = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false }));
  // 블랙홀이 휘어 보여 줄 뒤 풍경(블랙홀을 뺀 장면) 사본. 가까이 볼 때만 채운다
  const behind = new THREE.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false });
  const copy = pass({ map: { value: null } }, "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }");
  const screen = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  screen.add(quad);

  const down = pass({ map: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } }, `
    uniform sampler2D map; uniform vec2 texel; uniform float first; varying vec2 vUv;
    vec3 tap(vec2 o) {
      vec3 c = texture2D(map, vUv + o * texel).rgb;
      // 계산이 깨진 픽셀(NaN) 하나가 번져 큰 얼룩이 되지 않게 버린다
      if (!(c.r + c.g + c.b >= 0.0)) return vec3(0.0);
      c = min(c, vec3(12.0));
      // 첫 단계에서만 밝은 부분을 고른다. 0.8부터 서서히 넘겨 경계가 끊기지 않게 한다
      float m = max(c.r, max(c.g, c.b));
      return first > 0.5 ? c * smoothstep(0.8, 1.5, m) / (1.0 + m * 0.15) : c;
    }
    void main() {
      vec3 c = tap(vec2(0.0)) * 0.25;
      c += (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.125;
      c += (tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0))) * 0.0625;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const up = pass({ map: { value: null }, texel: { value: new THREE.Vector2() }, gain: { value: 1 } }, `
    uniform sampler2D map; uniform vec2 texel; uniform float gain; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(map, vUv).rgb * 0.25;
      c += (texture2D(map, vUv + texel * vec2(-1.0, 0.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, 0.0)).rgb
        + texture2D(map, vUv + texel * vec2(0.0, -1.0)).rgb + texture2D(map, vUv + texel * vec2(0.0, 1.0)).rgb) * 0.125;
      c += (texture2D(map, vUv - texel).rgb + texture2D(map, vUv + texel).rgb
        + texture2D(map, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, -1.0)).rgb) * 0.0625;
      gl_FragColor = vec4(c * gain, 1.0);
    }`, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const composite = pass({ map: { value: frame.texture }, bloom: { value: levels[0].texture }, strength: { value: 1 } }, `
    uniform sampler2D map, bloom; uniform float strength; varying vec2 vUv;
    float shoulder(float x) { return x < 0.8 ? x : 0.8 + 0.2 * (1.0 - exp(-(x - 0.8) / 0.35)); }
    void main() {
      // 화면을 크게 채운 밝은 면은 여러 단계의 번짐이 겹쳐 하얗게 날아가므로, 번진 빛이 강할수록 눌러 더한다
      vec3 glow = texture2D(bloom, vUv).rgb * strength;
      glow *= 0.55 / (1.0 + 1.3 * max(glow.r, max(glow.g, glow.b)));
      vec3 c = max(texture2D(map, vUv).rgb, 0.0) + glow;
      float m = max(max(c.r, max(c.g, c.b)), 0.0001);
      float s = shoulder(m);
      // 아주 밝은 빛은 색을 유지하다가 흰색으로 넘어간다
      c = mix(c * s / m, vec3(s), 0.75 * smoothstep(1.1, 4.0, m));
      // 어두운 그러데이션이 계단져 보이지 않게 아주 옅은 잡음을 섞는다
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`);

  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(screen, camera);
  }

  return {
    backdrop: behind.texture,
    resize() {
      // 화면이 가려져 크기가 0이면 프레임버퍼를 만들 수 없다
      renderer.getDrawingBufferSize(size).max(new THREE.Vector2(2, 2));
      frame.setSize(size.x, size.y);
      behind.setSize(size.x, size.y);
      levels.forEach((level, i) => level.setSize(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1))));
    },
    // lensLayer: 뒤 풍경을 휘어 보여 줄 블랙홀이 있는 레이어(없으면 null)
    render(scene, view, strength, lensLayer = null) {
      renderer.setRenderTarget(frame);
      renderer.clear();
      renderer.render(scene, view);
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      if (lensLayer !== null) {
        copy.uniforms.map.value = frame.texture;
        draw(copy, behind);
        view.layers.set(lensLayer);
        renderer.setRenderTarget(frame);
        renderer.render(scene, view);
        view.layers.set(0);
      }
      let source = frame;
      levels.forEach((level, i) => {
        down.uniforms.map.value = source.texture;
        down.uniforms.texel.value.set(1 / source.width, 1 / source.height);
        down.uniforms.first.value = i ? 0 : 1;
        draw(down, level);
        source = level;
      });
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.map.value = levels[i].texture;
        up.uniforms.texel.value.set(1 / levels[i].width, 1 / levels[i].height);
        up.uniforms.gain.value = 0.85;
        draw(up, levels[i - 1]);
      }
      composite.uniforms.strength.value = strength;
      draw(composite, null);
      renderer.autoClear = auto;
    },
    dispose() {
      frame.dispose();
      behind.dispose();
      levels.forEach(level => level.dispose());
      [copy, down, up, composite].forEach(material => material.dispose());
      quad.geometry.dispose();
    },
  };
}
