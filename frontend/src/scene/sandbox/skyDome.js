import * as THREE from "three";
import { fillTexture } from "../textureBitmaps";
import { isLowQuality, isSuperLowQuality, textureMaxWidth } from "../../data/preferences";

// 배경 하늘: 은하수 사진(유니버스와 같은 stars.jpeg)을 방향만 따라 그리고, 그 위에 또렷한 점 별을 얹는다.
// 사진만 쓰면 시야각이 좁을 때 별이 뭉개지므로 밝은 별은 화면 픽셀 크기의 점으로 따로 그린다.

// 은하면을 궤도면에서 60° 기울인다(황도와 은하면이 이루는 각)
export const SKY_TURN = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.05, 0.55, 0)));
// 월드 방향 → 하늘색. 블랙홀의 휘어진 빛도 같은 함수로 하늘을 읽는다
export const SKY_GLSL = `
  uniform sampler2D skyMap; uniform mat3 skyTurn; uniform float skyGain;
  vec3 skyColor(vec3 d) {
    d = skyTurn * d;
    vec2 at = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    // 완전한 검정 대신 아주 옅은 남색을 깔아 화면 패널과 어울리게 한다
    return vec3(0.010, 0.013, 0.022) + texture2D(skyMap, at).rgb * skyGain;
  }`;
// 블랙홀이 휘어 보여 주는 뒤 풍경: 빛이 향한 곳이 화면 안이면 방금 그린 장면(행성·별·격자)을, 화면 밖이면 하늘을 읽는다
export const BACKDROP_GLSL = `${SKY_GLSL}
  uniform sampler2D holeScene; uniform float holeLens, holeHasScene; uniform mat4 holeProjection;
  vec3 backdrop(vec3 d, vec3 eye) {
    vec3 sky = skyColor(d);
    if (holeHasScene < 0.5) return sky;
    vec4 clip = holeProjection * vec4(mat3(viewMatrix) * d, 0.0);
    if (clip.w <= 0.0) return sky;
    vec2 at = clip.xy / clip.w;
    vec2 inside = smoothstep(vec2(1.0), vec2(0.94), abs(at));
    return mix(sky, texture2D(holeScene, at * 0.5 + 0.5).rgb, inside.x * inside.y);
  }`;

export function createSky() {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  texture.needsUpdate = true;
  const photo = new THREE.Texture();
  // 경도 이음매에서 밉맵 단계가 튀어 세로줄이 생기므로 밉맵 없이 쓴다
  photo.generateMipmaps = false;
  photo.minFilter = THREE.LinearFilter;
  photo.wrapS = THREE.RepeatWrapping;
  const uniforms = { skyMap: { value: texture }, skyTurn: { value: SKY_TURN }, skyGain: { value: 0 },
    span: { value: new THREE.Vector2(1, 1) }, pixel: { value: 1 } };
  let ready = 0;
  fillTexture(photo, "assets/stars.jpeg", () => {
    uniforms.skyMap.value = photo;
    ready = performance.now();
  }, Math.min(6000, textureMaxWidth()));

  const dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform vec2 span; varying vec3 vDir;
      void main() {
        vDir = vec3(position.xy * span, -1.0) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: `varying vec3 vDir; ${SKY_GLSL}
      void main() {
        gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
      }`,
  }));
  dome.renderOrder = -10;

  const count = isSuperLowQuality() ? 700 : isLowQuality() ? 1400 : 2600;
  const directions = new Float32Array(count * 3);
  const looks = new Float32Array(count * 2);
  let seed = 626;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const y = random() * 2 - 1, angle = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    directions.set([Math.cos(angle) * r, y, Math.sin(angle) * r], i * 3);
    // 밝은 별일수록 드물다. 둘째 값은 색(붉은 별 0 ~ 푸른 별 1)
    looks.set([random() ** 9, random()], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(directions, 3));
  geometry.setAttribute("look", new THREE.BufferAttribute(looks, 2));
  // transparent로 두면 불투명한 행성보다 나중에 그려져 행성 앞에 별이 비친다. 하늘과 함께 가장 먼저 그린다
  const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec2 look; uniform vec2 span; uniform float pixel; varying vec3 vColor;
      void main() {
        vec3 p = mat3(viewMatrix) * position;
        gl_Position = p.z < 0.0 ? vec4(p.xy / span / -p.z, 1.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        vColor = mix(vec3(1.0, 0.78, 0.6), vec3(0.68, 0.82, 1.0), look.y) * (0.22 + 0.9 * look.x);
        gl_PointSize = pixel * (1.3 + 2.2 * look.x);
      }`,
    fragmentShader: `varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor, (1.0 - smoothstep(0.25, 1.0, d)) * 0.9);
      }`,
  }));
  stars.renderOrder = -9;
  const group = new THREE.Group();
  dome.frustumCulled = stars.frustumCulled = false;
  group.add(dome, stars);

  return {
    group, uniforms,
    update(camera, aspect, ratio) {
      // 위에서 보는 평면 보기(직교 카메라)에서도 원근 시점과 같은 넓이의 하늘을 깐다
      const half = Math.tan(THREE.MathUtils.degToRad(camera.isPerspectiveCamera ? camera.fov : 44) / 2);
      uniforms.span.value.set(half * aspect, half);
      uniforms.pixel.value = ratio;
      uniforms.skyGain.value = ready ? Math.min(1, (performance.now() - ready) / 900) : 0;
    },
    dispose() {
      dome.geometry.dispose();
      dome.material.dispose();
      geometry.dispose();
      stars.material.dispose();
      texture.dispose();
      photo.dispose();
    },
  };
}
