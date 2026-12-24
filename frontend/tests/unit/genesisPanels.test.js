import { describe, expect, it } from "vitest";
import { PANELS, panelKeyFor } from "../../src/data/genesis/panels";
import { STORIES, buildStoryChapters, storyById } from "../../src/data/genesis/stories";
import { PRESETS, buildTrack } from "../../src/utils/stellarTrack";

describe("genesis story panels", () => {
  it("every off-track chapter maps to a panel whose card and auto row resolve", () => {
    for (const s of STORIES) {
      const chapters = buildStoryChapters(s, { preset: PRESETS[0], track: buildTrack(PRESETS[0].mass, PRESETS[0].z) });
      for (const c of chapters.filter(ch => ch.offTrack)) {
        const key = panelKeyFor(c.segment);
        expect(key, `${s.id}/${c.id}`).toBeTruthy();
        const spec = PANELS[key];
        for (const beat of c.beats) {
          const card = spec.left.card({ chapter: c, beat, tab: null });
          expect(card.name).toBeTruthy();
          expect(card.fields.length).toBeGreaterThan(0);
        }
        const auto = spec.right.auto[c.id];
        if (auto) expect(spec.right.rows.map(r => r.id)).toContain(auto);
      }
    }
  });
});
