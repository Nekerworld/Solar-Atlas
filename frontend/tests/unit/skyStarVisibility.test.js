import { describe, expect, it } from "vitest";
import { STAR_MATCH_DEGREES, matchDirections } from "../../src/scene/skyStarVisibility";

const direction = (degrees) => [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180), 0];

describe("별 하나 숨기기: 방향으로 별 찾기", () => {
  it("허용 각 안에서 가장 밝은 별을 고르고, 거리(크기)는 보지 않는다", () => {
    const points = [
      [...direction(0).map((v) => v * 8e16), 5],
      [...direction(STAR_MATCH_DEGREES / 2).map((v) => v * 3e17), 50],
      [...direction(STAR_MATCH_DEGREES * 3).map((v) => v * 1e16), 500],
    ];
    const [match] = matchDirections([direction(0)], (visit) => points.forEach(([x, y, z, w], i) => visit(x, y, z, w, i)));
    expect(match).toBe(1);
  });

  it("허용 각 밖이면 고르지 않는다", () => {
    const [match] = matchDirections([direction(10)], (visit) => visit(...direction(0), 1, 0));
    expect(match).toBeNull();
  });
});
