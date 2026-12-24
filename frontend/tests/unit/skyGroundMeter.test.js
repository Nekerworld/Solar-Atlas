import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { GROUND_METER_MIN_FRACTION, groundClassifier, groundMeterPixels } from "../../src/scene/skyGroundMeter";

describe("groundMeterPixels", () => {
  it("fills sky cells with the ground mean and keeps ground cells", () => {
    const pixels = new Float32Array([0, 0, 0, 1, 2, 4, 6, 1, 4, 8, 10, 1, 0, 0, 0, 1]);
    const result = groundMeterPixels(pixels, i => i === 1 || i === 2);
    expect(Array.from(result)).toEqual([3, 6, 8, 1, 2, 4, 6, 1, 4, 8, 10, 1, 3, 6, 8, 1]);
    expect(result).toBeInstanceOf(Float32Array);
  });
  it("returns null when too little ground is in view", () => {
    const pixels = new Uint8Array(4 * 100);
    const grounds = Math.floor(GROUND_METER_MIN_FRACTION * 100) - 1;
    expect(groundMeterPixels(pixels, i => i < grounds)).toBeNull();
    expect(groundMeterPixels(pixels, () => false)).toBeNull();
  });
});

describe("groundClassifier", () => {
  it("marks the lower half as ground when looking at the horizon", () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.lookAt(0, 0, -1);
    const isGround = groundClassifier(THREE, camera, new THREE.Vector3(0, 1, 0), 4);
    expect([0, 1, 2, 3, 4, 5, 6, 7].every(isGround)).toBe(true); // 아래 두 줄
    expect([8, 9, 10, 11, 12, 13, 14, 15].some(isGround)).toBe(false); // 위 두 줄
  });
});
