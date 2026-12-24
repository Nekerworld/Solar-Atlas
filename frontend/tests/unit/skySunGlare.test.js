import { describe, expect, it } from "vitest";
import { angularRadiusDeg, occludedGlareShader } from "../../src/scene/skySunGlare";

describe("모행성에 가린 태양 눈부심", () => {
  it("달에서 본 지구의 각반지름은 약 1도다", () => {
    expect(angularRadiusDeg(6.371e6, 3.84e8)).toBeCloseTo(.95, 2);
    expect(angularRadiusDeg(6.371e6, 1e6)).toBe(0);
    expect(angularRadiusDeg(undefined, 3.84e8)).toBe(0);
  });
  it("눈부심을 계산하기 전에 원반을 버리고, 한 번만 넣는다", () => {
    const source = "void main() {\n  float centreDeg = angleDeg(dir, uSunDir);\n}";
    const shaded = occludedGlareShader(source);
    expect(shaded.indexOf("discard")).toBeLessThan(shaded.indexOf("float centreDeg"));
    expect(shaded).toContain("uniform vec4 atlasGlareOccluder");
    expect(occludedGlareShader(shaded)).toBeNull();
    expect(occludedGlareShader("void main() {}")).toBeNull();
  });
  it("쓰고 있는 천구 엔진의 셰이더에 넣을 자리가 있다", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("public/sky/entry.js", "utf8")).toContain("float centreDeg = angleDeg(dir, uSunDir);");
  });
});
