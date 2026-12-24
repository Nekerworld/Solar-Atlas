import { describe, expect, it } from "vitest";
import { PRESETS, buildTrack } from "../../src/utils/stellarTrack";
import { SEGMENTS, STAR_GROUPS, STORIES, buildStoryChapters, nextStory, storyById } from "../../src/data/genesis/stories";
import { storyNode } from "../../src/data/genesis/atlasNodes";

describe("genesis stories", () => {
  it("prologue chapters sit at the cloud start and carry a time label", () => {
    const ch = buildStoryChapters(storyById("cosmic-dawn"), { preset: PRESETS[0] });
    expect(ch.length).toBeGreaterThan(1);
    for (const c of ch) {
      expect(c.prologue && c.start === 0 && c.end === 0).toBe(true);
      expect(c.seconds).toBeGreaterThan(10);
      for (const b of c.beats) expect(b.viz).toBe("cosmos");
    }
  });
  it("cosmic dawn story runs from before the big bang to the first stars", () => {
    const ch = buildStoryChapters(storyById("cosmic-dawn"), { preset: PRESETS[0] });
    expect(ch.map(c => c.id)).toEqual(["before", "quarks", "hadrons", "nuclei", "firstLight", "darkAges", "molecules", "firstStars"]);
    expect(ch[0].beats[0].vizMode).toBe("void");
    expect(ch.at(-1).beats.some(b => b.vizMode === "firstStars")).toBe(true);
    for (const c of ch) for (const b of c.beats) expect(b.when).toBeTruthy();
  });
  it("star stories keep the short prologue that ends in their own cloud", () => {
    const p = PRESETS.find(x => x.id === "sun");
    const pro = buildStoryChapters(storyById("sun"), { track: buildTrack(p.mass, p.z), preset: p }).filter(c => c.segment === "cosmicDawn");
    expect(pro.map(c => c.id)).toEqual(["cloud"]);
    expect(pro.at(-1).beats.at(-1).text).toContain("태양도");
  });
  it("solar system story runs on the disk scene with time labels and links to the sun", () => {
    const ch = buildStoryChapters(storyById("solar-system"), {});
    expect(ch.map(c => c.id)).toEqual(["disk", "snowline", "growth", "giants", "migration", "rings", "moon", "today"]);
    for (const c of ch) {
      expect(c.scene).toBe("disk");
      expect(c.offTrack).toBe(true);
      for (const b of c.beats) { expect(b.viz).toBe("solar"); expect(b.when).toBeTruthy(); expect(b.sceneMode).toBeTruthy(); }
    }
    expect(nextStory("solar-system").story.id).toBe("galaxies");
  });
  it("cosmic end story runs on the fate scene and ends with three scenarios", () => {
    const ch = buildStoryChapters(storyById("cosmic-end"), {});
    expect(ch.map(c => c.id)).toEqual(["now", "lastStars", "darkEra", "heatDeath", "bigRip", "bigCrunch"]);
    for (const c of ch) {
      expect(c.scene).toBe("fate");
      expect(c.offTrack).toBe(true);
      for (const b of c.beats) { expect(b.viz).toBe("fate"); expect(b.when).toBeTruthy(); expect(b.sceneMode).toBeTruthy(); }
    }
  });
  it("galaxy story runs on the galaxy scene and links to the cosmic end", () => {
    const ch = buildStoryChapters(storyById("galaxies"), {});
    expect(ch.map(c => c.id)).toEqual(["firstGalaxies", "mwBirth", "milkyWay", "sgrA", "quasar", "collision", "milkdromeda"]);
    for (const c of ch) {
      expect(c.scene).toBe("galaxy");
      for (const b of c.beats) { expect(b.viz).toBe("galaxy"); expect(b.when).toBeTruthy(); expect(b.sceneMode).toBeTruthy(); }
    }
    expect(nextStory("galaxies").story.id).toBe("cosmic-end");
  });
  it("cosmic dawn chapters use the cosmos scene", () => {
    for (const c of buildStoryChapters(storyById("cosmic-dawn"), { preset: PRESETS[0] })) expect(c.scene).toBe("cosmos");
  });
  it("has one star story per star group plus binary", () => {
    for (const id of STAR_GROUPS) expect(storyById(id)?.kind).toBe("star");
    expect(storyById("sirius")).toBeNull();
    expect(storyById("custom")).toBeNull();
    expect(storyById("binary")?.kind).toBe("binary");
  });
  it("every story segment exists and declares what it needs and leaves", () => {
    for (const s of STORIES) for (const { segment } of s.segments) {
      const seg = SEGMENTS[segment];
      expect(seg).toBeTruthy();
      expect(Array.isArray(seg.requires) && Array.isArray(seg.provides)).toBe(true);
    }
  });
  it("builds indexed chapters tagged with their segment", () => {
    const p = PRESETS.find(x => x.id === "sun");
    const ch = buildStoryChapters(storyById("sun"), { track: buildTrack(p.mass, p.z), preset: p });
    expect(ch.length).toBeGreaterThan(3);
    ch.forEach((c, i) => expect(c.index).toBe(i));
    expect(ch[0].segment).toBe("cosmicDawn");
    expect(ch.at(-1).segment).toBe("farFuture");
    // 이어 보기에서는 프롤로그를 건너뛴다
    const cont = buildStoryChapters(storyById("sun"), { track: buildTrack(p.mass, p.z), preset: p }, { skip: ["cosmicDawn"] });
    expect(cont[0].segment).toBe("star");
    expect(cont.length).toBeLessThan(ch.length);
    expect(buildStoryChapters(storyById("binary"), {})).toEqual([]);
    // 우주의 끝에서 이어 볼 때처럼, 프롤로그 조각이 이야기의 전부면 건너뛰지 않는다
    const dawn = storyById("cosmic-dawn"), ctx = { preset: PRESETS[0] };
    expect(buildStoryChapters(dawn, ctx, { skip: ["cosmicDawn"] }).length).toBe(buildStoryChapters(dawn, ctx).length);
  });
  it("lets the viewer pick any star, planet or binary story after the cosmic dawn", () => {
    const n = nextStory("cosmic-dawn");
    expect(n.story).toBeUndefined();
    expect(n.choices.map(s => s.id)).toEqual([...STAR_GROUPS, "solar-system", "binary"]);
    for (const s of n.choices) expect(storyNode(s.id).thumb.kind).toBeTruthy();
  });
  it("links only the chosen next stories", () => {
    const want = {
      sun: "solar-system", proxima: "galaxies", betelgeuse: "galaxies",
      "eta-carinae": "galaxies", "solar-system": "galaxies", binary: "galaxies",
      galaxies: "cosmic-end", "cosmic-end": "cosmic-dawn",
    };
    for (const s of STORIES) {
      const n = nextStory(s.id);
      if (s.id === "cosmic-dawn") continue; // 갈래가 여럿(아래 테스트)
      if (want[s.id]) { expect(n.story.id).toBe(want[s.id]); expect(n.bridge.length).toBeGreaterThan(5); }
      else expect(n).toBeNull();
    }
  });
});
