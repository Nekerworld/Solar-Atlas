import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Points, PointsMaterial, Vector3 } from "three";
import { isSuperLowQuality } from "../data/preferences";

export const GALACTIC_RADIUS_PC = 15300;
export const SOLAR_GALACTOCENTRIC_RADIUS_PC = 8150;

// ICRS to Galactic rotation, transposed and expressed in the renderer's
// equatorial axes [X, Z, -Y]. The Sun is at the local origin.
const towardCenter = new Vector3(-0.05487556, -0.48383502, 0.87343709);
const alongRotation = new Vector3(0.49410943, 0.74698224, 0.44482963);
export const GALACTIC_NORTH = new Vector3(-0.86766615, 0.45598378, 0.19807637);
export const GALACTIC_CENTER = towardCenter.clone().multiplyScalar(SOLAR_GALACTOCENTRIC_RADIUS_PC);

export const ORION_ARM_ID = "arm:orion";
const armIds = ["arm:scutum", "arm:norma", "arm:perseus", "arm:sagittarius"];
/** 강조 구름을 만들 수 있는 팔(주요 팔 4개 + 오리온 돌기). 세부 팔은 부모 팔을 강조하거나 강조 없이 이름만 보인다 */
export const isHighlightArm = id => id === ORION_ARM_ID || armIds.includes(id);
export function galacticToRenderPosition(longitude, latitude, distance) {
  const l = longitude * Math.PI / 180;
  const b = latitude * Math.PI / 180;
  const planar = distance * Math.cos(b);
  return new Vector3().addScaledVector(towardCenter, planar * Math.cos(l))
    .addScaledVector(alongRotation, planar * Math.sin(l))
    .addScaledVector(GALACTIC_NORTH, distance * Math.sin(b));
}

export function estimateSpiralArm(position) {
  const star = new Vector3(...position);
  const vertical = star.dot(GALACTIC_NORTH);
  if (Math.abs(vertical) > 650) return null;
  star.addScaledVector(GALACTIC_NORTH, -vertical);
  let nearest = 1100 ** 2;
  let id = null;
  for (const arm of armSamples) {
    for (const sample of arm.points) {
      const separation = sample.distanceToSquared(star);
      if (separation < nearest) {
        nearest = separation;
        id = arm.id;
      }
    }
  }
  return id;
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Match the local spur's winding to the surrounding arms. The Sun remains
// at radius R0 on the spur centerline at azimuth zero.
const armStartRadii = [4300, 4050, 4430, 4390];
const spiralPitch = 0.22;
const barAngle = -0.46;

export function galacticArmPosition(arm, sweep) {
  const theta = arm === null ? sweep : barAngle + arm * Math.PI / 2 + sweep;
  const radius = (arm === null ? SOLAR_GALACTOCENTRIC_RADIUS_PC : armStartRadii[arm]) * Math.exp(spiralPitch * sweep);
  return GALACTIC_CENTER.clone()
    .addScaledVector(towardCenter, -radius * Math.cos(theta))
    .addScaledVector(alongRotation, radius * Math.sin(theta));
}

const armSamples = [null, 0, 1, 2, 3].map((arm, index) => ({
  id: index === 0 ? ORION_ARM_ID : armIds[index - 1],
  points: Array.from({ length: arm === null ? 25 : 100 }, (_, sample) =>
    galacticArmPosition(arm, arm === null ? -0.42 + sample * 0.8 / 24 : sample * 6.05 / 99)),
}));

// edgeOn: 은하를 옆에서 볼 때 남기는 밝기 비율. 납작하게 겹쳐 보일수록 점이 쌓여 하얗게 타므로 그만큼 줄인다
const population = {
  disk: { count: 8500, color: 0xa6b8e3, size: 4, opacity: 0.40, fadeStart: 150, fadeEnd: 3500, edgeOn: 0.5 },
  arms: { count: 14000, color: 0xc7d6f7, size: 5, opacity: 0.55, fadeStart: 220, fadeEnd: 4600, edgeOn: 0.45 },
  core: { count: 4000, color: 0xffe1a8, size: 5, opacity: 0.39, fadeStart: 1400, fadeEnd: 9000, edgeOn: 0.35 },
  local: { count: 3500, color: 0xaabedc, size: 4, opacity: 0.36, fadeStart: 65, fadeEnd: 900, wideOpacity: 0.28, edgeOn: 0.6 },
  halo: { count: 2000, color: 0x849ccc, size: 3, opacity: 0.24, fadeStart: 2600, fadeEnd: 15000, edgeOn: 0.7 },
  dust: { count: 5200, color: 0xdd879c, size: 7, opacity: 0.34, fadeStart: 220, fadeEnd: 4200, edgeOn: 0.8 },
  glow: { count: 9300, color: 0xffffff, size: 41, opacity: 0.13, fadeStart: 550, fadeEnd: 12500, edgeOn: 0.22 },
  haze: { count: 1500, color: 0x5686d1, size: 36, opacity: 0.15, fadeStart: 16, fadeEnd: 90, fadeOut: [600, 4800] },
};

// Illustrative populations. Individual points do not represent catalog stars.
export function buildGalacticPopulation(kind) {
  const style = population[kind];
  const random = randomSequence(99173 + Object.keys(population).indexOf(kind));
  const offset = () => random() + random() + random() - 1.5;
  const positions = [];
  const colors = [];
  const color = new Color(style.color);
  const diskGlow = new Color(0x7895ce);
  const armGlow = new Color(0xa6b6e4);
  const bulgeGlow = new Color(0xffda9d);
  const point = new Vector3();
  // 초저사양에서는 은하 입자를 30%만 뽑되, 원래 인덱스 비율(n * style.count / count)을 유지해 핵·원반·팔 분포를 보존한다.
  const count = isSuperLowQuality() ? Math.max(60, Math.round(style.count * 0.3)) : style.count;
  for (let n = 0; n < count; n++) {
    const i = count === style.count ? n : Math.floor(n * style.count / count);
    let x, z, y;
    const feature = kind === "glow" ? (i < 2200 ? "core" : i < 6000 ? "disk" : "arms") : kind;
    const tint = kind === "glow" ? (feature === "core" ? bulgeGlow : feature === "disk" ? diskGlow : armGlow) : color;
    let light = 0.18 + random() ** 2 * 0.82;
    if (feature === "haze") {
      const strand = i % 5;
      const theta = (random() - 0.5) * 0.22;
      const filament = Math.sin(theta * 53 + strand * 1.4) * (25 + strand * 10);
      const radius = SOLAR_GALACTOCENTRIC_RADIUS_PC * Math.exp(spiralPitch * theta) +
        (strand - 2) * 125 + filament + offset() * 55;
      x = radius * Math.cos(theta);
      z = radius * Math.sin(theta);
      y = offset() * 110;
      light *= Math.max(0, 1 - Math.abs(theta) / 0.11);
    } else if (feature === "core") {
      const isBulge = i % 3 === 0;
      const a = offset() * (isBulge ? 2100 : 3650);
      const b = offset() * (isBulge ? 1660 : 950);
      x = a * Math.cos(barAngle) - b * Math.sin(barAngle);
      z = a * Math.sin(barAngle) + b * Math.cos(barAngle);
      if (kind === "glow") light *= isBulge ? 0.58 : 0.39;
      // 점이 몰리는 한가운데일수록 하나하나를 어둡게 해, 빛이 겹쳐도 막대가 하얗게 타지 않고 노란빛으로 남게 한다
      light /= 1 + 9 * Math.exp(-((a / 2600) ** 2) - (b / 900) ** 2);
      y = offset() * (340 + 1150 * Math.exp(-Math.hypot(a, b) / 1500));
    } else {
      let radius, theta;
      if (feature === "local") {
        const progress = random();
        theta = -0.42 + progress * 0.8;
        radius = SOLAR_GALACTOCENTRIC_RADIUS_PC * Math.exp(spiralPitch * theta) +
          offset() * (500 + 420 * Math.sin(Math.PI * progress));
        light *= Math.sin(Math.PI * progress) ** 1.5;
      } else if (feature === "arms" || feature === "dust") {
        const arm = i % 4;
        const sweep = random() * 6.05;
        theta = barAngle + arm * Math.PI / 2 + sweep;
        const patch = 0.6 + 0.4 * Math.sin(theta * 8.3 + arm);
        const width = (kind === "glow" ? 1750 : 1080) * (0.75 + sweep * 0.08);
        const across = feature === "dust" ? offset() * 630 - 490 : offset() * width;
        radius = armStartRadii[arm] * Math.exp(spiralPitch * sweep) + across;
        if (feature === "dust") light *= patch ** 3;
        else {
          // Reduce emission along the inner edge to suggest a dust lane.
          light *= (0.56 + patch * 0.44) * (1 - 0.45 * Math.exp(-(((across + 410) / 175) ** 2)));
        }
        if (arm % 2) light *= 0.66;
        light *= Math.max(0, Math.min(1, (GALACTIC_RADIUS_PC - radius) / 2800));
      } else {
        theta = random() * Math.PI * 2;
        radius = Math.sqrt(random()) * GALACTIC_RADIUS_PC * (feature === "halo" ? 1.25 : 1);
        light *= Math.exp(-radius / 12500) * Math.max(0, Math.min(1, (18100 - radius) / 5200));
      }
      x = radius * Math.cos(theta);
      z = radius * Math.sin(theta);
      y = offset() * (feature === "halo" ? 9300 : feature === "dust" ? 100 : 210 + radius * 0.012);
    }
    point.copy(GALACTIC_CENTER).addScaledVector(towardCenter, -x)
      .addScaledVector(alongRotation, z).addScaledVector(GALACTIC_NORTH, y);
    positions.push(point.x, point.y, point.z);
    colors.push(tint.r * light, tint.g * light, tint.b * light);
  }
  return { positions, colors, style };
}

export function createArmHighlightGeometry(id, cloud) {
  const sourcePositions = cloud.geometry.getAttribute("position");
  const sourceColors = cloud.geometry.getAttribute("color");
  const isLocal = id === ORION_ARM_ID;
  const first = isLocal ? 0 : armIds.indexOf(id);
  const stride = isLocal ? 1 : armIds.length;
  const positions = [];
  const colors = [];
  // The main arm population cycles through armIds in this same order.
  for (let index = first; index < sourcePositions.count; index += stride) {
    const light = sourceColors.getZ(index);
    if (light < 0.025) continue;
    positions.push(sourcePositions.getX(index), sourcePositions.getY(index), sourcePositions.getZ(index));
    const brightness = Math.min(1, 0.3 + light);
    colors.push(brightness, brightness, brightness);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function makeStarTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(0.22, "#ffffffe0");
  gradient.addColorStop(0.5, "#ffffff55");
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  return new CanvasTexture(canvas);
}

export function createGalacticClouds(texture, scene, unitsPerParsec = 1) {
  return Object.keys(population).map(kind => {
    const { positions, colors, style } = buildGalacticPopulation(kind);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const material = new PointsMaterial({
      map: texture, size: style.size, sizeAttenuation: kind === "haze", opacity: style.opacity,
      vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false,
    });
    const diffuse = kind === "glow" || kind === "haze";
    const nearStart = (diffuse ? 150 : 35) * unitsPerParsec;
    const nearEnd = (diffuse ? 450 : 160) * unitsPerParsec;
    material.onBeforeCompile = shader => {
      shader.uniforms.galacticFadeStart = { value: nearStart };
      shader.uniforms.galacticFadeEnd = { value: nearEnd };
      shader.vertexShader = `
        uniform float galacticFadeStart;
        uniform float galacticFadeEnd;
        varying float galacticVisibility;
      ` + shader.vertexShader.replace("#include <project_vertex>", `
        #include <project_vertex>
        galacticVisibility = smoothstep(galacticFadeStart, galacticFadeEnd, length(mvPosition.xyz));
      `);
      shader.fragmentShader = "varying float galacticVisibility;\n" +
        shader.fragmentShader.replace("#include <alphatest_fragment>", `
          if (galacticVisibility <= 0.0) discard;
          diffuseColor.a *= galacticVisibility;
          #include <alphatest_fragment>
        `);
    };
    const points = new Points(geometry, material);
    points.name = kind;
    points.userData.opacity = style.opacity;
    points.userData.pointSize = style.size;
    points.userData.overviewStart = style.fadeStart;
    points.userData.overviewEnd = style.fadeEnd;
    points.userData.fadeOut = style.fadeOut;
    points.userData.wideOpacity = style.wideOpacity;
    points.userData.edgeOn = style.edgeOn;
    scene.add(points);
    return points;
  });
}
