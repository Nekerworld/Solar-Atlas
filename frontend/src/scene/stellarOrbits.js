import { BufferGeometry, Line, LineBasicMaterial, LineDashedMaterial, Vector3 } from "three";
import { observedStellarOrbits } from "../data/observedStellarOrbits";
import { solveEccentricAnomaly } from "./orbitalMotion";

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const steps = 160;
const xAxis = new Vector3(1, 0, 0);
const zAxis = new Vector3(0, 0, 1);

function orbitPoint(orbit, anomaly, target) {
  target.set(orbit.axis * (Math.cos(anomaly) - orbit.e), orbit.axis * Math.sqrt(1 - orbit.e ** 2) * Math.sin(anomaly), 0);
  target.applyAxisAngle(zAxis, orbit.periapsis).applyAxisAngle(xAxis, orbit.inclination)
    .applyAxisAngle(zAxis, orbit.node);
  // Visual elements measure position angle east of north. The scene uses x east and y north.
  return orbit.observed ? target.set(target.y, target.x, -target.z) : target;
}

function makeTrack(orbit, color) {
  const points = Array.from({ length: steps + 1 }, (_, index) => orbitPoint(orbit, index * TAU / steps, new Vector3()));
  const common = { color, transparent: true, opacity: orbit.confirmed ? 0.58 : 0.45, depthWrite: false };
  const material = orbit.confirmed ? new LineBasicMaterial(common) : new LineDashedMaterial({
    ...common, dashSize: orbit.axis * 0.12, gapSize: orbit.axis * 0.085,
  });
  const line = new Line(new BufferGeometry().setFromPoints(points), material);
  line.computeLineDistances();
  return line;
}

export function buildPlanetOrbit(planet, host, radius, index) {
  const period = planet.periodDays > 0 ? planet.periodDays : undefined;
  // For directly imaged planets the catalog's separation can be projected on the sky.
  const measuredAxis = planet.axisAu > 0 && (planet.discoveryMethod !== "Imaging" || period)
    ? planet.axisAu : undefined;
  const mass = planet.hostMassSolar > 0 ? planet.hostMassSolar : undefined;
  const axisAu = measuredAxis ?? (period && mass ? Math.cbrt(mass * (period / 365.25) ** 2) : undefined);
  const periodDays = period ?? (axisAu && mass ? 365.25 * Math.sqrt(axisAu ** 3 / mass) : undefined);
  const confirmed = Boolean(axisAu && periodDays && Number.isFinite(planet.inclinationDeg) &&
    planet.eccentricity >= 0 && planet.eccentricity < 1);
  const e = confirmed ? Math.min(planet.eccentricity, 0.97) : 0;
  const axis = Math.max(axisAu ? 3 + 5 * Math.log1p(axisAu / 0.05) : 5 + index * 3.5,
    1.35 * (host.radius + radius) / (1 - e));
  const orbit = {
    axis, e, confirmed, host,
    inclination: (planet.inclinationDeg ?? 22) * DEG,
    periapsis: (planet.periapsisDeg ?? 0) * DEG, node: 0,
    phase: index * 2.399963, displaySeconds: periodDays ? 3 + 3 * Math.log1p(periodDays / 3) : 14 + index * 3,
  };
  orbit.line = makeTrack(orbit, confirmed ? 0x86b7ef : 0xe0b474);
  return orbit;
}

export function buildReferenceOrbit(body, host, axis) {
  const orbit = {
    axis, host, e: body.eccentricity, confirmed: true,
    inclination: body.inclinationDeg * DEG,
    node: body.nodeDeg * DEG,
    periapsis: body.periapsisDeg * DEG,
    phase: body.phaseDeg * DEG,
    displaySeconds: body.periodSeconds,
  };
  orbit.line = makeTrack(orbit, body.category === "moon" ? 0x8eacc2 : 0xc3daee);
  if (body.category === "moon") orbit.line.material.opacity = 0.27;
  return orbit;
}

export function updatePlanetOrbit(orbit, elapsedSeconds, position) {
  const mean = orbit.phase + TAU * ((elapsedSeconds / orbit.displaySeconds) % 1);
  orbit.line.position.copy(orbit.host.sphere.position);
  orbitPoint(orbit, solveEccentricAnomaly(mean, orbit.e), position).add(orbit.line.position);
}

function referencePhase(spec) {
  if (spec.epoch != null) return TAU * ((2026 - spec.epoch) / spec.years % 1);
  if (spec.positionAngle == null) return 0;
  const angle = (spec.positionAngle - spec.node) * DEG;
  const argument = Math.atan2(Math.sin(angle) / Math.cos(spec.inclination * DEG), Math.cos(angle));
  const trueAnomaly = argument - spec.periapsis * DEG;
  const eccentricAnomaly = Math.atan2(Math.sqrt(1 - spec.e ** 2) * Math.sin(trueAnomaly),
    spec.e + Math.cos(trueAnomaly));
  return eccentricAnomaly - spec.e * Math.sin(eccentricAnomaly)
    + TAU * (2026 - spec.angleEpoch) / spec.years;
}

function buildObservedTracks(record, objects, center, scene, specs) {
  const tracks = [];
  const frames = new Map();
  const covered = new Set(specs.flatMap(spec => spec.pair.flat()));
  const physicalAxes = specs.map(spec => spec.au ?? spec.arcsec * ((record.parallaxMas ? 1000 / record.parallaxMas : 1)));
  const largest = Math.max(...physicalAxes);
  for (const [index, spec] of specs.entries()) {
    const [first, second] = spec.pair;
    const parent = frames.get(first[0]);
    const base = parent ? new Vector3() : record.orbits ? center.clone() : objects[first[0]].position.clone();
    // Compress hierarchical separations so the inner system remains visible from the overview.
    const axis = Math.max(2.8, 8 * (physicalAxes[index] / largest) ** 0.3,
      (objects[first[0]].radius + objects[second[0]].radius) * 1.15 / (1 - spec.e));
    const fractions = [spec.massFraction ?? 0, 1 - (spec.massFraction ?? 0)];
    for (const [side, indices] of spec.pair.entries()) {
      const fraction = fractions[side];
      if (!fraction) continue;
      const orbit = {
        ...spec, observed: true, confirmed: spec.confirmed ?? spec.grade <= 3,
        axis: axis * fraction, parent, base, offset: new Vector3(),
        targets: indices.map(member => objects[member]),
        // Keep fast pairs readable in the existing accelerated time control.
        displayYears: Math.max(7, spec.years),
        phase: referencePhase(spec),
        periapsis: (spec.periapsis + (side === 0 ? 180 : 0)) * DEG,
        inclination: spec.inclination * DEG, node: spec.node * DEG,
      };
      orbit.line = makeTrack(orbit, objects[indices[0]].color);
      orbit.line.visible = false;
      scene.add(orbit.line);
      tracks.push(orbit);
      for (const member of indices) frames.set(member, orbit);
    }
  }
  for (const [index, object] of objects.entries()) {
    if (covered.has(index)) continue;
    const relative = object.position.clone().sub(center);
    const orbit = {
      axis: Math.max(0.75, relative.length()), e: 0.07, years: 80,
      periapsis: Math.atan2(relative.y, relative.x), inclination: 12 * DEG, node: 0,
      phase: 0, base: center.clone(), offset: new Vector3(), targets: [object],
    };
    orbit.line = makeTrack(orbit, object.color);
    orbit.line.visible = false;
    scene.add(orbit.line);
    tracks.push(orbit);
  }
  return tracks;
}

export function buildStellarOrbits(record, objects, center, scene) {
  if (objects.length < 2) return [];
  const observed = record.orbits ?? observedStellarOrbits[record.key];
  if (observed) return buildObservedTracks(record, objects, center, scene, observed);
  let specs;
  if (record.key === 7) {
    // Bond et al. 2017, Tables 4 and 6. Relative semimajor axis uses display units.
    specs = [
      { axis: 5 * 1.018 / 3.081, flip: 180 },
      { axis: 5 * 2.063 / 3.081, flip: 0 },
    ].map(spec => ({ ...spec, e: 0.59142, years: 50.1284, epoch: 1994.5715,
      periapsis: 149.161 + spec.flip, inclination: 136.336, node: 45.4, confirmed: true }));
  } else if (record.key === 1 && objects.length === 3) {
    // AB elements are from the Sixth Catalog solution reproduced in the ESA
    // Interstellar Travels report (ACT-RPT-MAD-ARI-03-4102b, Table 3).
    // Proxima: Kervella et al. (2017), A&A 598 L7. Display distance and playback compress the wide orbit.
    specs = [
      { axis: 8.5, e: 0.50, years: 550000, displayYears: 120, phase: Math.PI,
        periapsis: 72.3, inclination: 107.6, node: 126, confirmed: true },
      { axis: 2.3, e: 0.5179, years: 79.914, epoch: 1875.663, periapsis: 411.651, inclination: 79.21, node: 204.85, confirmed: true },
      { axis: 2.65, e: 0.5179, years: 79.914, epoch: 1875.663, periapsis: 231.651, inclination: 79.21, node: 204.85, confirmed: true },
    ];
  } else {
    specs = objects.map(object => {
      const relative = object.position.clone().sub(center);
      return { axis: Math.max(0.75, relative.length()), e: 0.07, years: 80,
        periapsis: Math.atan2(relative.y, relative.x) / DEG, inclination: 12, node: 0 };
    });
  }
  return specs.map((spec, index) => {
    const orbit = {
      ...spec, object: objects[index], base: center.clone(), offset: new Vector3(),
      periapsis: spec.periapsis * DEG, inclination: spec.inclination * DEG, node: spec.node * DEG,
      phase: spec.phase ?? (spec.epoch ? TAU * (2026 - spec.epoch) / spec.years : 0.6),
    };
    orbit.line = makeTrack(orbit, orbit.object.color);
    orbit.line.visible = false;
    scene.add(orbit.line);
    return orbit;
  });
}

export function updateStellarOrbits(orbits, elapsed, hierarchical) {
  for (const orbit of orbits) {
    const displayYears = orbit.displayYears ?? orbit.years;
    const anomaly = solveEccentricAnomaly(orbit.phase + TAU * elapsed * 7 / displayYears, orbit.e);
    orbitPoint(orbit, anomaly, orbit.offset);
  }
  for (const [index, orbit] of orbits.entries()) {
    orbit.line.position.copy(orbit.base);
    if (hierarchical && index > 0) orbit.line.position.addScaledVector(orbits[0].offset, -0.13);
    if (orbit.parent) orbit.line.position.add(orbit.parent.line.position).add(orbit.parent.offset);
    if (orbit.targets) {
      for (const target of orbit.targets) target.sphere.position.copy(orbit.line.position).add(orbit.offset);
    } else {
      orbit.object.sphere.position.copy(orbit.line.position).add(orbit.offset);
    }
  }
}
