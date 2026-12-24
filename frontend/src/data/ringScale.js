const explorationRingScales = {
  Jupiter: { planetRadius: 71492, outerRing: 221900, compression: 0.80 },
  Uranus: {
    planetRadius: 25559,
    outerRing: 106200,
    compression: 0.85,
    // Show Epsilon near its observed ratio while keeping the faint dust inside Miranda.
    outerCompression: { startsAt: 51140, factor: 0.14 },
  },
  Neptune: { planetRadius: 24764, outerRing: 63115, compression: 0.94 },
};

export function explorationRingRadius(planet, distance, displayPlanetRadius = 1) {
  const { planetRadius, compression, outerCompression } = explorationRingScales[planet];
  const innerDistance = Math.min(distance, outerCompression?.startsAt ?? distance);
  const offset = (innerDistance - planetRadius) * compression
    + (distance - innerDistance) * (outerCompression?.factor ?? compression);
  return displayPlanetRadius * (1 + offset / planetRadius);
}

export function isRingSystemMoon(planet, periapsis) {
  return periapsis <= (explorationRingScales[planet]?.outerRing ?? 0);
}

export function explorationOuterRingRadius(planet, displayPlanetRadius) {
  return explorationRingRadius(planet, explorationRingScales[planet].outerRing, displayPlanetRadius);
}
