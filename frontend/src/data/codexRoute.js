// 코덱스 주소: /codex/<분류>/<조상 항목…>/<항목>. 예) /codex/solar-system/sun/earth/moon
// 항목 이름(영문)을 주소 조각으로 쓰고, 같은 조각이 겹치면 조상 경로까지 맞춰 찾는다.

const CATEGORY_SLUGS = { solar: "solar-system" };
const SLUG_CATEGORIES = Object.fromEntries(Object.entries(CATEGORY_SLUGS).map(([key, slug]) => [slug, key]));
export const categorySlug = category => CATEGORY_SLUGS[category] ?? category;
export const slugCategory = slug => SLUG_CATEGORIES[slug] ?? slug;

const slugCache = new WeakMap();
export function entrySlug(entry) {
  let slug = slugCache.get(entry);
  if (slug === undefined) {
    const name = entry.record?.name || entry.id || entry.key;
    slug = String(name).normalize("NFKC").toLowerCase()
      .replace(/^[a-z]+:(?=.)/, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || String(entry.key);
    slugCache.set(entry, slug);
  }
  return slug;
}

function ancestors(catalog, entry) {
  const chain = [];
  const seen = new Set([entry]);
  for (let parent = catalog.entries.get(entry.parentKey); parent && !seen.has(parent); parent = catalog.entries.get(parent.parentKey)) {
    seen.add(parent);
    chain.unshift(parent);
  }
  return chain;
}

const entryCategory = entry => (entry.egg ? "eggs" : entry.category);

/** 지금 코덱스 화면(분류, 고른 항목)의 주소 */
export function codexPath(catalog, category, key) {
  const entry = key && catalog ? catalog.entries.get(key) ?? catalog.eggs?.find(item => item.key === key) : null;
  if (!entry) return `/codex/${categorySlug(category)}`;
  const chain = entry.egg ? [entry] : [...ancestors(catalog, entry), entry];
  return `/codex/${[categorySlug(entryCategory(entry)), ...chain.map(entrySlug)].map(encodeURIComponent).join("/")}`;
}

const indexes = new WeakMap();
function index(catalog) {
  let map = indexes.get(catalog);
  if (map) return map;
  map = new Map();
  const add = (entry, chain) => {
    const key = [categorySlug(entryCategory(entry)), ...chain.map(entrySlug)].join("/");
    if (!map.has(key)) map.set(key, entry);
  };
  for (const entry of catalog.entries.values()) add(entry, entry.egg ? [entry] : [...ancestors(catalog, entry), entry]);
  for (const entry of catalog.eggs ?? []) add(entry, [entry]);
  indexes.set(catalog, map);
  return map;
}

/** 주소 조각들 → { category, entry } (항목을 못 찾으면 entry는 null) */
export function resolveCodexPath(catalog, segments) {
  const parts = (Array.isArray(segments) ? segments : String(segments ?? "").split("/")).filter(Boolean).map(part => part.toLowerCase());
  const category = parts.length ? slugCategory(parts[0]) : null;
  if (!catalog || parts.length < 2) return { category, entry: null };
  const map = index(catalog);
  let entry = map.get(parts.join("/")) ?? null;
  // 조상 경로가 달라도(예전 주소, 손으로 줄인 주소) 마지막 이름이 하나뿐이면 그 항목으로 간다.
  if (!entry) {
    const tail = `/${parts.at(-1)}`;
    const matches = [...map.entries()].filter(([key]) => key.startsWith(parts[0] + "/") && key.endsWith(tail));
    if (matches.length === 1) entry = matches[0][1];
  }
  return { category, entry };
}
