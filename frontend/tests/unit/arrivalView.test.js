import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { arrivalOffset, screenRadius } from "../../src/scene/arrivalView";
import { calloutBox } from "../../src/utils/calloutBox";

describe("천체에 도착하는 방향", () => {
  const offset = new Vector3(4, 1.25, 4);

  it("어디에 있든 태양이 비추는 쪽에서 비스듬히 보고, 거리와 높이는 그대로다", () => {
    for (let turn = 0; turn < 12; turn++) {
      const at = new Vector3(Math.cos(turn * 0.55) * 300, 3, Math.sin(turn * 0.55) * 300);
      const view = arrivalOffset(at, offset);
      expect(view.length()).toBeCloseTo(offset.length(), 6);
      expect(view.y).toBe(1.25);
      const toSun = at.clone().negate().normalize();
      const phase = view.angleTo(toSun) * 180 / Math.PI;
      expect(phase).toBeGreaterThan(35);
      expect(phase).toBeLessThan(50);
    }
  });

  it("태양 자신은 원래 방향에서 본다", () => {
    expect(arrivalOffset(new Vector3(), offset).toArray()).toEqual([-4, 1.25, 4]);
  });
});

describe("콜아웃 자리", () => {
  const anchor = { x: 600, y: 460, width: 1200, height: 920 };

  it("원반 바깥에 놓고 선은 원반 가장자리에서 시작한다", () => {
    const radius = screenRadius(1, 5.8, 45, 920);
    const box = calloutBox({ ...anchor, radius });
    expect(box.left).toBeGreaterThan(600 + radius);
    expect(Math.hypot(box.dotX - 600, box.dotY - 460)).toBeCloseTo(radius, 5);
  });

  it("원반이 화면을 채우면 가운데 점 곁에 놓는다", () => {
    const box = calloutBox({ ...anchor, radius: Infinity });
    expect(box).toMatchObject({ left: 632, dotX: 600, dotY: 460 });
    expect(calloutBox({ ...anchor, x: 1100, radius: 0 }).left).toBe(1100 - 286 - 32);
  });

  it("끌어다 놓은 자리를 지킨다", () => {
    expect(calloutBox({ ...anchor, radius: 200 }, { left: 50, top: 80, height: 180 })).toMatchObject({ left: 50, top: 80 });
  });
});
