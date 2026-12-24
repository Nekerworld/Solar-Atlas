import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { descentDistance, descentPitch, FLIGHT_MOVES, placeDescent, placeMove } from "../../src/scene/universeFlight";

function lookingCamera(position, target = new Vector3()) {
  const camera = new PerspectiveCamera(50, 1.5, 50, 1e7);
  camera.position.copy(position);
  camera.lookAt(target);
  return camera;
}

describe("모드 전환 비행", () => {
  it("출발 자리에서 시작해 표면을 뚫지 않고 바로 위까지 내려간다", () => {
    expect(descentDistance(500, 10, 0)).toBeCloseTo(500);
    let previous = Infinity;
    for (let t = 0; t <= 1; t += .1) {
      const distance = descentDistance(500, 10, t);
      expect(distance).toBeLessThanOrEqual(previous);
      expect(distance).toBeGreaterThan(10);
      previous = distance;
    }
    // 이미 표면 가까이 있으면 위로 튀지 않는다
    expect(descentDistance(10.2, 10, 0)).toBeLessThan(11);
  });

  it("처음에는 천체를 똑바로 보고, 끝에는 지평선이 화면 안에 들어온다", () => {
    const start = new Vector3(0, 100, 400);
    const base = lookingCamera(start).quaternion.clone();
    const camera = lookingCamera(start);
    placeDescent(camera, { center: new Vector3(), radius: 10, start, base }, 0);
    expect(camera.position.distanceTo(start)).toBeCloseTo(0);
    expect(camera.quaternion.angleTo(base)).toBeCloseTo(0);
    placeDescent(camera, { center: new Vector3(), radius: 10, start, base }, 1);
    const horizon = Math.asin(10 / camera.position.length());
    const tilt = camera.quaternion.angleTo(base);
    expect(tilt).toBeCloseTo(descentPitch(camera.position.length(), 10, 1));
    expect(tilt - horizon).toBeLessThan(camera.fov * Math.PI / 360);
    expect(camera.near).toBeLessThan(camera.position.length() - 10);
  });

  it("짧은 움직임은 보던 천체를 화면 가운데에 두고 제자리에서 시작한다", () => {
    const target = new Vector3(5, 0, 0);
    const from = new Vector3(5, 30, 100);
    for (const move of Object.values(FLIGHT_MOVES)) {
      const camera = lookingCamera(from, target);
      const pose = { target, start: from.clone().sub(target), base: camera.quaternion.clone() };
      placeMove(camera, pose, move, 0);
      expect(camera.position.distanceTo(from)).toBeCloseTo(0);
      placeMove(camera, pose, move, 1);
      expect(camera.position.distanceTo(target)).toBeCloseTo(pose.start.length() * move.zoom);
      const sight = camera.getWorldDirection(new Vector3());
      expect(sight.angleTo(target.clone().sub(camera.position))).toBeLessThan(.001);
      if (move.lift) expect(camera.position.y / camera.position.distanceTo(target)).toBeGreaterThan(from.y / pose.start.length());
    }
  });
});
