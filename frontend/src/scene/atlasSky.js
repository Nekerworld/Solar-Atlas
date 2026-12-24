// 지상 모드의 천구: 천구 엔진 엔진(frontend/sky, 별도 번들)을 iframe으로 올려 제어한다.
//
// 플라네타리움을 요청하면 뒤쪽 레이어에서 천구의 첫 프레임을 준비한다.
// 이후 지상 모드는 이 iframe을 보여 주기만 한다. 앱 쪽 three(0.140)와 천구 엔진의 three는 섞이지 않는다.

import { isLowQuality, isSuperLowQuality, preferences, renderPixelRatio, textureMaxWidth } from "../data/preferences";
import { textureImage } from "./textureBitmaps";
import { store } from "../data/store";
import { reactive, watch } from "vue";
import { Vector3 } from "three";
import { equatorialToScene } from "../utils/ephemerisInterp";
import { applyPlanetaryRingShadow, createPlanetaryRings, updatePlanetaryRings } from "./planetaryRings";
import { createAtmosphereVeil, hasThickAtmosphere } from "./skyAtmosphereVeil";
import { hasAtmosphere } from "../data/observerDay";
import { occludeRingsBehindPlanets } from "./skyRingOcclusion";
import { groundClassifier, groundMeterPixels } from "./skyGroundMeter";
import { createHorizonTerrain } from "./skyHorizonTerrain";
import { createGroundTexture, updatePlanetshineDirection } from "./skyGroundTexture";
import { createPlanetshine } from "./skyPlanetshine";
import { createLunarEclipse } from "./skyLunarEclipse";
import { createGlareOccluder } from "./skySunGlare";
import { createStarVisibility } from "./skyStarVisibility";
import { SKY_OBJECTS } from "../data/skyCatalog";

const PARSEC_METERS = 3.08567758149e16;
const EARTH_DAY_FILL = 0.5;

function applyEarthDaylightFill(material, texture, sunDirection) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.emissiveMap = texture;
  material.emissive.set(0xffffff);
  material.customProgramCacheKey = () => `${cacheKey}|atlas-earth-daylight`;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.uAtlasEarthSun = sunDirection;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uAtlasEarthSun;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float sunElevation = dot(normalize(vNormal), uAtlasEarthSun);
        float daylight = smoothstep(-0.04, 0.45, sunElevation);
        totalEmissiveRadiance *= mix(0.035, 1.0, daylight);
      `);
  };
  material.needsUpdate = true;
}
// 밤하늘 보강(피드백: 은하수 띠와 6.5~8등급의 어두운 별이 보이지 않음).
// 천구 번들(sky/ground.js)은 밤에 은하수 빛(uGalaxyScale)을 0으로 꺼 두었고(도시 하늘 가정), 자동 노출은 게인 40에서 멈춘다.
// 번들은 엔진 소스 없이 다시 만들 수 없으므로, 같은 출처 iframe의 엔진에 런타임으로 덧씌운다.
// - 은하수: 엔진이 매 프레임 쓰는 원래 값을 가로채 NIGHT_GALAXY_SHARE만큼만 남긴다(지평선이 석양처럼 번지지 않을 정도).
// - 별: 아래 boostNightStars(이름표는 건드리지 않고 별 점만 밝힌다).
const NIGHT_GALAXY_SHARE = 0.06;
// 천구 엔진 번들의 IAU 자전 표에 빠진 위성(조석 고정인데 자전 주기로만 돈다). WGCCRE 2015 주항만 채운다.
// 관측지 현지시(data/observerDay.js)도 같은 값을 쓴다.
export const MISSING_MERIDIANS = {
  mimas: { naif: 601, ra: [40.66, -0.036, 0], dec: [83.52, -0.004, 0], w: [333.46, 381.994555, 0] },
  enceladus: { naif: 602, ra: [40.66, -0.036, 0], dec: [83.52, -0.004, 0], w: [6.32, 262.7318996, 0] },
  miranda: { naif: 705, ra: [257.43, 0, 0], dec: [-15.08, 0, 0], w: [30.7, -254.6906892, 0] },
  ariel: { naif: 701, ra: [257.43, 0, 0], dec: [-15.1, 0, 0], w: [156.22, -142.8356681, 0] },
  umbriel: { naif: 702, ra: [257.43, 0, 0], dec: [-15.1, 0, 0], w: [108.05, -86.8688923, 0] },
};

function patchMissingMeridians(engine) {
  for (const [name, model] of Object.entries(MISSING_MERIDIANS)) {
    const body = engine.scene?.objects?.[name];
    if (!body || body.meridianModel) continue;
    const iau = { name, source: "WGCCRE 2015 (Solar Atlas 보충)", angles: null, ...model };
    body.meridianModel = iau;
    // 극 방향은 몇 단계 위의 기울기 묶음(name.planetTilt)이 poleModel로 잡는다
    let tilt = body.parent;
    while (tilt && tilt.name !== `${name}.planetTilt`) tilt = tilt.parent;
    if (tilt) tilt.poleModel = iau;
  }
}

function enrichNightSky(engine) {
  const ui = engine.ui;
  if (!ui || ui.atlasNightEnriched) return;
  const uniforms = ui._atmMesh?.material?.uniforms;
  const updateNight = ui._updateNightSky;
  if (!uniforms?.uGalaxyScale || typeof updateNight !== "function") return;
  ui.atlasNightEnriched = true;
  let value = uniforms.uGalaxyScale.value;
  let writes = null;
  // three는 uniform 객체의 value만 읽으므로, 접근자로 바꿔 한 프레임 동안 쓰인 값을 기록한다
  uniforms.uGalaxyScale = {
    get value() { return value; },
    set value(next) { value = next; writes?.push(next); },
  };
  ui._updateNightSky = function enrichedNightSky(...args) {
    writes = [];
    const result = updateNight.apply(this, args);
    const raw = writes[0];
    writes = null;
    // 첫 기록은 엔진 원본 값, 이어지는 기록은 ground.js의 밤 소광이다. 원본의 일부를 남긴다.
    if (raw !== undefined) value = Math.max(value, raw * NIGHT_GALAXY_SHARE);
    return result;
  };
  boostNightStars(engine);
}

// 밤하늘 별 밝히기(피드백: 밤 스크린숏이 검은 화면만 나온다).
// 원인: sky/entry.js가 자동 노출을 낮 기준의 40배(METER_CEIL_GAIN)에서 멈추는데, 엔진은 별 밝기에도 같은 노출을 곱한다.
//   그래서 밤의 한계 등급이 -3.6등급쯤이라 시리우스(-1.46)조차 보이지 않았다.
// 고침: 노출 상한은 그대로 두고(하늘·땅·이름표가 하얗게 뜨지 않게), 별 셰이더에만 따로 배율(uAtlasStarBoost)을 곱한다.
//   - 엔진 한계 등급(ui.limitingMagnitude)은 바꾸지 않는다. 별 이름표는 이 값으로 고르므로 이름표 수는 그대로다.
//   - 별 목록(Catalogue)이 어두운 별 타일까지 그리도록, 그 목록의 한계 등급만 배율만큼 올려 준다.
//   - 밤에만 켠다: 태양 고도 -10°에서 0, -16°에서 1로 서서히(낮·박명의 밝은 하늘에는 별을 얹지 않는다).
export const NIGHT_STAR_LIMIT = 5.6; // 깊은 밤에 보이게 할 한계 등급(6.5는 하늘이 너무 밝아 낮췄다. 별 전체가 약 2.3배 어두워진다)
const NIGHT_STAR_MAX_BOOST = 1e5;
const STAR_SHADER_LINE = "* uExposureRelative * uStarGain;";

/** 태양 고도(도) → 밤 정도(0: 박명 이상, 1: 깊은 밤) */
export function nightStarFactor(sunAltitude) {
  const t = Math.min(1, Math.max(0, (-10 - sunAltitude) / 6));
  return t * t * (3 - 2 * t);
}

/** 엔진 한계 등급과 밤 정도 → 별에만 곱할 배율과 그만큼 올라간 등급 */
export function nightStarBoost(engineLimit, night) {
  if (!Number.isFinite(engineLimit) || !(night > 0)) return { boost: 1, mags: 0 };
  const wanted = Math.max(0, NIGHT_STAR_LIMIT - engineLimit) * night;
  const mags = Math.min(wanted, 2.5 * Math.log10(NIGHT_STAR_MAX_BOOST));
  return { boost: 10 ** (mags / 2.5), mags };
}

function patchStarShader(material, boost) {
  const data = material.userData;
  if (data.atlasStarBoost || !material.vertexShader?.includes(STAR_SHADER_LINE)) return;
  material.uniforms.uAtlasStarBoost = boost;
  material.vertexShader = material.vertexShader
    .replace("uniform float uStarGain;", "uniform float uStarGain;\nuniform float uAtlasStarBoost;")
    .replace(STAR_SHADER_LINE, "* uExposureRelative * uStarGain * uAtlasStarBoost;");
  material.needsUpdate = true;
  data.atlasStarBoost = true;
}

function boostNightStars(engine) {
  const ui = engine.ui;
  const draw = ui._drawFrame;
  if (typeof draw !== "function" || typeof ui.limitingMagnitude !== "function") return;
  const boost = { value: 1 };
  let mags = 0;
  let wrappedPopulation = null;
  const patchAll = () => {
    const stars = engine.scene?.stars;
    stars?.traverse?.((object) => {
      if (object.material?.uniforms?.uStarGain) patchStarShader(object.material, boost);
    });
    // 별 목록이 그릴 타일을 고를 때 쓰는 한계 등급만 올린다(이름표는 ui.limitingMagnitude를 그대로 쓴다)
    const population = stars?.population;
    if (population?.host && population !== wrappedPopulation) {
      const host = population.host;
      const limit = host.limitingMagnitude;
      host.limitingMagnitude = () => limit() + mags;
      wrappedPopulation = population;
    }
  };
  let frames = 0;
  ui._drawFrame = function nightStarFrame(...args) {
    // 별 목록은 시야에 따라 타일을 더 받아 오므로 새 재질에도 가끔 다시 적용한다
    if ((frames++ & 63) === 0) patchAll();
    const next = nightStarBoost(ui.limitingMagnitude(), nightStarFactor(daylightAltitude));
    boost.value = next.boost;
    mags = next.mags;
    return draw.apply(this, args);
  };
}

const orionDirection = new Vector3(...equatorialToScene(83.8208, -5.3908));
let orionPreview;

function attachOrionPreview(engine) {
  if (orionPreview?.engine === engine) return;
  const { ui, three } = engine;
  const state = { engine, mesh: null, loading: false };
  orionPreview = state;
  const renderLoop = ui.renderLoop;
  const sight = new three.Vector3();
  const cameraPosition = new three.Vector3();
  const planetPosition = new three.Vector3();
  const ringedPlanets = ["Jupiter", "Uranus", "Neptune"].map(name => ({ name, node: null, rings: null }));
  let earthDaymap;
  let earthDaymapRequested = false;
  let earthMaterial;
  const earthSun = { value: new three.Vector3() };
  ui.renderLoop = function (...args) {
    const { camera } = this;
    const fov = camera.fov;
    const earth = engine.scene.objects.earth;
    const externalEarth = atlasVisible && camera.platform?.parent && camera.platform.parent !== earth;
    if (externalEarth && fov < 12 && earth?.surface && !earthDaymapRequested) {
      earthDaymapRequested = true;
      // 품질에 맞춰 줄인 지도(낮음 2K · 균형 4K · 높음 8K)를 워커에서 디코딩해 쓴다
      skyTexture(three, "/assets/8k_earth_daymap.jpg", texture => {
        if (orionPreview !== state) {
          texture.dispose();
          return;
        }
        texture.colorSpace = three.SRGBColorSpace;
        earthDaymap = texture;
        state.earthDaymap = texture;
      });
    }
    if (externalEarth && earthDaymap && earth?.surface?.material && earthMaterial !== earth.surface.material) {
      earthMaterial = earth.surface.material;
      applyEarthDaylightFill(earthMaterial, earthDaymap, earthSun);
    }
    if (earthMaterial) {
      const sun = engine.scene.objects.sun;
      if (externalEarth && fov < 12 && sun) {
        sun.getWorldPosition(earthSun.value).sub(earth.getWorldPosition(planetPosition));
        camera.updateWorldMatrix(true, false);
        earthSun.value.transformDirection(camera.matrixWorldInverse);
        earthMaterial.emissiveIntensity = EARTH_DAY_FILL * Math.min(1, (12 - fov) / 8)
          / Math.max(1e-8, ui.renderer.toneMappingExposure);
      } else {
        earthMaterial.emissiveIntensity = 0;
      }
    }
    for (const { rings } of ringedPlanets) {
      if (rings) rings.visible = false;
    }
    if (atlasVisible && fov < 0.1) {
      camera.getWorldPosition(cameraPosition);
      camera.getWorldDirection(sight);
      for (const planet of ringedPlanets) {
        const node = engine.scene.objects[planet.name.toLowerCase()];
        if (!node?.props?.radius || node === camera.platform?.parent) continue;
        node.getWorldPosition(planetPosition).sub(cameraPosition);
        const diameter = 2 * Math.atan(node.props.radius.scalar / planetPosition.length()) * 180 / Math.PI;
        if (diameter / fov < 0.035 || planetPosition.normalize().dot(sight) < 0.999) continue;
        if (!node.surface) node.preloadNear?.();
        if (planet.node !== node) {
          planet.node = node;
          planet.rings = createPlanetaryRings(planet.name, three);
          updatePlanetaryRings(planet.rings, node.props.radius.scalar, true);
          node.add(planet.rings);
          applyPlanetaryRingShadow(planet.rings, engine.scene.objects.sun, three.Vector3);
        }
        planet.rings.material.opacity = 0.08 * Math.min(1, (diameter / fov - 0.035) / 0.07);
        planet.rings.visible = true;
      }
    }
    // 유니버스의 다른 성운 모형: 처음 천구가 보일 때 모듈을 불러오고, 확대한 성운 자리에 띄운다
    if (atlasVisible && !state.nebulaeRequested) {
      state.nebulaeRequested = true;
      void import("./skyNebulaVolumes").then(({ createSkyNebulae }) => {
        if (orionPreview !== state) return;
        state.nebulae = createSkyNebulae(three, ui.scene, PARSEC_METERS, engine.scene.stellarFrame);
      }).catch(error => console.error("Could not prepare sky nebula models", error));
    }
    state.nebulae?.update({
      camera, visible: atlasVisible,
      hidden: id => Boolean(lastVisibility?.categories.includes("nebula") || lastVisibility?.ids.includes(id)),
    });
    // 지구가 아닌 천체: 관측 지점 둘레 땅에만 작은 지표 텍스처를 입힌다
    state.groundTexture ??= createGroundTexture(three);
    state.groundTexture.update({
      camera, observer: engine.scene.objects[lastView?.body], body: lastView?.body,
      latitude: lastView?.lat, longitude: lastView?.lon, active: atlasVisible,
    });
    // 지구가 아닌 천체: 관측 지점 둘레에 무작위 능선을 세워 지평선의 높낮이를 바꾼다
    state.terrain ??= createHorizonTerrain(three);
    state.terrain.update({
      camera, observer: engine.scene.objects[lastView?.body], body: lastView?.body,
      latitude: lastView?.lat, longitude: lastView?.lon, active: atlasVisible,
      detail: lastView?.body ? state.groundTexture.textureFor(lastView.body) : null,
    });
    // 금성·타이탄: '대기'가 켜져 있으면 하늘을 두꺼운 대기로 가린다(능선은 땅처럼 안개에 덮인다)
    if (!state.veil) {
      state.veil = createAtmosphereVeil(three, ui.scene);
      const render = ui.renderer.render;
      ui.renderer.render = function (scene, ...rest) {
        const milkyWay = scene === ui.scene ? scene.getObjectByName?.("MilkyWay")?.material?.uniforms : null;
        const post = scene !== ui.scene ? scene.children?.[0]?.material?.uniforms : null;
        // 엔진은 장면을 그린 뒤 화면 전체 후처리로 대기 산란을 덧칠한다. 막은 깊이를 쓰지 않아 그 후처리가
        // 막 위를 '하늘'로 보고 지평선 근처에 회색 빛을 다시 올리므로, 막이 덮는 동안에는 그 후처리의 산란을 끈다.
        if (post?.uAtmEnabled && (state.veil?.active || atmosphereRemoved())) post.uAtmEnabled.value = 0;
        // 은하수 밝기 보정: 엔진 노출은 태양 거리로 정해져 토성(햇빛 1/90)에서는 지구보다 약 2.3배 밝게 잡힌다.
        // 은하수 표면 밝기는 태양 거리와 무관하므로 지구 밤 노출보다 밝아진 만큼 은하수(메시 + 후처리 산광)를 낮춘다.
        for (const uniforms of [milkyWay, post]) {
          if (!uniforms?.uGalaxyGain || !uniforms.uExposureRelative) continue;
          uniforms.uGalaxyGain.atlasBase ??= uniforms.uGalaxyGain.value;
          uniforms.uGalaxyGain.value = uniforms.uGalaxyGain.atlasBase * galaxyExposureScale(uniforms.uExposureRelative.value);
        }
        return render.call(this, scene, ...rest);
      };
      state.restoreRender = () => { ui.renderer.render = render; };
    }
    // 지구가 아닌 천체: 노출을 땅 기준으로 잰다(하늘 칸을 땅 평균으로 채움, skyGroundMeter.js).
    // 시선을 하늘·땅으로 옮겨도 노출이 그대로라 땅 밝기가 바뀌지 않는다.
    if (!state.restoreMeter && typeof ui._meterApply === "function") {
      const apply = ui._meterApply;
      const up = new three.Vector3();
      const center = new three.Vector3();
      ui._meterApply = function (pixels, meta) {
        const body = lastView?.body;
        const observer = body && body !== "earth" ? engine.scene.objects[body] : null;
        if (!observer || ui.camera?.platform?.parent !== observer || !pixels?.length) return apply.call(this, pixels, meta);
        ui.camera.getWorldPosition(up);
        up.sub(observer.getWorldPosition(center)).normalize();
        const side = Math.round(Math.sqrt(pixels.length / 4));
        const adjusted = groundMeterPixels(pixels, groundClassifier(three, ui.camera, up, side));
        // 땅이 거의 안 보이면(하늘만 볼 때) 땅 밝기를 맞출 일이 없으므로 엔진 측광 그대로 둔다
        return apply.call(this, adjusted ?? pixels, meta);
      };
      state.restoreMeter = () => { ui._meterApply = apply; };
    }
    hideEngineMoonLabels(engine, lastView?.body === "earth" || !lastView?.body, state);
    // 고리 행성: 깊이 버퍼가 먼 행성 앞뒤를 못 가려 뒤쪽 고리가 원반 위에 비치므로 고리 셰이더에서 행성 뒤 조각을 버린다.
    // 고리는 행성을 가까이 볼 때 늦게 만들어지므로 가끔 다시 찾는다.
    if (!(state.ringCheckAge > 0)) occludeRingsBehindPlanets(engine.scene.objects);
    state.ringCheckAge = ((state.ringCheckAge ?? 0) + 1) % 120;
    // 바디피커의 '별' 표시: 분류 전체와 별 하나씩
    state.stars ??= createStarVisibility();
    state.stars.update({ root: ui.scene, ...hiddenStars() });
    // 위성에 서 있으면 모행성이 햇빛을 되비춰 밤에도 땅이 희미하게 보인다
    state.planetshine ??= createPlanetshine(three, ui.scene);
    state.planetshine.update({ objects: engine.scene.objects, body: lastView?.body, active: atlasVisible });
    // 지구에서 볼 때 달에 지는 지구 그림자(월식)
    state.lunarEclipse ??= createLunarEclipse(three);
    state.lunarEclipse.update({ objects: engine.scene.objects, camera, active: atlasVisible });
    // 위성에서 본 모행성의 밤 쪽에 태양 눈부심이 덧칠되지 않게 한다
    state.glareOccluder ??= createGlareOccluder(three);
    state.glareOccluder.update({ scene: ui.scene, objects: engine.scene.objects, body: lastView?.body, camera, active: atlasVisible });
    // 땅은 행성 반사광을 시선과 무관한 램버트 확산으로만 받는다(skyGroundTexture.js HORIZON_LIGHT)
    updatePlanetshineDirection(three, camera, state.planetshine.light.intensity > 0 ? state.planetshine.light.position : null);
    state.veil.update({
      camera, observer: engine.scene.objects[lastView?.body], sun: engine.scene.objects.sun, body: lastView?.body,
      latitude: lastView?.lat, longitude: lastView?.lon, active: atlasVisible && thickAtmosphereVeiled(),
      silhouette: state.terrain.silhouette(),
    });
    const show = atlasVisible && fov < 5 && camera.getWorldDirection(sight).dot(orionDirection) > 0.976
      && !lastVisibility?.ids.includes("nebula:m42") && !lastVisibility?.categories.includes("nebula");
    if (show && !state.loading) {
      state.loading = true;
      void import("./bakedOrionVolume").then(({ createBakedOrionVolume, disposeBakedOrionVolume }) => {
        if (orionPreview !== state) return;
        const mesh = createBakedOrionVolume(three);
        const origin = new three.Vector3(...equatorialToScene(85.246, -2.459)).multiplyScalar(400);
        const towardObserver = origin.clone().normalize().negate();
        const north = new three.Vector3(...equatorialToScene(0, 90));
        const right = new three.Vector3().crossVectors(north, towardObserver).normalize();
        const up = new three.Vector3().crossVectors(towardObserver, right);
        mesh.position.copy(origin);
        mesh.quaternion.setFromRotationMatrix(new three.Matrix4().makeBasis(right, up, towardObserver));
        mesh.visible = false;
        // 오리온 성운 미리보기 레이마칭 샘플을 초저사양에서는 20단계로 낮춘다.
        mesh.material.uniforms.uSampleCount.value = isSuperLowQuality() ? 20 : 40;
        const group = new three.Group();
        group.scale.setScalar(PARSEC_METERS);
        group.add(mesh);
        ui.scene.add(group);
        state.mesh = mesh;
        state.dispose = () => {
          disposeBakedOrionVolume(mesh);
          group.removeFromParent();
        };
      }).catch(error => console.error("Could not prepare Orion sky preview", error));
    }
    const mesh = state.mesh;
    if (mesh) {
      mesh.visible = Boolean(show && mesh.userData.ready);
      if (mesh.visible) {
        const uniforms = mesh.material.uniforms;
        // 지상에서 보는 성운은 매우 흐리게(다른 성운 모형과 같은 0.12)
        uniforms.uOpacity.value = 0.12 * Math.min(1, (5 - fov) / 3);
        uniforms.uCoreZoom.value = 1 - Math.min(1, fov / 2);
        mesh.worldToLocal(uniforms.uCamera.value.copy(camera.getWorldPosition(cameraPosition)));
      }
    }
    return renderLoop.apply(this, args);
  };
}

const FRAME_URL = `${import.meta.env.BASE_URL}sky/ground.html`;
// 엔진이 첫 신호(engine)도 보내지 않으면 번들이 없는 것으로 본다.
const BOOT_SIGNAL_MS = 5000;
const READY_TIMEOUT_MS = 120000;

const HIDDEN = "position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;z-index:-1;";
const SHOWN = "position:fixed;inset:0;width:100%;height:100%;border:0;opacity:1;pointer-events:auto;z-index:70;";
// 부트는 작은 뷰로 빠르게 올리고, ready 뒤 풀뷰포트로 데운 다음 HIDDEN(풀크기)으로 유지한다.
const BOOT = "position:fixed;top:0;left:0;width:min(100%,640px);height:min(100%,360px);border:0;opacity:1;pointer-events:none;z-index:-1;";
const WARM_MS = 4000;
let seekFrame = 0;
let atlasVisible = false;
let resizeWarmTimer;
let lastWarmSize = "";

let frame = null;
let loading = null;
let ready = false;
let lastView = null;
let lastClock = 0;
let skyDragCamera = null;
// 소천체 표(skyBodies.js가 보낸 것)와 지금까지 받은 궤도선. 천구가 준비되면(또 다시 보일 때) 다시 보낸다.
let lastBodies = null;
// 숨길 분류·천체(skyVisibility.js가 보낸 것)
let lastVisibility = null;
let personalVisibility = null;
let previousSkyDisplay = null;
const lastOrbits = new Map();
const orbitRequestListeners = new Set();
const gazeListeners = new Set();
const timeListeners = new Set();
const pickListeners = new Set();
const keyListeners = new Set();
const pointerListeners = new Set();

// 지상 천구의 표시 설정(태양계 화면과는 따로 가진다). 천구가 준비되기 전에 바꿔도 준비되면 그대로 적용한다.
export const SKY_SETTING_DEFAULTS = Object.freeze({ labels: true, orbits: false, asterisms: true, clouds: true, grid: false });
export const skySettings = reactive({ ...SKY_SETTING_DEFAULTS });
export const skyGridMode = reactive({ value: "off" });

export function cycleSkyGrid() {
  const modes = ["off", "horizontal", "equatorial"];
  skyGridMode.value = modes[(modes.indexOf(skyGridMode.value) + 1) % modes.length];
  setSkySetting("grid", skyGridMode.value === "equatorial");
}

function skyDisplayState() {
  return {
    labels: skySettings.labels, orbits: skySettings.orbits, asterisms: skySettings.asterisms,
    clouds: skySettings.clouds, gridMode: skyGridMode.value,
    hidden: { ids: [...(lastVisibility?.ids ?? [])], categories: [...(lastVisibility?.categories ?? [])] },
  };
}

export function beginSharedSkyDisplay(display) {
  if (!display) return;
  previousSkyDisplay ??= skyDisplayState();
  applySkyDisplay(display);
}

export function endSharedSkyDisplay() {
  if (!previousSkyDisplay) return;
  const display = { ...previousSkyDisplay, hidden: personalVisibility ?? previousSkyDisplay.hidden };
  previousSkyDisplay = null;
  applySkyDisplay(display);
}

function applySkyDisplay(display) {
  const { labels, orbits, asterisms, clouds, gridMode, hidden } = display;
  Object.assign(skySettings, { labels, orbits, asterisms, clouds, grid: gridMode === "equatorial" });
  skyGridMode.value = gridMode;
  lastVisibility = { ids: [...hidden.ids], categories: [...hidden.categories] };
  postSettings();
  if (ready) post({ type: "atlas:visibility", ...lastVisibility });
}

let capturePending = false;
let captureSubject = null;
export function setAtlasCaptureSubject(subject) {
  captureSubject = subject;
}

export async function captureAtlasSky() {
  const engine = ready && frame?.contentWindow?.c;
  const ui = engine?.ui;
  const renderer = ui?.renderer;
  if (!atlasVisible || !lastView || !renderer || typeof ui._drawFrame !== "function" || capturePending) throw new Error("천구가 준비된 뒤 촬영해 주세요.");
  capturePending = true;
  const original = ui._drawFrame;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        detach();
        reject(new Error("천구의 다음 프레임을 촬영하지 못했습니다."));
      }, 3000);
      function detach() {
        clearTimeout(timer);
        if (ui._drawFrame === capture) ui._drawFrame = original;
      }
      function capture(...args) {
        const result = original.apply(this, args);
        detach();
        try {
          const { body, lat, lon, alt } = lastView;
          const { camera } = ui;
          const timeMs = Math.round(engine.time.simTime);
          const d = Math.PI / 180;
          const p = lat * d, l = lon * d;
          const ray = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
          const up = ray.x * Math.cos(p) * Math.cos(l) + ray.y * Math.sin(p) - ray.z * Math.cos(p) * Math.sin(l);
          const north = -ray.x * Math.sin(p) * Math.cos(l) + ray.y * Math.cos(p) + ray.z * Math.sin(p) * Math.sin(l);
          const east = -ray.x * Math.sin(l) - ray.z * Math.cos(l);
          const sky = { body, lat, lon, alt, timeMs, fov: camera.fov, display: skyDisplayState(),
            azimuth: (Math.atan2(east, north) / d + 360) % 360,
            altitude: Math.asin(Math.max(-1, Math.min(1, up))) / d };
          if (captureSubject) sky.subject = captureSubject;
          const canvas = renderer.domElement;
          // Read the composited frame before the browser clears the WebGL buffer.
          const image = document.createElement("canvas");
          const scale = Math.min(1, 1920 / Math.max(canvas.width, canvas.height));
          image.width = Math.round(canvas.width * scale);
          image.height = Math.round(canvas.height * scale);
          const context = image.getContext("2d");
          context.drawImage(canvas, 0, 0, image.width, image.height);
          const grid = document.querySelector(".horizontal-sky-grid");
          if (skyGridMode.value === "horizontal" && grid?.width && grid.height) {
            context.drawImage(grid, 0, 0, image.width, image.height);
          }
          image.toBlob(blob => blob ? resolve({ image: blob, sky }) : reject(new Error("사진을 만들지 못했습니다.")), "image/jpeg", .9);
        } catch (error) { reject(error); }
        return result;
      }
      ui._drawFrame = capture;
    });
  } finally { capturePending = false; }
}

export function atlasFieldOfView() {
  return frame?.contentWindow?.c?.ui?.camera?.fov;
}
/**
 * 지구에서는 위성 이름표와 점을 덧그림(SkyBodies, JPL Horizons 위치)이 그린다. 엔진도 위성마다 자기 궤도 모형 위치에
 * 이름표('label LOD')와 몸체('planet LOD')를 그려, 확대하면 같은 위성이 두 번(서로 다른 자리에) 보였다.
 * 지구에서는 엔진 위성 이름표와 몸체를 내린다.
 * 달(지구의 위성)은 덧그림에 없으므로 남긴다. 다른 천체에 서면 덧그림이 위성을 그리지 않으므로 엔진 이름표를 되살린다.
 */
function engineMoonLabels(engine, state) {
  // 이름표 LOD는 천체 노드 아래가 아니라 궤도 자리('new planet') 아래에 있다. 이름표가 가리키는 이름으로 찾는다
  if (state.moonLabels && ++state.moonLabelAge < 120) return state.moonLabels;
  const objects = engine.scene.objects ?? {};
  const labels = [];
  engine.ui.scene.traverse((node) => {
    if (node.name !== "label LOD") return;
    let name = null;
    node.traverse((child) => { name ??= child.userData?.labelTargets?.[0]?.name ?? null; });
    const object = name && objects[String(name).toLowerCase()];
    const parent = object?.props?.parent?.name ?? object?.props?.parent;
    if (object?.props?.type === "moon" && parent !== "earth") labels.push(node);
  });
  // 위성 몸체(점·모형)도 같다: 엔진 위성은 궤도 모형 자리에 'planet LOD'(멀면 'far point' 점, 가까우면 모형)로 그려져,
  // 덧그림 점과 함께 같은 위성이 두 개씩 보였다(화성에서 위성 4개). 지구에서는 엔진 위성 몸체도 내린다.
  for (const object of Object.values(objects)) {
    const parent = object?.props?.parent?.name ?? object?.props?.parent;
    const lod = object?.parent;
    if (object?.props?.type === "moon" && parent && parent !== "earth" && lod?.isLOD) labels.push(lod);
  }
  state.moonLabels = labels;
  state.moonLabelAge = 0;
  return labels;
}
function hideEngineMoonLabels(engine, earth, state) {
  state.hiddenMoonLabels ??= new Set();
  if (earth) {
    for (const label of engineMoonLabels(engine, state)) {
      if (label.visible) { label.visible = false; state.hiddenMoonLabels.add(label); }
    }
  } else if (state.hiddenMoonLabels.size) {
    for (const node of state.hiddenMoonLabels) node.visible = node.isLOD ? true : skySettings.labels !== false;
    state.hiddenMoonLabels.clear();
  }
}
const STAR_BY_ID = new Map(SKY_OBJECTS.filter((object) => object.category === "bright")
  .map((object) => [object.id.toLowerCase(), object]));
let hiddenStarsCache = { source: null, value: { hideAll: false, stars: [] } };
/** 숨길 별: '별'(bright) 분류 전체 여부와 하나씩 숨긴 별의 장면 방향 */
function hiddenStars() {
  if (hiddenStarsCache.source === lastVisibility) return hiddenStarsCache.value;
  const stars = (lastVisibility?.ids ?? []).map((id) => STAR_BY_ID.get(String(id).toLowerCase())).filter(Boolean)
    .map((object) => ({ id: object.id, direction: equatorialToScene(object.raDeg, object.dec) }));
  const value = { hideAll: Boolean(lastVisibility?.categories?.includes("bright")), stars };
  hiddenStarsCache = { source: lastVisibility, value };
  return value;
}
/** 지구 밤하늘의 상대 노출(엔진 uExposureRelative). 이보다 노출이 높으면 은하수를 그만큼 낮춘다 */
export const EARTH_NIGHT_EXPOSURE_RELATIVE = 38.6;
export function galaxyExposureScale(exposureRelative) {
  return exposureRelative > EARTH_NIGHT_EXPOSURE_RELATIVE ? EARTH_NIGHT_EXPOSURE_RELATIVE / exposureRelative : 1;
}
/** 금성·타이탄에 서 있고 '대기'(구름 설정)가 켜져 있으면 하늘이 대기에 가려진다. */
export function thickAtmosphereVeiled(body = lastView?.body) {
  return Boolean(skySettings.clouds && hasThickAtmosphere(body));
}
/** 대기가 있는 천체(지구 제외)에서 '대기'를 끄면 엔진의 대기 산란도 끄고 대기 없는 하늘을 보여 준다. */
export function atmosphereRemoved(body = lastView?.body) {
  return Boolean(!skySettings.clouds && hasAtmosphere(body));
}
// 천구 엔진의 설정 문자: p 행성 이름표, l 별 이름표, o 궤도, a 별자리선, i 지구 구름, e 적도 좌표격자.
// 대기가 하늘을 가려도 이름표·궤도·별자리선 같은 안내선은 버튼대로 보인다(대기 막 위에 그린다).
function settingLetters() {
  return { p: skySettings.labels, l: skySettings.labels, o: skySettings.orbits,
    a: skySettings.asterisms, i: skySettings.clouds, e: skySettings.grid, x: false };
}
function postSettings() {
  post({ type: "atlas:settings", settings: settingLetters() });
}

function post(message) {
  frame?.contentWindow?.postMessage(message, window.location.origin);
}

const hoverStarPosition = new Vector3();
const hoverObserverPosition = new Vector3();
const hoverObserverUp = new Vector3();

// Match the iframe's body-fixed horizonAxes and use its actual rendered positions.
export function atlasSurfacePosition(body, targetId, latitude, longitude) {
  const engine = ready && frame?.contentWindow?.c;
  const observer = engine?.scene?.objects?.[body];
  const camera = engine?.ui?.camera;
  if (!observer || camera?.platform?.parent !== observer) return null;
  const object = typeof targetId === "string" ? engine.scene.objects[targetId.toLowerCase()] : null;
  if (observer === object) return null;
  const hip = !object && typeof targetId === "string"
    ? engine.scene.asterisms?.stars?.catalog?.reifyName(targetId)?.[2]
    : targetId;
  const worldPoint = object
    ? object.getWorldPosition(new Vector3())
    : typeof targetId === "object" && Number.isFinite(targetId?.raDeg) && Number.isFinite(targetId?.dec)
      ? new Vector3(...equatorialToScene(targetId.raDeg, targetId.dec)).multiplyScalar(PARSEC_METERS * 388.5)
      : atlasStarWorldPosition(engine, hip, new Vector3());
  if (!worldPoint) return null;
  const point = observer.worldToLocal(worldPoint)
    .sub(observer.worldToLocal(camera.getWorldPosition(new Vector3())));
  const distance = point.length();
  if (!Number.isFinite(distance) || distance <= 0) return null;
  point.divideScalar(distance);
  const d = Math.PI / 180, p = latitude * d, l = longitude * d;
  const up = point.x * Math.cos(p) * Math.cos(l) + point.y * Math.sin(p) - point.z * Math.cos(p) * Math.sin(l);
  const north = -point.x * Math.sin(p) * Math.cos(l) + point.y * Math.cos(p) + point.z * Math.sin(p) * Math.sin(l);
  const east = -point.x * Math.sin(l) - point.z * Math.cos(l);
  return {
    azimuth: (Math.atan2(east, north) / d + 360) % 360,
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / d,
    angularDiameter: object?.props?.radius?.scalar > 0
      ? 2 * Math.asin(Math.min(1, object.props.radius.scalar / distance)) / d : null,
  };
}

function atlasStarWorldPosition(engine, hip, point) {
  const stars = engine?.scene?.asterisms?.stars;
  const star = stars?.catalog?.starByHip.get(hip);
  return star ? (stars.starPoints ?? stars).localToWorld(point.set(star.x, star.y, star.z)) : null;
}

export function atlasStarScreenPosition(hip) {
  if (!ready) return null;
  // The same-origin sky iframe exposes its engine as window.c.
  const engine = frame?.contentWindow?.c;
  const point = atlasStarWorldPosition(engine, hip, hoverStarPosition);
  return projectAtlasPoint(engine, point);
}

export function atlasObjectScreenPosition(object, selection) {
  const engine = ready && frame?.contentWindow?.c;
  return projectAtlasPoint(engine, atlasObjectWorldPosition(object, selection));
}

export function atlasObjectWorldPosition(object, selection) {
  const engine = ready && frame?.contentWindow?.c;
  if (!engine || !selection) return null;
  const id = String(object?.skyId ?? object?.engine ?? object?.id ?? selection.name).toLowerCase();
  const objects = engine.scene.objects;
  const overlay = objects.earth?.orbitPosition?.getObjectByName("SkyBodies");
  if (selection.sky || !objects[id]) {
    for (const sprites of overlay?.children ?? []) {
      const index = sprites.userData.labelTargets?.findIndex(target => target.name === id) ?? -1;
      const positions = sprites.userData.sheet?.positionAttribute;
      if (index < 0 || !positions || !sprites.visible) continue;
      const point = hoverStarPosition.fromBufferAttribute(positions, index);
      if (point.lengthSq() > 0) return sprites.localToWorld(point);
    }
  }
  if (objects[id] && objects[id] !== engine.ui.camera.platform?.parent) {
    return objects[id].getWorldPosition(hoverStarPosition);
  }
  if (selection.kind === "star") {
    const catalog = engine.scene.asterisms?.stars?.catalog;
    const hip = object?.id?.startsWith("hip:") ? Number(object.id.slice(4))
      : catalog?.reifyName(object?.en ?? selection.name)?.[2];
    return atlasStarWorldPosition(engine, hip, hoverStarPosition);
  }
  return null;
}

function projectAtlasPoint(engine, point) {
  const camera = engine?.ui?.camera;
  const observer = camera?.platform?.parent;
  if (!observer || !point) return null;
  camera.getWorldPosition(hoverObserverPosition);
  observer.getWorldPosition(hoverObserverUp);
  hoverObserverUp.subVectors(hoverObserverPosition, hoverObserverUp);
  if (point.sub(hoverObserverPosition).dot(hoverObserverUp) <= 0) return null;
  point.add(hoverObserverPosition).applyMatrix4(camera.matrixWorldInverse);
  if (point.z >= 0) return null;
  point.applyMatrix4(camera.projectionMatrix);
  if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
  const bounds = frame.getBoundingClientRect();
  return { x: bounds.left + (point.x + 1) * bounds.width / 2,
    y: bounds.top + (1 - point.y) * bounds.height / 2 };
}

let styledLines;
let daylightTarget = 0;
let daylightAltitude = -12;
let selectedAsterism = null;

export function setAtlasConstellationStyle(sunAltitude, selection) {
  daylightAltitude = sunAltitude;
  const amount = Math.max(0, Math.min(1, (sunAltitude + 12) / 20));
  daylightTarget = amount * amount * (3 - 2 * amount);
  selectedAsterism = selection;
  const engine = ready && frame?.contentWindow?.c;
  const asterisms = engine?.scene?.asterisms;
  const mesh = asterisms?.getObjectByName("AsterismLines");
  if (!mesh || styledLines?.mesh === mesh) return;

  const { geometry, material } = mesh;
  const vertex = material.vertexShader;
  const widthLine = "w *= 1.0 + boost;";
  const alphaLine = "vAlpha = max(uOpacity, boost);";
  if (!vertex?.includes(widthLine) || !vertex.includes(alphaLine)) return;
  const groups = [];
  const catalog = asterisms.stars.catalog;
  for (const [name, constellation] of asterisms.catalog.byName) {
    const count = constellation.paths.reduce((sum, path) => sum + Math.max(0,
      path.filter(star => catalog.starByHip.has(catalog.reifyName(star)[2])).length - 1), 0);
    groups.push({ name, count });
  }
  const colorAttribute = geometry.getAttribute("aColor");
  const segmentCount = colorAttribute.count;
  if (groups.reduce((sum, group) => sum + group.count, 0) !== segmentCount) return;
  const groupIds = new engine.three.InstancedBufferAttribute(new colorAttribute.array.constructor(segmentCount), 1);
  geometry.setAttribute("atlasConstellationId", groupIds);

  const uniforms = material.uniforms;
  const direction = new Vector3();
  const observer = new Vector3();
  Object.assign(uniforms, {
    atlasDaylight: { value: daylightTarget },
    atlasSunDirection: { value: direction },
    atlasSelection: { value: new engine.three.Vector4(-1, 0, -1, 0) },
  });
  material.vertexShader = `
    attribute float atlasConstellationId;
    uniform float atlasDaylight;
    uniform vec3 atlasSunDirection;
    uniform vec4 atlasSelection;
  ` + vertex.replace(widthLine, `${widthLine}
    float selected = (1.0 - step(0.5, abs(atlasConstellationId - atlasSelection.x))) * atlasSelection.y
      + (1.0 - step(0.5, abs(atlasConstellationId - atlasSelection.z))) * atlasSelection.w;
    w += 0.55 * atlasDaylight + 0.85 * selected;
    // Lavender stays bright on blue sky and darkens against the solar glare.
    float glare = smoothstep(0.970, 0.998, dot(normalize(atEnd ? ve : vs), atlasSunDirection));
    vec3 lavender = mix(vec3(0.89, 0.81, 1.0), vec3(0.26, 0.13, 0.44), glare);
    color = mix(color, lavender, atlasDaylight);
    color = mix(color, vec3(1.0, 0.94, 1.0), selected * mix(0.52, 0.12, atlasDaylight * glare));
  `).replace(alphaLine, "vAlpha = mix(max(uOpacity, boost), 0.98, clamp(atlasDaylight + selected * 0.4, 0.0, 1.0));");
  material.needsUpdate = true;

  const beforeRender = mesh.onBeforeRender;
  let lastVisibilityState;
  let lastFrame = performance.now();
  let current = -1;
  let previous = -1;
  let currentWeight = 0;
  let previousWeight = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  mesh.onBeforeRender = function (...args) {
    beforeRender.apply(this, args);
    if (lastVisibilityState !== lastVisibility) {
      lastVisibilityState = lastVisibility;
      const hidden = new Set(lastVisibility?.ids.map(id => id.toLowerCase()));
      const allHidden = lastVisibility?.categories.includes("constellation");
      let offset = 0;
      for (const [index, { name, count }] of groups.entries()) {
        if (allHidden || hidden.has(`con:${name.toLowerCase()}`)) continue;
        groupIds.array.fill(index, offset, offset + count);
        offset += count;
      }
      groupIds.needsUpdate = true;
    }
    const now = performance.now();
    const blend = reduced.matches ? 1 : 1 - Math.exp(-Math.min(100, now - lastFrame) / 90);
    lastFrame = now;
    // 금성·타이탄처럼 두꺼운 대기가 하늘을 덮으면 푸른 낮하늘이 없으므로, 낮용(굵고 불투명한) 선 대신 밤 스타일로 둔다
    const daylight = thickAtmosphereVeiled() ? 0 : daylightTarget;
    uniforms.atlasDaylight.value += (daylight - uniforms.atlasDaylight.value) * blend;
    const target = groups.findIndex(group => group.name === selectedAsterism);
    if (target !== current) {
      previous = current;
      previousWeight = currentWeight;
      current = target;
      currentWeight = 0;
    }
    currentWeight += ((current < 0 ? 0 : 1) - currentWeight) * blend;
    previousWeight *= 1 - blend;
    uniforms.atlasSelection.value.set(current, currentWeight, previous, previousWeight);

    const camera = args[2];
    camera.getWorldPosition(observer);
    const sun = engine.scene.objects.sun;
    if (sun) sun.getWorldPosition(direction);
    else direction.set(0, 0, 0);
    direction.sub(observer).transformDirection(camera.matrixWorldInverse);
  };
  styledLines = { mesh };
}

function onMessage(event) {
  if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
  if (event.data?.type === "atlas:gaze") {
    for (const listener of gazeListeners) listener(event.data);
  } else if (event.data?.type === "atlas:time") {
    for (const listener of timeListeners) listener(event.data);
  } else if (event.data?.type === "atlas:pick") {
    for (const listener of pickListeners) listener(event.data);
  } else if (event.data?.type === "atlas:key") {
    for (const listener of keyListeners) listener(event.data);
  } else if (event.data?.type === "atlas:need-orbit") {
    for (const listener of orbitRequestListeners) listener(event.data);
  }
}

const LOW_SKY_TEXTURE_WIDTH = 2048;
// 비-3D 화면(플래너·커뮤니티)을 잠깐 오갈 때는 천구를 90초간 유휴 보존해 반복 재로딩을 막는다.
const RELEASE_DELAY_MS = 90000;
let releaseTimer;
const releaseListeners = new Set();
const lowQuality = () => isLowQuality();

/** 천구가 메모리를 비우면 알려 준다(다음 진입 때 다시 준비하도록). */
export function onAtlasRelease(listener) {
  releaseListeners.add(listener);
  return () => releaseListeners.delete(listener);
}

function releaseAtlas() {
  if (!frame || atlasVisible) return;
  // iframe를 지우기만 하면 GPU 메모리가 가비지 수집 때까지 남는다. 문맥을 바로 내려놓는다.
  try {
    const renderer = frame.contentWindow?.c?.ui?.renderer;
    renderer?.dispose();
    renderer?.forceContextLoss();
  } catch {
    // 이미 사라진 엔진이면 그냥 지운다.
  }
  dispose();
  for (const listener of releaseListeners) listener();
}

/** 무거운 다른 3D 모드로 전환하기 직전 천구 WebGL 문맥과 VRAM을 즉시 비운다. */
export function releaseAtlasNow() {
  clearTimeout(releaseTimer);
  atlasVisible = false;
  if (!frame) return;
  releaseAtlas();
}

/** 엔진의 표면 텍스처는 준비 신호 뒤에도 늦게 도착하므로 몇 번 더 확인한다. */
function scheduleTextureCap() {
  if (!lowQuality()) return;
  // 초저사양에서는 천구 표면 텍스처 상한을 1K(1024px)로 낮춰 축소 재업로드한다.
  const cap = Math.min(LOW_SKY_TEXTURE_WIDTH, textureMaxWidth());
  for (const ms of [0, 2000, 6000, 15000]) setTimeout(() => capSkyTextures(cap), ms);
}

/** 천구 엔진이 직접 불러온 큰 표면 텍스처(지구·달 등)를 최대 폭으로 줄여 다시 올린다. */
function capSkyTextures(maxWidth) {
  const scene = frame?.contentWindow?.c?.ui?.scene;
  if (!scene) return;
  const done = new Set();
  scene.traverse((object) => {
    for (const material of [].concat(object.material || [])) {
      for (const texture of Object.values(material)) {
        if (!texture?.isTexture || done.has(texture)) continue;
        done.add(texture);
        const image = texture.image;
        const photo = image && (image.tagName === "IMG" || image.constructor?.name === "ImageBitmap");
        if (!photo || !(image.width > maxWidth)) continue;
        const canvas = document.createElement("canvas");
        canvas.width = maxWidth;
        canvas.height = Math.max(1, Math.round(image.height * maxWidth / image.width));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        texture.image = canvas;
        texture.needsUpdate = true;
      }
    }
  });
}

function dispose() {
  cancelAnimationFrame(seekFrame);
  seekFrame = 0;
  frame?.remove();
  frame = null;
  styledLines = null;
  orionPreview?.dispose?.();
  orionPreview?.nebulae?.dispose();
  orionPreview?.veil?.dispose();
  orionPreview?.restoreRender?.();
  orionPreview?.restoreMeter?.();
  orionPreview?.terrain?.dispose();
  orionPreview?.groundTexture?.dispose();
  orionPreview?.planetshine?.dispose();
  orionPreview?.stars?.dispose();
  orionPreview?.earthDaymap?.dispose();
  orionPreview = null;
  skyDragCamera = null;
  ready = false;
  loading = null;
  window.removeEventListener("message", onMessage);
}

/**
 * 풀뷰포트 크기로 리사이즈한 뒤 몇 프레임 그려 셰이더·버퍼를 데운다.
 * 끝나면 같은 풀크기의 HIDDEN으로 두어, 나중에 showAtlas 때 리사이즈가 없게 한다.
 *
 * @returns {Promise<void>}
 */
function warmAtlasDisplay(warmLighting = false) {
  if (!frame || !ready || atlasVisible) return Promise.resolve();
  frame.style.cssText = HIDDEN;
  applySkyInputPreferences();
  enhanceSkyBodyTextures();
  return new Promise((resolve) => {
    let done = false;
    const finishWarm = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener("message", onWarmed);
      if (!atlasVisible) {
        post({ type: "atlas:active", value: false });
        if (frame) frame.style.cssText = HIDDEN;
      }
      resolve();
    };
    function onWarmed(event) {
      if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
      if (event.data?.type === "atlas:warmed") finishWarm();
    }
    const timer = setTimeout(finishWarm, WARM_MS);
    window.addEventListener("message", onWarmed);
    post({ type: "atlas:warm", frames: 5, warmLighting });
  });
}

/**
 * 천구를 숨긴 채 미리 불러온다. 이미 불러왔거나 불러오는 중이면 같은 약속을 돌려준다.
 *
 * @param {(stage: string) => void} [onProgress] 'engine' → 'earth' → 'sky'
 * @returns {Promise<boolean>} 준비되었는지(번들이 없거나 실패하면 false, 앱은 계속 열린다)
 */
export function preloadAtlas(onProgress = () => {}) {
  if (loading) return loading;
  // 번들이 없을 때 호스트가 index.html을 대신 돌려주면 이 앱이 iframe 안에서 또 떠 자기 자신을 겹겹이 올린다.
  if (window.self !== window.top) return Promise.resolve(false);
  clearTimeout(releaseTimer);
  if (lowQuality()) skySettings.clouds = false;
  loading = new Promise((resolve) => {
    let settled = false;
    const finish = async (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(bootTimer);
      clearTimeout(readyTimer);
      window.removeEventListener("message", onBoot);
      ready = ok;
      if (!ok) {
        dispose();
        resolve(false);
        return;
      }
      replaySky();
      // 로딩 화면이 가린 동안 풀해상도로 데워, 플라네타리움 첫 진입 프리즈를 줄인다.
      onProgress("warm");
      await warmAtlasDisplay(true);
      resolve(true);
    };
    function onBoot(event) {
      if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
      const data = event.data;
      if (data?.type === "atlas:progress") {
        clearTimeout(bootTimer);
        if (data.stage === "engine") postSettings();
        onProgress(data.stage);
      } else if (data?.type === "atlas:ready") void finish(true);
      else if (data?.type === "atlas:error") void finish(false);
    }
    const bootTimer = setTimeout(() => void finish(false), BOOT_SIGNAL_MS);
    const readyTimer = setTimeout(() => void finish(false), READY_TIMEOUT_MS);
    window.addEventListener("message", onBoot);
    window.addEventListener("message", onMessage);
    frame = document.createElement("iframe");
    frame.title = "Solar Atlas 지상 천구";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = BOOT;
    // 낮음 품질: 대표 별 이름만 그리는 가벼운 천구로 띄운다(이름표 텍스처가 수백 MB를 차지한다).
    frame.src = lowQuality() ? `${FRAME_URL}?lite=1` : FRAME_URL;
    document.body.appendChild(frame);
  });
  return loading;
}

function applySkyInputPreferences() {
  if (!frame?.contentWindow || !ready) return;
  frame.contentWindow.atlasPauseCode = preferences.bindings.pause;
  const ui = frame.contentWindow.c?.ui;
  const camera = ui?.camera;
  if (!camera) return;
  const ratio = renderPixelRatio(2);
  if (ui.renderer.getPixelRatio() !== ratio) {
    ui.renderer.setPixelRatio(ratio);
    ui.onResize();
  }
  if (skyDragCamera === camera) return;
  const renderLoop = ui.renderLoop;
  let lastDraw = -Infinity;
  ui.renderLoop = function (now) {
    if (preferences.fps && now - lastDraw < 1000 / preferences.fps - 1) return;
    lastDraw = now;
    return renderLoop.call(this, now);
  };
  skyDragCamera = camera;
  let inPointerMove = false;
  frame.contentWindow.addEventListener("pointermove", () => {
    inPointerMove = true;
    setTimeout(() => { inPointerMove = false; }, 0);
  }, true);
  // 천구 캔버스는 pointerdown 기본 동작을 막아 iframe이 초점을 가져가지 않는다. 그래서 바깥 문서는 하늘을 누른 걸
  // 알 수 없으므로(blur도 오지 않는다) 여기서 직접 알린다.
  frame.contentWindow.addEventListener("pointerdown", (event) => {
    for (const listener of pointerListeners) listener(event);
  }, true);
  for (const method of ["rotateX", "rotateY"]) {
    const original = camera[method];
    camera[method] = function (angle) {
      return original.call(this, inPointerMove ? angle * preferences.skySensitivity : angle);
    };
  }
}
watch(() => [preferences.bindings.pause, preferences.resolution], applySkyInputPreferences, { flush: "sync" });

const UNIVERSE_BODY_TEXTURES = {
  moon: "/assets/8k_moon.jpg",
  mars: "/assets/8k_mars.jpg",
  mercury: "/assets/8k_mercury.jpg",
  venus: "/assets/4k_venus_atmosphere.jpg",
};

let zoomTarget = null;
let trackingPoint = null;
export function setAtlasZoomTarget(resolve, resolvePoint = null) {
  zoomTarget = resolve;
  trackingPoint = resolvePoint;
  if (frame?.contentWindow) {
    frame.contentWindow.atlasZoomTarget = zoomTarget;
    frame.contentWindow.atlasTrackingPoint = trackingPoint;
  }
}

/** 천구(iframe) 쪽 THREE로 텍스처를 만든다. 이미지는 품질별 최대 크기로 줄여 워커에서 디코딩한 것(이미 위아래를 뒤집었다). */
function skyTexture(THREE, path, onLoad) {
  textureImage(path, textureMaxWidth()).then((image) => {
    if (!image) return;
    const texture = new THREE.Texture(image);
    texture.flipY = typeof ImageBitmap === "undefined" || !(image instanceof ImageBitmap);
    texture.needsUpdate = true;
    onLoad(texture);
  });
}

/** 유니버스 모드와 같은 고해상 텍스처를 천구 Planet 메시에 입혀, 휠 줌 시 표면이 또렷해지게 한다. */
function enhanceSkyBodyTextures() {
  const engine = frame?.contentWindow?.c;
  const THREE = engine?.three;
  const objects = engine?.scene?.objects;
  if (!THREE || !objects) return;
  for (const [id, path] of Object.entries(UNIVERSE_BODY_TEXTURES)) {
    const node = objects[id];
    if (!node) continue;
    skyTexture(THREE, path, (texture) => {
      node.traverse?.((child) => {
        if (!child.isMesh || !child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (!material.map) continue;
          material.map = texture;
          material.needsUpdate = true;
        }
      });
    });
  }
}

function replaySky() {
  scheduleTextureCap();
  applySkyInputPreferences();
  setAtlasConstellationStyle(daylightAltitude, selectedAsterism);
  enhanceSkyBodyTextures();
  if (lastVisibility) post({ type: "atlas:visibility", ...lastVisibility });
  postObserverBodies();
  for (const orbit of lastOrbits.values()) post({ type: "atlas:orbit", ...orbit });
}

/**
 * 소천체의 적경·적위 표를 천구에 보낸다(천구가 준비되기 전이면 준비된 뒤에 보낸다).
 *
 * @param {{startMs: number, stepMs: number, count: number, bodies: object[]}} table
 */
export function setAtlasBodies(table) {
  lastBodies = table;
  if (ready) postObserverBodies();
}

function postObserverBodies() {
  if (!lastBodies) return;
  const bodies = !lastView?.body || lastView.body === "earth" ? lastBodies.bodies
    : lastBodies.bodies.filter(({ category }) => category === "nebula" || category === "galaxy");
  post({ type: "atlas:bodies", ...lastBodies, bodies });
}

/**
 * 천구에서 숨길 분류와 천체를 보낸다(천구가 준비되기 전이면 준비된 뒤에 보낸다).
 *
 * @param {{categories: string[], ids: string[]}} hidden 숨길 분류 키와 개별 천체 id
 */
export function setAtlasVisibility(hidden) {
  personalVisibility = hidden;
  if (previousSkyDisplay) return;
  lastVisibility = hidden;
  if (ready) post({ type: "atlas:visibility", ...hidden });
}

/**
 * 소천체 한 개의 궤도선을 천구에 보낸다.
 *
 * @param {{id: string, center: string, points: number[]}} orbit
 */
export function setAtlasOrbit(orbit) {
  lastOrbits.set(orbit.id, orbit);
  if (ready) post({ type: "atlas:orbit", ...orbit });
}

/**
 * 천구에서 소천체를 클릭했을 때 그 궤도 요소를 달라는 요청을 받는다.
 *
 * @param {(event: {id: string, timeMs: number}) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasOrbitRequest(listener) {
  orbitRequestListeners.add(listener);
  return () => orbitRequestListeners.delete(listener);
}

/** @returns {boolean} 천구가 준비되어 보여 줄 수 있는지 */
export function atlasReady() {
  return ready;
}

export function pauseVisibleAtlas(paused) {
  if (atlasVisible && ready) post({ type: "atlas:active", value: !paused });
}

/**
 * 천구를 화면에 보이거나 숨긴다. 숨기면 그리기도 멈춰 GPU를 쓰지 않는다.
 *
 * @param {boolean} visible
 */
export function showAtlas(visible) {
  if (!frame || !ready) return;
  clearTimeout(releaseTimer);
  // 낮음 품질에서는 숨긴 천구를 메모리에 두지 않는다. 다시 들어오면 새로 불러온다.
  if (!visible && lowQuality()) releaseTimer = setTimeout(releaseAtlas, RELEASE_DELAY_MS);
  atlasVisible = visible;
  frame.style.cssText = visible ? SHOWN : HIDDEN;
  frame.tabIndex = visible ? 0 : -1;
  frame.setAttribute("aria-hidden", String(!visible));
  post({ type: "atlas:active", value: visible });
  if (visible) {
    scheduleTextureCap();
    frame.contentWindow.atlasZoomTarget = zoomTarget;
    frame.contentWindow.atlasTrackingPoint = trackingPoint;
    frame.contentWindow.atlasClearPick = () => {
      for (const listener of pickListeners) listener({ pick: null });
    };
    const engine = frame.contentWindow?.c;
    if (engine) {
      attachOrionPreview(engine);
      enrichNightSky(engine);
      patchMissingMeridians(engine);
    }
    postSettings();
    if (lastView) post({ type: "atlas:view", ...lastView });
    post({ type: "atlas:clock", factor: lastClock });
    frame.focus();
    lastWarmSize = `${window.innerWidth}x${window.innerHeight}`;
  }
}

/** 창 크기가 바뀌면 숨긴 채 풀해상도로 다시 데워, 다음 진입 프리즈를 줄인다. */
function scheduleResizeWarm() {
  if (!ready || !frame || atlasVisible) return;
  const size = `${window.innerWidth}x${window.innerHeight}`;
  if (size === lastWarmSize) return;
  clearTimeout(resizeWarmTimer);
  resizeWarmTimer = setTimeout(() => {
    if (!ready || atlasVisible) return;
    lastWarmSize = `${window.innerWidth}x${window.innerHeight}`;
    void warmAtlasDisplay();
  }, 400);
}

if (typeof window !== "undefined") {
  window.addEventListener("resize", scheduleResizeWarm);
}

/**
 * 보이는 천구 화면에 Web Animations 연출을 건다(지상 모드에 들어올 때의 연출용).
 *
 * @param {Keyframe[]} keyframes
 * @param {KeyframeAnimationOptions} options
 * @returns {Animation|null} 천구가 준비되지 않았으면 null
 */
export function animateAtlas(keyframes, options) {
  if (!frame || !ready) return null;
  return frame.animate(keyframes, options);
}

/**
 * 관측 장소·시각(·시선)을 천구에 반영한다.
 *
 * @param {{latitude: number, longitude: number, elevation?: number, time: Date|number,
 *   azimuth?: number, altitude?: number}} view
 */
export function setAtlasView(view) {
  const previousBody = lastView?.body ?? "earth";
  lastView = {
    lat: view.latitude,
    lon: view.longitude,
    alt: view.elevation ?? 0,
    timeMs: new Date(view.time).getTime(),
    azimuth: view.azimuth,
    altitude: view.altitude,
    body: view.body || store.planner.observerBody || "earth",
  };
  if (!ready) return;
  if (view.seekTime && previousBody === lastView.body) {
    // Pointer input can arrive faster than the sky renders. Apply only the latest seek each frame.
    if (!seekFrame) seekFrame = requestAnimationFrame(() => {
      seekFrame = 0;
      post({ type: "atlas:view", ...lastView, seekTime: true });
    });
    return;
  }
  cancelAnimationFrame(seekFrame);
  seekFrame = 0;
  post({ type: "atlas:view", ...lastView, seekTime: view.seekTime });
  if (previousBody !== lastView.body) {
    postObserverBodies();
  }
}

/**
 * 시선만 그 방향으로 돌린다(장소·시각은 그대로).
 *
 * @param {{azimuth: number, altitude: number, fov?: number, instant?: boolean}} aim 도
 *        instant면 tween 없이 바로 맞춘다(추적용).
 */
export function aimAtlas({ azimuth, altitude, fov, instant = false }) {
  if (lastView) lastView = { ...lastView, azimuth, altitude };
  if (!ready) return;
  // Start the tween before the iframe can render the newly selected tracking target.
  if (!instant && frame?.contentWindow?.atlasStartAim?.(azimuth, altitude, fov)) return;
  post({ type: "atlas:aim", azimuth, altitude, fov, instant });
}

/**
 * 천구의 시간 흐름 배율을 정한다(0이면 멈춤, 1은 실제 시간). 시간은 천구가 프레임마다 직접 흘리므로
 * 앱은 한 번만 알려 주면 되고, 그 사이의 시각은 onAtlasTime으로 받는다.
 *
 * @param {number} factor
 */
export function setAtlasClock(factor) {
  lastClock = Number.isFinite(factor) ? factor : 0;
  if (ready) post({ type: "atlas:clock", factor: lastClock });
}

/**
 * 천구의 시각(시뮬레이션 시각)이 바뀔 때마다(초당 5번 안팎) 받는다.
 *
 * @param {(event: {timeMs: number}) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasTime(listener) {
  timeListeners.add(listener);
  return () => timeListeners.delete(listener);
}

/**
 * 사용자가 바라보는 방위각·고도각 변화를 받는다.
 *
 * @param {(gaze: {azimuth: number, altitude: number}) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasGaze(listener) {
  gazeListeners.add(listener);
  return () => gazeListeners.delete(listener);
}

/**
 * 천구에서 천체 이름표를 클릭하면(빈 곳을 클릭하면 pick이 null) 받는다.
 *
 * @param {(event: {pick: {kind: string, name: string}|null, x: number, y: number}) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasPick(listener) {
  pickListeners.add(listener);
  return () => pickListeners.delete(listener);
}

/**
 * 천구 표시 설정 하나를 바꾼다.
 *
 * @param {"labels"|"orbits"|"asterisms"|"clouds"|"grid"} key
 * @param {boolean} value
 */
export function setSkySetting(key, value) {
  if (!(key in SKY_SETTING_DEFAULTS)) return;
  skySettings[key] = Boolean(value);
  postSettings();
}

/** 천구 표시 설정을 처음 상태로 되돌린다. */
export function resetSkySettings() {
  skyGridMode.value = "off";
  Object.assign(skySettings, SKY_SETTING_DEFAULTS);
  postSettings();
}

/**
 * 천구 안에서 눌린 스페이스바를 받는다(천구는 자기 단축키를 막고 스페이스바만 알려 준다).
 *
 * @param {(event: {code: string}) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasKey(listener) {
  keyListeners.add(listener);
  return () => keyListeners.delete(listener);
}

/**
 * 천구(iframe) 안에서 포인터를 누를 때마다 알린다. 바깥 문서의 떠 있는 창을 닫는 데 쓴다.
 *
 * @param {(event: PointerEvent) => void} listener
 * @returns {() => void} 구독 해제
 */
export function onAtlasPointerDown(listener) {
  pointerListeners.add(listener);
  return () => pointerListeners.delete(listener);
}
