import { describe, expect, it } from "vitest";
import { createMergerSim, MERGER } from "../../src/scene/galaxyMerger";

// 작은 원반 둘로 충돌 계산이 '스침 → 멀어짐 → 다시 만남 → 합쳐짐' 순서를 따르는지, 되감아도 같은지 본다.
function disk(n, seed) {
  let s = seed;
  const rnd = () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
  const d = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) d.set([0.12 + rnd() * 1.5, rnd() * Math.PI * 2, rnd() - 0.5], i * 3);
  return d;
}
const id = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const make = () => createMergerSim([{ disk: disk(200, 1), radius: 1, rot: id }, { disk: disk(160, 2), radius: 1.25, rot: id }]);
const sep = c => Math.hypot(c[6] - c[0], c[7] - c[1], c[8] - c[2]);

describe("galaxy merger", () => {
  it("passes, separates, returns and merges", () => {
    const sim = make();
    const d = [];
    for (let s = 0; s <= MERGER.steps; s += 8) { sim.seek(s); d.push(sep(sim.live.c)); }
    const at = f => d[Math.round(f * MERGER.steps / 8)];
    const firstPeri = Math.min(...d.slice(0, Math.round(0.4 * d.length)));
    expect(at(0)).toBeCloseTo(MERGER.D0, 5);
    expect(firstPeri).toBeGreaterThan(1.8); // 원반 바깥끼리 스칠 만큼
    expect(firstPeri).toBeLessThan(3.2);
    expect(at(0.46)).toBeGreaterThan(firstPeri * 1.1); // 첫 스침 뒤 다시 멀어짐
    expect(at(0.68)).toBeLessThan(1.2); // 다시 만남
    expect(at(0.97)).toBeLessThan(0.2); // 끝에는 하나로
  });
  it("seeking backwards reproduces the same state", () => {
    const sim = make();
    sim.seek(700);
    const a = sim.live.pos.slice(0, 30);
    sim.seek(1200);
    sim.seek(700);
    expect(Array.from(sim.live.pos.slice(0, 30))).toEqual(Array.from(a));
  });
});
