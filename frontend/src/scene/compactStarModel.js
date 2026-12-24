import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, Line, LineBasicMaterial, Mesh, ShaderMaterial, Vector3,
} from "three";
import { hasPulsarBeam } from "../data/universeCatalog";

export const compactStarAppearance = {
  "white-dwarf": { color: 0xe8f7ff, radius: 0.88, glow: 1 },
  "brown-dwarf": { color: 0xa35531, radius: 1.25, glow: 0.20 },
  "neutron-star": { color: 0x79ccff, radius: 0.64, glow: 1 },
};

export function neutronStarStyle(record) {
  let hash = 2166136261;
  for (const char of record.name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const seed = (hash >>> 0) / 4294967296;
  let state = hash >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const magnetar = record.tags?.includes("magnetar");
  const fieldSize = record.field > 0
    ? Math.min(1.45, Math.max(0.78, 1 + 0.085 * (Math.log10(record.field) - 12)))
    : 0.8 + random() * 0.55;
  return {
    seed, fieldSize, magnetar,
    color: new Color().setHSL(0.49 + random() * 0.23, 0.73 + random() * 0.22, 0.54 + random() * 0.12),
    grain: 15 + random() * 23, tilt: 0.24 + random() * 0.64,
    beamLength: 11 + 16 * random(), beamSpread: 0.075 + 0.065 * random(),
    spin: record.period > 0 ? 0.85 / (1 + Math.log1p(record.period * 5)) : 0.32 + 0.42 * random(),
  };
}

export function createNeutronSurface(style) {
  return new ShaderMaterial({
    toneMapped: false,
    uniforms: {
      surfaceColor: { value: style.color }, grainScale: { value: style.grain },
      seed: { value: style.seed }, time: { value: 0 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 surface, viewNormal, viewDirection;
      void main() {
        surface = position;
        viewNormal = normalMatrix * normal;
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        viewDirection = -viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 surface, viewNormal, viewDirection;
      uniform vec3 surfaceColor;
      uniform float grainScale, seed, time;
      float hash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                       mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                       mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 normal = normalize(surface);
        vec3 p = normal * grainScale + vec3(seed * 44.0);
        float cloud = noise(p * 0.22) * 0.56 + noise(p * 0.71) * 0.29 + noise(p * 1.75) * 0.15;
        float filaments = pow(1.0 - abs(noise(p * 0.54 + vec3(cloud * 2.0)) * 2.0 - 1.0), 9.0);
        float mu = max(0.0, dot(normalize(viewNormal), normalize(viewDirection)));
        float rim = pow(max(0.0, 1.0 - mu), 3.0);
        float poles = pow(abs(normal.y), 22.0);
        vec3 tint = surfaceColor * (0.14 + 0.68 * cloud + 0.31 * filaments);
        tint = mix(tint, vec3(0.85, 0.96, 1.0), clamp(rim * 0.77 + poles * (0.65 + 0.12 * sin(time)), 0.0, 0.93));
        gl_FragColor = vec4(tint, 1.0);
        #include <encodings_fragment>
      }
    `,
  });
}

export function createMagnetosphere(record, radius, style) {
  if (record.type !== "neutron-star") return null;
  const model = new Group();
  model.rotation.z = style.tilt;
  const effectPhase = { value: 0 };
  model.userData.effectPhase = effectPhase;
  const field = new LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: style.magnetar ? 0.59 : 0.47,
    depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  field.onBeforeCompile = shader => {
    shader.uniforms.effectPhase = effectPhase;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `
      #include <common>
      attribute vec2 fieldArc;
      varying vec2 vFieldArc;
    `).replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vFieldArc = fieldArc;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
      #include <common>
      uniform float effectPhase;
      varying vec2 vFieldArc;
    `).replace("#include <color_fragment>", `
      #include <color_fragment>
      float arcDistance = min(vFieldArc.x, 1.0 - vFieldArc.x);
      float ripple = sin(arcDistance * 25.0 - effectPhase + vFieldArc.y);
      diffuseColor.a *= 0.97 + 0.11 * ripple;
    `);
  };
  for (const extent of [2, 2.8, 3.8, 5.15].map(value => value * style.fieldSize)) {
    const surfaceAngle = Math.asin(Math.sqrt(1 / extent));
    for (let meridian = 0; meridian < 9; meridian++) {
      const longitude = meridian * Math.PI * 2 / 9 + extent * 0.17 + style.seed;
      const points = Array.from({ length: 57 }, (_, index) => {
        const theta = surfaceAngle + (Math.PI - 2 * surfaceAngle) * index / 56;
        const r = radius * extent * Math.sin(theta) ** 2;
        const radial = r * Math.sin(theta);
        return new Vector3(radial * Math.cos(longitude), r * Math.cos(theta), radial * Math.sin(longitude));
      });
      const colors = points.flatMap(point => {
        const intensity = 0.41 + 0.59 * Math.min(1, radius / point.length()) ** 0.7;
        return [style.color.r * intensity, style.color.g * intensity, style.color.b * intensity];
      });
      const geometry = new BufferGeometry().setFromPoints(points);
      const phaseOffset = longitude + extent * 0.75;
      const arc = points.flatMap((_, index) => [index / (points.length - 1), phaseOffset]);
      geometry.setAttribute("fieldArc", new BufferAttribute(new Float32Array(arc), 2));
      geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
      model.add(new Line(geometry, field));
    }
  }
  if (hasPulsarBeam(record)) {
    const length = radius * style.beamLength;
    const beam = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false,
      uniforms: { length: { value: length }, tint: { value: style.color }, seed: { value: style.seed }, effectPhase },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float length;
        varying float beamDistance;
        varying vec2 beamRadial;
        void main() {
          beamDistance = clamp(0.5 - position.y / length, 0.0, 1.0);
          beamRadial = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        varying float beamDistance;
        varying vec2 beamRadial;
        uniform vec3 tint;
        uniform float seed, effectPhase;
        void main() {
          #include <logdepthbuf_fragment>
          float angle = atan(beamRadial.y, beamRadial.x + 0.00001);
          float strands = 0.38 + 0.62 * pow(0.5 + 0.5 * cos(angle * 9.0 + beamDistance * 13.0 + seed * 6.28 - effectPhase), 3.0);
          float falloff = pow(max(0.0, 1.0 - beamDistance), 2.1);
          float ripple = 0.93 + 0.11 * cos(beamDistance * 24.0 - effectPhase * 2.0);
          gl_FragColor = vec4(mix(tint, vec3(0.91, 0.98, 1.0), falloff), strands * falloff * ripple * 0.56);
          #include <encodings_fragment>
        }
      `,
    });
    const geometry = new ConeGeometry(length * style.beamSpread, length, 36, 12, true);
    for (const side of [-1, 1]) {
      const cone = new Mesh(geometry, beam);
      cone.rotation.z = side > 0 ? Math.PI : 0;
      cone.position.y = side * (radius * 0.85 + length / 2);
      model.add(cone);
    }
  }
  return model;
}
