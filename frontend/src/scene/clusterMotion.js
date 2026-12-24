import { MathUtils, Vector3 } from "three";
import { equatorialPosition } from "../data/universeCatalog";
import { GALACTIC_CENTER, GALACTIC_NORTH, galacticToRenderPosition } from "./milkyWay";

// PM RA*cos(dec), PM Dec in mas/yr and heliocentric radial velocity in km/s.
// Globular clusters: https://doi.org/10.1093/mnras/stab1475 and https://doi.org/10.1093/mnras/sty2997.
// Open clusters: Hunt & Reffert (2024), https://doi.org/10.1051/0004-6361/202348662.
const observedVelocity = {
  "cluster:omega-cen": [-3.25, -6.746, 232.78],
  "cluster:47-tuc": [5.252, -2.551, -17.45],
  "cluster:ngc-6397": [3.30, -17.60, 18.39],
  "cluster:m13": [-3.18, -2.56, -244.49],
  "cluster:pleiades": [19.9552, -45.4567, 5.3425],
  "cluster:hyades": [104.1355, -28.7323, 39.2635],
  "cluster:praesepe": [-35.9435, -12.9030, 33.9408],
};

// Gaia EDR3 median sky-plane rotation profiles: angle in degrees, PM in mas/yr.
// These model differential streaming; individual stellar trajectories are not measured.
const projectedRotation = {
  "cluster:omega-cen": [
    [0.0333333, 0.101789], [0.0666667, 0.187159], [0.1, 0.239582], [0.133333, 0.24827],
    [0.2, 0.191192], [0.266667, 0.13329], [0.333333, 0.0922884], [0.433333, 0.0493912],
    [0.533333, 0.0236426], [0.633333, 0.0132397],
  ],
  "cluster:47-tuc": [
    [0.0333333, -0.112761], [0.0666667, -0.205412], [0.1, -0.257794], [0.133333, -0.258375],
    [0.2, -0.188589], [0.266667, -0.148855], [0.333333, -0.135233], [0.433333, -0.105656],
    [0.533333, -0.0715841], [0.633333, -0.0507665],
  ],
};

const PC_PER_MYR_PER_KM_S = 1.022712;
const MYR_PER_PLAYBACK_SECOND = 2.24;
const ORBIT_STEP_MYR = 0.5;
const ORBIT_STEPS = 3000;
const SOLAR_CIRCULAR_SPEED = 232;
const CORE_RADIUS_PC = 500;
const solarVelocity = galacticToRenderPosition(0, 0, 11.1)
  .add(galacticToRenderPosition(90, 0, SOLAR_CIRCULAR_SPEED + 12.24))
  .addScaledVector(GALACTIC_NORTH, 7.25);

function acceleration(position, output) {
  // A softened spherical logarithmic potential, with a nearly flat outer rotation curve.
  const scale = (SOLAR_CIRCULAR_SPEED * PC_PER_MYR_PER_KM_S) ** 2;
  return output.copy(position).multiplyScalar(-scale / (position.lengthSq() + CORE_RADIUS_PC ** 2));
}

function buildCenterOrbit(position, velocity, reference = position) {
  const track = new Float64Array((2 * ORBIT_STEPS + 1) * 3);
  reference.toArray(track, ORBIT_STEPS * 3);
  const referenceOffset = reference.clone().sub(position);
  for (const direction of [-1, 1]) {
    const step = ORBIT_STEP_MYR * direction;
    const point = position.clone().sub(GALACTIC_CENTER);
    const speed = velocity.clone().multiplyScalar(PC_PER_MYR_PER_KM_S);
    const force = new Vector3();
    const world = new Vector3();
    for (let index = 1; index <= ORBIT_STEPS; index++) {
      speed.addScaledVector(acceleration(point, force), step / 2);
      point.addScaledVector(speed, step);
      speed.addScaledVector(acceleration(point, force), step / 2);
      world.copy(point).add(GALACTIC_CENTER).add(referenceOffset).toArray(track, (ORBIT_STEPS + direction * index) * 3);
    }
  }
  return track;
}

function angularRate(profile, angle) {
  const upper = profile.findIndex(([radius]) => radius >= angle);
  if (upper < 0) return 0;
  const [radius, motion] = profile[upper];
  const [innerRadius, innerMotion] = profile[upper - 1] ?? [0, 0];
  const tangent = MathUtils.lerp(innerMotion, motion, (angle - innerRadius) / (radius - innerRadius));
  // In the render frame a positive right-hand rotation about the away axis is clockwise on the sky.
  return angle > 0 ? -tangent / angle / 3.6 : 0;
}

function spaceVelocity(origin, ra, distance, observed) {
  const axis = origin.clone().normalize();
  const east = new Vector3(...equatorialPosition(ra + 90, 0, 1));
  const north = new Vector3().crossVectors(axis, east);
  // For unavailable components, use the local circular-disk velocity of the model.
  const circular = origin.clone().sub(GALACTIC_CENTER);
  circular.addScaledVector(GALACTIC_NORTH, -circular.dot(GALACTIC_NORTH));
  circular.cross(GALACTIC_NORTH).setLength(SOLAR_CIRCULAR_SPEED).sub(solarVelocity);
  const factor = 4.74047 * distance / 1000;
  return solarVelocity.clone()
    .addScaledVector(east, observed[0] == null ? circular.dot(east) : observed[0] * factor)
    .addScaledVector(north, observed[1] == null ? circular.dot(north) : observed[1] * factor)
    .addScaledVector(axis, observed[2] ?? circular.dot(axis));
}

// LMC bulk proper motion from https://doi.org/10.1088/0004-637X/764/2/161.
const lmcHost = { origin: new Vector3(...equatorialPosition(80.89, -69.76, 50000)), ra: 80.89,
  distance: 50000, velocity: [1.91, 0.229, 262.2] };

export function createClusterMotion(cluster) {
  const observed = cluster.spaceVelocity ?? observedVelocity[cluster.id];
  const host = cluster.hostMotion === "lmc" ? lmcHost : null;
  if (!observed && !host) return null;

  const origin = new Vector3(...cluster.positionPc);
  const axis = origin.clone().normalize();
  const integrationOrigin = host?.origin ?? origin;
  const velocity = spaceVelocity(integrationOrigin, host?.ra ?? cluster.raDeg,
    host?.distance ?? cluster.distancePc, host?.velocity ?? observed);
  const track = buildCenterOrbit(integrationOrigin, velocity, origin);
  const rates = new Map();
  const profile = cluster.rotationProfile ?? projectedRotation[cluster.id];
  if (profile) {
    const offset = new Vector3();
    const tangent = new Vector3();
    for (const member of cluster.members) {
      offset.fromArray(member.positionPc).sub(origin);
      tangent.copy(offset).addScaledVector(axis, -offset.dot(axis));
      const angle = MathUtils.radToDeg(Math.atan2(tangent.length(), cluster.distancePc));
      const rate = angularRate(profile, angle);
      if (rate !== 0) rates.set(member.id, rate);
    }
  }

  return { origin, axis, track, rates, time: 0, sample: ORBIT_STEPS, offset: new Vector3() };
}

export function updateClusterMotion(motion, elapsedSeconds) {
  const time = MathUtils.clamp(elapsedSeconds * MYR_PER_PLAYBACK_SECOND,
    -ORBIT_STEPS * ORBIT_STEP_MYR, ORBIT_STEPS * ORBIT_STEP_MYR);
  if (motion.time === time) return;
  motion.time = time;
  const sample = motion.sample = time / ORBIT_STEP_MYR + ORBIT_STEPS;
  const index = Math.floor(sample) * 3;
  const next = Math.min(index + 3, motion.track.length - 3);
  const blend = sample % 1;
  const track = motion.track;
  motion.offset.set(
    MathUtils.lerp(track[index], track[next], blend),
    MathUtils.lerp(track[index + 1], track[next + 1], blend),
    MathUtils.lerp(track[index + 2], track[next + 2], blend),
  ).sub(motion.origin);
}

export function rotateClusterMember(motion, id, point) {
  const rate = motion.rates.get(id);
  if (rate && motion.time) {
    point.sub(motion.origin).applyAxisAngle(motion.axis, rate * motion.time).add(motion.origin);
  }
  return point;
}
