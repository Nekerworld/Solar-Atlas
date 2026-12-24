export const codexCategories = [
  ["solar", "태양계"], ["stars", "항성"], ["clusters", "성단"], ["nebulae", "성운"],
  ["exoplanets", "외계행성"], ["compact", "특수천체"], ["galaxy", "은하"],
  ["constellations", "별자리"], ["places", "표면 지명"], ["favorites", "즐겨찾기"], ["eggs", "이스터에그"],
];

// 특수천체 하위 분류: 레코드 type(또는 은하 표지의 kind)으로 나눈다
export const compactSubcategories = [
  ["all", "전체"], ["black-hole", "블랙홀"], ["neutron-star", "중성자별"], ["white-dwarf", "백색왜성"], ["brown-dwarf", "갈색왜성"], ["other", "기타"],
];
export function compactSubcategory(entry) {
  const type = entry.record?.type ?? entry.record?.kind;
  return compactSubcategories.some(([key]) => key === type && key !== "all" && key !== "other") ? type : "other";
}

// 즐겨찾기: 기록에 favorite이 켜진 항목(같은 천체가 여러 분류에 있으면 하나만)
export function codexFavoriteRows(catalog, records, visible = () => true) {
  const rows = new Map();
  for (const entry of catalog.entries.values()) {
    if (entry.egg || rows.has(entry.id) || !records.get(entry.id)?.favorite || !visible(entry)) continue;
    rows.set(entry.id, entry);
  }
  return [...rows.values()];
}

export { codexFallbackIcon } from "./codexFigure";

const kinds = {
  star: "항성", planet: "행성", moon: "위성", comet: "혜성", dwarf: "왜소행성",
  asteroid: "소행성", artifact: "인공물", region: "영역", cluster: "성단", nebula: "성운",
  system: "항성계", exoplanet: "외계행성", galaxy: "은하", constellation: "별자리",
  "surface-place": "표면 지명", arm: "나선팔", "black-hole": "블랙홀",
};

// 카탈로그 항목이 17만 개라 정규화가 수십만 번 불린다. ASCII 문자열은 NFKC가 항등이므로 빠른 길로 보낸다.
const ASCII = /^[\x00-\x7f]*$/;
const ASCII_GAP = /[\s!"#%&'()*,\-./:;?@[\\\]_{}]+/g;
export const normalizeCodexQuery = text => (ASCII.test(text)
  ? text.toLowerCase().replace(ASCII_GAP, "")
  : text.normalize("NFKC").toLocaleLowerCase().replace(/[\s\p{P}]+/gu, ""));

// Intl.Collator("ko", { numeric: true })의 순서를 흉내 낸 정렬 키.
// 17만 항목을 collator로 직접 비교하면 1.5초가 걸려 첫 조작이 멈춘다.
// - 숫자는 자릿수를 맞춰 수치 순서로, 한글은 라틴·그리스 문자보다 앞에(ko 규칙),
// - '-'는 '+'보다 앞에, 대소문자만 다르면 소문자가 먼저 오도록 한다.
const DIGITS = /\d+/g;
const foldChar = ch => {
  const code = ch.codePointAt(0);
  if (ch === "-") return "*";
  if (code < 0xac00 && /\p{L}/u.test(ch) && !(code >= 0x1100 && code <= 0x11ff) && !(code >= 0x3130 && code <= 0x318f)) {
    return String.fromCodePoint(0xe000 + code);
  }
  return ch;
};
const swapCase = text => text.replace(/[A-Za-z]/g, ch => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase()));
const sortKey = title => {
  const text = String(title ?? "").normalize("NFKC");
  const primary = text.toLowerCase().replace(DIGITS, digits => digits.padStart(32, "0")).replace(/[\p{L}-]/gu, foldChar);
  return primary + "\u0000" + swapCase(text);
};

function makeEntry(record, category, parentKey, key = record.id) {
  return {
    key, id: record.id, record, category, parentKey, title: record.displayName || record.name,
    type: record.classification || kinds[record.kind] || kinds[record.category] || "",
    egg: record.easterEgg === true,
  };
}

// 큰 카탈로그도 메인 스레드를 오래 막지 않도록 생성 과정을 제너레이터로 두고, 일정 개수마다 양보(yield)한다.
const STEP = 1500;
function* buildCodex(universe, solarBodies, skyObjects, places, landmarks = [], stellarMembers = {}, stellarName = name => name) {
  let work = 0;
  const entries = new Map();
  const add = entry => entries.set(entry.key, entry);
  const solar = new Map(solarBodies.map(body => [`sol:${body.name}`, body]));
  const members = new Map();
  const hosts = new Set();
  for (const record of universe.values()) {
    if (record.kind === "exoplanet") hosts.add(record.parentId);
    if (record.kind === "cluster") {
      for (const member of record.members ?? []) members.set(member.id, record.id);
    }
    if (++work % STEP === 0) yield;
  }
  for (const record of universe.values()) {
    const { id, kind, parentId } = record;
    if (id === "space:milky-way:nearby" || id === "system:sol") continue;
    if (solar.has(id)) add(makeEntry({ ...solar.get(id), ...record }, "solar", solar.has(parentId) ? parentId : null));
    else if (kind === "nebula") add(makeEntry(record, "nebulae", parentId?.startsWith("nebula:") || universe.get(parentId)?.boundNebulaId ? parentId : null));
    else if (kind === "cluster" || members.has(id)) add(makeEntry(record, "clusters", members.get(id) ?? (record.boundNebulaId ? parentId : null)));
    else if (kind === "exoplanet") add(makeEntry(record, "exoplanets", `host:${parentId}`));
    else if (kind === "compact") add(makeEntry(record, "compact"));
    else if (kind === "galaxy") add(makeEntry(record, "galaxy"));
    else if (kind === "system") add(makeEntry(record, "stars", record.boundNebulaId ? parentId : null));
    if (hosts.has(id)) add(makeEntry(record, "exoplanets", null, `host:${id}`));
    if (++work % STEP === 0) yield;
  }
  for (const landmark of landmarks) {
    if (entries.has(landmark.id)) continue;
    const category = landmark.id.startsWith("galaxy:") || landmark.kind === "arm" ? "galaxy"
      : landmark.kind === "black-hole" ? "compact" : landmark.kind === "cluster" ? "clusters" : null;
    if (category) add(makeEntry({ ...landmark, name: landmark.displayName, kind: landmark.id.startsWith("galaxy:") ? "galaxy" : landmark.kind },
      category, landmark.kind === "arm" ? "galaxy:milky-way" : null));
    for (const id of landmark.clusterPair ?? []) {
      if (entries.has(id)) entries.get(id).parentKey = landmark.id;
    }
  }
  for (const parent of [...entries.values()]) {
    if (++work % STEP === 0) yield;
    if (!["stars", "clusters"].includes(parent.category)) continue;
    const { record } = parent;
    const components = record.components?.map(([name]) => [name]) ?? stellarMembers[record.key] ?? [];
    for (const [index, [name, spectralType, raDeg, decDeg]] of components.entries()) {
      if (!name || (components.length === 1 && normalizeCodexQuery(name) === normalizeCodexQuery(record.name))) continue;
      add(makeEntry({
        id: `${parent.id}:component:${index}`, name, displayName: stellarName(name), kind: "star", spectralType, raDeg, decDeg,
      }, parent.category, parent.key));
    }
  }

  const stellarNames = new Set();
  for (const { category, record } of entries.values()) {
    if (++work % STEP === 0) yield;
    if (category !== "stars" && category !== "clusters") continue;
    for (const value of [record.name, ...(record.aliases ?? [])]) if (typeof value === "string") stellarNames.add(normalizeCodexQuery(value));
  }
  for (const sky of skyObjects) {
    if (entries.has(sky.id) || sky.engine || !["bright", "constellation"].includes(sky.category)) continue;
    if (sky.category === "bright" && stellarNames.has(normalizeCodexQuery(sky.en))) continue;
    const constellation = sky.category === "constellation";
    add(makeEntry({ ...sky, name: sky.en, displayName: sky.ko, kind: constellation ? "constellation" : "star" },
      constellation ? "constellations" : "stars"));
  }
  for (const place of places) {
    const key = `places:${place.body}`;
    if (!entries.has(key)) add(makeEntry({
      id: `sol:${place.body}`, name: place.body, displayName: place.parentDisplayName, kind: "surface-place",
    }, "places", null, key));
    add(makeEntry(place, "places", key));
  }

  const groups = new Map();
  const children = new Map();
  const eggs = [];
  const keys = new Map();
  for (const entry of entries.values()) {
    if (++work % STEP === 0) yield;
    keys.set(entry, sortKey(entry.title));
    // A hidden ancestor cannot be exposed through a public child's breadcrumb or search terms.
    const ancestors = [];
    for (let parent = entries.get(entry.parentKey); parent && !ancestors.includes(parent) && parent !== entry;
      parent = entries.get(parent.parentKey)) ancestors.unshift(parent);
    entry.egg ||= ancestors.some(parent => parent.egg);
    entry.hiddenAncestors = ancestors.filter(parent => parent.egg).map(parent => parent.id);
    if (entry.egg) {
      entry.type = "이스터에그";
      eggs.push(entry);
    }
    entry.path = ancestors.map(parent => parent.title);
    entry.search = [entry.title, entry.record.name, entry.id, ...(entry.record.aliases ?? []), ...entry.path]
      .filter(value => typeof value === "string").map(normalizeCodexQuery);
    const group = groups.get(entry.category) ?? [];
    group.push(entry);
    groups.set(entry.category, group);
    if (entry.parentKey) {
      const branch = children.get(entry.parentKey) ?? [];
      branch.push(entry);
      children.set(entry.parentKey, branch);
    }
  }
  const byTitle = (a, b) => {
    const x = keys.get(a), y = keys.get(b);
    return x < y ? -1 : x > y ? 1 : 0;
  };
  for (const rows of [...groups.values(), ...children.values()]) {
    if (rows.length > STEP * 4) yield* sortInSlices(rows, byTitle);
    else rows.sort(byTitle);
    if (++work % 200 === 0) yield;
  }
  const solarRank = ({ record }) => {
    if (record.name === "Sun") return 0;
    if (record.category === "planet" || record.name === "Pluto") return 1;
    if (record.isMajorMoon) return 2;
    if (record.category === "artifact") return 3;
    if (record.category === "region") return 4;
    return record.addedOuterMoon ? 6 : 5;
  };
  const parentOrbitRadius = entry => solar.get(entry.parentKey)?.orbit?.radius ?? Infinity;
  groups.get("solar")?.sort((a, b) => {
    const rank = solarRank(a);
    return rank - solarRank(b)
      || (rank === 1 ? (a.record.orbit?.radius ?? Infinity) - (b.record.orbit?.radius ?? Infinity) : 0)
      || (rank === 6 ? parentOrbitRadius(a) - parentOrbitRadius(b) : 0)
      || byTitle(a, b);
  });
  return { entries, groups, children, eggs };
}

// 큰 배열은 조각별로 정렬한 뒤 병합하며 중간중간 양보한다(안정 정렬).
function* sortInSlices(rows, compare) {
  let runs = [];
  for (let i = 0; i < rows.length; i += STEP * 4) {
    runs.push(rows.slice(i, i + STEP * 4).sort(compare));
    yield;
  }
  while (runs.length > 1) {
    const next = [];
    for (let i = 0; i < runs.length; i += 2) {
      const a = runs[i], b = runs[i + 1];
      if (!b) { next.push(a); continue; }
      const out = new Array(a.length + b.length);
      let x = 0, y = 0, k = 0;
      while (x < a.length && y < b.length) {
        out[k++] = compare(b[y], a[x]) < 0 ? b[y++] : a[x++];
        if (k % (STEP * 20) === 0) yield;
      }
      while (x < a.length) out[k++] = a[x++];
      while (y < b.length) out[k++] = b[y++];
      next.push(out);
      yield;
    }
    runs = next;
  }
  for (let i = 0; i < rows.length; i++) rows[i] = runs[0][i];
}

export function createCodex(...args) {
  const build = buildCodex(...args);
  let step = build.next();
  while (!step.done) step = build.next();
  return step.value;
}

// 브라우저용: 한 번에 budget ms 이상 메인 스레드를 잡지 않고 프레임 사이에 나눠 만든다.
export async function createCodexInSlices(args, { budget = 8, signal } = {}) {
  const build = buildCodex(...args);
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  for (;;) {
    const start = performance.now();
    let step;
    do step = build.next(); while (!step.done && performance.now() - start < budget);
    if (step.done) return step.value;
    if (signal?.aborted) return null;
    await pause();
  }
}

export function withCodexPlaces(catalog, places, extraEggs = []) {
  const addition = createCodex(new Map(), [], [], places);
  for (const record of extraEggs) {
    const entry = { ...makeEntry(record, "eggs", null), egg: true, hiddenAncestors: [], path: [],
      search: [record.displayName, record.name, ...(record.aliases ?? [])].map(normalizeCodexQuery) };
    entry.type = "이스터에그";
    addition.entries.set(entry.key, entry);
    addition.eggs.push(entry);
  }
  return {
    entries: new Map([...catalog.entries, ...addition.entries]),
    groups: new Map([...catalog.groups, ...addition.groups]),
    children: new Map([...catalog.children, ...addition.children]),
    eggs: [...catalog.eggs, ...addition.eggs],
  };
}

export function codexCategoryRows(catalog, category) {
  return (catalog.groups.get(category) ?? []).filter(entry =>
    !entry.egg && (category === "solar" || !entry.parentKey));
}

export function searchCodex(catalog, query, visible) {
  const terms = query.trim().split(/\s+/).map(normalizeCodexQuery).filter(Boolean);
  const whole = normalizeCodexQuery(query);
  if (!whole) return [];
  const preferred = new Map();
  for (const entry of catalog.entries.values()) {
    if (!visible(entry) || !terms.every(term => entry.search.some(field => field.includes(term)))) continue;
    const rank = entry.search[0] === whole ? 0 : entry.search[1] === whole ? 1 : entry.search[0].startsWith(whole) ? 2 : 3;
    if (!preferred.has(entry.id) || preferred.get(entry.id).rank > rank) preferred.set(entry.id, { entry, rank });
  }
  return [...preferred.values()].sort((a, b) => a.rank - b.rank).map(({ entry }) => entry);
}

export const isCodexEntryVisible = (entry, records) => !entry.egg || (
  Boolean(records.get(entry.id)?.discovered_at) && entry.hiddenAncestors.every(id => records.get(id)?.discovered_at)
);
