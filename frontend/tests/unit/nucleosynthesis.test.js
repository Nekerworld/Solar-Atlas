import { describe, expect, it } from "vitest";
import { BODY, ELEMENT_TABLE, ORIGINS, bySymbol, stageNucleosynthesis } from "../../src/data/genesis/nucleosynthesis";
import { STAGE_INFO } from "../../src/utils/stellarTrack";

describe("nucleosynthesis data", () => {
  it("lays out elements 1–92 on unique periodic-table cells with known origins", () => {
    expect(ELEMENT_TABLE).toHaveLength(92);
    const cells = new Set(ELEMENT_TABLE.map(e => `${e.row},${e.col}`));
    expect(cells.size).toBe(92);
    for (const e of ELEMENT_TABLE) {
      expect(e.row).toBeGreaterThanOrEqual(1);
      expect(e.col).toBeGreaterThanOrEqual(1);
      expect(e.col).toBeLessThanOrEqual(18);
      for (const o of e.origins) expect(ORIGINS[o], e.symbol).toBeTruthy();
    }
    expect([bySymbol.Fe.row, bySymbol.Fe.col]).toEqual([4, 8]);
    expect([bySymbol.Au.row, bySymbol.Au.col]).toEqual([6, 11]);
    expect([bySymbol.U.row, bySymbol.U.col]).toEqual([9, 6]);
    for (const s of Object.keys(BODY)) expect(bySymbol[s]).toBeTruthy();
  });

  it("returns only real element symbols for every stage", () => {
    for (const key of Object.keys(STAGE_INFO)) {
      const r = stageNucleosynthesis(key, 0.99, 10);
      for (const s of [...r.make, ...r.eject, ...(r.potential ?? [])]) expect(bySymbol[s], `${key} ${s}`).toBeTruthy();
      expect(r.note.length, key).toBeGreaterThan(0);
    }
    expect(stageNucleosynthesis("supernova").eject).toContain("O");
    expect(stageNucleosynthesis("agb").eject).toContain("Ba");
    expect(stageNucleosynthesis("neutronStar").potential).toContain("Au");
  });
});
