import { describe, expect, it } from "vitest";
import { Group, Mesh, MeshBasicMaterial, Scene, SphereGeometry, Sprite, SpriteMaterial } from "three";
import { circularSpeed, G, makeBody } from "../../src/data/sandbox/presets";
import { createPhysics } from "../../src/scene/sandbox/physics";
import { lagrangePoints, orbitElements } from "../../src/scene/sandbox/orbit";
import { extrapolate, keplerAdvance } from "../../src/scene/sandbox/extrapolate";
import { findLagrangeSnap, launchVelocity, orbitVelocity } from "../../src/scene/sandbox/placementMath";
import { formatGap, massText, periodText, rateLabel } from "../../src/scene/sandbox/format";
import { createCollisionTheater } from "../../src/scene/sandbox/collisionTheater";

const EARTH_RADIUS = 4.26e-5;
const EARTH_MASS = 3e-6;
const length = vector => Math.hypot(...vector);

describe("화면 앞당김(케플러)", () => {
  // 로슈 한계 안에서 위성들이 합쳐져 생긴 큰 위성: 약 3시간에 한 바퀴, 물리 한 스텝(약 2시간)보다 빠르다
  const mu = G * EARTH_MASS * 1.16;
  const r = [EARTH_RADIUS * 2.2, 0, 0];
  const v = [0, 0, Math.sqrt(mu / length(r)) * 1.05];

  it("궤도 요소(이심률·긴반지름)를 어느 위상에서나 그대로 지킨다", () => {
    const before = orbitElements({ position: r, velocity: v, mass: 0 }, { id: 0, position: [0, 0, 0], velocity: [0, 0, 0], mass: EARTH_MASS * 1.16 });
    for (let k = 1; k <= 20; k++) {
      const [r1, v1] = keplerAdvance(r, v, mu, k / 4096 / 10);
      const after = orbitElements({ position: r1, velocity: v1, mass: 0 }, { id: 0, position: [0, 0, 0], velocity: [0, 0, 0], mass: EARTH_MASS * 1.16 });
      expect(after.e).toBeCloseTo(before.e, 8);
      expect(after.a / before.a).toBeCloseTo(1, 8);
    }
  });

  it("원궤도는 해석해(각속도 n)대로 돈다", () => {
    const circular = [0, 0, Math.sqrt(mu / length(r))];
    const period = 2 * Math.PI * Math.sqrt(length(r) ** 3 / mu);
    const [r1] = keplerAdvance(r, circular, mu, period / 4);
    expect(r1[0] / length(r)).toBeCloseTo(0, 6);
    expect(r1[2] / length(r)).toBeCloseTo(1, 6);
  });

  it("묶이지 않은 궤도는 null(직선 앞당김으로 넘긴다)", () => {
    expect(keplerAdvance(r, [0, 0, Math.sqrt(2 * mu / length(r)) * 1.2], mu, 1e-4)).toBeNull();
  });

  it("앞당겨 그린 위성이 주천체 표면 안으로 들어가지 않는다", () => {
    const planet = makeBody(1, "planet", [0, 0, 0], [0, 0, 0], { mass: EARTH_MASS, radius: EARTH_RADIUS });
    // 표면 바로 밖에서 곧장 떨어지는 위성
    const moon = makeBody(2, "moon", [EARTH_RADIUS * 1.3, 0, 0], [-5, 0, 0.2], { radius: EARTH_RADIUS * 0.27 });
    const drawn = extrapolate([planet, moon], 2 / 4096).find(body => body.id === 2);
    expect(length(drawn.position)).toBeGreaterThanOrEqual(planet.radius + moon.radius - 1e-12);
  });
});

describe("배치 계산", () => {
  const sun = makeBody(1, "star");
  const jupiter = makeBody(2, "planet", [5.2, 0, 0], [0, 0, circularSpeed(1, 5.2)], { mass: 9.5e-4 });

  it("원궤도 속도는 기준 천체 둘레 원운동 속력이고, 역행이면 반대로 돈다", () => {
    const point = [1, 0, 0];
    const prograde = orbitVelocity(point, sun, 3e-6);
    const retrograde = orbitVelocity(point, sun, 3e-6, { retrograde: true });
    expect(length(prograde)).toBeCloseTo(circularSpeed(1 + 3e-6, 1), 10);
    expect(prograde[2]).toBeGreaterThan(0);
    expect(retrograde[2]).toBeLessThan(0);
  });

  it("발사 속도는 기준 천체 중심을 향하고 그 거리의 탈출 속력이다", () => {
    const velocity = launchVelocity([2, 0, 0], sun, 0);
    expect(velocity[0]).toBeLessThan(0);
    expect(Math.abs(velocity[2])).toBeLessThan(1e-12);
    expect(length(velocity)).toBeCloseTo(Math.sqrt(2 * G / 2), 10);
  });

  it("L4·L5 근처에 놓으면 그 점으로 스냅하고, 멀면 스냅하지 않는다", () => {
    const bodies = [sun, jupiter];
    const { points } = lagrangePoints(jupiter, sun);
    const near = points[3].map((value, axis) => value + (axis === 0 ? 0.05 : 0));
    const snap = findLagrangeSnap(near, sun, bodies, 1e-12);
    expect(snap.index).toBe(3);
    expect(snap.point).toEqual(points[3]);
    expect(findLagrangeSnap([0, 0, 3], sun, bodies, 1e-12)).toBeNull();
  });

  it("L4는 동반 천체보다 60° 앞, 같은 거리에 있다", () => {
    const { points } = lagrangePoints(jupiter, sun);
    expect(length(points[3])).toBeCloseTo(5.2, 3);
    const angle = Math.acos(points[3][0] / length(points[3]));
    expect(angle).toBeCloseTo(Math.PI / 3, 3);
  });
});

describe("표기", () => {
  it("질량·거리·주기·속도 배율을 알맞은 단위로 쓴다", () => {
    expect(massText(1)).toBe("1 M☉");
    expect(massText(9.546e-4)).toContain("목성질량");
    expect(massText(3.0035e-6)).toContain("지구질량");
    expect(formatGap(0.5)).toMatch(/km$/);
    expect(formatGap(5.2)).toBe("5.20 AU");
    expect(periodText(null)).toBe("—");
    expect(periodText(0.5)).toContain("일");
    expect(rateLabel(86400)).toBe("1일/s");
  });
});

describe("합체 사건과 충돌 연출", () => {
  it("합체 사건에 합쳐지기 전 두 천체와 상대 속도가 실린다", () => {
    const a = makeBody(1, "planet", [-0.0001, 0, 0], [20, 0, 0], { mass: 1e-3, radius: 0.0005 });
    const b = makeBody(2, "planet", [0.0001, 0, 0], [-20, 0, 0], { mass: 1e-4, radius: 0.0003 });
    const merge = createPhysics([a, b]).step("merge").find(event => event.impact?.parts);
    expect(merge.impact.parts.map(part => part.id)).toEqual([1, 2]);
    expect(merge.impact.parts[0].mass).toBeGreaterThan(merge.impact.parts[1].mass);
    // 처음 40 AU/yr에서 서로 끌어당기며 조금 더 빨라진 뒤 닿는다
    expect(length(merge.impact.relative)).toBeGreaterThan(40);
    expect(length(merge.impact.relative)).toBeLessThan(50);
  });

  function stage(kinds, gas = [false, false]) {
    const scene = new Scene();
    const item = kind => {
      const mesh = new Mesh(new SphereGeometry(1, 8, 4), new MeshBasicMaterial());
      const halo = new Sprite(new SpriteMaterial());
      scene.add(mesh, halo);
      return { mesh, halo, kind };
    };
    const materials = new Map([[1, item(kinds[0])], [2, item(kinds[1])], [3, item(kinds[0])]]);
    const theater = createCollisionTheater(scene, null);
    const staged = theater.start({
      mergedId: 3, mergedRadius: Math.cbrt(2),
      impact: { parts: [
        { id: 1, kind: kinds[0], radius: 1, mass: 1, gas: gas[0] },
        { id: 2, kind: kinds[1], radius: 1, mass: 0.5, gas: gas[1] },
      ], direction: [1, 0, 0], relative: [0, 0, 1], separation: 2 },
      flash: () => {},
    });
    return { theater, materials, staged, scene };
  }

  it("연출하는 동안 옛 천체를 붙잡고 합쳐진 천체는 숨기며, 끝나면 놓는다", () => {
    const { theater, materials } = stage(["planet", "moon"]);
    expect(theater.holds(1) && theater.holds(2)).toBe(true);
    materials.get(3).mesh.scale.setScalar(Math.cbrt(2));
    theater.update(0.5, materials);
    expect(materials.get(3).mesh.visible).toBe(false);
    for (const value of materials.get(2).mesh.position.toArray()) expect(Number.isFinite(value)).toBe(true);
    for (let i = 0; i < 40; i++) theater.update(0.1, materials);
    expect(theater.holds(1)).toBe(false);
  });

  it("일시정지(dt=0)면 연출도 멈춘다", () => {
    const { theater, materials } = stage(["planet", "planet"], [true, true]);
    for (let i = 0; i < 100; i++) theater.update(0, materials);
    expect(theater.holds(1)).toBe(true);
  });

  it("항성이 끼면 섬광을 연출 쪽에서 내고, 블랙홀·포획은 바로 합친다", () => {
    expect(stage(["star", "star"]).staged).toBe(true);
    expect(stage(["star", "planet"]).staged).toBe(true);
    expect(stage(["planet", "moon"]).staged).toBe(false);
    const theater = createCollisionTheater(new Group(), null);
    expect(theater.start({ mergedId: 3, mergedRadius: 1, impact: { parts: [{ id: 1, kind: "blackHole" }, { id: 2, kind: "star" }] } })).toBe(false);
    expect(theater.holds(1)).toBe(false);
  });

  it("항성끼리 합체(적색 신성)는 합쳐지는 순간 섬광을 한 번 낸다", () => {
    const { theater, materials } = stage(["star", "star"]);
    let flashes = 0;
    theater.dispose();
    theater.start({
      mergedId: 3, mergedRadius: Math.cbrt(2), flash: () => flashes++,
      impact: { parts: [{ id: 1, kind: "star", radius: 1, mass: 1 }, { id: 2, kind: "star", radius: 1, mass: 0.5 }], direction: [1, 0, 0], relative: [0, 0, 1], separation: 2 },
    });
    for (let i = 0; i < 90; i++) {
      materials.get(3).mesh.scale.setScalar(Math.cbrt(2));
      theater.update(0.1, materials);
    }
    expect(flashes).toBe(1);
  });
});
