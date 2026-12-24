import { observedStellarOrbits } from "../../src/data/observedStellarOrbits";
import { buildStellarOrbits, updateStellarOrbits } from "../../src/scene/stellarOrbits";
import { SolarScene } from "../../src/scene/solarScene";
import { canExploreStellarSystem, STELLAR_ENTRY_PC, stellarComponents, StellarSystemLayer } from "../../src/scene/stellarSystemLayer";
import { ANDROMEDA_ID, DOUBLE_CLUSTER_ID, doubleClusterSeparation, galacticLandmarks, landmarkVisible, ORION_ARM_ID, resolveDoubleClusterSelection } from "../../src/scene/galacticLandmarks";
import { interstellarZoomDistance, interstellarZoomPosition } from "../../src/scene/zoomScale";
import { galacticToRenderPosition, GALACTIC_CENTER, GALACTIC_NORTH, SOLAR_GALACTOCENTRIC_RADIUS_PC } from "../../src/scene/milkyWay";
import { Vector3 } from "three";
import { NearbyLayer } from "../../src/scene/nearbyLayer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { modeStatus } from "../../src/data/modePreparation";
import { finishUniverseReturn, openGround, openOdyssey, openPlanner, openSolar, universeNavigationLocked, viewMode, viewTransition } from "../../src/data/viewMode";
import { store, focusBody, setSimulationSpeed, toggleSimulationPause, universeCatalog } from "../../src/data/store";
import { addedNearbyStars, clusters, constellationStars, KM_PER_PC, equatorialPosition, findNearbySystems, galacticCepheids, nearbySystems, NEARBY_SPACE_ID, SOLAR_SYSTEM_ID } from "../../src/data/universeCatalog";

it("registers the requested clusters and unique searchable targets within the per-cluster cap", () => {
  // 백엔드 시드(catalog/sqlite/clusters.json)의 성단 수
  expect(clusters).toHaveLength(125);
  expect(clusters.filter(cluster => cluster.labelTier === "main")).toHaveLength(13);
  const fullGaiaCounts = new Map([["cluster:m13", 14484], ["cluster:m22", 8451], ["cluster:omega-cen", 72932]]);
  for (const cluster of clusters) {
    // NGC 1981은 시드에 Gaia 구성원이 비어 있다(데이터 보강 전까지 예외)
    if (cluster.id !== "cluster:ngc-1981") expect(cluster.members.length, cluster.id).toBeGreaterThan(0);
    if (fullGaiaCounts.has(cluster.id)) {
      expect(cluster.members).toHaveLength(fullGaiaCounts.get(cluster.id));
      const lastMember = cluster.members.at(-1);
      expect(findNearbySystems(lastMember.fullLabel)[0]).toBe(lastMember);
    } else {
      expect(cluster.members.length).toBeLessThanOrEqual(5000);
    }
  }
  expect(findNearbySystems("이중성단").filter(system => system.kind === "cluster").slice(0, 2)
    .map(system => system.id).sort()).toEqual(["cluster:ngc-869", "cluster:ngc-884"]);
  expect(findNearbySystems("R136")[0].parentId).toBe("galaxy:lmc");
  expect(findNearbySystems("M54")[0].parentId).toBe("galaxy:sagittarius-dwarf");
  // 같은 이름의 원뿔 성운(nebula:ngc2264)도 검색되므로 성단을 골라 쓴다
  const christmasTree = findNearbySystems("NGC 2264").find(system => system.kind === "cluster");
  const estimated = christmasTree.members.filter(member => member.distanceReference === "modelled-cluster-depth");
  expect(estimated).toHaveLength(144);
  expect(new Set(estimated.map(member => member.distancePc)).size).toBeGreaterThan(130);
  expect(christmasTree.members.filter(member => member.distanceReference === "Gaia parallax")).toHaveLength(80);
  const members = clusters.flatMap(cluster => cluster.members);
  expect(members).toHaveLength(144198);
  expect(new Set(members.map(member => member.id)).size).toBe(members.length);
  expect(members.every(member => member.positionPc.every(Number.isFinite) && canExploreStellarSystem(member))).toBe(true);
  expect(findNearbySystems("M45")[0]).toBe(clusters.find(cluster => cluster.id === "cluster:pleiades"));
  const atlas = findNearbySystems("HIP 17847")[0];
  expect(atlas.components).toHaveLength(2);
  expect(atlas.labelName).toBe(atlas.displayName);
  expect(atlas.fullLabel).toContain("HIP 17847");
  const comaBinary = findNearbySystems("HIP 60351")[0];
  expect(comaBinary.labelName).toBe("12 Com");
  expect(stellarComponents(comaBinary).map(component => component.color)).toEqual([0xffd58d, 0xe6efff]);
  expect(findNearbySystems("Gaia 4008342726516877312")[0]).toBe(comaBinary);
  for (const cluster of clusters) {
    const gaiaMembers = cluster.members.filter(member => member.fullLabel.startsWith("Gaia "));
    expect(new Set(gaiaMembers.map(member => member.labelName)).size).toBe(gaiaMembers.length);
    const ids = gaiaMembers.map(member => member.fullLabel.slice(5));
    const countsBySuffixLength = new Map();
    for (const [index, member] of gaiaMembers.entries()) {
      const suffix = member.labelName.replace(/^Gaia …?/, "");
      expect(suffix.length).toBeGreaterThanOrEqual(6);
      expect(ids[index].endsWith(suffix)).toBe(true);
      if (suffix.length > 6) {
        const length = suffix.length - 1;
        if (!countsBySuffixLength.has(length)) {
          const counts = new Map();
          for (const id of ids) {
            const key = id.slice(-length);
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }
          countsBySuffixLength.set(length, counts);
        }
        expect(countsBySuffixLength.get(length).get(suffix.slice(1))).toBeGreaterThan(1);
      }
    }
    const member = gaiaMembers[0];
    if (member) {
      expect(findNearbySystems(member.fullLabel)[0]).toBe(member);
      expect(findNearbySystems(ids[0])[0]).toBe(member);
    }
  }
});

beforeEach(() => {
  store.universe.spaceId = SOLAR_SYSTEM_ID;
  store.userSettings.timeSpeedModifier = 0.25;
});

describe("Universe navigation boundaries", () => {
  it("preserves the existing solar hierarchy behind namespaced IDs", () => {
    expect(universeCatalog.get("sol:Sun").parentId).toBe(SOLAR_SYSTEM_ID);
    expect(universeCatalog.get("sol:Earth").parentId).toBe("sol:Sun");
    expect(universeCatalog.get("sol:Moon").parentId).toBe("sol:Earth");
    expect(universeCatalog.get(nearbySystems[1].id).parentId).toBe("galaxy:milky-way");
  });

  it("preserves physical distances in the equatorial rendering frame", () => {
    expect(equatorialPosition(0, 0, 2)[0]).toBe(2);
    expect(equatorialPosition(90, 0, 2)[2]).toBeCloseTo(-2);
    expect(Math.hypot(...nearbySystems[1].positionPc)).toBeCloseTo(1000 / nearbySystems[1].parallaxMas);
  });

  it("keeps nearby speed independent and routes legacy solar focus back to the solar layer", () => {
    store.universe.spaceId = NEARBY_SPACE_ID;
    setSimulationSpeed(0.75);
    toggleSimulationPause();
    expect(store.universe.nearbySpeed).toBe(0);
    toggleSimulationPause();
    expect(store.universe.nearbySpeed).toBe(0.75);
    expect(store.userSettings.timeSpeedModifier).toBe(0.25);
    focusBody("Earth");
    expect(store.universe.spaceId).toBe(SOLAR_SYSTEM_ID);
    expect(store.userSettings.focusedBody).toBe("Earth");
  });
});

describe("Nearby catalog", () => {
  it("provides 150 distinct observed systems in addition to the Solar System", () => {
    const observed = nearbySystems.slice(1);
    expect(observed).toHaveLength(150);
    expect(new Set(observed.map(system => system.id)).size).toBe(150);
    for (const system of observed) {
      expect(Math.hypot(...system.positionPc)).toBeGreaterThan(0);
      expect(Math.hypot(...system.positionPc)).toBeLessThanOrEqual(10);
    }
  });

  it("finds Korean names, identifiers and aliases without duplicating multiple systems", () => {
    expect(findNearbySystems("알파 센타우리")[0].id).toBe("system:alpha-centauri");
    expect(findNearbySystems("Proxima Centauri")[0].id).toBe("system:alpha-centauri");
    expect(findNearbySystems("HIP 32349")[0].displayName).toBe("시리우스");
  });
});

describe("Mode transitions from interstellar space", () => {
  it.each([
    ["ground", openGround],
    ["planner", openPlanner],
    ["odyssey", openOdyssey],
  ])("preserves the Universe scope when switching to %s and locks it through the return", (mode, open) => {
    const previousStatus = modeStatus[mode];
    modeStatus[mode] = "ready";
    store.universe.spaceId = NEARBY_SPACE_ID;
    try {
      open();
      expect(viewMode.value).toBe(mode);
      expect(viewTransition.from).toBe("solar");
      expect(universeNavigationLocked.value).toBe(true);
      openSolar();
      expect(universeNavigationLocked.value).toBe(true);
      finishUniverseReturn(viewTransition.id - 1);
      expect(universeNavigationLocked.value).toBe(true);
      finishUniverseReturn(viewTransition.id);
      expect(universeNavigationLocked.value).toBe(false);
      expect(store.universe.spaceId).toBe(NEARBY_SPACE_ID);
    } finally {
      openSolar();
      finishUniverseReturn(viewTransition.id);
      modeStatus[mode] = previousStatus;
    }
  });
});

it("batches the full nearby catalog and bounds the labels while the camera moves", () => {
  const makeElement = () => ({
    style: { setProperty(name, value) { this[name] = value; } }, classList: { toggle() {} }, dataset: {},
    append() {}, replaceChildren() {}, setAttribute() {}, remove() {},
    listeners: {}, addEventListener(type, handler) { this.listeners[type] = handler; }, removeEventListener() {},
    getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
  });
  const document = { createElement: makeElement, addEventListener() {}, removeEventListener() {} };
  const canvas = { ...makeElement(), ownerDocument: document };
  vi.stubGlobal("document", document);
  const select = vi.fn((id, options) => layer.focus(id, options));
  const layer = new NearbyLayer(canvas, makeElement(), select);
  try {
    layer.enter(new Vector3(0, 0, 1), 0.001);
    layer.setZoom(1 / 4);
    const samples = [];
    for (let frame = 0; frame < 180; frame++) {
      const angle = frame * Math.PI / 90;
      layer.camera.position.set(14 * Math.sin(angle), 0, 14 * Math.cos(angle));
      const started = performance.now();
      layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
      samples.push(performance.now() - started);
    }
    expect(layer.points.geometry.getAttribute("position").count).toBe(550);
    expect(layer.cepheidPoints.geometry.getAttribute("position").count).toBe(600);
    expect(layer.selectedOrbit.visible).toBe(true);
    const updateSolarOrbit = show => layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true, 0, show);
    const fullyShown = layer.selectedOrbit.material.opacity;
    updateSolarOrbit(false);
    expect(layer.selectedOrbit.visible).toBe(true);
    const fadingOpacity = layer.selectedOrbit.material.opacity;
    expect(fadingOpacity).toBeGreaterThan(0);
    expect(fadingOpacity).toBeLessThan(fullyShown);
    updateSolarOrbit(true);
    expect(layer.selectedOrbit.material.opacity).toBeCloseTo(fullyShown);
    for (let frame = 0; frame < 15; frame++) updateSolarOrbit(false);
    expect(layer.selectedOrbit.visible).toBe(false);
    expect(layer.selectedOrbit.material.opacity).toBe(0);
    updateSolarOrbit(true);
    expect(layer.selectedOrbit.visible).toBe(true);
    expect(layer.selectedOrbit.material.opacity).toBeGreaterThan(0);
    expect(layer.selectedOrbit.material.opacity).toBeLessThan(fullyShown);
    for (let frame = 0; frame < 15; frame++) updateSolarOrbit(true);
    expect(layer.selectedOrbit.material.opacity).toBeCloseTo(fullyShown);
    const origin = layer.positionAtTime(layer.byId.get(SOLAR_SYSTEM_ID), new Vector3());
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true, 2);
    const moved = layer.positionAtTime(layer.byId.get(SOLAR_SYSTEM_ID), new Vector3());
    expect(moved.distanceTo(origin)).toBeGreaterThan(100);
    expect(layer.controls.target.distanceTo(moved)).toBeLessThan(0.01);
    expect(moved.distanceTo(GALACTIC_CENTER)).toBeCloseTo(origin.distanceTo(GALACTIC_CENTER));
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true, 2);
    expect(layer.positionAtTime(layer.byId.get(SOLAR_SYSTEM_ID), new Vector3()).equals(moved)).toBe(true);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.rotatingGalaxy.children).toEqual(expect.arrayContaining([
      layer.points, layer.cepheidPoints, layer.constellationPoints,
    ]));
    expect(layer.galacticClouds.find(cloud => cloud.name === "core").visible).toBe(true);
    // 성운에 묶인 별(boundNebulaId)은 성운 쪽에서 그리므로 별자리 점에서는 뺀다
    expect(layer.constellationPoints.geometry.getAttribute("position").count).toBe(constellationStars.filter(star => !star.boundNebulaId).length);
    const betelgeuse = findNearbySystems("HIP 27989")[0];
    expect(betelgeuse.id).toBe("star:hip:27989");
    expect(canExploreStellarSystem(betelgeuse)).toBe(true);
    const betelgeuseTarget = layer.byId.get(betelgeuse.id);
    expect(layer.positionAtTime(betelgeuseTarget, new Vector3()).distanceTo(betelgeuseTarget.position)).toBeLessThan(1e-6);
    layer.updateSelectedOrbit(betelgeuseTarget, true, 500, 1920, 1080);
    expect(layer.orbitTargetId).toBe(betelgeuse.id);
    expect(layer.selectedOrbit.visible).toBe(true);
    expect(findNearbySystems("HIP 32349")[0].name).toBe("Sirius");
    expect(findNearbySystems("HIP 20205")[0].clusterId).toBe("cluster:hyades");
    expect(layer.labels.length).toBeLessThanOrEqual(64);
    expect(layer.labels.filter(label => label.wanted).length).toBeLessThanOrEqual(32);
    expect(layer.labels.filter(label => !label.button.hidden).length).toBeGreaterThan(12);
    expect(layer.labels.some(label => label.id === SOLAR_SYSTEM_ID && !label.button.hidden)).toBe(true);
    expect(layer.pick(960, 540)).toBe(SOLAR_SYSTEM_ID);
    const otherId = layer.visibleStars.find(star => star.system.kind === "system" && star.system.id !== SOLAR_SYSTEM_ID).system.id;
    const farStar = layer.visibleStars.filter(star => star.system.catalog === "Gaia DR3")
      .sort((a, b) => b.focusDistance - a.focusDistance)[0];
    const originalDistance = farStar.focusDistance;
    layer.update(1 / 60, 1920, 1080, farStar.system.id, true);
    expect(farStar.focusDistance).toBe(0);
    expect(originalDistance).toBeGreaterThan(8);
    expect(layer.labels.some(label => !label.button.hidden && label.id === farStar.system.id)).toBe(true);
    layer.update(1 / 60, 1920, 1080, otherId, false);
    const visibleCaptions = () => layer.labels
      .filter(label => label.wanted && !label.button.hidden && !label.caption.hidden)
      .map(label => label.id);
    expect(visibleCaptions()).toEqual([otherId]);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, false);
    expect(visibleCaptions()).toEqual([SOLAR_SYSTEM_ID]);
    layer.setZoom(0.31);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    const solarPreview = layer.previews.find(preview => preview.id === SOLAR_SYSTEM_ID);
    expect(solarPreview.opacity).toBeGreaterThan(0);
    expect(solarPreview.opacity).toBeLessThan(1);
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    // 갈색왜성·백색왜성(compact) 미리보기는 이 거리에서도 희미하게 남는다(특수천체 표시) → 항성계 미리보기만 따진다
    expect(layer.previews.filter(preview => !preview.id?.startsWith("compact:")).every(preview => preview.button.hidden)).toBe(true);
    layer.setZoom(0.285);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(solarPreview.opacity).toBeGreaterThan(0);
    expect(solarPreview.opacity).toBeLessThan(0.5);
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(Number(solarPreview.button.style.opacity)).toBeCloseTo(0.5);
    const solarMarker = layer.labels.find(label => label.id === SOLAR_SYSTEM_ID && !label.button.hidden);
    expect(Number(solarMarker.button.style["--marker-dot-opacity"])).toBeCloseTo(0.5);
    layer.setZoom(interstellarZoomPosition(100, 0.001));
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    const localArm = layer.galacticClouds.find(cloud => cloud.name === "local");
    expect(layer.rotatingGalaxy.children).toContain(localArm);
    expect(layer.points.visible).toBe(true);
    expect(layer.points.material.opacity).toBeGreaterThan(0);
    expect(localArm.material.opacity).toBeGreaterThan(0);
    expect(layer.backdropFade).toBeGreaterThan(0);
    expect(layer.backdropFade).toBeLessThan(1);

    const distanceBeforeScroll = layer.controls.getDistance();
    layer.scrollZoom({ deltaY: 100, deltaMode: 0 });
    const wheelGoal = layer.scrollZoom({ deltaY: 100, deltaMode: 0 });
    expect(Math.log(wheelGoal / distanceBeforeScroll)).toBeCloseTo(0.54 / 1.7);
    expect(layer.controls.getDistance()).toBeCloseTo(wheelGoal);
    expect(layer.zoomDestination).toBeNull();
    for (let frame = 0; frame < 20; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.controls.getDistance()).toBeCloseTo(wheelGoal);

    layer.setZoom(1 / 4);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    const nearDirection = layer.camera.position.clone().sub(layer.controls.target).normalize();
    layer.setCameraDistance(65);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    const fadingSolarLabel = layer.labels.find(label => !label.button.hidden && label.id === SOLAR_SYSTEM_ID);
    expect(Number(fadingSolarLabel.button.style.opacity)).toBeGreaterThan(0);
    expect(Number(fadingSolarLabel.button.style.opacity)).toBeLessThan(1);
    layer.setCameraDistance(90);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(visibleCaptions()).not.toContain(SOLAR_SYSTEM_ID);
    layer.setZoom(2 / 4);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.scaleLevel).toBe("local-arm");
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(visibleCaptions()).not.toContain(SOLAR_SYSTEM_ID);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, false);
    expect(visibleCaptions()).toEqual([]);
    expect(layer.orbitTargetId).toBe(SOLAR_SYSTEM_ID);
    expect(layer.selectedOrbit.visible).toBe(true);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, ORION_ARM_ID, true);
    expect(layer.controls.target.distanceTo(layer.byId.get(ORION_ARM_ID).position)).toBeLessThan(0.01);
    expect(layer.selectedOrbit.visible).toBe(false);
    expect(visibleCaptions()).not.toContain(SOLAR_SYSTEM_ID);
    expect(layer.galacticClouds.map(cloud => cloud.name)).toContain("local");
    expect(layer.points.visible).toBe(false);
    layer.setZoom(0, true, ORION_ARM_ID);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, ORION_ARM_ID, true);
    expect(layer.scaleLevel).toBe("local-arm");
    expect(layer.controls.getDistance()).toBeCloseTo(90);
    layer.scrollZoom({ deltaY: -1000, deltaMode: 0 }, ORION_ARM_ID);
    expect(layer.controls.getDistance()).toBeCloseTo(90);
    layer.setZoom(0, false, SOLAR_SYSTEM_ID);
    expect(layer.controls.getDistance()).toBeCloseTo(0.001);
    layer.setZoom(3 / 4);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.scaleLevel).toBe("galaxy");
    expect(layer.controls.target.distanceTo(layer.byId.get(SOLAR_SYSTEM_ID).position)).toBeLessThan(0.01);
    expect(layer.galacticClouds).toHaveLength(8);
    expect(visibleCaptions()).toContain("galaxy:milky-way");
    expect(visibleCaptions()).toContain(ORION_ARM_ID);
    expect(visibleCaptions().every(id => id === "galaxy:milky-way" || id.startsWith("arm:") ||
      (id.startsWith("cluster:") && layer.byId.get(id).system.labelTier === "main"))).toBe(true);
    layer.update(1 / 60, 1227, 631, SOLAR_SYSTEM_ID, true);
    const armLabels = layer.labels.filter(label => !label.button.hidden && label.id.startsWith("arm:"));
    const captionBounds = armLabels.map(({ id, caption }) => {
      const star = layer.byId.get(id);
      const [offsetX, offsetY] = caption.style.translate.split(" ").map(Number.parseFloat);
      return { x: Math.round(star.x) + 8 + offsetX, y: Math.round(star.y) - 10 + offsetY,
        width: star.system.displayName.length * 13 + 12 };
    });
    expect(armLabels.length).toBeGreaterThan(1);
    for (const [index, a] of captionBounds.entries()) {
      for (const b of captionBounds.slice(index + 1)) {
        expect(a.x + a.width + 8 <= b.x || b.x + b.width + 8 <= a.x || Math.abs(a.y - b.y) >= 30).toBe(true);
      }
    }
    // 세부 팔(백조자리 팔)은 자기 강조 구름이 없다: 강조 확인은 주요 팔로 한다
    const [firstArm, secondArm] = armLabels.filter(label => !layer.byId.get(label.id).system.detailArm);
    expect(galacticLandmarks.filter(object => object.detailArm).map(object => object.id))
      .toEqual(["arm:outer"]);
    firstArm.caption.listeners.pointerenter();
    const updateOverview = () => layer.update(1 / 60, 1227, 631, SOLAR_SYSTEM_ID, true);
    updateOverview();
    const firstHighlight = layer.armHighlights.get(firstArm.id).points;
    expect(firstHighlight.material.opacity).toBeGreaterThan(0);
    expect(firstHighlight.material.opacity).toBeLessThan(0.88);
    for (let frame = 0; frame < 20; frame++) updateOverview();
    expect(firstHighlight.material.opacity).toBeCloseTo(0.88);
    firstArm.caption.listeners.pointerleave();
    secondArm.caption.listeners.pointerenter();
    updateOverview();
    const secondHighlight = layer.armHighlights.get(secondArm.id).points;
    expect(firstHighlight.material.opacity).toBeLessThan(0.88);
    expect(firstHighlight.material.opacity).toBeGreaterThan(0);
    expect(secondHighlight.material.opacity).toBeGreaterThan(0);
    for (let frame = 0; frame < 20; frame++) updateOverview();
    expect(firstHighlight.visible).toBe(false);
    expect(secondHighlight.material.opacity).toBeCloseTo(0.88);
    layer.setZoom(1);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.scaleLevel).toBe("local-group");
    expect(secondHighlight.visible).toBe(false);
    const orbitTarget = layer.byId.get(SOLAR_SYSTEM_ID);
    layer.updateSelectedOrbit(orbitTarget, true, 46000, 1920, 1080);
    expect(layer.selectedOrbit.material.opacity).toBeCloseTo(0.95);
    expect(layer.selectedOrbit.material.linewidth).toBeGreaterThan(2);
    layer.updateSelectedOrbit(orbitTarget, true, 140000, 1920, 1080);
    expect(layer.selectedOrbit.material.opacity).toBeGreaterThan(0);
    expect(layer.selectedOrbit.material.opacity).toBeLessThan(0.95);
    layer.updateSelectedOrbit(orbitTarget, true, 1400000, 1920, 1080);
    expect(layer.selectedOrbit.visible).toBe(false);
    expect(visibleCaptions()).not.toContain(SOLAR_SYSTEM_ID);
    const glow = layer.galacticClouds.find(cloud => cloud.name === "glow");
    const arms = layer.galacticClouds.find(cloud => cloud.name === "arms");
    expect(glow.visible).toBe(false);
    expect(arms.visible).toBe(true);
    expect(arms.material.size).toBeLessThan(arms.userData.pointSize);

    expect(layer.controls.target.distanceTo(layer.byId.get(SOLAR_SYSTEM_ID).position)).toBeLessThan(0.01);
    expect(visibleCaptions()).toContain(ANDROMEDA_ID);
    expect(layer.landmarkModels.find(({ object }) => object.id === ANDROMEDA_ID).model.visible).toBe(true);
    expect(landmarkVisible(galacticLandmarks[0], 1400000, "local-group")).toBe(false);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, ANDROMEDA_ID, true);
    expect(layer.controls.target.distanceTo(layer.byId.get(ANDROMEDA_ID).position)).toBeLessThan(0.1);
    layer.setZoom(3 / 4);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(localArm.material.opacity / localArm.userData.opacity).toBeCloseTo(0.28);
    expect(layer.galacticClouds.find(cloud => cloud.name === "glow").visible).toBe(true);
    layer.setZoom(1 / 4);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.scaleLevel).toBe("nearby");
    expect(layer.points.visible).toBe(true);
    const restoredDirection = layer.camera.position.clone().sub(layer.controls.target).normalize();
    expect(restoredDirection.dot(nearDirection)).toBeCloseTo(1, 6);
    const pleiades = clusters.find(cluster => cluster.id === "cluster:pleiades");
    const atlas = pleiades.members.find(member => member.components);
    layer.focus(pleiades.id);
    for (let frame = 0; frame < 240; frame++) layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    expect(layer.controls.target.distanceTo(layer.byId.get(pleiades.id).position)).toBeLessThan(0.01);
    expect(layer.clusterPoints.geometry.getAttribute("position").count).toBe(512);
    expect(layer.clusterPoints.visible).toBe(true);
    expect(visibleCaptions()).toContain(pleiades.id);
    expect(visibleCaptions()).toContain(atlas.id);
    const clusterDistance = layer.controls.getDistance();
    layer.setCameraDistance(pleiades.radius * 7);
    layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    for (let frame = 0; frame < 12; frame++) layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    const namedLabel = layer.labels.find(label => label.id === atlas.id && !label.button.hidden);
    expect(Number(namedLabel.button.style.opacity)).toBeGreaterThan(0);
    expect(Number(namedLabel.button.style.opacity)).toBeLessThan(0.5);
    layer.setCameraDistance(pleiades.radius * 13);
    layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    expect(visibleCaptions()).not.toContain(atlas.id);
    layer.setCameraDistance(clusterDistance);
    layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    expect(visibleCaptions().some(id => id.startsWith("star:cluster:") && id !== atlas.id)).toBe(true);
    const clusterLabel = layer.labels.find(label => label.id === pleiades.id && !label.button.hidden);
    const distanceBeforeLabelClick = layer.controls.getDistance();
    layer.setZoom(0.4, true);
    clusterLabel.button.listeners.click();
    expect(select).toHaveBeenLastCalledWith(pleiades.id, { adjustZoom: false });
    expect(layer.zoomDestination).toBeNull();
    layer.update(1 / 60, 1920, 1080, pleiades.id, true);
    expect(layer.controls.getDistance()).toBeCloseTo(distanceBeforeLabelClick);
    layer.focus(atlas.id);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1920, 1080, atlas.id, true);
    const atlasPreview = layer.previews.find(preview => preview.id === atlas.id && !preview.button.hidden);
    expect(atlasPreview).toBeDefined();
    expect(layer.previewMembers.get(atlas.id).map(member => member.color)).toEqual(stellarComponents(atlas).map(member => member.color));
    expect(canExploreStellarSystem(atlas)).toBe(true);
    const atlasLayer = new StellarSystemLayer(canvas, makeElement(), atlas);
    try {
      expect(atlasLayer.objects).toHaveLength(2);
      expect(atlasLayer.orbits).toHaveLength(2);
      expect(atlasLayer.orbits.every(orbit => orbit.observed && orbit.confirmed)).toBe(true);
      expect(atlasLayer.objects.every(({ sphere, halo }) => sphere.isMesh && halo.isSprite)).toBe(true);
    } finally {
      atlasLayer.dispose();
    }
    const atlasOpacity = atlasPreview.opacity;
    layer.setZoom(0.55);
    layer.update(1 / 60, 1920, 1080, atlas.id, true);
    expect(atlasPreview.opacity).toBeGreaterThan(0);
    expect(atlasPreview.opacity).toBeLessThan(atlasOpacity);
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, atlas.id, true);
    expect(atlasPreview.button.hidden).toBe(true);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    expect(layer.clusterPoints).toBeNull();
    const generalCluster = layer.byId.get("cluster:47-tuc");
    const mainCluster = layer.byId.get("cluster:omega-cen");
    const member = layer.clusterMembers.get(mainCluster.system.id)[0];
    layer.setCameraDistance(3000);
    layer.update(1 / 60, 1920, 1080, mainCluster.system.id, true, 0);
    expect(layer.orbitTargetId).toBe(mainCluster.system.id);
    expect(layer.selectedOrbit.name).toContain("cluster center");
    const { geometry } = layer.selectedOrbit;
    const startProgress = geometry.getAttribute("orbitStartProgress");
    const endProgress = geometry.getAttribute("orbitEndProgress");
    expect(startProgress.getX(0)).toBe(0);
    expect(endProgress.getX(endProgress.count - 1)).toBeCloseTo(1);
    expect(startProgress.getX(1)).toBeGreaterThan(0);
    expect(endProgress.getX(endProgress.count - 2)).toBeLessThan(1);
    const fadeOrigin = layer.selectedOrbit.material.uniforms.orbitFadeOrigin;
    const initialFadeOrigin = fadeOrigin.value;
    const motion = layer.clusterMotions.get(mainCluster.system.id);
    expect(initialFadeOrigin).toBeCloseTo(startProgress.getX(motion.sample));
    expect(layer.selectedOrbit.material.opacity).toBe(1);
    const sun = layer.byId.get(SOLAR_SYSTEM_ID);
    const sunBefore = layer.positionAtTime(sun, new Vector3());
    const m68 = layer.byId.get("cluster:m68");
    const m68Before = layer.positionAtTime(m68, new Vector3());
    const centerBefore = layer.positionAtTime(mainCluster, new Vector3());
    const memberBefore = layer.positionAtTime(member, new Vector3()).sub(centerBefore);
    layer.update(1 / 60, 1920, 1080, mainCluster.system.id, true, 1);
    expect(fadeOrigin.value).toBeGreaterThan(initialFadeOrigin);
    expect(fadeOrigin.value).toBeLessThan(1);
    const solarTravel = layer.positionAtTime(sun, new Vector3()).sub(sunBefore);
    expect(solarTravel.dot(galacticToRenderPosition(90, 0, 1))).toBeGreaterThan(0);
    const angularMomentum = (start, end) => start.clone().sub(GALACTIC_CENTER)
      .cross(end.clone().sub(start)).dot(GALACTIC_NORTH);
    expect(angularMomentum(sunBefore, layer.positionAtTime(sun, new Vector3()))).toBeLessThan(0);
    expect(angularMomentum(m68Before, layer.positionAtTime(m68, new Vector3()))).toBeLessThan(0);
    const centerAfter = layer.positionAtTime(mainCluster, new Vector3());
    expect(angularMomentum(centerBefore, centerAfter)).toBeGreaterThan(0);
    const memberAfter = layer.positionAtTime(member, new Vector3()).sub(centerAfter);
    expect(centerAfter.distanceTo(centerBefore)).toBeGreaterThan(10);
    expect(memberAfter.distanceTo(memberBefore)).toBeGreaterThan(0.01);
    expect(memberAfter.length()).toBeCloseTo(memberBefore.length(), 6);
    // 트라페지움·NGC 1981(오리온 성운 영역)은 아직 공간 속도 자료가 없어 고정 위치로 둔다
    expect([...layer.clusterMotions].filter(([id, motion]) => !motion && !["cluster:trapezium", "cluster:ngc-1981"].includes(id))).toEqual([]);
    expect([...layer.clusterMotions.values()].filter(motion => motion?.rates.size > 0)).toHaveLength(27);
    const coarseModel = layer.clusterModels.find(({ object }) => object.id === mainCluster.system.id).model;
    expect(coarseModel.geometry.getAttribute("position").count).toBeLessThanOrEqual(768);
    expect(coarseModel.position.distanceTo(centerAfter.clone().sub(centerBefore))).toBeLessThan(1e-6);

    layer.update(1 / 60, 1920, 1080, member.system.id, true, 1);
    expect(layer.selectedOrbit.name).toContain("cluster center");
    layer.setCameraDistance(40);
    layer.update(1 / 60, 1920, 1080, member.system.id, true, 1);
    expect(layer.selectedOrbit.name).toContain("cluster-internal");
    expect(layer.selectedOrbit.geometry.getAttribute("orbitStartProgress").getX(0)).toBe(0.5);
    expect(fadeOrigin.value).toBe(-1);
    expect(layer.selectedOrbit.position.distanceTo(centerAfter)).toBeLessThan(1e-6);
    expect(layer.clusterPoints.geometry.getAttribute("position").count).toBe(72932);
    const geometryPoint = new Vector3().fromBufferAttribute(layer.clusterPoints.geometry.getAttribute("position"), 0)
      .add(layer.clusterPoints.position);
    expect(geometryPoint.distanceTo(layer.positionAtTime(member, new Vector3()))).toBeLessThan(0.001);
    layer.update(1 / 60, 1920, 1080, member.system.id, true, 8);
    for (const index of [0, 5000, 36000, 72931]) {
      const point = new Vector3().fromBufferAttribute(layer.clusterPoints.geometry.getAttribute("position"), index)
        .add(layer.clusterPoints.position);
      const expected = layer.positionAtTime(layer.clusterMembers.get(mainCluster.system.id)[index], new Vector3());
      expect(point.distanceTo(expected)).toBeLessThan(0.001);
    }
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, member.system.id, true, 1, false);
    expect(layer.selectedOrbit.visible).toBe(false);
    layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true, 0);
    const landmarkPositions = layer.landmarks.map(landmark => landmark.position);
    for (const landmark of layer.landmarks) {
      if (landmark.system.kind === "cluster") landmark.position = new Vector3();
    }
    layer.setCameraDistance(5000);
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, SOLAR_SYSTEM_ID, true);
    const clusterCaptions = () => visibleCaptions().filter(id => id.startsWith("cluster:"));
    expect(clusterCaptions()).toHaveLength(1);
    expect(layer.byId.get(clusterCaptions()[0]).system.labelTier).toBe("main");
    const displacedId = clusterCaptions()[0];
    const displaced = layer.labels.find(label => label.id === displacedId);
    // 주요(main)가 아닌 성단은 기본으로 숨겨지므로(우주 표시 설정) 이 성단은 켜 둔 상태로 본다
    layer.update(1 / 60, 1920, 1080, generalCluster.system.id, true, 0, true, 0, { [generalCluster.system.id]: false });
    expect(clusterCaptions()).toEqual([generalCluster.system.id]);
    expect(displaced.button.hidden).toBe(false);
    expect(displaced.button.inert).toBe(true);
    expect(displaced.labelOpacity).toBeGreaterThan(0);
    expect(displaced.labelOpacity).toBeLessThan(1);
    for (let frame = 0; frame < 15; frame++) layer.update(1 / 60, 1920, 1080, generalCluster.system.id, true, 0, true, 0, { [generalCluster.system.id]: false });
    expect(displaced.id !== displacedId || displaced.button.hidden).toBe(true);
    expect(generalCluster.labelAlpha).toBeCloseTo(1);
    layer.setCameraDistance(10000);
    layer.update(1 / 60, 1920, 1080, generalCluster.system.id, true, 0, true, 0, { [generalCluster.system.id]: false });
    expect(generalCluster.labelAlpha).toBeGreaterThan(0);
    expect(generalCluster.labelAlpha).toBeLessThan(mainCluster.labelAlpha);
    expect(mainCluster.labelAlpha).toBeCloseTo(1);
    layer.setCameraDistance(30000);
    layer.update(1 / 60, 1920, 1080, generalCluster.system.id, true, 0, true, 0, { [generalCluster.system.id]: false });
    expect(clusterCaptions()).not.toContain(generalCluster.system.id);
    expect(clusterCaptions()).toHaveLength(1);
    expect(layer.byId.get(clusterCaptions()[0]).system.labelTier).toBe("main");

    expect(mainCluster.labelAlpha).toBeGreaterThan(0);
    expect(mainCluster.labelAlpha).toBeLessThan(1);
    layer.setCameraDistance(50000);
    layer.update(1 / 60, 1920, 1080, generalCluster.system.id, true, 0, true, 0, { [generalCluster.system.id]: false });
    expect(clusterCaptions()).toHaveLength(0);

    // A manually oriented camera close to the OrbitControls pole used to flip as zoom reapplied automatic tilt.
    const up = layer.camera.up.clone();
    const entryDirection = up.clone().addScaledVector(GALACTIC_NORTH, -up.dot(GALACTIC_NORTH)).normalize();
    layer.enter(entryDirection, 0.001);
    layer.setCameraDistance(200);
    layer.update(1 / 60, 1227, 631, ORION_ARM_ID, false);
    const direction = up.applyAxisAngle(layer.tiltAxis, -layer.tiltAngle / 4);
    layer.camera.position.copy(layer.controls.target).addScaledVector(direction, 200);
    layer.controls.update();
    layer.focus(ORION_ARM_ID, { adjustZoom: false });
    const orientation = layer.camera.quaternion.clone();
    let maximumTurn = 0;
    for (const deltaY of [240, -240]) {
      for (let step = 0; step < 5; step++) {
        layer.scrollZoom({ deltaY, deltaMode: 0 }, ORION_ARM_ID);
        layer.update(1 / 60, 1227, 631, ORION_ARM_ID, false);
        maximumTurn = Math.max(maximumTurn, layer.camera.quaternion.angleTo(orientation));
      }
    }
    expect(maximumTurn).toBeLessThan(1e-5);
    expect(layer.controls.getDistance()).toBeCloseTo(200);
    layer.setZoom(3 / 4, true, ORION_ARM_ID);
    for (let frame = 0; frame < 180; frame++) layer.update(1 / 60, 1227, 631, ORION_ARM_ID, false);
    expect(layer.camera.quaternion.angleTo(orientation)).toBeLessThan(1e-5);

    const dragStart = { button: 0, isPrimary: true, pointerId: 1, clientX: 0, clientY: 0, currentTarget: { setPointerCapture() {}, clientHeight: 631 } };
    const offsetDirection = () => layer.camera.position.clone().sub(layer.controls.target).normalize();
    const initialDirection = offsetDirection();
    layer.onOrbitPointerDown(dragStart);
    expect(layer.controls).toBe(layer.galacticOrbitControls);
    expect(offsetDirection().distanceTo(initialDirection)).toBeLessThan(1e-5);
    // 은하 북극 바로 위에서는 화면 회전을 맞추지 않다가, 벗어나는 순간부터 0.8초 동안 북쪽을 위로 돌려 맞춘다
    for (let frame = 0; frame < 60; frame++) layer.update(1 / 60, 1227, 631, ORION_ARM_ID, false);
    expect(layer.camera.up.distanceTo(GALACTIC_NORTH)).toBeLessThan(1e-5);
    const galacticControls = layer.controls;
    galacticControls.enableDamping = false;
    const latitudeBeforeYaw = offsetDirection().dot(GALACTIC_NORTH);
    const azimuth = galacticControls.getAzimuthalAngle();
    galacticControls.setAzimuthalAngle(azimuth + 0.4);
    expect(offsetDirection().dot(GALACTIC_NORTH)).toBeCloseTo(latitudeBeforeYaw, 7);
    expect(galacticControls.getAzimuthalAngle()).toBeCloseTo(azimuth + 0.4);
    galacticControls.setPolarAngle(0);
    expect(galacticControls.getPolarAngle()).toBeCloseTo(galacticControls.minPolarAngle);
    galacticControls.setPolarAngle(Math.PI);
    expect(galacticControls.getPolarAngle()).toBeCloseTo(galacticControls.maxPolarAngle);
    galacticControls.enableDamping = true;
    const galacticOrientation = layer.camera.quaternion.clone();
    layer.setCameraDistance(40);
    layer.update(1 / 60, 1227, 631, SOLAR_SYSTEM_ID, false);
    expect(layer.camera.quaternion.angleTo(galacticOrientation)).toBeLessThan(1e-5);
    layer.onOrbitPointerDown(dragStart);
    expect(layer.controls).toBe(layer.localOrbitControls);
    layer.enter(entryDirection, 0.001);

    layer.landmarks.forEach((landmark, index) => { landmark.position = landmarkPositions[index]; });
    const doubleCluster = layer.byId.get(DOUBLE_CLUSTER_ID);
    const pair = doubleCluster.system.clusterPair;
    const visiblePairLabels = () => visibleCaptions().filter(id => id === DOUBLE_CLUSTER_ID || pair.includes(id));
    const updatePair = () => layer.update(1 / 60, 1227, 631, DOUBLE_CLUSTER_ID, true);
    // 이중성단은 합친 이름표 대신 두 성단(h·χ Persei)을 각각 표시한다(합친 항목은 선택·궤도 기준으로만 쓴다)
    layer.setCameraDistance(doubleClusterSeparation * 30);
    for (let frame = 0; frame < 150; frame++) updatePair();
    expect(new Set(visiblePairLabels())).toEqual(new Set(pair));
    expect(layer.clusterModels.some(({ object }) => object.id === DOUBLE_CLUSTER_ID)).toBe(false);
    layer.setCameraDistance(32225);
    updatePair();
    expect(layer.selectedOrbit.visible).toBe(true);
    expect(layer.orbitTargetId).toBe(pair[1]);
    const chiOrbit = layer.selectedOrbit.geometry;
    layer.updateSelectedOrbit(layer.byId.get(pair[1]), true, 32225, 1227, 631);
    expect(layer.selectedOrbit.geometry).toBe(chiOrbit);
    for (let frame = 0; frame < 15; frame++) layer.updateSelectedOrbit(doubleCluster, false, 32225, 1227, 631, 1 / 60);
    expect(layer.selectedOrbit.visible).toBe(false);
    layer.setCameraDistance(doubleClusterSeparation * 6);
    for (let frame = 0; frame < 20; frame++) updatePair();
    expect(new Set(visiblePairLabels())).toEqual(new Set(pair));
    expect(pair.map(id => layer.byId.get(id).system.displayName)).toEqual(["이중성단 h Persei", "이중성단 χ Persei"]);
    expect(resolveDoubleClusterSelection(DOUBLE_CLUSTER_ID, doubleClusterSeparation * 12)).toBe(DOUBLE_CLUSTER_ID);
    expect(resolveDoubleClusterSelection(DOUBLE_CLUSTER_ID, doubleClusterSeparation * 6)).toBe(pair[1]);
    expect(resolveDoubleClusterSelection(pair[0], doubleClusterSeparation * 6)).toBe(pair[0]);

    const milkyWayId = "galaxy:milky-way";
    layer.setCameraDistance(14);
    layer.focus(milkyWayId, { adjustZoom: false });
    expect(layer.zoomDestination).toBeNull();
    layer.focus(milkyWayId, { adjustZoom: true });
    expect(layer.controls.getDistance()).toBeCloseTo(14);
    for (let frame = 0; frame < 240; frame++) layer.update(1 / 60, 1227, 631, milkyWayId, true);
    expect(layer.scaleLevel).toBe("galaxy");
    expect(layer.controls.getDistance()).toBeCloseTo(interstellarZoomDistance(3 / 4, 0.001));
    expect(layer.controls.target.distanceTo(GALACTIC_CENTER)).toBeLessThan(0.01);

    const cepheid = galacticCepheids[0];
    layer.setCameraDistance(14);
    for (let frame = 0; frame < 160; frame++) layer.update(1 / 60, 1227, 631, cepheid.id, true);
    expect(layer.cepheidPoints.visible).toBe(false);
    expect(visibleCaptions()).toContain(cepheid.id);
    const fieldPreview = layer.previews.find(preview => preview.id === cepheid.id);
    expect(fieldPreview?.button.hidden).toBe(false);
    fieldPreview.button.listeners.click();
    expect(select).toHaveBeenLastCalledWith(cepheid.id, { adjustZoom: false });

    // 대표 성운은 미리 구운 부피(성운마다 따로, createImageBitmap 필요)로 그린다 → 부피 모양은 브라우저(e2e)에서 확인하고,
    // 여기서는 검색되고 화면 갱신이 문제없이 도는지만 본다(말머리 성운은 오리온 복합체 부피에 포함)
    for (const name of ["NGC 7293", "Mz 3", "Barnard 33", "M1"]) {
      const nebula = findNearbySystems(name)[0];
      expect(nebula.kind).toBe("nebula");
      layer.update(1 / 60, 1227, 631, nebula.id, true);
    }

    if (process.env.SOLAR_BENCHMARK) {
      for (const distance of [12, 40]) {
        layer.setCameraDistance(distance);
        const timings = [];
        for (let frame = 0; frame < 120; frame++) {
          const start = performance.now();
          layer.update(1 / 60, 1920, 1080, mainCluster.system.id, true, 1 + frame / 20);
          if (frame >= 20) timings.push(performance.now() - start);
        }
        timings.sort((a, b) => a - b);
        console.log(`Omega Cen at ${distance} pc: median ${timings[50].toFixed(2)} ms, p95 ${timings[94].toFixed(2)} ms`);
      }
    }

    if (process.env.SOLAR_BENCHMARK) {
      samples.sort((a, b) => a - b);
      console.log(`Nearby update, 180 frames at 1920x1080: median ${samples[90].toFixed(3)} ms, p95 ${samples[171].toFixed(3)} ms`);
    }
  } finally {
    layer.dispose();
    vi.unstubAllGlobals();
  }
});

it("uses five reversible logarithmic landmarks and a physical solar offset", () => {
  for (const [index, distance] of [0.001, 14, 4000, 46000, 1400000].entries()) {
    expect(interstellarZoomDistance(index / 4, 0.001)).toBeCloseTo(distance);
    expect(interstellarZoomPosition(distance, 0.001)).toBeCloseTo(index / 4);
  }
  expect(GALACTIC_CENTER.length()).toBeCloseTo(SOLAR_GALACTOCENTRIC_RADIUS_PC, 2);
});

it("imports 1000 distinct sources and preserves the local-arm assignment", () => {
  expect(addedNearbyStars).toHaveLength(400);
  expect(galacticCepheids).toHaveLength(600);
  expect(new Set([...addedNearbyStars, ...galacticCepheids].map(star => star.id)).size).toBe(1000);
  expect(nearbySystems.slice(1).every(system => system.armId === ORION_ARM_ID)).toBe(true);
  expect(galacticCepheids.every(star => star.positionPc.every(Number.isFinite))).toBe(true);
  expect(new Set(galacticCepheids.map(star => star.armId)).size).toBeGreaterThan(3);
  expect(findNearbySystems(galacticCepheids[0].name)[0].id).toBe(galacticCepheids[0].id);
});

it("models confirmed binary and triple components and supports stellar close-up controls", () => {
  const sirius = findNearbySystems("Sirius")[0];
  const alpha = findNearbySystems("Alpha Centauri")[0];
  expect(stellarComponents(sirius).map(star => star.name)).toEqual(["Sirius A", "Sirius B"]);
  expect(new Set(stellarComponents(sirius).map(star => star.color)).size).toBe(2);
  const triple = stellarComponents(alpha);
  expect(triple.map(star => star.name)).toEqual(["Proxima Centauri", "Alpha Centauri A", "Alpha Centauri B"]);
  expect(triple[1].position.distanceTo(triple[2].position)).toBeLessThan(triple[0].position.distanceTo(triple[1].position));
  const tripleOrbits = buildStellarOrbits(alpha, triple.map(star => ({ ...star, sphere: { position: new Vector3() } })), new Vector3(), { add() {} });
  try {
    expect(tripleOrbits[0].line.material.isLineBasicMaterial).toBe(true);
    expect(tripleOrbits[0].e).toBe(0.5);
    expect(tripleOrbits[0].years).toBe(550000);
    const estimated = tripleOrbits[0];
    updateStellarOrbits(tripleOrbits, 0, true);
    const start = estimated.object.sphere.position.clone();
    updateStellarOrbits(tripleOrbits, 6, true);
    expect(estimated.object.sphere.position.distanceTo(start)).toBeGreaterThan(1);
    const samples = estimated.line.geometry.attributes.position;
    const point = new Vector3();
    let closest = Infinity;
    for (let i = 0; i < samples.count; i++) {
      point.fromBufferAttribute(samples, i).add(estimated.line.position);
      closest = Math.min(closest, point.distanceTo(estimated.object.sphere.position));
    }
    expect(closest).toBeLessThan(0.2);
    expect(tripleOrbits.slice(1).every(orbit => orbit.line.material.isLineBasicMaterial)).toBe(true);
  } finally {
    for (const { line } of tripleOrbits) {
      line.geometry.dispose();
      line.material.dispose();
    }
  }
  expect(stellarComponents(galacticCepheids[0])).toHaveLength(1);
  expect(canExploreStellarSystem(nearbySystems[0])).toBe(false);

  const node = () => ({ style: {}, offsetWidth: 84, offsetHeight: 20, classList: { toggle() {} }, append() {}, replaceChildren() {}, remove() {},
    addEventListener(type, callback) { if (type === "click") this.click = callback; }, removeEventListener() {},
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
  });
  const document = { createElement: node, addEventListener() {}, removeEventListener() {} };
  vi.stubGlobal("document", document);
  const layer = new StellarSystemLayer({ ...node(), ownerDocument: document }, node(), sirius);
  try {
    expect(layer.objects).toHaveLength(2);
    expect(layer.orbits.every(orbit => orbit.line.material.isLineBasicMaterial)).toBe(true);
    layer.update(1 / 60, 1920, 1080, true, 0, false);
    expect(layer.orbits.every(orbit => !orbit.line.visible)).toBe(true);
    layer.update(1 / 60, 1920, 1080, true, 0, true);
    expect(layer.orbits.every(orbit => orbit.line.visible)).toBe(true);
    expect(layer.objects.every(star => star.sphere.material.map === null)).toBe(true);
    expect(layer.objects[0].halo.material.color.getHex()).not.toBe(layer.objects[1].halo.material.color.getHex());
    expect(layer.objects[0].halo.scale.x).toBeGreaterThan(layer.objects[0].radius * 7);
    const beforeScroll = layer.controls.getDistance();
    expect(beforeScroll).toBeCloseTo(layer.controls.maxDistance);
    layer.scrollZoom(-100);
    expect(layer.controls.getDistance()).toBeLessThan(beforeScroll);
    layer.scrollZoom(100);
    expect(layer.controls.getDistance()).toBeCloseTo(beforeScroll);
    const star = layer.objects[1];
    expect(star.label.hidden).toBe(false);
    const labelY = Number(star.label.style.transform.match(/, ([-.\d]+)px/)[1]);
    const starY = (1 - star.sphere.position.clone().project(layer.camera).y) * 540;
    expect(labelY + star.label.offsetHeight).toBeLessThan(starY);
    const click = { stopPropagation: vi.fn() };
    star.label.click(click);
    expect(click.stopPropagation).toHaveBeenCalledOnce();
    expect(layer.selected).toBe(star);
    layer.setZoom(0);
    for (let i = 0; i < 90; i++) layer.update(1 / 60, 1920, 1080, false);
    expect(layer.controls.target.distanceTo(layer.objects[1].sphere.position)).toBeLessThan(0.01);
    expect(layer.controls.getDistance()).toBeCloseTo(layer.objects[1].radius * 1.13);
    expect(layer.objects[1].label.className).toContain("stellar-caption");
    expect(layer.pick(960, 540, 1920, 1080)).toBe(layer.objects[1].sphere);
    expect(layer.objects[1].caption.hidden).toBe(false);
    expect(layer.objects[0].label.hidden).toBe(true);
    const stationaryPosition = layer.objects[1].sphere.position.clone();
    layer.update(1 / 60, 1920, 1080, false, 3);
    const orbitPosition = layer.objects[1].sphere.position.clone();
    expect(orbitPosition.distanceTo(stationaryPosition)).toBeGreaterThan(0.1);
    expect(layer.objects[1].halo.position.equals(orbitPosition)).toBe(true);
    layer.update(1 / 60, 1920, 1080, false, 3);
    expect(layer.objects[1].sphere.position.equals(orbitPosition)).toBe(true);

    for (const record of [galacticCepheids[0], addedNearbyStars[0], constellationStars[0]]) {
      const field = new StellarSystemLayer({ ...node(), ownerDocument: document }, node(), record);
      try {
        expect(field.objects).toHaveLength(1);
        const [component] = field.objects;
        expect(component.sphere.material.isShaderMaterial).toBe(true);
        expect(component.halo.material.color.getHex()).toBe(component.color);
        if (record.periodDays) {
          field.update(1 / 60, 1920, 1080, true, record.periodDays / 16);
          expect(component.sphere.material.uniforms.stellarPulse.value).toBeCloseTo(1);
          expect(component.sphere.scale.x).toBeGreaterThan(component.radius);
        }
      } finally {
        field.dispose();
      }
    }
  } finally {
    layer.dispose();
    vi.unstubAllGlobals();
  }
});

it("routes every catalog star through the wheel and slider entry paths", () => {
  const scene = Object.create(SolarScene.prototype);
  scene.root = {};
  scene.nearbyActive = true;
  const minimum = scene.solarMaxDistance(true) / KM_PER_PC;
  expect(minimum).toBeGreaterThan(STELLAR_ENTRY_PC);
  scene.transitionStellar = vi.fn();
  const stars = [...nearbySystems.slice(1), ...addedNearbyStars, ...constellationStars, ...galacticCepheids];
  scene.nearby = {
    byId: new Map(stars.map(system => [system.id, { system }])),
    controls: { minDistance: minimum, maxDistance: 1400000, getDistance: () => minimum * 1.01 },
    setCameraDistance: vi.fn(),
    minimumZoomDistance: NearbyLayer.prototype.minimumZoomDistance,
    scrollZoom: NearbyLayer.prototype.scrollZoom,
  };
  // A pending solar focus is unrelated to navigation inside interstellar space.
  const previousFocus = store.appSettings.focusingBody;
  const previousSelection = store.universe.selectedId;
  store.appSettings.focusingBody = true;
  try {
    for (const star of stars) {
      expect(stellarComponents(star).length).toBeGreaterThan(0);
      store.universe.selectedId = star.id;
      const callsBefore = scene.transitionStellar.mock.calls.length;
      scene.scrollNearby({ deltaY: -100, timeStamp: 100 });
      scene.scrollNearby({ deltaY: -100, timeStamp: 130 });
      expect(scene.transitionStellar).toHaveBeenCalledTimes(callsBefore);
      scene.scrollNearby({ deltaY: -100, timeStamp: 400 });
      expect(scene.transitionStellar).toHaveBeenCalledTimes(callsBefore + 1);
      scene.setZoom(0);
    }
    expect(stars).toHaveLength(1866);
    expect(scene.transitionStellar).toHaveBeenCalledTimes(stars.length * 2);
    expect(scene.nearby.setCameraDistance).toHaveBeenLastCalledWith(minimum);
  } finally {
    store.appSettings.focusingBody = previousFocus;
    store.universe.selectedId = previousSelection;
  }
});

it("localizes established names while retaining original identifiers and search", () => {
  expect(stellarComponents(findNearbySystems("Alpha Centauri")[0]).map(star => star.displayName))
    .toEqual(["프록시마 센타우리", "알파 센타우리 A", "알파 센타우리 B"]);
  expect(stellarComponents(findNearbySystems("G 272-61")[0]).map(star => star.displayName))
    .toEqual(["BL Cet", "UV Cet"]);
  expect(findNearbySystems("Vega")[0].displayName).toBe("베가");
  expect(findNearbySystems("GJ 628")[0].displayName).toBe("GJ 628");
  expect(findNearbySystems("뱀주인자리 V2306")[0].key).toBe(33);
  expect(findNearbySystems("HD 173739")[0].displayName).toBe("슈트루베 2398");
  expect(findNearbySystems("GX And")[0].displayName).toBe("그룸브리지 34");
  expect(findNearbySystems("알사피")[0].displayName).toBe("용자리 시그마");
  expect(findNearbySystems("타비트")[0].displayName).toBe("오리온자리 파이³");
  expect(findNearbySystems("울프 1061")[0].key).toBe(33);
  expect(findNearbySystems("GJ 251")[0].displayName).toBe("GJ 251");
  expect(findNearbySystems("V1054 Oph")[0].displayName).toBe("뱀주인자리 V1054");
  expect(stellarComponents(findNearbySystems("V1054 Oph")[0]).find(star => star.name === "GJ 643").displayName)
    .toBe("GJ 643");
  expect(findNearbySystems("Wolf 359")[0].displayName).toBe("울프 359");
  expect(findNearbySystems("시리우스 B")[0].name).toBe("Sirius");
  expect(findNearbySystems("프록시마 센타우리")[0].id).toBe("system:alpha-centauri");
  expect(findNearbySystems("OGLE")[0].displayName).toMatch(/^OGLE-/);
});

it("attaches observed tracks to matching members and moves nested binaries with their outer track", () => {
  for (const [key, specs] of Object.entries(observedStellarOrbits)) {
    const record = nearbySystems.find(system => system.key === Number(key));
    const objects = stellarComponents(record).map(star => ({
      ...star, sphere: { position: star.position.clone() },
    }));
    for (const spec of specs) {
      const indices = spec.pair.flat();
      expect(new Set(indices).size).toBe(indices.length);
      expect(indices.every(index => objects[index])).toBe(true);
    }
    const tracks = buildStellarOrbits(record, objects, new Vector3(), { add() {} });
    try {
      expect(tracks.filter(track => track.observed).length).toBeGreaterThanOrEqual(specs.length);
      updateStellarOrbits(tracks, 0);
      updateStellarOrbits(tracks, 0.37);
      for (const track of tracks.filter(track => track.observed)) {
        expect(track.line.material.isLineDashedMaterial === true).toBe(!track.confirmed);
        expect(track.line.position.toArray().every(Number.isFinite)).toBe(true);
      }
      if (Number(key) === 75) {
        expect(objects.map(star => star.name)).toEqual(["GJ 229 A", "GJ 229 Ba", "GJ 229 Bb"]);
        const [ba, bb] = tracks.filter(track => track.parent);
        expect(ba.parent).toBe(bb.parent);
        expect(bb.years * 365.25).toBeCloseTo(12.1346, 4);
        const barycenter = objects[1].sphere.position.clone().lerp(objects[2].sphere.position, 33.4 / 71.1);
        expect(barycenter.distanceTo(bb.line.position)).toBeLessThan(1e-9);
      }
    } finally {
      for (const { line } of tracks) {
        line.geometry.dispose();
        line.material.dispose();
      }
    }
  }
});
