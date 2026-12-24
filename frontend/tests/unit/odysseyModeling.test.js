import { BoxGeometry, Group, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { earthRunway, runwayForward, runwayGround, runwayRight, runwayUp } from "../../src/data/odysseyAirports";
import { runwayAlignment, runwaySpawn } from "../../src/scene/odyssey/airportModel";
import { createHeightField, directionUv } from "../../src/scene/odyssey/terrain/planetNoise";
import { CABIN_VIEW, FLIGHT_VIEW, configureShipLayers, mountShipCockpit } from "../../src/scene/odyssey/shipLayers";

describe("Odyssey ship layers", () => {
  it("keeps the hull, wings and engine visible from both views and hides the enclosing fairing from the eye", () => {
    const frame = new Group();
    for (const name of ["Hull", "Cockpit_Canopy", "Wing_L", "Wing_R", "Engine_L", "Gear_Front"]) {
      const mesh = new Mesh(new BoxGeometry());
      mesh.name = name;
      frame.add(mesh);
    }
    const flight = new Group();
    const cockpit = new Group();
    flight.add(frame);
    configureShipLayers(frame);
    mountShipCockpit(flight, cockpit, "sparrow");
    expect(flight.getObjectByName("Ship_Cockpit")).toBe(cockpit);
    expect(cockpit.position.toArray()).toEqual([0, 0, 0]);
    for (const mesh of frame.children) {
      expect(mesh.layers.isEnabled(FLIGHT_VIEW)).toBe(true);
      expect(mesh.layers.isEnabled(CABIN_VIEW)).toBe(!["Cockpit_Canopy", "Gear_Front"].includes(mesh.name));
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  });
});

describe("Odyssey Earth runway", () => {
  const radius = 6371000;
  const up = new Vector3(...runwayUp);
  const forward = new Vector3(...runwayForward);
  const right = new Vector3(...runwayRight);
  const center = up.clone().multiplyScalar(radius + earthRunway.elevation);

  it("levels the terrain at both ends and keeps the default spawn within 50 m of the threshold", () => {
    const [u, v] = directionUv(...up.toArray());
    expect(u * 360 - 180).toBeCloseTo(earthRunway.longitude, 8);
    expect(v * 180 - 90).toBeCloseTo(earthRunway.latitude, 8);
    expect(forward.clone().cross(up).distanceTo(right)).toBeLessThan(1e-10);
    const field = createHeightField({ name: "Earth", radius: radius / 1000, category: "planet" });
    for (const end of [-1, 1]) {
      const point = center.clone().addScaledVector(forward, end * earthRunway.length / 2);
      const direction = point.clone().normalize();
      const terrain = field.heightAt(...direction.toArray(), 50);
      expect(runwayGround(...direction.toArray(), radius).weight).toBe(1);
      expect(point.length() - radius).toBeCloseTo(terrain, 5);
    }
    expect(runwaySpawn(radius).point.distanceTo(center.clone().addScaledVector(forward, -earthRunway.length / 2))).toBeLessThan(50);
    expect(runwayGround(...up.clone().negate().toArray(), radius)).toBeNull();
  });

  it("reports the reciprocal heading and left or right offset from the approached centerline", () => {
    const offset = center.clone().addScaledVector(right, 40);
    expect(runwayAlignment(offset, forward, radius)).toMatchObject({ heading: 150, headingError: 0, crossTrack: 40 });
    expect(runwayAlignment(offset, forward.clone().negate(), radius)).toMatchObject({ heading: 330, headingError: 0, crossTrack: -40 });
    expect(runwayAlignment(offset.addScaledVector(up, 5000), forward, radius)).toBeNull();
  });
});
