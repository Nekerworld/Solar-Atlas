import { describe, expect, it } from "vitest";
import { codexCategories, codexFallbackIcon, codexFavoriteRows, compactSubcategory } from "../../src/data/atlasCodex";

describe("코덱스 즐겨찾기·특수천체·대체 썸네일", () => {
  it("즐겨찾기 분류가 있고 이스터에그는 여전히 마지막이다", () => {
    expect(codexCategories.map(([key]) => key)).toContain("favorites");
    expect(codexCategories.at(-1)[0]).toBe("eggs");
  });

  it("즐겨찾기는 기록에 favorite이 켜진 항목만, 같은 천체는 한 번만 보인다", () => {
    const a = { id: "a", key: "a" }, a2 = { id: "a", key: "host:a" }, b = { id: "b", key: "b" }, egg = { id: "c", key: "c", egg: true };
    const catalog = { entries: new Map([[a.key, a], [a2.key, a2], [b.key, b], [egg.key, egg]]) };
    const records = new Map([["a", { favorite: true }], ["b", { favorite: false }], ["c", { favorite: true }]]);
    expect(codexFavoriteRows(catalog, records)).toEqual([a]);
    expect(codexFavoriteRows(catalog, new Map())).toEqual([]);
  });

  it("특수천체 하위 분류", () => {
    expect(compactSubcategory({ record: { type: "black-hole" } })).toBe("black-hole");
    expect(compactSubcategory({ record: { kind: "black-hole" } })).toBe("black-hole");
    expect(compactSubcategory({ record: { type: "neutron-star" } })).toBe("neutron-star");
    expect(compactSubcategory({ record: { type: "quasar" } })).toBe("other");
  });

  it("대체 썸네일은 SVG이고 같은 항목이면 늘 같다", () => {
    const one = codexFallbackIcon({ id: "star:1", category: "stars" });
    expect(one.startsWith("<svg")).toBe(true);
    expect(one).toBe(codexFallbackIcon({ id: "star:1", category: "stars" }));
    for (const category of ["solar", "clusters", "nebulae", "exoplanets", "galaxy", "places"]) {
      expect(codexFallbackIcon({ id: `x:${category}`, category })).not.toMatch(/NaN|undefined/);
    }
    expect(codexFallbackIcon({ id: "bh", category: "compact", record: { type: "black-hole" } })).toContain("ellipse");
  });
});
