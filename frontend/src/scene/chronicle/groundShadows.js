import * as THREE from "three";

export const GROUND_SHADOW_MAX_KM = 1;

const vertexShader = `
  varying vec2 vUv;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  varying vec2 vUv;
  uniform float strength;
  uniform float softness;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float radius = length(2.0 * vUv - 1.0);
    float alpha = strength * (1.0 - smoothstep(softness, 1.0, radius));
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
  }
`;

// A soft ground projection in the near pass. Scene units are supplied by each world.
export function createGroundShadows(world, camera, unitsPerKm) {
  const shadows = [];
  const ground = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const view = new THREE.Vector3();
  const rotation = new THREE.Matrix4();
  let used = 0;

  function plane(position, width, length, offset, strength, softness) {
    if (!shadows[used]) {
      const material = new THREE.ShaderMaterial({
        vertexShader, fragmentShader,
        uniforms: {
          strength: { value: 0 },
          softness: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      mesh.name = "chronicle-ground-shadow";
      mesh.renderOrder = -1;
      world.near.add(mesh);
      shadows.push(mesh);
    }
    const shadow = shadows[used++];
    shadow.position.copy(position).addScaledVector(along, offset);
    shadow.quaternion.setFromRotationMatrix(rotation);
    shadow.scale.set(length, width, 1);
    shadow.material.uniforms.strength.value = strength;
    shadow.material.uniforms.softness.value = softness;
    shadow.visible = true;
  }

  function project(width, height, strength, altitude, maxDistance) {
    const cutoff = Math.min(width * 55, maxDistance, GROUND_SHADOW_MAX_KM * unitsPerKm);
    const distance = Math.max(0, altitude);
    if (!(cutoff > 0) || distance >= cutoff || view.subVectors(camera.position, ground).dot(normal) <= 0) return;
    const separation = distance / width;
    const fadeStart = Math.min(width * 9, cutoff * 0.35);
    const fade = 1 - THREE.MathUtils.smoothstep(distance, fadeStart, cutoff);
    if (width / Math.max(view.length(), width) < 0.002) return;
    ground.addScaledVector(normal, Math.max(width * 0.018, 2e-9));

    const sun = world.sunNear.position;
    const daylight = sun.dot(normal) / Math.max(1, sun.length());
    along.copy(sun).addScaledVector(normal, -sun.dot(normal)).negate();
    if (daylight < 0.045 || along.lengthSq() < 1e-5) along.crossVectors(normal, view);
    if (along.lengthSq() < 1e-12) along.crossVectors(normal, THREE.Object3D.DEFAULT_UP);
    if (along.lengthSq() < 1e-12) along.set(1, 0, 0);
    along.normalize();
    across.crossVectors(normal, along).normalize();
    rotation.makeBasis(along, across, normal);

    const spread = width * (1 + Math.min(separation, 14) * 0.055);
    const projectedHeight = Math.min(height, width * 12) * THREE.MathUtils.lerp(1.15, 0.22, Math.max(0, daylight));
    const shift = Math.min(10, separation) * width * 0.35;
    const projectionAlpha = strength * fade * (daylight > 0.045 ? 0.34 : 0.22);
    if (projectionAlpha > 0.002) {
      plane(ground, spread, spread + projectedHeight / 2, shift + projectedHeight / 2, projectionAlpha, 0.27);
    }
    const contactAlpha = strength * fade * 0.34 * (1 - THREE.MathUtils.smoothstep(separation, 0, 5));
    if (contactAlpha > 0.002) plane(ground, width * 0.82, width * 0.93, 0, contactAlpha, 0.09);
  }

  function cast(position, origin, radius, width, height = 0, strength = 1, flat = false) {
    if (!(width > 0)) return;
    if (flat) {
      normal.copy(origin).normalize();
      const altitude = view.subVectors(position, origin).dot(normal);
      ground.copy(position).addScaledVector(normal, -altitude);
      project(width, height, strength, altitude, Infinity);
    } else {
      normal.subVectors(position, origin);
      const altitude = normal.length() - radius;
      if (altitude < -width) return;
      normal.normalize();
      ground.copy(origin).addScaledVector(normal, radius);
      project(width, height, strength, altitude, Infinity);
    }
  }

  function castOnTerrain(position, point, surfaceNormal, width, maxDistance) {
    const altitude = view.subVectors(position, point).dot(surfaceNormal);
    if (altitude < -width) return;
    normal.copy(surfaceNormal);
    ground.copy(point);
    project(width, width * 0.55, 1, altitude, maxDistance);
  }

  return {
    cast,
    castOnTerrain,
    begin() { used = 0; },
    end() { for (let i = used; i < shadows.length; i++) shadows[i].visible = false; },
  };
}
