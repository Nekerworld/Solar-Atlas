const RAD = Math.PI / 180;

export const earthRunway = Object.freeze({
  name: "아틀라스 비행장",
  latitude: 28.61, longitude: -80.72, heading: 150,
  length: 3600, width: 52, elevation: 38,
});

const { latitude, longitude, heading, length, elevation } = earthRunway;
const lat = latitude * RAD, lon = longitude * RAD, bearing = heading * RAD;
// SphereGeometry UV: 동경으로 갈수록 현지 -Z 쪽이다.
const north = [-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
const east = [-Math.sin(lon), 0, -Math.cos(lon)];
export const runwayUp = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
export const runwayForward = north.map((n, i) => n * Math.cos(bearing) + east[i] * Math.sin(bearing));
export const runwayRight = east.map((e, i) => e * Math.cos(bearing) - north[i] * Math.sin(bearing));

export function runwayGround(x, y, z, radius) {
  const up = x * runwayUp[0] + y * runwayUp[1] + z * runwayUp[2];
  if (up < .99999) return null;
  const distance = (radius + elevation) / up;
  const side = distance * (x * runwayRight[0] + y * runwayRight[1] + z * runwayRight[2]);
  const along = distance * (x * runwayForward[0] + y * runwayForward[1] + z * runwayForward[2]);
  const edge = Math.max(Math.abs(along) - length / 2 - 100, Math.abs(side - 90) - 240);
  if (edge >= 900) return null;
  const blend = Math.max(0, edge / 900);
  return {
    height: distance - radius,
    weight: 1 - blend * blend * (3 - 2 * blend),
    onRunway: Math.abs(along) <= length / 2 && Math.abs(side) <= earthRunway.width / 2,
  };
}
