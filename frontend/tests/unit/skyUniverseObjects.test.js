import { describe, expect, it } from "vitest";
import { SKY_CATEGORIES, SKY_OBJECTS } from "../../src/data/skyCatalog";
import { nebulae } from "../../src/data/universeCatalog";
import { isDefaultSkySatellite, isSkyObjectVisible, resetSkyVisibility, skyVisibility } from "../../src/scene/skyVisibility";
import { nebulaAngularRadius, nebulaReveal, SKY_MODEL_NEBULAE } from "../../src/scene/skyNebulaVolumes";

const byId = new Map(SKY_OBJECTS.map((object) => [object.id, object]));

describe("천구 '기타'의 유니버스 천체", () => {
  it("모형이 있는 성운은 모두 천구 목록에 있고 모형 표시를 단다", () => {
    // 굽힌 볼륨 목록은 Vite 가상 모듈에서 오므로 테스트 환경에서는 일부만 있다
    const modeled = nebulae.filter((nebula) => nebula.model);
    expect(modeled.length).toBeGreaterThan(0);
    expect(nebulae.every((nebula) => byId.get(nebula.id)?.category === "nebula")).toBe(true);
    for (const nebula of modeled) {
      expect(byId.get(nebula.id)?.category).toBe("nebula");
      expect(byId.get(nebula.id).model).toBe(nebula.model);
    }
  });

  it("은하·항성계·특수천체가 기타 분류로 들어오고 id가 겹치지 않는다", () => {
    const ids = SKY_OBJECTS.map((object) => object.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(byId.get("cosmic:m51")?.category).toBe("galaxy");
    expect(byId.has("cosmic:m31")).toBe(false); // 안드로메다는 기존 항목 하나
    expect(SKY_OBJECTS.some((object) => object.category === "system")).toBe(true);
    expect(SKY_OBJECTS.some((object) => object.category === "compact")).toBe(true);
    const other = SKY_CATEGORIES.filter((category) => category.other).map((category) => category.key);
    expect(other).toEqual(expect.arrayContaining(["system", "compact"]));
    for (const object of SKY_OBJECTS.filter((entry) => ["nebula", "galaxy", "system", "compact"].includes(entry.category))) {
      expect(Number.isFinite(object.raDeg) && Number.isFinite(object.dec)).toBe(true);
    }
  });

  it("새 분류는 처음에 숨겨진다", () => {
    resetSkyVisibility();
    expect(isSkyObjectVisible({ id: "cosmic:m51", category: "galaxy" })).toBe(false);
    expect(isSkyObjectVisible({ id: "system:tenpc:5", category: "system" })).toBe(false);
    expect(isSkyObjectVisible({ id: "compact:x", category: "compact" })).toBe(false);
  });
});

describe("천구 위성의 처음 표시", () => {
  it("유니버스 기본 프리셋에서 보이는 위성만 처음에 보인다", () => {
    expect(isDefaultSkySatellite({ category: "satellite", en: "Titan" })).toBe(true);
    expect(isDefaultSkySatellite({ category: "satellite", en: "Io" })).toBe(true);
    expect(isDefaultSkySatellite({ category: "comet", en: "Titan" })).toBe(false);
    expect(skyVisibility.categories.satellite).not.toBe(false);
  });
});

describe("천구 성운 모형", () => {
  it("오리온 복합체를 뺀 모형 성운을 다룬다", () => {
    expect(SKY_MODEL_NEBULAE.some((nebula) => nebula.id === "nebula:orion-complex")).toBe(false);
    expect(SKY_MODEL_NEBULAE.some((nebula) => nebula.id === "nebula:crab")).toBe(true);
  });

  it("시야가 성운 각지름에 견줄 만큼 좁을 때만 드러난다", () => {
    // 고리 성운 크기(0.29 pc, 790 pc)
    const radius = nebulaAngularRadius({ halfExtentPc: [0.24, 0.2, 0.29], distancePc: 790 });
    expect(radius).toBeGreaterThan(0.01);
    expect(radius).toBeLessThan(0.05);
    expect(nebulaReveal(radius, 60)).toBe(0);
    expect(nebulaReveal(radius, 2 * radius / 0.2)).toBe(1);
    const middle = nebulaReveal(radius, 2 * radius / 0.08);
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(1);
    expect(nebulaReveal(radius, 0)).toBe(0);
  });
});
