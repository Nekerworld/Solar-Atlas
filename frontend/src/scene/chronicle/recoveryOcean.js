import { Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector2, Vector3 } from "three";
import { horizonHaze } from "./skyDome";
import { EARTH_R } from "./paths";
import { M } from "./stageShared";

const radius = 2200;

// hull: 물보라 띠를 두를 선체 반폭(m). null이면 띠 없이 바다만 그린다(캡슐 착수)
export function buildRecoveryOcean(deckHeight, hull = [24.5, 44.5]) {
  const geometry = new PlaneGeometry(radius * 2, radius * 2, 40, 40).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true,
    extensions: { derivatives: true },
    uniforms: {
      radius: { value: radius },
      earthRadius: { value: EARTH_R / M },
      seaTime: { value: 0 },
      localSun: { value: new Vector3() },
      localEye: { value: new Vector3() },
      opacity: { value: 0 },
      hull: { value: new Vector2(...(hull ?? [-1, -1])) },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float earthRadius;
      varying vec3 surface;
      void main() {
        surface = position;
        surface.y -= dot(position.xz, position.xz) / (2.0 * earthRadius);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float radius, seaTime, opacity;
      uniform vec2 hull;
      uniform vec3 localSun, localEye;
      varying vec3 surface;

      vec2 waveSlope(vec2 p, vec2 direction, float frequency, float speed, float steepness) {
        float phase = dot(p, direction) * frequency - seaTime * speed;
        float resolved = 1.0 - smoothstep(0.5, 3.0, fwidth(phase));
        return direction * (steepness * cos(phase) * resolved);
      }

      void main() {
        float edge = 1.0 - smoothstep(radius * 0.44, radius, length(surface.xz));
        if (edge < 0.001) discard;
        #include <logdepthbuf_fragment>
        vec2 p = surface.xz;
        vec2 q = p + vec2(
          1.8 * sin(dot(p, vec2(0.08, 0.14)) + seaTime * 0.30),
          2.6 * sin(dot(p, vec2(0.16, -0.07)) - seaTime * 0.24)
        );
        vec2 slope = waveSlope(q, vec2(0.80, 0.60), 0.54, 2.1, 0.105);
        slope += waveSlope(q, vec2(-0.38, 0.925), 0.89, 2.8, 0.13);
        slope += waveSlope(q, vec2(0.97, -0.243), 2.69, 5.0, 0.095);
        slope *= 1.0 - smoothstep(220.0, 900.0, distance(localEye, surface));
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 view = normalize(localEye - surface);
        float fresnel = pow(1.0 - max(0.0, dot(n, view)), 4.0);
        float daylight = smoothstep(-0.15, 0.45, localSun.y);
        vec3 deep = mix(vec3(0.003, 0.008, 0.016), vec3(0.015, 0.060, 0.096), daylight);
        vec3 sky = mix(vec3(0.012, 0.023, 0.045), vec3(0.091, 0.178, 0.259), daylight);
        vec3 color = mix(deep, sky, fresnel * 0.85);
        float waveLight = 0.76 + 0.24 * dot(normalize(vec2(0.6, 0.8)), slope) / 0.3;
        color *= waveLight;
        float glint = pow(max(0.0, dot(reflect(-localSun, n), view)), 105.0) * daylight;
        color += vec3(0.37, 0.32, 0.26) * glint;

        // A thin band of disturbed water at the stationary barge's hull.
        vec2 box = abs(p) - hull;
        float distanceToHull = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0);
        float chop = sin(q.x * 2.4 + q.y * 1.6 - seaTime * 1.7)
          * sin(q.x * 0.82 - q.y * 2.0 + seaTime * 2.3);
        float foam = (1.0 - smoothstep(0.2, 1.9, abs(distanceToHull - 0.25 - chop * 0.45)));
        foam *= smoothstep(-0.55, 0.8, chop) * step(0.0, hull.x);
        color = mix(color, mix(vec3(0.040, 0.085, 0.112), vec3(0.28, 0.42, 0.48), daylight), foam * 0.63);
        gl_FragColor = vec4(color, edge * opacity);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "Droneship sea surface";
  mesh.position.y = -deckHeight;
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const inverse = new Quaternion();
  return {
    mesh,
    update(holder, eye, sun, seconds) {
      const { uniforms } = material;
      const offset = uniforms.localEye.value.subVectors(eye, holder.position);
      const distance = offset.length() / M;
      mesh.visible = distance < 4800;
      if (!mesh.visible) return;
      inverse.copy(holder.quaternion).invert();
      offset.applyQuaternion(inverse).multiplyScalar(1 / M);
      offset.y += deckHeight;
      uniforms.localSun.value.copy(sun).applyQuaternion(inverse);
      uniforms.seaTime.value = seconds;
      const fade = Math.min(1, (4800 - distance) / 1400);
      uniforms.opacity.value = fade * fade * (3 - 2 * fade);
    },
  };
}

// 물결 판 너머 수평선까지 이어지는 먼 바다. 물결 판과 같은 물빛에서 시작해 멀수록 하늘색에 묻힌다. 먼 장면에 넣는다(단위 m, +Z가 하늘 쪽)
export function buildSeaField() {
  const material = new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { localSun: { value: new Vector3() }, eyeHeight: { value: 10 }, opacity: { value: 0 }, haze: horizonHaze.color, hazeAmount: horizonHaze.amount },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 field;
      void main() {
        field = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float opacity, eyeHeight, hazeAmount;
      uniform vec3 localSun, haze;
      varying vec2 field;
      void main() {
        #include <logdepthbuf_fragment>
        float reach = length(field);
        float daylight = smoothstep(-0.15, 0.45, localSun.z);
        float fresnel = pow(1.0 - eyeHeight / length(vec2(eyeHeight, reach)), 4.0);
        vec3 deep = mix(vec3(0.003, 0.008, 0.016), vec3(0.015, 0.060, 0.096), daylight);
        vec3 sky = mix(vec3(0.012, 0.023, 0.045), vec3(0.091, 0.178, 0.259), daylight);
        vec3 color = mix(deep, sky, fresnel * 0.85) * 0.76;
        color = mix(color, haze, (1.0 - exp(-max(0.0, reach - 1500.0) / 9000.0)) * hazeAmount);
        gl_FragColor = vec4(color, opacity * (1.0 - smoothstep(45000.0, 110000.0, reach)));
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(240000, 240000), material);
  mesh.name = "sea_field";
  mesh.renderOrder = 2;
  return mesh;
}
