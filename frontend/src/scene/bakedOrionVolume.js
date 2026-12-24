import * as Three from "three";
import { assetUrl } from "../assetUrl";

const DETAILS = {
  core_a: [65, .25], core_b: [50, .18],
  western: [55, .25], eastern: [45, .22], witch: [32, .16],
  mcneil: [2.5, .015], hh111: [4, .035],
};
// The baked field combines all clouds. Feather the authored footprints when highlighting it.
export const ORION_HIGHLIGHT_REGIONS = {
  "nebula:orion-a": ["orion-a"],
  "nebula:orion-b": ["orion-b"],
  "nebula:lambda-orionis": ["lambda-ring"],
  "nebula:orion-other": ["barnard-loop", "witch-head", "cosmic-bat", "l1622", "l1634", "l1617"],
};
const HIGHLIGHT_FIELDS = Object.values(ORION_HIGHLIGHT_REGIONS).flat();
const otherStart = HIGHLIGHT_FIELDS.indexOf("barnard-loop");

const gridFile = name => name === "lambda" ? "lambda-mobile" : name.replace("_", "-");


export function createBakedOrionVolume(engine = Three) {
  return createBakedVolume(engine, "orion-complex", true, 1);
}

export function createBakedCrabVolume(unitsPerPc = 1) {
  return createBakedVolume(Three, "crab-nebula", false, unitsPerPc);
}

export function createBakedNebulaVolume(system, unitsPerPc = 1) {
  return createBakedVolume(Three, `baked-nebulae/${system.bakedVolume}`, false, unitsPerPc, system);
}

/** 천구(별도 three 인스턴스)에 올릴 성운 모형. 굽힌 볼륨이 없으면 null. */
export function createSkyNebulaVolume(engine, system, crab = false) {
  if (system.bakedVolume) return createBakedVolume(engine, `baked-nebulae/${system.bakedVolume}`, false, 1, system);
  return crab ? createBakedVolume(engine, "crab-nebula", false, 1) : null;
}

function createBakedVolume(engine, folder, orion, unitsPerPc, system) {
  const path = name => assetUrl(`assets/${folder}/${name}`);
  const { BackSide, BoxGeometry, ImageBitmapLoader, LinearFilter, Mesh, ShaderMaterial, Texture, Vector2, Vector3 } = engine;
  const details = orion ? DETAILS : {};
  const gridNames = orion ? ["overview", "lambda", ...Object.keys(details)] : ["overview"];
  const uniforms = {
    uOpacity: { value: 0 }, uCamera: { value: new Vector3() },
    uSampleCount: { value: 80 }, uDensityRange: { value: 8 }, uEmissionRange: { value: 4 },
    uEmissionStrength: { value: 1.4 },
    uRegionWeights: { value: new Vector3() },
    uOtherWeight: { value: 0 },
    uRegionCenters: { value: HIGHLIGHT_FIELDS.map(() => new Vector3()) },
    uRegionExtents: { value: HIGHLIGHT_FIELDS.map(() => new Vector3(1, 1, 1)) },
    uCoreZoom: { value: 0 },
    uLandmarkGlow: { value: 0 },
    uLandmarkCenter: { value: new Vector3() },
    uLandmarkExtent: { value: new Vector3(1, 1, 1) },
  };
  for (const name of gridNames) {
    uniforms[`u_${name}`] = { value: null };
    for (const key of ["Min", "Max", "Size"]) uniforms[`u_${name}${key}`] = { value: new Vector3() };
    uniforms[`u_${name}Tiles`] = { value: new Vector2() };
  }
  const material = new ShaderMaterial({
    uniforms, side: BackSide, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 vLocalPosition;
      void main() {
        vLocalPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uOpacity, uSampleCount, uDensityRange, uEmissionRange, uEmissionStrength;
      uniform vec3 uCamera, uRegionWeights;
      uniform float uOtherWeight;
      uniform float uCoreZoom;
      uniform float uLandmarkGlow;
      uniform vec3 uLandmarkCenter, uLandmarkExtent;
      uniform vec3 uRegionCenters[${HIGHLIGHT_FIELDS.length}], uRegionExtents[${HIGHLIGHT_FIELDS.length}];
      ${gridNames.map(name => `
        uniform sampler2D u_${name};
        uniform vec3 u_${name}Min, u_${name}Max, u_${name}Size;
        uniform vec2 u_${name}Tiles;`).join("")}
      varying vec3 vLocalPosition;

      vec4 sliceAt(sampler2D atlas, vec2 xy, vec3 size, vec2 tiles, float slice) {
        vec2 tile = vec2(mod(slice, tiles.x), floor(slice / tiles.x));
        return texture2D(atlas, (tile * size.xy + 0.5 + xy * (size.xy - 1.0)) / (size.xy * tiles));
      }
      vec4 sampleGrid(sampler2D atlas, vec3 uv, vec3 size, vec2 tiles) {
        uv = clamp(uv, 0.0, 1.0);
        float slice = uv.z * (size.z - 1.0);
        vec4 a = sliceAt(atlas, uv.xy, size, tiles, floor(slice));
        vec4 b = sliceAt(atlas, uv.xy, size, tiles, min(floor(slice) + 1.0, size.z - 1.0));
        return mix(a * a, b * b, fract(slice));
      }
      vec4 detailAt(vec4 base, sampler2D atlas, vec3 p, vec3 low, vec3 high, vec3 size, vec2 tiles, float strength) {
        vec3 uv = (p - low) / (high - low);
        vec3 edge = min(uv, 1.0 - uv);
        float weight = smoothstep(0.0, 0.1, min(edge.x, min(edge.y, edge.z))) * strength;
        if (weight <= 0.0) return base;
        return mix(base, sampleGrid(atlas, uv, size, tiles), weight);
      }
      vec2 boxInterval(vec3 origin, vec3 invRay, vec3 low, vec3 high) {
        vec3 a = (low - origin) * invRay;
        vec3 b = (high - origin) * invRay;
        vec3 n = min(a, b), f = max(a, b);
        return vec2(max(n.x, max(n.y, n.z)), min(f.x, min(f.y, f.z)));
      }
      float regionRadius(vec3 pos, int index) {
        return length((pos - uRegionCenters[index]) / uRegionExtents[index]);
      }
      float regionGlow(vec3 pos) {
        float glow = 0.0;
        ${["x", "y", "z"].map((axis, index) => `
          if (uRegionWeights.${axis} > 0.0)
            glow += uRegionWeights.${axis} * (1.0 - smoothstep(0.65, 1.5, regionRadius(pos, ${index})));
        `).join("")}
        if (uOtherWeight > 0.0) {
          float radius = regionRadius(pos, ${otherStart});
          float other = smoothstep(0.50, 0.82, radius) * (1.0 - smoothstep(1.10, 1.48, radius));
          for (int i = ${otherStart + 1}; i < ${HIGHLIGHT_FIELDS.length}; ++i)
            other = max(other, 1.0 - smoothstep(0.72, 1.65, regionRadius(pos, i)));
          glow += other * uOtherWeight;
        }
        return min(1.0, glow);
      }
      void main() {
        if (uOpacity <= 0.0) discard;
        vec3 span = u_overviewMax - u_overviewMin;
        vec3 origin = u_overviewMin + (uCamera + 0.5) * span;
        vec3 exitVertex = u_overviewMin + (vLocalPosition + 0.5) * span;
        vec3 ray = normalize(exitVertex - origin);
        vec3 inverseRay = 1.0 / (max(abs(ray), vec3(1.e-6)) * mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), ray)));
        vec3 a = (u_overviewMin - origin) * inverseRay;
        vec3 b = (u_overviewMax - origin) * inverseRay;
        vec3 nearFace = min(a, b);
        vec3 farFace = max(a, b);
        float entry = max(0.0, max(nearFace.x, max(nearFace.y, nearFace.z)));
        float leave = min(farFace.x, min(farFace.y, farFace.z));
        if (leave <= entry) discard;
        ${Object.entries(details).map(([name, [range]]) => `
          float weight_${name} = 1.0 - smoothstep(${(range * .5).toFixed(2)}, ${range.toFixed(1)},
            length(max(vec3(0.0), max(u_${name}Min - origin, origin - u_${name}Max))));
          ${name.startsWith("core_") ? `weight_${name} = max(weight_${name}, uCoreZoom);` : ""}
          vec2 hit_${name} = boxInterval(origin, inverseRay, u_${name}Min, u_${name}Max);
          hit_${name} = vec2(max(entry, hit_${name}.x), min(leave, hit_${name}.y));
        `).join("")}
        ${orion ? `vec2 lambdaHit = boxInterval(origin, inverseRay, u_lambdaMin, u_lambdaMax);
        lambdaHit = vec2(max(entry, lambdaHit.x), min(leave, lambdaHit.y));` : ""}
        float stride = (leave - entry) / uSampleCount;
        float jitter = 0.27 + 0.46 * fract(dot(floor(gl_FragCoord.xy), vec2(0.754877, 0.569841)));
        float t = entry;
        float transmission = 1.0;
        vec3 rgb = vec3(0.0);
        for (int i = 0; i < 512; ++i) {
          if (t >= leave || transmission < 0.009) break;
          float dt = min(stride, leave - t);
          ${Object.entries(details).map(([name, [, step]]) => `
            if (weight_${name} > 0.0 && hit_${name}.y > hit_${name}.x) {
              if (t < hit_${name}.x) dt = min(dt, hit_${name}.x - t);
              else if (t < hit_${name}.y) dt = min(dt, min(hit_${name}.y - t, mix(stride, ${step}, weight_${name})));
            }
          `).join("")}
          ${orion ? `if (lambdaHit.y > lambdaHit.x) {
            if (t < lambdaHit.x) dt = min(dt, lambdaHit.x - t);
            else if (t < lambdaHit.y) dt = min(dt, min(lambdaHit.y - t, (lambdaHit.y - lambdaHit.x) / uSampleCount));
          }
          ` : ""}
          float distanceAlongRay = t + dt * jitter;
          vec3 pos = origin + ray * distanceAlongRay;
          vec4 voxel = sampleGrid(u_overview, (pos - u_overviewMin) / span, u_overviewSize, u_overviewTiles);
          ${Object.keys(details).map(name => `
            if (weight_${name} > 0.0 && distanceAlongRay >= hit_${name}.x && distanceAlongRay < hit_${name}.y)
              voxel = detailAt(voxel, u_${name}, pos, u_${name}Min, u_${name}Max,
                u_${name}Size, u_${name}Tiles, weight_${name});
          `).join("")}
          ${orion ? `if (distanceAlongRay >= lambdaHit.x && distanceAlongRay < lambdaHit.y) {
            vec3 lambdaUv = (pos - u_lambdaMin) / (u_lambdaMax - u_lambdaMin);
            voxel += sampleGrid(u_lambda, lambdaUv, u_lambdaSize, u_lambdaTiles);
          }
          if (uOtherWeight > 0.0 || dot(uRegionWeights, vec3(1.0)) > 0.0) {
            float glow = regionGlow(pos);
            float emission = max(voxel.r, max(voxel.g, voxel.b));
            voxel.rgb += vec3(0.65, 0.26, 1.0) * glow * (0.8 * emission + 0.58 * voxel.a);
          }
          ` : ""}
          if (uLandmarkGlow > 0.0) {
            vec3 local = (pos - u_overviewMin) / span - 0.5;
            float radius = length((local - uLandmarkCenter) / uLandmarkExtent);
            float glow = uLandmarkGlow * (1.0 - smoothstep(0.55, 1.45, radius));
            float emission = max(voxel.r, max(voxel.g, voxel.b));
            voxel.rgb += vec3(0.65, 0.26, 1.0) * glow * (0.8 * emission + 0.58 * voxel.a);
          }
          float density = voxel.a * uDensityRange * uOpacity;
          float extinguished = 1.0 - exp(-density * dt);
          float segment = density > 0.0001 ? extinguished / density : dt;
          rgb += transmission * voxel.rgb * uEmissionRange * uEmissionStrength * uOpacity * segment;
          transmission *= 1.0 - extinguished;
          t += max(dt, 0.00001);
        }
        vec3 mapped = 1.0 - exp(-rgb);
        float alpha = max(1.0 - transmission, max(mapped.r, max(mapped.g, mapped.b)));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mapped / alpha, alpha);
        #include <${engine.ShaderChunk.colorspace_fragment ? "colorspace_fragment" : "encodings_fragment"}>
      }`,
  });
  const mesh = new Mesh(new BoxGeometry(), material);
  mesh.name = system?.name ?? (orion ? "Orion complex volume" : "Crab Nebula volume");
  mesh.userData.gridNames = gridNames;
  mesh.renderOrder = 2;
  const loader = new ImageBitmapLoader().setOptions({
    premultiplyAlpha: "none", colorSpaceConversion: "none", imageOrientation: "none",
  });
  const layout = fetch(path("layout.json")).then(response => {
    if (!response.ok) throw new Error(`Volume layout HTTP ${response.status}`);
    return response.json();
  });
  Promise.all([layout, ...gridNames.map(name => loader.loadAsync(path(`${gridFile(name)}.png`)).then(bitmap => {
    if (mesh.userData.disposed) bitmap.close();
    else {
      const texture = new Texture(bitmap);
      texture.flipY = false;
      texture.minFilter = texture.magFilter = LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      uniforms[`u_${name}`].value = texture;
    }
  }))]).then(([metadata]) => {
    if (mesh.userData.disposed) return;
    uniforms.uDensityRange.value = metadata.densityRange;
    uniforms.uEmissionRange.value = metadata.emissionRange;
    uniforms.uEmissionStrength.value = metadata.emissionStrength;
    for (const name of gridNames) {
      const grid = metadata.grids[gridFile(name)];
      for (const [suffix, key] of [["Min", "min"], ["Max", "max"], ["Size", "size"], ["Tiles", "tiles"]]) {
        uniforms[`u_${name}${suffix}`].value.fromArray(grid[key]);
      }
    }
    const low = uniforms.u_overviewMin.value;
    const high = uniforms.u_overviewMax.value;
    mesh.scale.subVectors(high, low).multiplyScalar(unitsPerPc);
    const center = low.clone().add(high).multiplyScalar(.5 * unitsPerPc);
    if (system) {
      const physicalScale = new Vector3().fromArray(system.halfExtentPc).multiplyScalar(2 * unitsPerPc);
      center.divide(mesh.scale).multiply(physicalScale);
      mesh.scale.copy(physicalScale);
      mesh.userData.physicalScale = physicalScale;
      mesh.userData.centerOffset = center;
    }
    mesh.position.add(center.applyQuaternion(mesh.quaternion));
    mesh.userData.ready = true;
  }).catch(error => console.error("Could not load Blender volume " + folder, error));
  return mesh;
}

export function updateOrionVolumeHighlight(mesh, weights, getLandmarkPosition) {
  const { uRegionWeights, uOtherWeight, uRegionCenters, uRegionExtents, u_overviewMin } = mesh.material.uniforms;
  uRegionWeights.value.fromArray(weights);
  uOtherWeight.value = weights[otherStart];
  if (mesh.userData.highlightBoundsReady || !weights.some(Boolean)) return;
  for (const [index, id] of HIGHLIGHT_FIELDS.entries()) {
    const { position, halfExtentPc } = getLandmarkPosition(`nebula:${id}`);
    const center = mesh.worldToLocal(uRegionCenters.value[index].copy(position));
    center.addScalar(0.5).multiply(mesh.scale).add(u_overviewMin.value);
    uRegionExtents.value[index].fromArray(halfExtentPc);
  }
  mesh.userData.highlightBoundsReady = true;
}

export function disposeBakedOrionVolume(mesh) {
  mesh.userData.disposed = true;
  for (const name of mesh.userData.gridNames) {
    const texture = mesh.material.uniforms[`u_${name}`].value;
    texture?.dispose();
    texture?.image.close();
  }
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}

