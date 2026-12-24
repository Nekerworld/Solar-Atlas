import { describe, expect, it } from "vitest";
import { labelRank, overlappingLabels } from "../../src/scene/labelDeclutter";

const item = (id, x, rank, distance = 0) => ({ id, x, y: 0, halfWidth: 20, halfHeight: 10, rank, distance });

describe("유니버스 이름표 겹침 정리", () => {
  it("겹치면 순위가 높은 이름표만 남기고, 떨어진 이름표는 건드리지 않는다", () => {
    expect([...overlappingLabels([item("위성", 10, 1), item("행성", 0, 4), item("먼 위성", 200, 1)])]).toEqual(["위성"]);
  });
  it("순위가 같으면 가까운 쪽을 남긴다", () => {
    expect([...overlappingLabels([item("뒤", 0, 1, .9), item("앞", 5, 1, .1)])]).toEqual(["뒤"]);
  });
  it("선택한 천체가 가장 먼저이고, 보이던 이름표가 숨은 같은 등급보다 앞선다", () => {
    expect(labelRank({ category: "moon" }, true, true)).toBeGreaterThan(labelRank({ category: "star" }, false, false));
    expect(labelRank({ category: "moon" }, false, false)).toBeGreaterThan(labelRank({ category: "moon" }, false, true));
    expect(labelRank({ category: "planet" }, false, true)).toBeGreaterThan(labelRank({ category: "moon", isMajorMoon: true }, false, false));
  });
});
