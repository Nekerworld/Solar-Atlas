const base = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const profileKey = "solarAtlas.profile.v1";
let profile;
let catalog;
const catalogRequests = new Map();

/** 로그인으로 기록 주인 ID가 바뀌면 다시 읽게 한다 */
export function resetBrowserProfile() { profile = undefined; }

function browserProfile() {
  if (profile) return profile;
  profile = localStorage.getItem(profileKey);
  if (!profile) {
    profile = crypto.randomUUID();
    localStorage.setItem(profileKey, profile);
  }
  return profile;
}

async function request(path, { method = "GET", body, personal = false } = {}) {
  if (import.meta.env.MODE === "static") throw new Error("정적 배포에서는 Atlas 서버를 사용할 수 없습니다.");
  const headers = { Accept: "application/json" };
  if (personal) headers["X-Atlas-Profile"] = browserProfile();
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}/api/atlas/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Atlas API · ${response.status}`);
  return response.json();
}

async function loadStaticCatalog(section) {
  const sources = import.meta.glob("../../../catalog/sqlite/{clusters,exoplanets,compact}.json", { import: "default" });
  const names = section === "clusters" ? ["clusters"] : section === "extended" ? ["exoplanets", "compact"] : ["clusters", "exoplanets", "compact"];
  return Object.fromEntries(await Promise.all(names.map(async name =>
    [name, await sources[`../../../catalog/sqlite/${name}.json`]()])));
}

export function loadAtlasCatalog(section = "") {
  if (!catalogRequests.has(section)) {
    const path = section ? `catalog/${section}/` : "catalog/";
    const dataRequest = import.meta.env.MODE === "static" ? loadStaticCatalog(section) : request(path);
    catalogRequests.set(section, dataRequest.then(data => {
      catalog = { ...catalog, ...data };
      return data;
    }).catch(error => {
      catalogRequests.delete(section);
      throw error;
    }));
  }
  return catalogRequests.get(section);
}

export function atlasCatalog() {
  return catalog;
}

export const fetchChronicleMissions = () => request("chronicle/");
export const fetchChronicleMission = id => request(`chronicle/${encodeURIComponent(id)}/`);

export const fetchSurfacePlaces = body => request(`surface/${encodeURIComponent(body)}/`);
export const fetchObjectRecords = () => request("records/", { personal: true });
export const clearObjectDiscoveries = discoveryIds => request("records/", { personal: true, method: "DELETE", body: { discoveryIds } });
export const updateObjectRecord = body => request("records/", { personal: true, method: "PUT", body });
export const fetchSandboxSlots = () => request("sandbox/", { personal: true });
export const saveSandboxSlot = (name, snapshot) => request("sandbox/", {
  personal: true, method: "PUT", body: { name, snapshot },
});
export const deleteSandboxSlot = name => request("sandbox/", {
  personal: true, method: "DELETE", body: { name },
});
