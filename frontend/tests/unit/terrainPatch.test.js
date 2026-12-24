import { describe, expect, it } from "vitest";
import { createHeightField } from "../../src/scene/odyssey/terrain/planetNoise";
import { buildPatch } from "../../src/scene/odyssey/terrain/cubeSphere";

// super-low용 지형 패치(16×16 격자, 바위 생성 비활성화)가 정상 생성되고 삼각형 수가 절반 미만으로 줄어드는지 검증
describe("odyssey terrain buildPatch", () => {
  it("supports grid: 16 and rocks: false for super-low quality", () => {
    const field = createHeightField({ name: "Mars", radius: 3390, category: "planet" }, null);
    const p32 = buildPatch(field, { face: 0, level: 8, ix: 0, iy: 0 }, true, { grid: 32, rocks: true });
    const p16 = buildPatch(field, { face: 0, level: 8, ix: 0, iy: 0 }, true, { grid: 16, rocks: false });

    expect(p16.grid).toBe(16);
    expect(p16.rocks).toBeNull();
    expect(p16.position.length).toBeGreaterThan(0);
    expect(p16.index.length).toBeGreaterThan(0);
    expect(p16.index.length).toBeLessThan(p32.index.length / 2);
  });
});
