import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// JPL SSD mean elements at J2000 and mean radii. These are visual ephemerides.
// https://ssd.jpl.nasa.gov/sats/elem/ and https://ssd.jpl.nasa.gov/sats/phys_par/
const moons = [
  ["mimas", "saturn", 198.2, 1.1501, 186000, .020, 160.4, 275.3, 1.6, 66.2, .942422],
  ["enceladus", "saturn", 252.1, 1.6097, 238400, .005, 119.5, 57.0, 0, 0, 1.370218],
  ["ariel", "uranus", 578.9, 1.539, 190929, .001, 9.6, 193.5, 0, 0, 2.520379],
  ["umbriel", "uranus", 584.7, 1.523, 265986, .004, 183.4, 253.0, .1, 174.8, 4.144177],
  ["miranda", "uranus", 235.8, 1.178, 129846, .001, 154.8, 73.0, 4.4, 100.9, 1.413479],
];

export function extendSurfaceCatalog(path) {
  const catalog = JSON.parse(readFileSync(path, "utf8"));
  for (const [name, parent, radius, density, axis, eccentricity, periapsis, anomaly, inclination, node, period] of moons) {
    const pole = catalog.bodies[parent === "saturn" ? "tethys" : "titania"].orbit;
    const seconds = period * 86400;
    catalog.bodies[name] ??= {
      type: "moon", name, parent, radius: `${radius * 1000} m`,
      mass: `${4 / 3 * Math.PI * (radius * 100000) ** 3 * density} g`,
      density, apparentMagnitude: "1.0", colorIndex: .6337, siderealRotationPeriod: seconds,
      axialInclination: 0, albedo: .35, system: [],
      orbit: {
        referencePlane: pole.referencePlane, referencePole: pole.referencePole, epoch: 2451545,
        semiMajorAxis: axis * 1000, eccentricity, inclination,
        longitudeOfAscendingNode: node, argumentOfPericenter: periapsis, meanAnomaly: anomaly,
        period, periodOf: "meanAnomaly", siderealOrbitPeriod: seconds,
      },
    };
    const children = catalog.bodies[parent].system;
    if (!children.includes(name)) children.push(name);
  }
  const bodies = Object.entries(catalog.bodies).map(([name, body]) => `${JSON.stringify(name)}: ${JSON.stringify(body)}`);
  const { bodies: ignored, ...metadata } = catalog;
  const fields = Object.entries(metadata).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(path, `{\n${fields.join(",\n")},\n"bodies": {\n${bodies.join(",\n")}\n}\n}\n`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  extendSurfaceCatalog(process.argv[2]);
}
