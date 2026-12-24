import { describe, expect, it } from "vitest";
import { BufferAttribute, BufferGeometry } from "three";
import { computeQuadMatrix3d, extractUvCorners } from "../../src/scene/odyssey/cockpitProjection";

function applyMatrix3d(cssMatrix, x, y) {
  const m = cssMatrix.slice("matrix3d(".length, -1).split(",").map(Number);
  // column-major 4x4: (x, y, 0, 1)
  const px = m[0] * x + m[4] * y + m[12];
  const py = m[1] * x + m[5] * y + m[13];
  const pw = m[3] * x + m[7] * y + m[15];
  return [px / pw, py / pw];
}

describe("cockpitProjection", () => {
  it("maps panel corners accurately to an arbitrary perspective trapezoid", () => {
    const w = 360;
    const h = 240;
    const target = [
      [120, 410],
      [350, 390],
      [380, 560],
      [100, 595],
    ];
    const css = computeQuadMatrix3d(w, h, target);
    expect(css).toBeTruthy();

    const source = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ];
    source.forEach(([sx, sy], i) => {
      const [ox, oy] = applyMatrix3d(css, sx, sy);
      expect(Math.abs(ox - target[i][0])).toBeLessThan(1e-3);
      expect(Math.abs(oy - target[i][1])).toBeLessThan(1e-3);
    });
  });

  it("rejects inverted or degenerate quads", () => {
    expect(computeQuadMatrix3d(300, 200, [[10, 10], [10, 10], [10, 10], [10, 10]])).toBeNull();
    // flipped winding (BL and TR swapped / mirrored horizontally)
    expect(computeQuadMatrix3d(300, 200, [[200, 10], [10, 10], [10, 100], [200, 100]])).toBeNull();
  });

  it("extracts TL, TR, BR, BL corners in glTF flipY=false UV order with optional inset", () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([
      -1, 0.5, 0, // TL (uv 0,0)
      1, 0.5, 0,  // TR (uv 1,0)
      1, -0.5, 0, // BR (uv 1,1)
      -1, -0.5, 0, // BL (uv 0,1)
    ]), 3));
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 1,
    ]), 2));

    const exact = extractUvCorners(geometry, 0);
    expect(exact).toHaveLength(4);
    expect(exact[0].toArray()).toEqual([-1, 0.5, 0]);
    expect(exact[1].toArray()).toEqual([1, 0.5, 0]);
    expect(exact[2].toArray()).toEqual([1, -0.5, 0]);
    expect(exact[3].toArray()).toEqual([-1, -0.5, 0]);

    const inset = extractUvCorners(geometry, 0.1);
    expect(inset[0].x).toBeCloseTo(-0.8, 5);
    expect(inset[0].y).toBeCloseTo(0.4, 5);
    expect(inset[2].x).toBeCloseTo(0.8, 5);
    expect(inset[2].y).toBeCloseTo(-0.4, 5);
  });
});
