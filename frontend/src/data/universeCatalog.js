import { nebulaStarData } from "./nebulaStars";
import { KERBOL_ID, kerbolBodies } from "./kerbolSystem";
import { isUndiscoveredSurfaceEgg, surfaceEggMatches } from "./easterEggs";
import { atlasCatalog } from "../api/atlas";
import { preferences } from "./preferences";
import { nebulae as nebulaEntries } from "./nebulaCatalog";
import constellationData from "./constellationStars.json";
import stellarMembers from "./stellarMembers.json";
import { koreanStellarName, koreanSystemName, stellarSystemAliases } from "./stellarNames";
import galacticData from "./galacticStars.json";
import { estimateSpiralArm, galacticArmPosition, galacticToRenderPosition, ORION_ARM_ID } from "../scene/milkyWay";
import nearbyData from "./nearbySystems.json";
import { flattenBodies } from "./bodyCatalog";

const clusterRows = atlasCatalog()?.clusters ?? [];
const clusterMetadata = clusterRows[0]?.[1] ?? {};

export const SOLAR_SYSTEM_ID = "system:sol";
export const NEARBY_SPACE_ID = "space:milky-way:nearby";
export const KM_PER_PC = 3.085677581491367e13;

export const nearbyCatalogMetadata = nearbyData.metadata;
export const galacticStarMetadata = galacticData.metadata;

// Display proper names without an added system suffix. Keep 태양계 as the Solar System name.
export const nearbySystems = [
  { id: SOLAR_SYSTEM_ID, parentId: "galaxy:milky-way", kind: "system", name: "Solar System", displayName: "태양계", positionPc: [0, 0, 0] },
  ...nearbyData.systems.map(record => ({
    ...record,
    displayName: koreanSystemName(record),
    aliases: [...stellarSystemAliases(record),
      ...(stellarMembers.systems[record.key] ?? [])
      .flatMap(([name]) => [name, koreanStellarName(name)])],
    id: record.key === 1 ? "system:alpha-centauri" : `system:tenpc:${record.key}`,
    parentId: "galaxy:milky-way",
    kind: "system",
    armId: ORION_ARM_ID,
    positionPc: equatorialPosition(record.raDeg, record.decDeg, 1000 / record.parallaxMas),
    positionReference: "heliocentric-equatorial",
  })),
];

function catalogStar(id, name, positionPc, details) {
  return {
    ...details,
    id,
    kind: "system",
    stellarObject: true,
    parentId: "galaxy:milky-way",
    armId: details.distant ? estimateSpiralArm(positionPc) : ORION_ARM_ID,
    name,
    displayName: name,
    positionPc,
    positionReference: "heliocentric-equatorial",
  };
}

export const addedNearbyStars = galacticData.gaia.map(([row, ra, dec, distance, bpRp, gMag]) =>
  catalogStar(`star:gaia-reference:${row}`, `Gaia DR3 · ${row}`, equatorialPosition(ra, dec, distance),
    { catalog: "Gaia DR3", referenceRow: row, bpRp, gMag }));

export const galacticCepheids = galacticData.cepheids.map(([name, l, b, distance, distanceErrorPc, periodDays]) =>
  catalogStar(`star:ogle:${name}`, name, galacticToRenderPosition(l, b, distance).toArray(),
    { catalog: "OGLE", distant: true, distanceErrorPc, periodDays }));

function gaiaSuffixes(rows) {
  let pending = rows.map(([sourceId]) => sourceId).filter(id => /^[0-9]+$/.test(id));
  const result = new Map();
  for (let length = 6; pending.length; length++) {
    const counts = new Map();
    for (const id of pending) {
      const suffix = id.slice(-length);
      counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
    }
    pending = pending.filter(id => {
      const suffix = id.slice(-length);
      if (length < id.length && counts.get(suffix) > 1) return true;
      result.set(id, suffix);
      return false;
    });
  }
  return result;
}

const carinaRoot = "nebula:carina";
const carinaCenters = {
  "cluster:trumpler-14": [160.9833333333, -59.5519444444, "nebula:carina-central"],
  "cluster:trumpler-15": [161.1816666667, -59.3686111111, "nebula:carina-central"],
  "cluster:trumpler-16": [161.2579166667, -59.7, "nebula:carina-central"],
  "cluster:ngc-3324": [159.3408333333, -58.615, "nebula:carina-gum31"],
};
const carinaNamedMembers = {
  "cluster:trumpler-16": [
    ["HD 93308", 161.26525, -59.68300833, null, 6.2, .7, 1, "용골자리 에타", null, "LBV",
      { aliases: ["Eta Carinae", "η Car", "HIP 51182"], source: "https://esahubble.org/images/potw1208a/" }],
  ],
  "cluster:ngc-3324": [
    ["HD 92206 A", 159.34283602, -58.62301460, null, 8.315, -.3, 1, "HD 92206 A", null, "O6 V",
      { aliases: ["HD 92206A"], source: "https://simbad.u-strasbg.fr/simbad/sim-id?Ident=HD+92206A" }],
    ["HD 92206 B", 159.34568785, -58.62304432, null, 8.48, -.3, 1, "HD 92206 B", null, "O6 V",
      { aliases: ["HD 92206B"], source: "https://simbad.u-strasbg.fr/simbad/sim-id?Ident=HD+92206B" }],
  ],
};

function createCluster({ members: rows, ...cluster }) {
  const center = carinaCenters[cluster.id];
  const named = carinaNamedMembers[cluster.id] ?? [];
  if (named.length) {
    // Keep the catalog sample and cross-identify a named object within one arcsecond.
    const matched = new Set();
    rows = rows.map(row => {
      const identified = named.find(star => !matched.has(star[0]) &&
        Math.hypot((star[1] - row[1]) * Math.cos(row[2] * Math.PI / 180), star[2] - row[2]) < 1 / 3600);
      if (!identified) return row;
      matched.add(identified[0]);
      const identity = { ...identified[10], aliases: [...identified[10].aliases, row[0]], observedDistancePc: row[3] };
      const sourceId = identified[0] === "HD 93308" ? identified[0] : row[0];
      return [sourceId, ...identified.slice(1, 4), row[4], row[5], row[6], ...identified.slice(7, 10), identity];
    });
    rows = [...named.filter(star => !matched.has(star[0])), ...rows];
  }
  const suffixes = gaiaSuffixes(rows);
  const members = rows.map(([sourceId, raDeg, decDeg, distancePc, gMag, bpRp, membership, displayName, components, spectralType, crossIdentification]) => {
    const suffix = suffixes.get(sourceId);
    const catalogIdentifier = suffix ? "Gaia " + sourceId : sourceId;
    const name = displayName ?? catalogIdentifier;
    const labelName = displayName ?? (suffix && suffix !== sourceId ? "Gaia …" + suffix : catalogIdentifier);
    const fullLabel = displayName && normalizeName(displayName) !== normalizeName(catalogIdentifier)
      ? displayName + " · " + catalogIdentifier : name;
    const observedDistancePc = crossIdentification?.observedDistancePc ?? distancePc;
    const placementDistance = center ? 2300 + (Number.isFinite(observedDistancePc)
      ? Math.max(-3, Math.min(3, observedDistancePc - cluster.distancePc)) : 0) : distancePc;
    const adoptedDistance = sourceId === "HD 93308" ? 2300 : placementDistance;
    return {
      id: "star:cluster:" + sourceId, parentId: cluster.id, clusterId: cluster.id,
      ...(center && { boundNebulaId: carinaRoot, observedDistancePc }),
      parentDisplayName: cluster.displayName,
      kind: "system", stellarObject: !components, name, displayName: name, labelName, fullLabel,
      hasProperName: Boolean(displayName),
      aliases: [sourceId, catalogIdentifier, ...crossIdentification?.aliases ?? []], raDeg, decDeg, distancePc: adoptedDistance, gMag, bpRp, membership, components, spectralType,
      positionPc: equatorialPosition(raDeg, decDeg, adoptedDistance),
      provenance: crossIdentification?.source ?? (components ? clusterMetadata.binarySources : cluster.source),
      orbits: crossIdentification?.orbits ?? (sourceId === "HIP 17847" ? [clusterMetadata.atlasOrbit] : undefined),
      distanceReference: center ? "carina-common-frame" : crossIdentification?.distanceReference ?? (sourceId === "HIP 17847" ? "published-orbital-distance" : cluster.distanceReference),
    };
  });
  return {
    parentId: "galaxy:milky-way", ...cluster, kind: "cluster", members,
    ...(center && { parentId: center[2], boundNebulaId: carinaRoot, raDeg: center[0], decDeg: center[1],
      distancePc: 2300, observedDistancePc: cluster.distancePc, distanceReference: "carina-common-frame" }),
    positionPc: center ? equatorialPosition(center[0], center[1], 2300)
      : equatorialPosition(cluster.raDeg, cluster.decDeg, cluster.distancePc),
  };
}

const normalizeName = value => value.normalize("NFKC").toLowerCase().replace(/[\s'’_-]/g, "");

export const clusters = clusterRows.slice(1).map(([, cluster]) => createCluster(cluster));
export const nebulae = nebulaEntries.map(entry => ({
  ...entry, positionPc: equatorialPosition(entry.raDeg, entry.decDeg, entry.distancePc),
}));
const nebulaById = new Map(nebulae.map(nebula => [nebula.id, nebula]));
export const boundNebulaStars = nebulaStarData.map(({ nebula, key, name, displayName, raDeg, decDeg, spectralType, aliases, provenance }) => {
  const host = nebulaById.get(`nebula:${nebula}`);
  const { distancePc } = host;
  const position = equatorialPosition(raDeg, decDeg, distancePc);
  return {
    ...catalogStar(key === "mira" ? "star:hip:10826" : `star:nebula:${key}`, name, position, {
      aliases, raDeg, decDeg, distancePc, spectralType, provenance,
      distanceReference: "host-nebula", hasProperName: true,
    }),
    displayName, armId: estimateSpiralArm(position),
    parentId: host.id, boundNebulaId: host.id, parentDisplayName: host.displayName,
  };
});
export const clusterById = new Map(clusters.map(cluster => [cluster.id, cluster]));
const catalogSystems = [...nearbySystems, ...addedNearbyStars, ...galacticCepheids,
  ...nebulae, ...boundNebulaStars, ...clusters, ...clusters.flatMap(cluster => cluster.members)];
const constellationTargetIds = new Set(constellationData.stars.map(row => row[7]).filter(Boolean));
const existingConstellationTargets = new Map(catalogSystems
  .filter(system => constellationTargetIds.has(system.id)).map(system => [system.id, system]));
const orionLandmarkHipIds = new Set([24436, 25336, 25930, 26207, 26241, 26311, 26549, 26727, 27366, 27989]);
const orionDistanceOverrides = {
  25930: [381, "https://doi.org/10.1051/0004-6361/202245272"],
  26207: [395, "https://arxiv.org/abs/2212.01405"],
  26727: [387, "https://arxiv.org/abs/1306.0330"],
  27989: [168, "https://arxiv.org/abs/2006.09837"],
};
const orionAdditionalStars = [
  [26241, 83.85825, -5.90989, 380, "O9", ["Hatysa", "Iota Orionis", "하티사", "44 Ori"], ["Orion"],
    null, "https://simbad.u-strasbg.fr/simbad/sim-id?Ident=Iota+Orionis"],
  [26549, 84.68652, -2.60007, 387.5, "O9", ["Sigma Orionis", "오리온자리 시그마", "Sigma Ori", "48 Ori"], ["Orion"],
    null, "https://www.aanda.org/articles/aa/pdf/2024/06/aa47817-23.pdf"],
];

export const constellationStars = [];
for (const [hip, raDeg, decDeg, catalogDistance, spectralType, names, constellations, existingId, source] of
    [...constellationData.stars, ...orionAdditionalStars.filter(([hip]) => !constellationData.stars.some(row => row[0] === hip))]) {
  const identifier = `HIP ${hip}`;
  const aliases = [identifier, ...names, ...(hip === 26207 ? ["메이사"] : [])];
  const boundStar = boundNebulaStars.find(star => star.id === `star:hip:${hip}`);
  if (boundStar) {
    boundStar.aliases = [...new Set([...boundStar.aliases, ...aliases])];
    boundStar.constellations = constellations;
    constellationStars.push(boundStar);
    continue;
  }
  const existing = existingConstellationTargets.get(existingId);
  if (existing) {
    existing.aliases = [...new Set([...(existing.aliases ?? []), ...aliases])];
    continue;
  }
  const [distancePc, distanceSource] = orionDistanceOverrides[hip] ?? [catalogDistance, source];
  const name = hip === 26207 ? "Meissa" : names[0] || identifier;
  const displayName = hip === 26207 ? "메이사" : names.find(alias => /[가-힣]/.test(alias)) ?? koreanStellarName(name);
  const position = equatorialPosition(raDeg, decDeg, distancePc);
  const star = {
    ...catalogStar(`star:hip:${hip}`, name, position, {
      catalog: "Hipparcos", hip, aliases, constellations, raDeg, decDeg, distancePc, distanceSource, spectralType,
      orionLandmark: orionLandmarkHipIds.has(hip),
      fullLabel: displayName === identifier ? undefined : `${displayName} · ${identifier}`,
    }),
    displayName,
    armId: estimateSpiralArm(position),
  };
  constellationStars.push(star);
  catalogSystems.push(star);
}
const knownHostAliases = new Map();
for (const system of [...nearbySystems, ...constellationStars]) {
  for (const name of [system.name, ...system.aliases ?? []]) {
    const key = normalizeName(name).replace(/^gaiadr3/, "");
    if (!knownHostAliases.has(key)) knownHostAliases.set(key, system);
    else if (knownHostAliases.get(key) !== system) knownHostAliases.set(key, null);
  }
}

export const exoplanetHosts = [];
export const exoplanetById = new Map();


export const compactTypeLabels = {
  "black-hole": "블랙홀", "neutron-star": "중성자별", "white-dwarf": "백색왜성", "brown-dwarf": "갈색왜성",
};
export const CRAB_NEBULA_ID = "nebula:crab";
const crabNebula = nebulae.find(object => object.id === CRAB_NEBULA_ID);
export const hasPulsarBeam = object => object.type === "neutron-star" && object.tags?.includes("pulsar") &&
  (!object.tags.includes("magnetar") || object.name === "PSR J1935+2154" || object.name === "PSR J1745-2900");
export const compactMemberType = category => ({ WD: "white-dwarf", BD: "brown-dwarf" })[category];

const compactMemberHosts = new Map();
for (const system of nearbySystems) {
  const members = stellarMembers.systems[system.key];
  if (!members || members.length < 2) continue;
  for (const [name, , ra, dec, category] of members) {
    const type = compactMemberType(category);
    if (!type || !Number.isFinite(ra) || !Number.isFinite(dec)) continue;
    const key = type + ":" + normalizeName(name);
    const matches = compactMemberHosts.get(key) ?? [];
    matches.push({ system, ra, dec });
    compactMemberHosts.set(key, matches);
  }
}

function compactHostSystemId(object) {
  if (object.distance == null) return undefined;
  for (const name of [object.name, ...object.aliases ?? []]) {
    for (const { system, ra, dec } of compactMemberHosts.get(object.type + ":" + normalizeName(name)) ?? []) {
      const deltaRa = ((ra - object.ra + 540) % 360 - 180) * Math.cos(dec * Math.PI / 180);
      if (Math.hypot(deltaRa, dec - object.dec) < 1 / 60 &&
          Math.abs(object.distance * system.parallaxMas / 1000 - 1) < 0.1) return system.id;
    }
  }
  return undefined;
}

export const compactObjects = [];

function createCompactObjects(rows) {
  return rows.map(([, object]) => ({
    contextNebula: object.name === "PSR J0534+2200" ? crabNebula : undefined,
    ...object, id: object.id ?? `compact:${object.type}:${object.name}`, kind: "compact",
    ...(object.name === "PSR J0534+2200" && {
      distance: crabNebula.distancePc, ra: crabNebula.raDeg, dec: crabNebula.decDeg,
      aliases: [...new Set([...(object.aliases ?? []), "게 펄서", "게펄서", "Crab Pulsar"])],
    }),
    parentId: object.name === "CXOU J232327.9+584842" ? "nebula:cas-a" : "galaxy:milky-way",
    displayName: object.label ?? object.name,
    hostSystemId: compactHostSystemId(object),
    positionPc: object.name === "PSR J0534+2200" ? crabNebula.positionPc
      : object.distance == null ? null : equatorialPosition(object.ra, object.dec, object.distance),
    classification: [
      compactTypeLabels[object.type], object.catalog === "Gaia DR4" && !object.candidate && "휴면", object.tags?.includes("magnetar") ? "마그네타" : hasPulsarBeam(object) ? "펄서" : null,
      object.candidate && "후보", object.distance == null && "거리 정보 없음",
    ].filter(Boolean).join(" · "),
  }));
}
export const kerbolSystem = {
  id: KERBOL_ID, kind: "system", parentId: "galaxy:milky-way", armId: "arm:sagittarius",
  name: "Kerbol System", displayName: "커볼계", aliases: ["Kerbolar System"],
  originalWork: "Kerbal Space Program", easterEgg: true, distant: true, spectralType: "G",
  positionPc: galacticArmPosition(3, 2.45).toArray(),
  bodies: kerbolBodies,
  description: `커볼계는 게임 Kerbal Space Program 의 주요 무대다. 
  \n플레이어는 세 번째 행성인 커빈의 커발 우주 센터에서 로켓을 조립하고 발사한다.
  \n커빈은 바다와 대륙이 있어 지구를 닮았지만, 반경은 약 600km로 지구의 10분의 1에 가깝다. 
  \n게임에서는 다른 천체의 크기와 궤도 거리도 작게 설정되어 있다.
  \n중심별 커볼 주위에는 모호, 이브, 커빈, 두나, 줄의 다섯 행성과 드레스, 일루의 두 왜소행성이 돈다. 
  \n자연위성은 아홉 개로 커빈에는 뮌과 민무스가 있고, 녹색 가스 행성인 줄에는 레이스, 발, 타일로, 밥, 폴이 있다.`,
};
function searchEntry(system) {
  return { system, names: [system.name, system.displayName, ...system.aliases ?? []].map(normalizeName) };
}
const nearbySearch = [];
function indexNearbyCatalog() {
  nearbySearch.length = 0;
  for (const system of [kerbolSystem, ...catalogSystems, ...compactObjects, ...exoplanetById.values()]) {
    nearbySearch.push(searchEntry(system));
  }
}

let extendedCatalogLoaded = false;
export function addExtendedCatalog({ exoplanets, compact }, entries) {
  if (extendedCatalogLoaded) return;
  for (const [, host] of exoplanets.slice(1)) {
    const aliases = [host.name, ...host.aliases];
    const [knownHost] = aliases.map(name => knownHostAliases.get(normalizeName(name).replace(/^gaiadr3/, ""))).filter(Boolean);
    const distance = host.distancePc ?? 1000;
    const system = knownHost ?? catalogStar(`system:exoplanet:${host.name}`, host.name,
      equatorialPosition(host.raDeg, host.decDeg, distance), {
        aliases, raDeg: host.raDeg, decDeg: host.decDeg, distancePc: host.distancePc,
        distanceIsIllustrative: host.distancePc == null, catalog: "NASA Exoplanet Archive",
      });
    if (!knownHost) {
      exoplanetHosts.push(system);
      catalogSystems.push(system);
    } else {
      system.aliases = [...new Set([...(system.aliases ?? []), ...aliases])];
    }
    system.bodies ??= [];
    for (const planet of host.planets) {
      const body = { ...planet, id: `exoplanet:${planet.name}`, name: planet.name, displayName: planet.name,
        kind: "exoplanet", category: "planet", parentId: system.id, hostName: host.name,
        hostRaDeg: host.raDeg, hostDecDeg: host.decDeg };
      system.bodies.push(body);
      exoplanetById.set(body.id, body);
    }
  }
  for (const object of createCompactObjects(compact)) compactObjects.push(object);
  if (entries) {
    for (const system of exoplanetHosts) entries.set(system.id, system);
    for (const object of compactObjects) entries.set(object.id, object);
    for (const [id, planet] of exoplanetById) entries.set(id, planet);
  }
  indexNearbyCatalog();
  extendedCatalogLoaded = true;
}

const initialCatalog = atlasCatalog();
if (initialCatalog?.exoplanets && initialCatalog?.compact) addExtendedCatalog(initialCatalog);
else indexNearbyCatalog();

const clusterGaiaSearch = new Map(clusters.flatMap(cluster => cluster.members)
  .filter(member => /^[0-9]+$/.test(member.aliases[0]))
  .map(member => [member.aliases[0], member]));

export function findNearbySystems(query, limit = 12) {
  const key = normalizeName(query);
  if (!key) return nearbySystems.slice(0, limit);
  const gaiaId = /^(?:gaia)?([0-9]{15,20})$/.exec(key)?.[1];
  const exactMember = clusterGaiaSearch.get(gaiaId);
  if (exactMember) return [exactMember].slice(0, limit);
  const matches = [[], [], []];
  for (const { system, names } of nearbySearch) {
    if (isUndiscoveredSurfaceEgg(system)) {
      if (surfaceEggMatches(system, query)) matches[0].push(system);
      continue;
    }
    const rank = names.includes(key) ? 0 : names.some(name => name.startsWith(key)) ? 1
      : names.some(name => name.includes(key)) ? 2 : -1;
    if (rank >= 0) matches[rank].push(system);
  }
  return matches.flat().slice(0, limit);
}

export function equatorialPosition(raDegrees, decDegrees, distancePc) {
  const ra = raDegrees * Math.PI / 180;
  const dec = decDegrees * Math.PI / 180;
  const horizontal = distancePc * Math.cos(dec);
  return [horizontal * Math.cos(ra), distancePc * Math.sin(dec), -horizontal * Math.sin(ra)];
}

export function createSolarCatalog(root) {
  const entries = new Map([...[kerbolSystem, ...catalogSystems, ...compactObjects].map(system => [system.id, system]), ...exoplanetById]);
  entries.set("galaxy:milky-way", { id: "galaxy:milky-way", kind: "galaxy", name: "Milky Way", displayName: "우리은하" });
  entries.set(NEARBY_SPACE_ID, { id: NEARBY_SPACE_ID, parentId: "galaxy:milky-way", kind: "space" });
  const parents = new Map([[root, SOLAR_SYSTEM_ID]]);
  for (const body of flattenBodies(root)) {
    const id = `sol:${body.name}`;
    entries.set(id, { id, parentId: parents.get(body), kind: body.category, name: body.name, displayName: body.displayName, aliases: body.aliases });
    for (const child of body.satellites ?? []) parents.set(child, id);
  }
  return entries;
}

export function formatObservationDistance(distance, unit, digits = 2) {
  const km = unit === "pc" ? distance * KM_PER_PC : distance;
  const au = km / 149597870.7;
  const ly = km / 9.4607304725808e12;
  const [value, suffix] = !preferences.automaticDistance ? [km, "km"] : km >= KM_PER_PC ? [km / KM_PER_PC, "pc"]
    : ly >= 1 ? [ly, "ly"] : au >= 1 ? [au, "AU"] : [km, "km"];
  return `${value.toLocaleString("ko-KR", { maximumFractionDigits: digits })} ${suffix}`;
}
