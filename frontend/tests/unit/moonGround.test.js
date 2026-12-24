import { MeshStandardMaterial, PerspectiveCamera, ShaderLib, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createMoonGround, dustStrength, KNOWN_CRATERS } from "../../src/scene/chronicle/moonGround";
import { MOON_R } from "../../src/scene/chronicle/paths";

const DEG = Math.PI / 180;
const moon = new Vector3(384, 0, 0);
const at = (lat, lon) => new Vector3(Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG)).multiplyScalar(MOON_R).add(moon);

function place(ground, metres) {
  const camera = new PerspectiveCamera(42, 1.5, 1e-6, 1e8);
  const up = at(0, 0).sub(moon).normalize();
  camera.position.copy(at(0, 0)).addScaledVector(up, metres * 1e-6);
  ground.reset();
  ground.update({ at, site: [0, 0], moon, camera, sun: new Vector3(1, 1, 0).normalize(), width: 900, height: 600, parts: [[at(0, 0), at(0, 0), 1]] });
  return ground;
}

describe("달 착륙지 땅", () => {
  it("가까이에서만 그리고 카메라 자리를 미터로 넘긴다", () => {
    const ground = place(createMoonGround(KNOWN_CRATERS["apollo-11"]), 25);
    expect(ground.uniforms.mgFade.value).toBe(1);
    expect(ground.uniforms.mgCamera.value.z).toBeCloseTo(25, 3);
    expect(ground.uniforms.mgSun.value.y).toBeCloseTo(Math.SQRT1_2, 6);
    expect(ground.shadowed).toBe(true);
    expect(place(ground, 50000).uniforms.mgFade.value).toBe(0);
  });

  it("리틀 웨스트를 착륙선 동쪽 60 m에 지름 30 m로 둔다", () => {
    const { mgKnown } = createMoonGround(KNOWN_CRATERS["apollo-11"]).uniforms;
    expect(mgKnown.value[0].toArray().slice(0, 3)).toEqual([60, 0, 15]);
  });

  it("먼지는 30 m 아래에서 생기고 엔진을 끄면 곧 사라진다", () => {
    expect(dustStrength({ height: 35, burning: true })).toBe(0);
    expect(dustStrength({ height: 12, burning: true })).toBeGreaterThan(0.5);
    expect(dustStrength({ height: 0, burning: false, sinceCutoff: 1 })).toBe(0);
    expect(dustStrength({ height: 0, burning: false, sinceCutoff: -5 })).toBe(0);
  });

  it("셰이더의 끼울 자리가 모두 있다", () => {
    const material = new MeshStandardMaterial();
    createMoonGround().patch(material);
    const shader = { uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader);
    for (const mark of ["mgAt = vec2(0.0)", "mgCraters(mgAt", "float shade = 0.0"]) expect(shader.fragmentShader).toContain(mark);
  });
});
