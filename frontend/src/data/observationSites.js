import { surfaceObservers } from "./surfaceObservers";

/** 관측지 즐겨찾기(로컬 저장). */

const STORAGE_KEY = "atlas.observationSites";
const MAX_SITES = 8;

export function loadSavedSites() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isSite).slice(0, MAX_SITES)
      .map(site => ({ ...site, body: site.body ?? "earth" })) : [];
  } catch {
    return [];
  }
}

function isSite(entry) {
  return entry
    && typeof entry.name === "string"
    && Number.isFinite(entry.latitude)
    && Number.isFinite(entry.longitude)
    && Math.abs(entry.latitude) <= 90 && Math.abs(entry.longitude) <= 180
    && (entry.body == null || surfaceObservers.has(entry.body));
}

export function saveObservationSite({ name, latitude, longitude, elevation = 0, body = "earth" }) {
  const sites = loadSavedSites().filter((site) =>
    site.body !== body || (site.name !== name
    && !(Math.abs(site.latitude - latitude) < 1e-4 && Math.abs(site.longitude - longitude) < 1e-4)));
  sites.unshift({
    name: name || `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`,
    latitude, longitude, elevation: Number(elevation) || 0, body,
  });
  const next = sites.slice(0, MAX_SITES);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function removeObservationSite(name, body = "earth") {
  const next = loadSavedSites().filter(site => site.name !== name || site.body !== body);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
