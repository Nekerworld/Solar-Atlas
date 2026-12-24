import { existsSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import manifest from "../../src/data/chronicle/surfaceRegions.json";
import { buildLaunchPlan } from "../../src/scene/chronicle/paths";
import { createSurfaceRegions, regionAt } from "../../src/scene/chronicle/surfaceRegions";

describe("Chronicle regional surface imagery", () => {
  it.each([
    ["Earth", 28.562, -80.577],
    ["Earth", 45.92, 63.342],
    ["Earth", 5.236, -52.775],
    ["Earth", -39.26, 177.86],
    ["Moon", 0.674, 23.473],
    ["Moon", -89.8, -30],
    ["Mars", 18.44, 77.45],
    ["Venus", -5, 351],
  ])("maps the authored %s site at %s, %s", (body, lat, lon) => {
    expect(regionAt(body, lat, lon)).toBeDefined();
  });

  it("chooses the same map on each side of the antimeridian", () => {
    const west = regionAt("Earth", -39.26, -179.9);
    expect(west).toBeDefined();
    expect(regionAt("Earth", -39.26, 179.9)).toBe(west);
  });

  it("covers catalogued stage coordinates with shipped maps", () => {
    const covered = (body, point, id) => {
      if (point) expect(regionAt(body, ...point), `${id}: ${body} ${point.join(",")}`).toBeDefined();
    };
    for (const { id, stage } of missions) {
      if (!stage) continue;
      covered("Earth", stage.launch?.site, id);
      covered("Earth", stage.launch?.reentry?.landing, id);
      for (const part of stage.launch ? buildLaunchPlan(stage, id).spent : []) {
        for (const item of part.items) covered("Earth", item.target, id);
      }
      covered("Earth", stage.cislunar?.launchSite, id);
      if (stage.cislunar?.splashdown) covered("Earth", stage.cislunar.splashSite ?? [-15, -165], id);
      covered("Moon", stage.cislunar?.landingSite, id);
      if (stage.synthetic?.landing) covered(stage.synthetic.to, stage.synthetic.site, id);
      for (const window of stage.windows ?? []) if (!window.entryOnly) covered(window.target, window.site, id); // 대기에서 끝나는 구간은 지표가 보이지 않는다
    }
    for (const [body, regions] of Object.entries(manifest)) {
      for (const { id } of regions) {
        const folder = id === "canaveral" ? "earth/canaveral" : "regions/" + id;
        for (const layer of body === "Earth" ? ["day", "night"] : ["day"]) {
          expect(existsSync(new URL(`../../public/assets/chronicle/${folder}/${layer}.jpg`, import.meta.url)), folder + "/" + layer).toBe(true);
        }
      }
    }
  });

  it("keeps the global map until nearby textures load, and makes no requests far away", () => {
    const day = { image: {} };
    const night = { image: {} };
    const localDay = {};
    const localNight = {};
    const texture = vi.fn(path => path.endsWith("day.jpg") ? localDay : localNight);
    const regions = createSurfaceRegions("Earth", texture, day, night);
    const lat = 45.92 * Math.PI / 180;
    const lon = 63.342 * Math.PI / 180;
    const camera = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    expect(regions.update(camera.clone().multiplyScalar(3), 1)).toBe(false);
    expect(texture).not.toHaveBeenCalled();
    expect(regions.update(camera, 1)).toBe(false);
    expect(regions.uniforms.regionStrength.value).toBe(0);
    localDay.image = {};
    localNight.image = {};
    expect(regions.update(camera, 1)).toBe(true);
    expect(regions.uniforms.regionDay.value).toBe(localDay);
    expect(regions.uniforms.regionNight.value).toBe(localNight);
    expect(texture).toHaveBeenCalledTimes(2);
  });
});
