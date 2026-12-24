import { describe, expect, it } from "vitest";
import {
  HORIZON_LAYERS, HORIZON_SEGMENTS, hasHorizonTerrain, horizonProfile, horizonSilhouette, ridgeHeight,
} from "../../src/scene/skyHorizonTerrain";

const MARS = 3389500;

describe("지평선 능선", () => {
  it("지구를 뺀 관측 천체에만 세운다", () => {
    expect(hasHorizonTerrain("earth")).toBe(false);
    expect(hasHorizonTerrain(undefined)).toBe(false);
    for (const body of ["moon", "mars", "venus", "titan", "phobos", "pluto"]) expect(hasHorizonTerrain(body)).toBe(true);
  });

  it("같은 장소면 같은 능선, 다른 장소면 다른 능선", () => {
    const a = horizonProfile("mars", 4.5, 137.4, MARS);
    expect(horizonProfile("mars", 4.5, 137.4, MARS)[0].angles).toEqual(a[0].angles);
    expect(horizonProfile("mars", -14.6, 175.5, MARS)[0].angles).not.toEqual(a[0].angles);
  });

  it("능선은 지평선 위로 솟고, 방위에 따라 높낮이가 달라지며 한 바퀴가 이어진다", () => {
    const profile = horizonProfile("moon", 0, 0, 1737400);
    expect(profile).toHaveLength(HORIZON_LAYERS.length);
    for (const layer of profile) {
      expect(layer.angles).toHaveLength(HORIZON_SEGMENTS);
      const values = Array.from(layer.angles);
      expect(Math.min(...values)).toBeGreaterThan(0);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
      // 이음매: 마지막 칸과 첫 칸이 이웃 칸들만큼만 다르다
      const steps = values.slice(1).map((v, i) => Math.abs(v - values[i]));
      expect(Math.abs(values[0] - values.at(-1))).toBeLessThan(Math.max(...steps) * 1.5);
    }
    // 먼 산이 가까운 둔덕보다 평균적으로 높이 솟는다
    const mean = layer => layer.angles.reduce((a, b) => a + b, 0) / layer.angles.length;
    expect(mean(profile[0])).toBeGreaterThan(mean(profile.at(-1)));
  });

  it("작은 천체는 지평선이 가까워 능선도 가깝다", () => {
    const phobos = horizonProfile("phobos", 0, 0, 11100);
    const mars = horizonProfile("mars", 0, 0, MARS);
    expect(phobos.at(-1).distance).toBeLessThan(mars.at(-1).distance);
  });

  it("능선 높이는 보이는 각과 구의 휨을 함께 넣는다", () => {
    const distance = 5000;
    const height = ridgeHeight(distance, 1, MARS);
    // 눈높이 2 m에서 본 고도각이 1°가 되어야 한다
    const rise = height + 2 - distance ** 2 / (2 * MARS) - 2;
    expect(Math.atan((rise + 2) / distance) * 180 / Math.PI).toBeCloseTo(1, 2);
  });

  it("실루엣은 방위마다 가장 높이 솟은 능선을 고른다", () => {
    const profile = horizonProfile("titan", 10, -160, 2574700);
    const { angles, distances, heights } = horizonSilhouette(profile, 2574700);
    for (let i = 0; i < HORIZON_SEGMENTS; i += 37) {
      expect(angles[i]).toBe(Math.max(...profile.map(layer => layer.angles[i])));
      expect(profile.map(layer => Math.fround(layer.distance))).toContain(distances[i]);
      expect(heights[i]).toBeGreaterThanOrEqual(0);
    }
  });
});
