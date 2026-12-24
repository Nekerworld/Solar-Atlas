import { describe, expect, it } from "vitest";
import { fieldStars, hashUnit, layoutStars, starRadius } from "../../src/constellation/starMap";

const star = (id, scenes = 1, reviews = 0, code = "solar") => ({ id, scenes, reviews, category: { code } });

describe("별자리 프로필 배치", () => {
  it("같은 입력이면 같은 그림: 해시는 0~1, 배치는 결정적이다", () => {
    expect(hashUnit("sol:Mars")).toBe(hashUnit("sol:Mars"));
    expect(hashUnit("sol:Mars")).toBeGreaterThanOrEqual(0);
    expect(hashUnit("sol:Mars")).toBeLessThan(1);
    const rows = [star("sol:Saturn"), star("sol:Mars"), star("stars:Sirius", 0, 1, "stars")];
    expect(layoutStars(rows)).toEqual(layoutStars(rows));
  });

  it("x는 처음 기록한 순서를 따르고, 별은 그림 안쪽에 머문다", () => {
    const placed = layoutStars(Array.from({ length: 30 }, (_, i) => star(`sol:Body${i}`)), { width: 640, height: 200, pad: 26 });
    placed.slice(1).forEach((point, i) => expect(point.x).toBeGreaterThan(placed[i].x));
    placed.forEach(point => {
      expect(point.x).toBeGreaterThanOrEqual(26);
      expect(point.x).toBeLessThanOrEqual(614);
      expect(point.y).toBeGreaterThanOrEqual(26);
      expect(point.y).toBeLessThanOrEqual(174);
    });
    expect(layoutStars([star("sol:Mars")], { width: 640 })[0].x).toBe(320);
  });

  it("기록이 많을수록 큰 별(상한 있음), 분류마다 색", () => {
    expect(starRadius(star("a", 8, 2))).toBeGreaterThan(starRadius(star("a", 1, 0)));
    expect(starRadius(star("a", 1000, 0))).toBe(5.5);
    const [sun, sirius] = layoutStars([star("sol:Sun"), star("stars:Sirius", 1, 0, "stars")]);
    expect(sun.color).not.toBe(sirius.color);
    expect(fieldStars("alice")).toEqual(fieldStars("alice"));
    expect(fieldStars("alice")).not.toEqual(fieldStars("bob"));
  });
});
