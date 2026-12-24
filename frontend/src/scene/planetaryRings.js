import * as Three from "three";
import { explorationRingRadius } from "../data/ringScale";
import { poleDirection } from "./orbitalMotion";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";

const mainDustRingRows = [[-1, 0], [-0.65, 0.12], [0.35, 0.22], [0.75, 1], [0.91, 0.74], [1, 0]];
const diffuseDustRows = [[-1, 0], [-0.5, 0.62], [0, 1], [0.5, 0.42], [1, 0]];

// Planetocentric radii in km. See the USGS/IAU ring nomenclature and
// the NASA PDS Ring-Moon Systems tables for the measured radial profiles.
const ringProfiles = {
  Jupiter: {
    planetRadius: 71492,
    color: 0x88817a,
    bands: [
      [100000, 122800, 0.035, false, diffuseDustRows], // Equatorial projection of the halo
      [122800, 129200, 0.27, false, mainDustRingRows],
      [129200, 181350, 0.028, false, diffuseDustRows], // Amalthea gossamer
      [181350, 221900, 0.014, false, diffuseDustRows], // Thebe gossamer
    ],
  },
  Uranus: {
    planetRadius: 25559,
    color: 0xb8c0ce,
    bands: [
      [32850, 41350, 0.09], // Zeta
      [41840, 41840, 0.37],
      [42230, 42230, 0.37],
      [42580, 42580, 0.37],
      [44720, 44720, 0.55],
      [45670, 45670, 0.55],
      [47190, 47190, 0.32],
      [47630, 47630, 0.49],
      [48290, 48290, 0.49],
      [50020, 50020, 0.26],
      [51090, 51190, 0.85], // Epsilon
      [65400, 69200, 0.075], // Nu
      [89200, 106200, 0.055], // Mu
    ],
  },
  // Minor-body radii retain their observed ratios in both scene scales.
  // Each pole below is in J2000 equatorial coordinates.
  Haumea: {
    planetRadius: 780, color: 0xaca6a0, pole: [285.1, -10.6],
    bands: [[2252, 2322, 0.18]], // Ortiz et al. 2017, doi:10.1038/nature24051
  },
  Quaoar: {
    planetRadius: 537, color: 0xa4917c, pole: [259.5, 55.0],
    // Proudfoot et al. 2025, doi:10.3847/PSJ/addd02. Longitudinal contrast is illustrative.
    arcOpacity: angle => 0.40 + 0.60 * (0.5 + 0.5 * Math.cos(2 * angle + 0.6)) ** 3,
    bands: [
      [2524, 2534, 0.07, true],
      [4046, 4146, 0.028, true, diffuseDustRows],
      [4091, 4101, 0.26, true],
    ],
  },
  Chariklo: {
    planetRadius: 151, color: 0xb1a99c, pole: [151.03, 41.81],
    // Morgado et al. 2021, A&A 652 A141. Representative widths for C1R and C2R.
    bands: [[382.4, 389.4, 0.22], [398.3, 401.3, 0.09]],
  },
  Chiron: {
    planetRadius: 83, color: 0xa59e93, pole: [161.07, 29.67],
    // Pereira et al. 2025, arXiv:2510.12388. 2023 occultation snapshot.
    // The pole is converted from ecliptic longitude 151°, latitude 20°.
    bands: [
      [100, 650, 0.018, false, diffuseDustRows],
      [269, 277, 0.11],
      [319, 324, 0.15],
      [327, 332, 0.12],
      [432, 444, 0.085],
    ],
  },
  Neptune: {
    planetRadius: 24764,
    color: 0xb0bed1,
    bands: [
      [41000, 43000, 0.14], // Galle
      [53200, 53200, 0.54], // Le Verrier
      [53400, 57400, 0.10], // Lassell
      [57600, 57600, 0.30], // Arago
      [62930, 62930, 0.51, true], // Adams and its arcs
    ],
  },
};

const segments = 192;
const turn = 2 * Math.PI;
const bandRows = [[-1, 0], [-0.55, 1], [0.55, 1], [1, 0]];
const adamsArcs = [[0.90, 0.14], [1.13, 0.06], [1.25, 0.05], [1.38, 0.045]];

function adamsArcOpacity(angle) {
  // Illustrative arc placement within one sector, without propagating its longitude.
  let opacity = 0.48;
  for (const [center, width] of adamsArcs) {
    const distance = (angle - center) / width;
    opacity += 0.32 * Math.exp(-distance * distance);
  }
  return Math.min(1, opacity);
}

// The ring coordinates and the occulting sphere use the same planet-radius units.
export const ringShadowGLSL = `
  float ringSunlight(vec3 point, vec3 towardSun) {
    float rayDistance = max(0.0, -dot(point, towardSun));
    float closestApproach = length(point + towardSun * rayDistance);
    return smoothstep(0.98, 1.02, closestApproach);
  }
`;

export function applyPlanetaryRingShadow(rings, sun, Vector3 = Three.Vector3) {
  if (!sun) return;
  const sunDirection = { value: new Vector3() };
  rings.onBeforeRender = () => {
    sun.getWorldPosition(sunDirection.value);
    rings.worldToLocal(sunDirection.value).normalize();
  };
  rings.material.onBeforeCompile = shader => {
    shader.uniforms.uRingSunDirection = sunDirection;
    // Use the morphed vertices so the shadow follows both display scales.
    shader.vertexShader = "varying vec3 vRingPoint;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "vRingPoint = transformed;\n#include <project_vertex>",
    );
    shader.fragmentShader = "uniform vec3 uRingSunDirection;\nvarying vec3 vRingPoint;\n" + ringShadowGLSL +
      shader.fragmentShader.replace("#include <tonemapping_fragment>",
        "gl_FragColor.rgb *= mix(0.08, 1.0, ringSunlight(vRingPoint, uRingSunDirection));\n#include <tonemapping_fragment>",
      );
  };
}

export function createPlanetaryRings(name, engine = Three) {
  if (!Object.hasOwn(ringProfiles, name)) return null;
  const { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } = engine;
  const { planetRadius, color, bands, pole, arcOpacity = adamsArcOpacity } = ringProfiles[name];
  const positions = [];
  const explorationPositions = [];
  const colors = [];
  const indices = [];
  const baseSegments = isSuperLowQuality() ? 96 : isLowQuality() ? 128 : segments;
  for (const [inner, outer, opacity, hasArcs, rows = bandRows] of bands) {
    const center = (inner + outer) / 2;
    // Widen the unresolved rings for readability while preserving their center radii.
    const halfWidth = pole ? (outer - inner) / 2 : Math.max((outer - inner) / 2, name === "Neptune" ? 185 : 150);
    const first = positions.length / 3;
    const segmentCount = pole ? (isSuperLowQuality() ? 160 : isLowQuality() ? 256 : 512) : baseSegments;
    for (let segment = 0; segment < segmentCount; segment++) {
      const angle = turn * segment / segmentCount;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const alpha = opacity * (hasArcs ? arcOpacity(angle) : 1);
      for (const [offset, weight] of rows) {
        const distance = center + offset * halfWidth;
        const radius = distance / planetRadius;
        const explorationRadius = pole ? radius : explorationRingRadius(name, distance);
        positions.push(x * radius, 0, z * radius);
        explorationPositions.push(x * explorationRadius, 0, z * explorationRadius);
        colors.push(1, 1, 1, alpha * weight);
      }
      const current = first + segment * rows.length;
      const next = first + ((segment + 1) % segmentCount) * rows.length;
      for (let row = 0; row < rows.length - 1; row++) {
        indices.push(current + row, next + row, current + row + 1,
          current + row + 1, next + row, next + row + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.morphAttributes.position = [new Float32BufferAttribute(explorationPositions, 3)];
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const rings = new Mesh(geometry, new MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexColors: true,
  }));
  rings.name = `${name} rings`;
  if (pole) {
    const up = new engine.Vector3(0, 1, 0);
    rings.quaternion.setFromUnitVectors(up, poleDirection(pole, new engine.Vector3()).normalize());
    rings.userData.observedPlane = true;
  }
  // Blend the dust before transparent orbit trails, which still depth-test against the planet.
  rings.renderOrder = -1;
  return rings;
}

export function updatePlanetaryRings(rings, radius, actualScale) {
  rings.scale.setScalar(radius);
  rings.morphTargetInfluences[0] = actualScale ? 0 : 1;
  rings.material.opacity = rings.userData.observedPlane ? 0.65 : actualScale ? 0.04 : 0.035;
}
