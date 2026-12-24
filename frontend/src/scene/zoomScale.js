// Logarithmic camera distance. Position 0 is close; 1 is far.
export function zoomPosition(distance, minimum, maximum) {
  if (!(minimum > 0 && maximum > minimum)) return 0;
  const value = Math.max(minimum, Math.min(maximum, distance));
  return Math.log(value / minimum) / Math.log(maximum / minimum);
}
export function zoomDistance(position, minimum, maximum) {
  if (!(minimum > 0 && maximum > minimum)) return minimum;
  const value = Math.max(0, Math.min(1, position));
  return minimum * Math.pow(maximum / minimum, value);
}

export const INTERSTELLAR_DISTANCES_PC = [0, 14, 4000, 46000, 1400000];
export const LOCAL_ARM_START_PC = 90;
export const GALAXY_START_PC = 7500;
export const LOCAL_GROUP_START_PC = 85000;
const interstellarSegments = INTERSTELLAR_DISTANCES_PC.length - 1;

export function interstellarZoomDistance(position, minimum) {
  const scaled = Math.min(1, Math.max(0, position)) * interstellarSegments;
  const segment = Math.min(interstellarSegments - 1, Math.floor(scaled));
  return zoomDistance(scaled - segment, INTERSTELLAR_DISTANCES_PC[segment] || minimum,
    INTERSTELLAR_DISTANCES_PC[segment + 1]);
}

export function interstellarZoomPosition(distance, minimum) {
  const next = INTERSTELLAR_DISTANCES_PC.findIndex((stop, index) => index > 0 && distance <= stop);
  const segment = next === -1 ? interstellarSegments - 1 : next - 1;
  return (segment + zoomPosition(distance, INTERSTELLAR_DISTANCES_PC[segment] || minimum,
    INTERSTELLAR_DISTANCES_PC[segment + 1])) / interstellarSegments;
}
