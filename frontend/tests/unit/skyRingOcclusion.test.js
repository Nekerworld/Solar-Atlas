import { describe, expect, it } from "vitest";
import { isEngineRingMaterial, occludedRingShader, occludeRingsBehindPlanets } from "../../src/scene/skyRingOcclusion";

const SOURCE = "uniform vec3 uPlanetCenter;\nvoid main() {\n  float opacity = 1.0;\n  if (opacity < 0.01) discard;\n  gl_FragColor = vec4(1.0);\n}";
const ringMaterial = () => ({
  uniforms: { uPlanetCenter: {}, uPlanetRadius: {}, uInnerRadius: {}, uOuterRadius: {} },
  fragmentShader: SOURCE, userData: {},
});

describe("occludedRingShader", () => {
  it("inserts the sphere test right after the opacity discard", () => {
    const shader = occludedRingShader(SOURCE);
    expect(shader.indexOf("atlasNear")).toBeGreaterThan(shader.indexOf("if (opacity < 0.01) discard;"));
    expect(shader.indexOf("atlasNear")).toBeLessThan(shader.indexOf("gl_FragColor"));
  });
  it("skips shaders without the anchor or already patched", () => {
    expect(occludedRingShader("void main() {}")).toBeNull();
    expect(occludedRingShader(occludedRingShader(SOURCE))).toBeNull();
  });
});

describe("occludeRingsBehindPlanets", () => {
  it("patches each ring material once and ignores other materials", () => {
    const ring = { material: ringMaterial() };
    const other = { material: { uniforms: {}, fragmentShader: SOURCE } };
    const saturn = { props: { rings: {} }, traverse: (fn) => [ring, other].forEach(fn) };
    const mars = { props: {}, traverse: () => { throw new Error("should not traverse"); } };
    expect(isEngineRingMaterial(ring.material)).toBe(true);
    expect(isEngineRingMaterial(other.material)).toBe(false);
    expect(occludeRingsBehindPlanets({ saturn, mars })).toBe(1);
    expect(ring.material.needsUpdate).toBe(true);
    expect(occludeRingsBehindPlanets({ saturn, mars })).toBe(0);
  });
});
