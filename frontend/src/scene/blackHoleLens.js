import {
  DepthTexture, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
} from "three";

// 화면 높이에 대한 고리 반지름. 가까울수록 커진다
export const blackHoleRadius = distance => 0.23 * (1 - Math.min(1, distance / 12)) ** 1.6;

export class BlackHoleLens {
  size = new Vector2();
  point = new Vector3();
  position = new Vector3();
  screen = new Scene();
  camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) });
  quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      frame: { value: this.target.texture }, depthFrame: { value: this.target.depthTexture },
      center: { value: new Vector2() }, aspect: { value: 1 }, radius: { value: 0 },
      lensDepth: { value: 1 }, glow: { value: 0 }, hotGas: { value: 0 }, time: { value: 0 },
    },
    vertexShader: `
      varying vec2 screenUv;
      void main() {
        screenUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D frame, depthFrame;
      uniform vec2 center;
      uniform float aspect, radius, lensDepth, glow, hotGas, time;
      varying vec2 screenUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      // 고리를 따라 도는 가스 얼룩. 안쪽이 빨리 돌아 나선으로 감기므로, 두 겹을 번갈아 새로 시작해 이어 붙인다
      float swirl(vec2 dir, float q, float age) {
        float turn = age * 0.9 / pow(max(q, 0.8), 1.5);
        vec2 d = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
        return 0.6 * noise(d * 2.3 + q * 1.7 + 11.0) + 0.4 * noise(d * 5.5 - q * 4.0 + 37.0);
      }
      // 궁수자리 A*: 얇은 원반이 아니라 두껍고 뜨거운 가스가 그림자를 둘러싼다(EHT 2022).
      // 우리 쪽으로 도는 편이 더 밝다. 관측에서는 차이가 크지 않아(비스듬히 누워 있지 않다) 약 1.9배로 둔다
      vec3 gasRing(vec2 dir, float q) {
        float a = fract(time / 9.0), b = fract(time / 9.0 + 0.5);
        float gas = mix(swirl(dir, q, a * 9.0), swirl(dir, q, b * 9.0 + 4.0), abs(2.0 * a - 1.0));
        float beam = pow(1.0 + 0.12 * dot(dir, normalize(vec2(-0.45, -0.9))), 2.6);
        float body = smoothstep(0.80, 1.06, q) * exp(-max(0.0, q - 1.06) * 3.3) * (1.0 - smoothstep(2.6, 3.6, q));
        float photon = exp(-pow((q - 0.985) * 26.0, 2.0));
        float light = body * beam * mix(0.25, 1.3, gas) + 0.55 * photon * (0.6 + 0.4 * beam);
        return vec3(1.25, 0.56, 0.17) * light + vec3(0.55, 0.62, 0.5) * light * light * 0.55;
      }
      void main() {
        vec2 stretch = vec2(aspect, 1.0);
        vec2 offset = (screenUv - center) * stretch;
        float r = length(offset);
        vec3 original = texture2D(frame, screenUv).rgb;
        vec3 color = original;
        if (r < radius * 3.6 && texture2D(depthFrame, screenUv).r + 0.00005 >= lensDepth) {
          float q = r / radius;
          // Thin-lens deflection with a smooth falloff at the edge of the effect.
          float deflection = radius * (1.0 - smoothstep(2.1, 3.6, q)) / max(q, 0.35);
          vec2 sampleUv = screenUv - offset / max(r, 0.00001) * deflection / stretch;
          sampleUv = clamp(sampleUv, vec2(0.0), vec2(1.0));
          vec3 warped = texture2D(frame, sampleUv).rgb;
          if (texture2D(depthFrame, sampleUv).r + 0.00005 < lensDepth) warped = original;
          float shadow = smoothstep(0.45, 0.49, q);
          float ring = exp(-pow((q - 0.96) * 16.0, 2.0));
          float halo = exp(-pow((q - 0.99) * 4.3, 2.0));
          if (hotGas > 0.0) {
            shadow = smoothstep(0.86, 1.0, q);
            color = warped * shadow + gasRing(offset / max(r, 0.00001), q) * hotGas;
          } else color = warped * shadow + vec3(1.0, 0.71, 0.49) * glow * (0.27 * ring + 0.07 * halo);
        }
        gl_FragColor = vec4(color, 1.0);
        #include <encodings_fragment>
      }
    `,
  }));

  constructor() {
    this.quad.frustumCulled = false;
    this.screen.add(this.quad);
  }

  aim(renderer, camera, position, distance, glowing, hotGas = false, time = 0) {
    const depth = -this.point.copy(position).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth <= camera.near || distance >= 12) return false;
    this.point.copy(position).project(camera);
    if (Math.abs(this.point.x) > 1.45 || Math.abs(this.point.y) > 1.45 || this.point.z > 1) return false;
    renderer.getDrawingBufferSize(this.size);
    this.target.setSize(this.size.x, this.size.y);
    const { uniforms } = this.quad.material;
    uniforms.center.value.set(this.point.x * 0.5 + 0.5, this.point.y * 0.5 + 0.5);
    uniforms.aspect.value = this.size.x / this.size.y;
    uniforms.radius.value = blackHoleRadius(distance);
    uniforms.lensDepth.value = renderer.capabilities.isWebGL2 || renderer.extensions.has("EXT_frag_depth")
      ? Math.log2(1 + depth) / Math.log2(1 + camera.far) : this.point.z * 0.5 + 0.5;
    uniforms.glow.value = glowing ? 1 : 0;
    uniforms.hotGas.value = hotGas ? 1 : 0;
    uniforms.time.value = time;
    return true;
  }

  dispose() {
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    this.target.dispose();
  }
}
