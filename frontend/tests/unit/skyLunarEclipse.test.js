import { describe, expect, it } from "vitest";
import { eclipsedShader, lunarShadow } from "../../src/scene/skyLunarEclipse";

const AU = 1.496e11;
const base = { sun: [0, 0, 0], earth: [AU, 0, 0], sunRadius: 6.957e8, earthRadius: 6.371e6, moonRadius: 1.7374e6 };
const at = (offset, along = 3.84e8) => lunarShadow({ ...base, moon: [AU + along, offset, 0] });

describe("월식 그림자", () => {
  it("본그림자는 달의 약 2.7배, 반그림자는 약 4.7배다", () => {
    const shadow = at(0);
    expect(shadow.umbra / base.moonRadius).toBeCloseTo(2.7, 1);
    expect(shadow.penumbra / base.moonRadius).toBeCloseTo(4.76, 1);
    expect(shadow.covered).toBe(1);
  });
  it("부분월식이면 일부만 덮고, 그림자 밖이나 태양 쪽이면 없다", () => {
    expect(at(4.7e6).covered).toBeCloseTo(.5, 1);
    expect(at(2e7)).toBeNull();
    expect(at(0, -3.84e8)).toBeNull();
  });
  it("출력 직전에 한 번만 넣고, 넣을 자리가 없으면 그대로 둔다", () => {
    const source = "varying vec3 vViewPosition;\nvoid main() {\n  #include <opaque_fragment>\n}";
    const shaded = eclipsedShader(source);
    expect(shaded.indexOf("outgoingLight *=")).toBeLessThan(shaded.indexOf("#include <opaque_fragment>"));
    expect(eclipsedShader(shaded)).toBeNull();
    expect(eclipsedShader("void main() {}")).toBeNull();
  });
});
