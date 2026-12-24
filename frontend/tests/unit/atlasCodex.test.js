import { expect, it } from "vitest";
import { codexCategories, codexCategoryRows, createCodex, isCodexEntryVisible, searchCodex, withCodexPlaces } from "../../src/data/atlasCodex";
import { codexArticle } from "../../src/data/codexArticles";
import wikipedia from "../../src/data/codexWikipedia.json";
import { flattenBodies } from "../../src/data/bodyCatalog";
import { realSolarSystemData } from "../../src/data/astronomicalBodyData";

const objects = [
  { id: "nebula:orion", name: "Orion", displayName: "오리온 복합체", kind: "nebula" },
  { id: "nebula:m42", name: "Orion Nebula", displayName: "오리온 성운", parentId: "nebula:orion", kind: "nebula", aliases: ["M 42"] },
  { id: "system:star", name: "51 Peg", kind: "system" },
  { id: "exoplanet:planet", name: "51 Peg b", parentId: "system:star", kind: "exoplanet" },
  { id: "nebula:hidden", name: "Secret Cloud", kind: "nebula", easterEgg: true },
  { id: "nebula:child", name: "Hidden Child", kind: "nebula", parentId: "nebula:hidden" },
];

it("registers ordinary entries without discovery and preserves nebula and host hierarchy", () => {
  const codex = createCodex(new Map(objects.map(row => [row.id, row])), [], [], []);
  const visible = entry => isCodexEntryVisible(entry, new Map());
  expect(codex.children.get("nebula:orion")[0].id).toBe("nebula:m42");
  expect(codex.children.get("host:system:star")[0].id).toBe("exoplanet:planet");
  expect(searchCodex(codex, "m42", visible)[0].id).toBe("nebula:m42");
  expect(searchCodex(codex, "51 Peg", visible).filter(entry => entry.id === "system:star")).toHaveLength(1);
});

it("hides undiscovered Easter eggs and their names in searches", () => {
  const codex = createCodex(new Map(objects.map(row => [row.id, row])), [], [], []);
  const records = new Map([["nebula:hidden", { favorite: true }], ["nebula:child", { discovered_at: "2026-11-28" }]]);
  const visible = entry => isCodexEntryVisible(entry, records);
  expect(codexCategories.at(-1)[0]).toBe("eggs");
  expect(searchCodex(codex, "secret", visible)).toEqual([]);
  records.set("nebula:hidden", { discovered_at: "2026-11-28" });
  expect(searchCodex(codex, "Secret Cloud", visible).map(entry => entry.id)).toContain("nebula:hidden");
});

it("lists every shipped solar object, including child bodies, and supplies its phase-one article", () => {
  const bodies = flattenBodies(realSolarSystemData);
  const records = bodies.map(body => ({
    id: `sol:${body.name}`, name: body.name, displayName: body.displayName,
    kind: body.category, parentId: body.parentName ? `sol:${body.parentName}` : "system:sol",
  }));
  const catalog = createCodex(new Map(records.map(record => [record.id, record])), bodies, [], []);
  expect(new Set(codexCategoryRows(catalog, "solar").map(entry => entry.id))).toEqual(new Set(records.map(record => record.id)));
  expect(catalog.children.get("sol:Earth").map(entry => entry.id)).toContain("sol:Moon");
  expect(codexCategoryRows(catalog, "solar").every(entry => codexArticle(entry)?.sections.length)).toBe(true);
  expect(codexArticle({ id: "galaxy:milky-way" }).image.credit).toContain("NASA");
  expect(codexArticle({ id: "nebula:m42", category: "nebulae" })).toBeNull();
});

it("extends the existing index with surface places without rebuilding ordinary entries", () => {
  const catalog = createCodex(new Map(objects.map(row => [row.id, row])), [], [], []);
  const extended = withCodexPlaces(catalog, [{ id: "site:moon", name: "Mare", body: "Moon", parentDisplayName: "달" }]);
  expect(extended.entries.get("nebula:m42")).toBe(catalog.entries.get("nebula:m42"));
  expect(extended.children.get("places:Moon")[0].id).toBe("site:moon");
  expect(searchCodex(extended, "Mare", () => true)[0].id).toBe("site:moon");
});

it("attaches bounded Wikipedia excerpts and revision-level attribution", () => {
  for (const item of Object.values(wikipedia)) {
    expect(item.revision).toMatch(/^https:\/\/(ko|en)\.wikipedia\.org\/w\/index\.php\?oldid=\d+$/);
    expect(new URL(item.revision).hostname).toBe(`${item.language}.wikipedia.org`);
    expect(item.license).toBe("https://creativecommons.org/licenses/by-sa/4.0/");
    expect(item.text.replace(/ …$/, "").split(/\s+/).length).toBeLessThanOrEqual(25);
  }
  expect(codexArticle({ id: "galaxy:milky-way" }).sections[0][1]).toBe(wikipedia["galaxy:milky-way"].text);
  const bodies = flattenBodies(realSolarSystemData);
  // 나중에 대량으로 추가한 바깥 소위성(addedOuterMoon)은 위키 발췌 없이 기본 설명만 쓴다
  expect(bodies.filter(body => !body.addedOuterMoon && !wikipedia[`sol:${body.name.toLowerCase()}`]).map(body => body.name)).toEqual([]);
  const earth = bodies.find(body => body.name === "Earth");
  expect(codexArticle({ id: "sol:Earth", category: "solar", record: earth }).wiki.title).toBe("지구");
});
