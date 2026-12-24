import { MathUtils, Vector4 } from "three";
import regions from "../../data/chronicle/surfaceRegions.json";

export const SURFACE_REGION_GLSL = `
  uniform sampler2D regionDay;
  uniform vec4 regionBounds;
  uniform float regionStrength;
  vec2 surfaceRegionUv(vec2 uv) {
    vec2 degrees = uv * vec2(360.0, 180.0) - vec2(180.0, 90.0);
    return vec2(mod(degrees.x - regionBounds.x, 360.0), degrees.y - regionBounds.y) / regionBounds.zw;
  }
  float surfaceRegionWeight(vec2 uv, vec2 localUv, vec2 globalSize) {
    vec2 margins = min(localUv, 1.0 - localUv);
    if (regionBounds.y <= -90.0) margins.y = 1.0 - localUv.y;
    if (regionBounds.y + regionBounds.w >= 90.0) margins.y = localUv.y;
    float margin = min(margins.x, margins.y);
    vec2 footprint = fwidth(uv) * globalSize;
    float magnification = 1.0 - smoothstep(0.32, 0.95, max(footprint.x, footprint.y));
    return regionStrength * smoothstep(0.0, 0.13, margin) * magnification;
  }
`;

function margin({ bounds: [west, south, east, north] }, lat, lon) {
  const x = MathUtils.euclideanModulo(lon - west, 360);
  return Math.min(x, east - west - x, south <= -90 ? Infinity : lat - south, north >= 90 ? Infinity : north - lat);
}

export function regionAt(body, lat, lon, current) {
  if (current && margin(current, lat, lon) >= 1.5) return current;
  let chosen;
  let best = 0;
  for (const region of regions[body] ?? []) {
    const score = margin(region, lat, lon);
    if (score <= best) continue;
    best = score;
    chosen = region;
  }
  return chosen;
}

// The stage texture cache owns both global and regional textures. Only load a
// region when the camera reaches it, and retain the globe while assets decode.
export function createSurfaceRegions(body, texture, day, night = day) {
  const uniforms = {
    regionDay: { value: day },
    regionNight: { value: night },
    regionNightColor: { value: 0 },
    regionBounds: { value: new Vector4(0, 0, 1, 1) },
    regionStrength: { value: 0 },
  };
  let current;
  let dayTile;
  let nightTile;
  const tiles = region => {
    const path = region.id === "canaveral" ? "assets/chronicle/earth/canaveral"
      : "assets/chronicle/regions/" + region.id;
    return [texture(path + "/day.jpg", body !== "Earth"), body === "Earth" ? texture(path + "/night.jpg", false) : night];
  };
  return {
    uniforms,
    // 임무가 지나갈 지역 타일을 미리 받아 둔다([위도, 경도] 순서대로, 지역 max개까지).
    // 카메라가 그 지역에 처음 들어가는 순간 받고 올리느라 멈추지 않게
    prefetch(points, max = 5) {
      const seen = new Set();
      for (const [lat, lon] of points) {
        const region = regionAt(body, lat, lon);
        if (!region || seen.has(region.id)) continue;
        if (seen.size >= max) break;
        seen.add(region.id);
        tiles(region);
      }
    },
    update(cameraLocal, radius, subjectLocal) {
      const distance = cameraLocal.length();
      const altitude = distance / radius - 1;
      const limit = body === "Venus" ? 0.022 : 0.37;
      uniforms.regionStrength.value = 0;
      if (altitude >= limit || distance === 0) return false;
      const subjectDistance = subjectLocal?.length() ?? 0;
      const useSubject = subjectDistance > 0 && Math.abs(subjectDistance / radius - 1) < limit
        && cameraLocal.dot(subjectLocal) > 0.995 * distance * subjectDistance;
      const point = useSubject ? subjectLocal : cameraLocal;
      const length = useSubject ? subjectDistance : distance;
      const lat = MathUtils.radToDeg(Math.asin(MathUtils.clamp(point.y / length, -1, 1)));
      const lon = MathUtils.radToDeg(Math.atan2(-point.z, point.x));
      const region = regionAt(body, lat, lon, current);
      if (!region) return false;
      if (region !== current) {
        [dayTile, nightTile] = tiles(region);
        current = region;
      }
      if (!dayTile.image || !nightTile.image) return false;
      const [west, south, east, north] = region.bounds;
      uniforms.regionBounds.value.set(west, south, east - west, north - south);
      uniforms.regionDay.value = dayTile;
      uniforms.regionNight.value = nightTile;
      uniforms.regionNightColor.value = region.id === "canaveral" ? 1 : 0;
      uniforms.regionStrength.value = 1 - MathUtils.smoothstep(altitude, limit * 0.6, limit);
      return true;
    },
  };
}

export function addSurfaceRegions(material, body, texture, width) {
  const surface = createSurfaceRegions(body, texture, material.map);
  material.extensions = { derivatives: true };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surface.uniforms);
    shader.fragmentShader = SURFACE_REGION_GLSL + shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      if (regionStrength > 0.0) {
        vec2 localUv = surfaceRegionUv(vUv);
        float detail = surfaceRegionWeight(vUv, localUv, vec2(${width}.0, ${width / 2}.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(regionDay, localUv).rgb, detail);
      }
    `);
  };
  material.customProgramCacheKey = () => "chronicle-surface-regions-" + width;
  return surface;
}
