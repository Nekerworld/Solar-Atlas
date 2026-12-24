import { fetchSurfacePlaces } from "../api/atlas";
import { lunarMonolith } from "./easterEggs";

export const surfacePlaceBodies = [
  "Earth", "Moon", "Mars", "Mercury", "Venus", "Phobos", "Deimos",
  "Io", "Europa", "Ganymede", "Callisto", "Janus", "Tethys", "Dione",
  "Rhea", "Titan", "Hyperion", "Iapetus", "Titania", "Oberon", "Triton",
  "Proteus", "Pluto", "Charon",
];
const pending = new Map();
let seedByBody;

function loadSeed() {
  seedByBody ??= import("../../../catalog/sqlite/surface.json").then(({ default: seed }) => {
    const groups = new Map();
    for (const [body, place] of seed) {
      if (!groups.has(body)) groups.set(body, []);
      groups.get(body).push(place);
    }
    return groups;
  }).catch(error => {
    seedByBody = undefined;
    throw error;
  });
  return seedByBody;
}

async function fetchPlaces(body) {
  if (surfacePlaceBodies.includes(body)) {
    // Use the versioned seed shared with SQLite, including when the API is offline or on an older release.
    const places = (await loadSeed()).get(body) ?? [];
    return body === "Moon" ? [...places, lunarMonolith] : places;
  }
  const { places } = await fetchSurfacePlaces(body);
  return places;
}

export function loadSurfacePlaces(body) {
  if (!pending.has(body)) {
    const request = fetchPlaces(body).catch(error => {
      pending.delete(body);
      throw error;
    });
    pending.set(body, request);
  }
  return pending.get(body);
}

const earthAerospaceFacilities = new Set([
  "Naro Space Center",
  "Kennedy Space Center",
  "Vandenberg Space Force Base",
  "Wallops Island Launch Site",
  "Baikonur Cosmodrome",
  "Guiana Space Centre (Kourou)",
  "Tanegashima Space Center",
  "Jiuquan Satellite Launch Center",
  "Xichang Satellite Launch Center",
  "Alcântara Launch Center",
  "Esrange Space Center",
  "Johnson Space Center",
  "Satish Dhawan Space Centre (Sriharikota)",
  "SpaceX Starbase",
  "Wenchang Spacecraft Launch Site",
  "Rocket Lab Launch Complex 1 (Māhia)",
  "Jet Propulsion Laboratory",
]);

export async function loadUniverseSurfacePlaces(body) {
  const places = await loadSurfacePlaces(body);
  return body === "Earth" ? places.filter(place => earthAerospaceFacilities.has(place.name)) : places;
}
