import { describe, expect, it } from "vitest";
import { NODES } from "../../src/data/genesis/atlas";
import { STORIES } from "../../src/data/genesis/stories";

describe("genesis atlas layout", () => {
  it("places every story exactly once", () => {
    const ids = NODES.map(n => n.story).sort();
    expect(ids).toEqual(STORIES.map(s => s.id).sort());
  });
  it("keeps related stories close", () => {
    const at = id => NODES.find(n => n.story === id);
    const d = (a, b) => Math.hypot((at(a).x - at(b).x) * 13.12, (at(a).y - at(b).y) * 7.4);
    for (const [a, b] of [["sun", "solar-system"], ["galaxies", "cosmic-end"]]) expect(d(a, b), `${a}-${b}`).toBeLessThan(260);
  });
  it("keeps nodes inside the safe area and apart on a 1440×900 screen", () => {
    const W = 1312, H = 740;
    const box = n => n.label ? [124, 104] : ({ lg: [170, 145], md: [100, 86], sm: [100, 66] }[n.size]);
    for (const n of NODES) { expect(n.x, n.story).toBeGreaterThanOrEqual(0); expect(n.x, n.story).toBeLessThanOrEqual(100); expect(n.y, n.story).toBeGreaterThanOrEqual(0); expect(n.y, n.story).toBeLessThanOrEqual(100); }
    for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) {
      const a = NODES[i], b = NODES[j];
      const [aw, ah] = box(a), [bw, bh] = box(b);
      const ox = Math.abs(a.x - b.x) / 100 * W < (aw + bw) / 2;
      const oy = Math.abs(a.y - b.y) / 100 * H < (ah + bh) / 2;
      expect(ox && oy, `${a.story} ↔ ${b.story}`).toBe(false);
    }
  });
});
