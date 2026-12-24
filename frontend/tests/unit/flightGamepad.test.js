import { describe, expect, it } from "vitest";
import { readFlightGamepad } from "../../src/scene/odyssey/flightGamepad";

function pad(pressed = []) {
  return { connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

describe("비행 패드", () => {
  it("오른쪽 스틱 누르기(11)는 시점 전환", () => {
    const r3 = readFlightGamepad([pad([11])]);
    expect(r3.view).toBe(true);
    expect(readFlightGamepad([pad([10])]).view).toBe(false);
  });
});
