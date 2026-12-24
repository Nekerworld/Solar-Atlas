import { showPlaceCallout } from "../data/placeCallout";
import {
  AxesHelper,
  DirectionalLight,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshPhongMaterial,
  Object3D,
  PointLight,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { focusBody, store } from "../data/store";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { OuterMoonBatch } from "./outerMoonBatch";
import { bodyLabelDescription, isBodyVisible } from "../data/bodyCatalog";
import { openRecordHub, recordLayer, renderRecordBadge } from "../data/communityRecords";
import { createKeplerOrbitPath, createOpenOrbitPath, createOrbitPath } from "./orbitPath";
import { surfaceDirection, SurfaceLabels } from "./surfaceLabels";
import { surfacePlaceBodies } from "../data/surfacePlaces";
import { EarthSurface } from "./earthSurface";
import { CometTail } from "./cometTail";
import { AsteroidBelt } from "./asteroidBelt";
import { SpacecraftModel } from "./spacecraftModel";
import { arrivalOffset } from "./arrivalView";
const lodCenter = new Vector3();
const lodScale = new Vector3();
// updateLabels / updateDetailOpacity에서 매 프레임 new Vector3() 할당을 막기 위한 공용 스크래치 벡터
const _labelWorld = new Vector3();
const _cameraPos = new Vector3();
const _cameraDir = new Vector3();
const _toBody = new Vector3();
// 수백 개 외곽 소위성(addedOuterMoon)이 공유하는 단위 정이십면체·재질 (20면, 기존 140면 대비 삼각형 86% 절감)
const sharedOuterMoonGeometry = new IcosahedronGeometry(1, 0);
const sharedOuterMoonMaterial = new MeshPhongMaterial({ color: 0xadb5c4, shininess: 4 });
const isSharedOuterMoon = (data) => Boolean(data.addedOuterMoon && !data.textureSrc && !data.modelSrc && !data.ring);

function snapshotFrameState() {
  const { appSettings, userSettings } = store;
  return {
    focusedBody: userSettings.focusedBody,
    showLabels: userSettings.showLabels,
    showOrbitPaths: userSettings.showOrbitPaths,
    showRecords: userSettings.showRecords,
    actualScale: userSettings.actualScale,
    timeSpeedModifier: userSettings.timeSpeedModifier,
    timeStep: appSettings.timeStep,
    surfacePlace: appSettings.surfacePlace,
    focusingBody: appSettings.focusingBody,
  };
}
import { openOrbitPoint, orbitPoint, poleDirection, solveEccentricAnomaly } from "./orbitalMotion";
import { easeOpacity, fadeLabelOpacity, projectedDiameterFraction, smoothVisibility } from "./detailVisibility";
import { applyPlanetaryRingShadow, createPlanetaryRings, ringShadowGLSL, updatePlanetaryRings } from "./planetaryRings";
function applySaturnRingLighting(ring, sun, radius) {
  const sunInRing = { value: new Vector3() };
  const eyeInRing = { value: new Vector3() };
  ring.onBeforeRender = (_renderer, _scene, camera) => {
    sun.getWorldPosition(sunInRing.value);
    ring.worldToLocal(sunInRing.value).divideScalar(radius);
    camera.getWorldPosition(eyeInRing.value);
    ring.worldToLocal(eyeInRing.value).divideScalar(radius);
  };
  ring.material.onBeforeCompile = (shader) => {
    shader.uniforms.uRingSun = sunInRing;
    shader.uniforms.uRingEye = eyeInRing;
    shader.uniforms.uInversePlanetRadius = { value: 1 / radius };
    shader.vertexShader = "uniform float uInversePlanetRadius;\nvarying vec3 vRingPoint;\n"
      + shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvRingPoint = position * uInversePlanetRadius;");
    shader.fragmentShader = "uniform vec3 uRingSun, uRingEye;\nvarying vec3 vRingPoint;\n" + ringShadowGLSL
      + shader.fragmentShader.replace("#include <output_fragment>", [
        "vec3 towardSun = normalize(uRingSun - vRingPoint);",
        "float sunlight = ringSunlight(vRingPoint, towardSun);",
        // The texture alpha approximates particle density. Dense bands transmit less light.
        "vec3 towardEye = normalize(uRingEye - vRingPoint);",
        "float litSide = smoothstep(-0.12, 0.12, towardSun.z * towardEye.z);",
        "float forwardScatter = 0.5 - 0.5 * dot(towardSun, towardEye);",
        "float transmission = mix(0.58, 0.15, diffuseColor.a);",
        "float transmittedLight = transmission * mix(0.45, 1.0, forwardScatter);",
        // Blend a single illumination value across the ring plane so neither term drops out at the crossover.
        "float ringReflectedLight = mix(0.62, 0.94, abs(towardSun.z));",
        "float ringLight = mix(transmittedLight, ringReflectedLight, litSide);",
        "outgoingLight = diffuseColor.rgb * ringLight * mix(0.08, 1.0, sunlight);",
        "#include <output_fragment>",
      ].join("\n"));
  };
}

// Three traverses invisible objects during its world-matrix pass.
class BodyGroup extends Group {
  skipWorldMatrix = false;
  updateMatrixWorld(force) {
    if (this.visible && !this.skipWorldMatrix) super.updateMatrixWorld(force);
  }
}

export class AstronomicalBody {
  textures;
  root = new BodyGroup();
  orbit = new Group();
  offset = new Group();
  position = new Group();
  axial = new Group();
  body = new Group();
  labelAnchor = new Object3D();
  mesh;
  children;
  label;
  labelText;
  pointLight;
  directionalLight;
  ring;
  planetaryRings;
  path;
  axes;
  data;
  currentPosition = new Vector3();
  nextPosition = new Vector3();
  surfaceDirection = new Vector3();
  focusOffset = new Vector3();
  legacyOrbitAngle = 0;
  meanAnomaly = 0;
  trajectoryProgress = 0;
  radialPosition = new Vector3();
  equatorialNormal = new Vector3();
  northAxis = new Vector3(0, 1, 0);
  detailOpacity = 1;
  constructor(data, textures, labels, parentBody = null, modelTemplates = new Map(), { batchedOuterMoon = false } = {}) {
    this.parentBody = parentBody;
    this.batchedOuterMoon = batchedOuterMoon;
    if (this.batchedOuterMoon) {
      // 배치 소위성은 개별 월드 행렬 순회를 건너뛰어 updateMatrixWorld 비용을 줄인다.
      this.root.skipWorldMatrix = true;
      this.root.userData.bodyNode = this;
    }
    this.motionClock = parentBody?.motionClock ?? { step: 0, keplerStep: 0, frame: 0 };
    this.lastStep = this.motionClock.step;
    this.lastKeplerStep = this.motionClock.keplerStep;
    if (surfacePlaceBodies.includes(data.name)) this.surfaceLabelContainer = labels;
    this.detailOpacity = data.category === "moon" || (data.category === "artifact" && parentBody && !parentBody.data.isLight) ? 0 : 1;
    this.textures = textures;
    this.data = data;
    this.root.add(this.orbit);
    this.orbit.add(this.offset);
    this.offset.add(this.position);
    this.position.add(this.labelAnchor, this.axial);
    this.axial.add(this.body);
    this.planetaryRings = createPlanetaryRings(data.name);
    if (this.planetaryRings) {
      const ringMount = this.planetaryRings.userData.observedPlane ? this.position : this.axial;
      ringMount.add(this.planetaryRings);
      let star = this.parentBody;
      while (star && !star.data.isLight) star = star.parentBody;
      applyPlanetaryRingShadow(this.planetaryRings, star?.position);
    }
    const usesSharedOuterMoon = isSharedOuterMoon(data);
    this.mesh = usesSharedOuterMoon
      ? new Mesh(sharedOuterMoonGeometry, sharedOuterMoonMaterial)
      : new Mesh(new SphereGeometry(), new MeshPhongMaterial());
    this.mesh.name = data.name;
    this.mesh.userData.bodyName = data.name;
    this.mesh.castShadow = !data.isLight && !usesSharedOuterMoon;
    this.mesh.receiveShadow = !data.isLight && !usesSharedOuterMoon;
    // 부모의 OuterMoonBatch(InstancedMesh)가 대신 그리는 소위성은 개별 Mesh 렌더를 끈다(callout 이름 탐색용으로 씬 트리는 유지).
    if (this.batchedOuterMoon) this.mesh.visible = false;
    this.body.add(this.mesh);
    const template = modelTemplates.get(data.modelSrc);
    if (template) {
      this.spacecraftModel = new SpacecraftModel(template, data.name, { natural: data.modelKind === "natural", distantLod: data.category === "artifact" });
      this.body.add(this.spacecraftModel.group);
      this.mesh.visible = false;
    }
    if (data.name === "Earth") {
      this.earthSurface = new EarthSurface(this.mesh, textures);
      this.body.add(this.earthSurface.clouds);
    }
    if (data.category === "comet" && parentBody) {
      this.cometTail = new CometTail(this.position, parentBody.position);
    }
    this.axes = null;
    this.rebuildOrbitPath();
    if (data.isLight) {
      this.pointLight = new PointLight(data.color, 2, 0);
      this.pointLight.castShadow = true;
      this.pointLight.shadow.camera.far = 1500000;
      this.directionalLight = new DirectionalLight(data.color, 2);
      this.directionalLight.castShadow = true;
      this.directionalLight.shadow.camera.far = 6000000000;
      this.position.add(this.pointLight, this.directionalLight);
    }
    this.label = document.createElement("div");
    this.label.className = "canvas-body-object";
    this.label.dataset.body = data.name;
    const center = document.createElement("div");
    center.style.position = "absolute";
    center.style.transform = "translate(-50%, -50%)";
    this.labelText = document.createElement("p");
    this.labelText.textContent = data.displayName || data.name;
    this.labelText.title = bodyLabelDescription(data);
    this.labelText.addEventListener("click", () => focusBody(this.data.name, null, { showCallout: true }));
    center.append(this.labelText);
    // 기록 표시 레이어: Constellation에 남은 장면·감상 수. 이름이 앵커 가운데에 그대로 있도록 이름표 오른쪽에 띄운다
    this.recordBadge = document.createElement("button");
    this.recordBadge.type = "button";
    this.recordBadge.className = "canvas-record-badge";
    this.recordBadge.hidden = true;
    this.recordBadge.addEventListener("click", event => { event.stopPropagation(); void openRecordHub(`sol:${this.data.name}`); });
    this.recordVersion = -1;
    center.append(this.recordBadge);
    this.label.append(center);
    labels.append(this.label);
    const batchableCount = data.satellites.filter((s) => isSharedOuterMoon(s) && s.orbit?.keplerian).length;
    const batchOuterMoons = batchableCount >= 4;
    this.children = data.satellites.map((satellite) => {
      const child = ["asteroid_belt", "particle_region"].includes(satellite.kind)
        ? new AsteroidBelt(satellite, textures, labels)
        : new AstronomicalBody(satellite, textures, labels, this, modelTemplates, {
            batchedOuterMoon: batchOuterMoons && isSharedOuterMoon(satellite) && Boolean(satellite.orbit?.keplerian),
          });
      this.position.add(child.root);
      return child;
    });
    // Keep independent phases so switching display modes cannot rotate an ellipse.
    const initialAngle = Math.floor(Math.random() * Math.PI * 2);
    this.legacyOrbitAngle = initialAngle;
    this.meanAnomaly = data.orbit.initialMeanAnomaly ?? initialAngle;
    this.trajectoryProgress = data.orbit.initialProgress ?? 0.5;
    this.update(data);
    if (batchOuterMoons) {
      const batchedMoons = this.children.filter((c) => c.batchedOuterMoon);
      this.outerMoonBatch = new OuterMoonBatch(batchedMoons, sharedOuterMoonGeometry, sharedOuterMoonMaterial);
      this.position.add(this.outerMoonBatch.mesh, this.outerMoonBatch.orbits);
      this.outerMoonBatch.syncMeshes();
    }
    if (data.name === "Moon") this.body.rotation.y += initialAngle + Math.PI;
  }
  update(data) {
    this.advanceMotion();
    this.data = data;
    this.maxOrbitDistance = data.orbit.radius * (1 + (data.orbit.eccentricity ?? 0));
    this.label.dataset.category = data.category;
    this.label.classList.toggle("major-moon-label",data.isMajorMoon === true);
    this.labelText.title = bodyLabelDescription(data);
    const { actualScale } = store.userSettings;
    // 주요 천체(항성·행성·주요 위성)는 기존 해상도를 유지하고, 그 외 소형 천체는 낮은 세그먼트로 삼각형을 절감한다.
    const isMajor = data.isLight || data.category === "planet" || data.isMajorMoon;
    const division = isMajor
      ? (isSuperLowQuality() ? 16 : 32)
      : (isSuperLowQuality() ? 10 : isLowQuality() ? 12 : 16);
    if (data.orbit.keplerian) {
      // Plane orientation is baked into line/position coordinates exactly once.
      this.root.rotation.set(0, 0, 0);
      this.orbit.rotation.set(0, 0, 0);
      this.position.rotation.set(0, 0, 0);
      this.updateKeplerPosition();
    } else {
      // Actual scale retains its original data, circular motion and transforms.
      this.root.rotation.set(0, 0, data.orbit.inclination);
      this.orbit.rotation.set(0, this.legacyOrbitAngle, 0);
      this.offset.position.set(data.orbit.radius, 0, 0);
      this.position.rotation.set(0, -this.legacyOrbitAngle, -data.orbit.inclination);
    }
    if (data.equatorialPole) {
      // position is non-spinning: orient the equator once, then spin body locally.
      // RingGeometry's local normal is +/-Y after its own X rotation below.
      this.axial.quaternion.setFromUnitVectors(this.northAxis,
        poleDirection(data.equatorialPole, this.equatorialNormal).normalize());
    } else {
      this.axial.rotation.set(0, 0, data.orbit.inclination + data.axialTilt);
    }
    this.spacecraftModel?.resize(data.radius);
    this.visualRadius = data.radius * (this.spacecraftModel?.radiusFactor || 1);
    if (this.planetaryRings) updatePlanetaryRings(this.planetaryRings, data.radius, actualScale);
    // 천체에 다가갔을 때 위쪽 "현재 관찰 중" 글자와 겹치지 않는 높이
    this.labelAnchor.position.y = this.visualRadius * 1.55;
    this.focusOffset.set(this.visualRadius * 4, this.visualRadius * 1.25, this.visualRadius * 4);
    if (this.planetaryRings?.userData.observedPlane) {
      const outerRadius = this.planetaryRings.geometry.boundingSphere.radius * data.radius;
      this.focusOffset.setLength(Math.max(this.focusOffset.length(), outerRadius * 2.45));
    }
    this.mesh.scale.setScalar(1);
    const usesSharedOuterMoon = isSharedOuterMoon(data);
    if (usesSharedOuterMoon) {
      // 외곽 소위성은 공유 단위 구를 스케일만 바꿔 쓰므로 지오메트리·재질 재할당을 생략한다.
      if (this.mesh.geometry !== sharedOuterMoonGeometry) {
        this.mesh.geometry.dispose();
        this.mesh.geometry = sharedOuterMoonGeometry;
      }
      if (this.mesh.material !== sharedOuterMoonMaterial) {
        this.mesh.material.dispose();
        this.mesh.material = sharedOuterMoonMaterial;
      }
      this.mesh.scale.setScalar(data.radius);
      this.mesh.castShadow = false;
      this.mesh.receiveShadow = false;
    } else {
      if (this.mesh.geometry !== sharedOuterMoonGeometry) this.mesh.geometry.dispose();
      this.mesh.geometry = new SphereGeometry(
        data.radius,
        division * 2,
        division,
      );
      if (this.mesh.material === sharedOuterMoonMaterial) {
        this.mesh.material = new MeshPhongMaterial();
      }
      const material = this.mesh.material;
      material.map = data.textureSrc ? this.textures.get(data.textureSrc) : null;
      material.color.set(material.map ? 0xffffff : data.color);
      material.emissive.set(this.earthSurface ? 0xffffff : data.isLight ? data.color : 0x000000);
      this.earthSurface?.resize(data.radius, division);
      if (data.category === "artifact") material.emissive.set(0x171b24);
      material.shininess = data.albedo;
      material.needsUpdate = true;
    }
    this.rebuildOrbitPath();
    // 디버그 좌표축은 평소 숨겨진 상태이므로 showDebugInfo가 켜질 때만 갱신·생성한다.
    if (this.axes) {
      this.body.remove(this.axes);
      this.axes.geometry.dispose();
      this.axes.material.dispose();
      this.axes = null;
    }
    if (store.userSettings.showDebugInfo) {
      this.axes = new AxesHelper(data.radius * 1.6);
      this.body.add(this.axes);
    }
    if (data.ring) {
      if (this.ring) {
        this.body.remove(this.ring);
        this.ring.geometry.dispose();
        this.ring.material.dispose();
      }
      const geometry = new RingGeometry(
        data.ring.innerRadius * 2,
        data.ring.outerRadius * 2,
        division * 4,
      );
      const texture = data.ring.textureSrc
        ? this.textures.get(data.ring.textureSrc)
        : null;
      if (texture) {
        const uvs = geometry.attributes.uv.array;
        const { phiSegments, thetaSegments } = geometry.parameters;
        let c = 0;
        for (let j = 0; j <= phiSegments; j++) {
          for (let i = 0; i <= thetaSegments; i++) {
            uvs[c++] = j / phiSegments;
            uvs[c++] = i / thetaSegments;
          }
        }
      }
      this.ring = new Mesh(
        geometry,
        new MeshPhongMaterial({
          transparent: true,
          side: DoubleSide,
          color: texture ? 0xffffff : data.color,
          map: texture,
          shininess: data.albedo,
        }),
      );
      this.ring.rotation.x = Math.PI / 2;
      this.ring.castShadow = !data.isLight;
      this.ring.receiveShadow = !data.isLight;
      this.ring.userData.bodyName = data.name;
      this.body.add(this.ring);
      if (data.name === "Saturn" && this.parentBody?.data.isLight) {
        applySaturnRingLighting(this.ring, this.parentBody.position, data.radius);
      }
    }
    if (this.pointLight) this.pointLight.visible = !actualScale;
    if (this.directionalLight) this.directionalLight.visible = actualScale;
    this.children.forEach((child, i) => child.update(data.satellites[i]));
    this.outerMoonBatch?.rebuildOrbits();
    this.outerMoonBatch?.syncMeshes();
    this.updateVisibility();
  }
  rebuildOrbitPath() {
    if (this.path) {
      this.path.removeFromParent();
      this.path.geometry.dispose();
      this.path.material.dispose();
    }
    this.path = undefined;
    // 부모의 OuterMoonBatch가 통합 LineSegments로 대신 그리는 소위성·비표시 궤도는 개별 Line을 만들지 않는다.
    if (this.batchedOuterMoon || this.data.orbitVisibility === "never") return;
    const elements = this.data.orbit;
    if (["flyby", "escape"].includes(elements.pathType)) {
      this.path = createOpenOrbitPath(elements, this.trajectoryProgress);
      this.root.add(this.path);
    } else if (elements.keplerian) {
      // Coordinates already include plane inclination, node and periapsis.
      // Keep this line outside the legacy phase-rotation group.
      // 외곽 소위성(minor)·일반 위성(moon)은 궤도선 세그먼트를 낮춰 GPU 정점 수를 절감한다.
      this.path = createKeplerOrbitPath(elements,
        solveEccentricAnomaly(this.meanAnomaly, elements.eccentricity),
        {
          minor: Boolean(this.data.addedOuterMoon),
          moon: this.data.category === "moon",
          major: Boolean(this.data.isMajorMoon),
          planet: this.data.category === "planet",
        });
      this.root.add(this.path);
    } else {
      this.path = createOrbitPath(elements.color, elements.radius);
      this.orbit.add(this.path);
    }
    this.updateOrbitVisibility();
  }
  updateDetailOpacity(camera, delta, frameState = null) {
    const isMoon = this.data.category === "moon";
    const isLocalArtifact = this.data.category === "artifact" && this.parentBody && !this.parentBody.data.isLight;
    if (!this.parentBody || (!isMoon && !isLocalArtifact)) {
      this.detailOpacity = 1;
      return;
    }
    const parent = this.parentBody;
    const frame = this.motionClock.frame;
    const focused = frameState ? frameState.focusedBody : store.userSettings.focusedBody;
    const actualScale = frameState ? frameState.actualScale : store.userSettings.actualScale;
    const detailRange = actualScale ? 2.5 : 1;
    // 동일 프레임에서 부모 행성의 거리·투영 크기·공유 위성 투명도를 1회만 계산해 O(N²) 반복을 없앤다(토성 290개 위성 병목 해소).
    if (parent.detailCacheFrame !== frame) {
      parent.detailCacheFrame = frame;
      parent.position.getWorldPosition(parent.radialPosition);
      const dist = camera.position.distanceTo(parent.radialPosition);
      parent.detailDistance = dist;
      parent.detailFraction = projectedDiameterFraction(parent.data.radius, dist, camera.fov);
      parent.detailFocusedChild = actualScale &&
        (parent.data.name === focused || parent.children.some(child => child.data.name === focused));
      const parentAngular = smoothVisibility(parent.detailFraction, .025 / detailRange, .10 / detailRange);
      const parentDistanceOpacity = parent.detailFocusedChild
        ? 1 - smoothVisibility(dist, 100_000_000, 150_000_000)
        : 0;
      parent.sharedMoonDetailOpacity = easeOpacity(
        parent.sharedMoonDetailOpacity ?? 0,
        Math.max(parentAngular, parentDistanceOpacity),
        delta,
      );
      parent.sharedLocalDetailOpacity = easeOpacity(
        parent.sharedLocalDetailOpacity ?? 0,
        parentAngular,
        delta,
      );
    }
    const parentDistance = parent.detailDistance;
    const parentFraction = parent.detailFraction;
    this._parentDetailFraction = parentFraction;
    // 선택되지 않은 일반 위성·근처 인공물은 부모가 프레임당 1회 계산한 공유 투명도를 그대로 사용한다.
    if (isMoon && focused !== this.data.name) {
      this.detailOpacity = parent.sharedMoonDetailOpacity;
      return;
    }
    if (isLocalArtifact && focused !== this.data.name) {
      this.detailOpacity = parent.sharedLocalDetailOpacity;
      return;
    }
    let fraction = parentFraction;
    let detailDistance = parentDistance;
    // A selected tiny spacecraft must retain its own label when viewed close up,
    // even when its parent (e.g. Earth from Webb) is small or off screen.
    if (focused === this.data.name) {
      this.position.getWorldPosition(_labelWorld);
      const selectedDistance = camera.position.distanceTo(_labelWorld);
      detailDistance = Math.min(detailDistance, selectedDistance);
      fraction = Math.max(fraction, projectedDiameterFraction(this.data.radius, selectedDistance, camera.fov));
    }
    // Moons and non-solar spacecraft share the same fade thresholds.
    // Sun-parented spacecraft have already returned above, unchanged.
    const angularOpacity = smoothVisibility(fraction, .025 / detailRange, .10 / detailRange);
    const distanceOpacity = isMoon && parent.detailFocusedChild
      ? 1 - smoothVisibility(detailDistance, 100_000_000, 150_000_000)
      : 0;
    const target = Math.max(angularOpacity, distanceOpacity);
    this.detailOpacity = easeOpacity(this.detailOpacity, target, delta);
  }
  updateOrbitVisibility(frameState = null) {
    if (!this.path) return;
    const focused = frameState ? frameState.focusedBody : store.userSettings.focusedBody;
    const showOrbitPaths = frameState ? frameState.showOrbitPaths : store.userSettings.showOrbitPaths;
    const zoomDependent = this.data.category === "moon" || this.data.orbitVisibility === "closeup";
    let opacity = zoomDependent ? this.detailOpacity : 1;
    if (this.data.category === "moon") {
      const selected = focused === this.data.name;
      opacity *= selected ? .65 : this.data.isMajorMoon ? .36 : .10;
    }
    this.path.material.opacity = opacity;
    this.path.material.visible = this.body.visible && showOrbitPaths && opacity > .001;
    if (this.path.material.visible && this.trailHead !== this.renderedTrailHead) {
      this.path.userData.updateTrail?.(this.trailHead);
      this.renderedTrailHead = this.trailHead;
    }
  }
  updateVisibility(parentVisible = true) {
    // Keep the transform/children and sunlight alive when only this body is hidden.
    this.catalogVisible = parentVisible && isBodyVisible(this.data, store.userSettings.categoryVisibility);
    this.body.visible = isBodyVisible(this.data,store.userSettings.categoryVisibility,store.userSettings.bodyVisibility);
    this.root.visible = this.catalogVisible && (this.body.visible || this.children.length > 0);
    if (!this.root.visible) this.hideLabel();
    if (this.planetaryRings) this.planetaryRings.visible = this.body.visible;
    this.updateOrbitVisibility();
    // 디버그 축이 처음 켜질 때만 지연 생성하고, 값이 바뀔 때만 visible을 맞춘다.
    if (store.userSettings.showDebugInfo && !this.axes) {
      this.axes = new AxesHelper(this.data.radius * 1.6);
      this.body.add(this.axes);
    }
    if (this.axes) this.axes.visible = store.userSettings.showDebugInfo;
    this.children.forEach((child) => child.updateVisibility(this.catalogVisible));
  }
  /** 겹침 정리(labelDeclutter)에 쓸 위치를 남기고, 다른 이름표에 가려야 하면 false를 돌려준다. */
  wantsLabel(wanted) {
    this.labelWanted = wanted && this.detailOpacity > .05;
    if (!this.labelWanted) this.labelBlocked = false;
    else (this.labelPoint ??= new Vector3()).copy(_labelWorld);
    return wanted && !this.labelBlocked;
  }
  hideLabel() {
    this.labelWanted = false;
    if (!this.labelOpacity && this._lastLabelDisplay === "none") return;
    this.labelOpacity = 0;
    if (this._lastLabelDisplay !== "none") {
      this.label.style.display = "none";
      this._lastLabelDisplay = "none";
    }
    if (this._lastLabelPointer !== "none") {
      this.label.style.pointerEvents = "none";
      this._lastLabelPointer = "none";
    }
    this.surfaceLabels?.update(this.mesh, this.data.radius, null, null, 0, 0, false);
  }
  updateKeplerPosition() {
    const orbit = this.data.orbit;
    if (this.data.markerPosition) {
      this.offset.position.fromArray(this.data.markerPosition);
      if (this.data.markerFrame === "radial" && this.root.parent) {
        this.root.parent.getWorldPosition(this.radialPosition);
        this.root.rotation.y = -Math.atan2(this.radialPosition.z, this.radialPosition.x);
      }
      return;
    }
    if (["flyby", "escape"].includes(orbit.pathType)) {
      openOrbitPoint(orbit, this.trajectoryProgress, this.offset.position);
      this.trailHead = this.trajectoryProgress;
      return;
    }
    if (orbit.pathType === "halo" && this.root.parent) {
      this.root.parent.getWorldPosition(this.radialPosition);
      this.root.rotation.y = -Math.atan2(this.radialPosition.z, this.radialPosition.x);
    }
    const eccentricAnomaly = solveEccentricAnomaly(this.meanAnomaly, orbit.eccentricity);
    orbitPoint(orbit, eccentricAnomaly, this.offset.position);
    this.trailHead = eccentricAnomaly;
  }
  advanceMotion() {
    const clock = this.motionClock;
    const step = clock.step - this.lastStep;
    const keplerStep = clock.keplerStep - this.lastKeplerStep;
    this.lastStep = clock.step;
    this.lastKeplerStep = clock.keplerStep;
    if (!step && !keplerStep) return;
    const orbit = this.data.orbit;
    if (orbit.keplerian) {
      const increment = orbit.rotationPeriod * keplerStep;
      if (["flyby", "escape"].includes(orbit.pathType)) {
        this.trajectoryProgress = Math.min(1, this.trajectoryProgress + increment);
      } else {
        this.meanAnomaly = (this.meanAnomaly + increment) % (Math.PI * 2);
      }
      this.updateKeplerPosition();
    } else {
      this.legacyOrbitAngle += orbit.rotationPeriod * step;
      this.orbit.rotation.y = this.legacyOrbitAngle;
      this.position.rotation.y = -this.legacyOrbitAngle;
    }
    if (!this.batchedOuterMoon) this.body.rotation.y += this.data.rotationPeriod * step;
  }
  isSubpixelMoon(camera, height, userSettings) {
    if (!this.data.addedOuterMoon || this.detailOpacity > .001 || this.labelOpacity > .001 ||
        this.data.name === userSettings.focusedBody || !height) return false;
    const parent = this.parentBody;
    const frame = this.motionClock.frame;
    if (parent.moonVisibilityFrame !== frame) {
      parent.moonVisibilityFrame = frame;
      parent.position.getWorldPosition(parent.radialPosition);
      parent.moonViewDistance = camera.position.distanceTo(parent.radialPosition);
      const focused = userSettings.focusedBody;
      parent.focusedMoonSystem = userSettings.actualScale && parent.moonViewDistance < 150_000_000 &&
        (parent.data.name === focused || parent.children.some(child => child.data.name === focused));
      parent.moonDetailFraction = projectedDiameterFraction(parent.data.radius, parent.moonViewDistance, camera.fov);
    }
    // Use the nearest possible point on the whole orbit so zoom and focus can wake a moon
    // without first advancing its phase. Keep any visible orbit or label eligible.
    return !parent.focusedMoonSystem &&
      parent.moonDetailFraction <= (userSettings.actualScale ? .01 : .025) &&
      projectedDiameterFraction(this.data.radius, parent.moonViewDistance - this.maxOrbitDistance, camera.fov) * height < .5;
  }
  tick(camera, controls, delta = 1 / 60, height = 0, frameState = null) {
    const state = frameState ?? snapshotFrameState();
    if (!this.parentBody) {
      this.motionClock.frame++;
      if (state.timeSpeedModifier > 0) {
        this.motionClock.step += state.timeStep;
        this.motionClock.keplerStep += state.timeStep * Math.min(delta, .1) * 60;
      }
    }
    const isFocused = state.focusedBody === this.data.name;
    this.root.visible = this.catalogVisible && (this.body.visible || this.children.length > 0) &&
      !this.isSubpixelMoon(camera, height, state);
    if (!this.root.visible) {
      this.hideLabel();
      return;
    }
    if (this.batchedOuterMoon) {
      this.root.skipWorldMatrix = !isFocused;
    }
    this.advanceMotion();
    if (isFocused) {
      if (this.batchedOuterMoon) this.root.updateMatrixWorld(true);
      const place = state.surfacePlace?.body === this.data.name ? state.surfacePlace : null;
      const previousDistance = place && controls.target === this.nextPosition
        ? controls.getDistance() : Infinity;
      this.body.getWorldPosition(this.nextPosition);
      controls.target = this.nextPosition;
      if (state.focusingBody) {
        camera.near = Math.min(50, Math.max(0.00001, this.visualRadius * 0.1));
        camera.updateProjectionMatrix();
        controls.minDistance = this.visualRadius + camera.near;
        if (place) {
          this.mesh.updateWorldMatrix(true, false);
          this.surfaceDirection.copy(surfaceDirection(place.latitude, place.longitude))
            .transformDirection(this.mesh.matrixWorld);
          const distance = Math.max(controls.minDistance, Math.min(previousDistance, this.data.radius * 2.15));
          camera.position.copy(this.nextPosition).addScaledVector(this.surfaceDirection, distance);
        } else {
          arrivalOffset(this.nextPosition, this.focusOffset, camera.position).add(this.nextPosition);
        }
        store.appSettings.focusingBody = false;
      } else {
        camera.position.x += this.nextPosition.x - this.currentPosition.x;
        camera.position.y += this.nextPosition.y - this.currentPosition.y;
        camera.position.z += this.nextPosition.z - this.currentPosition.z;
      }
      // Cache across frames so tracking also includes motion of the parent planet.
      this.currentPosition.copy(this.nextPosition);
    }
    if (
      this.data.isLight &&
      state.actualScale &&
      this.directionalLight
    ) {
      this.directionalLight.position.copy(controls.target).negate();
    }
    this.earthSurface?.tick(delta, state.timeSpeedModifier);
    for (let i = 0; i < this.children.length; i++) {
      this.children[i].tick(camera, controls, delta, height, state);
    }
    this.outerMoonBatch?.syncMeshes();
  }
  updateLabels(camera, width, height, delta = 1 / 60, cameraPosition = null, cameraDirection = null, frameState = null) {
    if (!this.root.visible) return;
    const state = frameState ?? snapshotFrameState();
    // 카메라 월드 위치·시선 방향은 루트에서 프레임당 1회만 계산해 자식에게 전달한다.
    if (!cameraPosition) {
      cameraPosition = camera.getWorldPosition(_cameraPos);
      cameraDirection = camera.getWorldDirection(_cameraDir);
    }
    // Run after world matrices and the focused camera have been updated.
    const selected = state.focusedBody === this.data.name;
    if (this.batchedOuterMoon) {
      this.updateDetailOpacity(camera, delta, state);
      const outerMoonLabelAllowed = selected ||
        ((this._parentDetailFraction ?? 0) >= 0.25 && (this.parentBody.outerMoonLabelBudget ?? 0) > 0);
      if (!selected && !outerMoonLabelAllowed && !this.labelOpacity) {
        if (this._lastLabelDisplay !== "none") this.hideLabel();
        return;
      }
      if (this.labelSelected !== selected) {
        this.label.classList.toggle("selected-label", selected);
        this.labelSelected = selected;
      }
      _labelWorld.copy(this.offset.position);
      _labelWorld.y += this.labelAnchor.position.y;
      _labelWorld.applyMatrix4(this.parentBody.position.matrixWorld);
      const behind = _toBody.copy(_labelWorld).sub(cameraPosition).dot(cameraDirection) <= 0;
      const wanted = this.wantsLabel(this.root.visible && this.body.visible && state.showLabels && !behind && outerMoonLabelAllowed);
      const opacity = fadeLabelOpacity(this, wanted ? this.detailOpacity : 0, delta);
      const pointer = wanted && opacity > .2 ? "auto" : "none";
      if (this._lastLabelPointer !== pointer) {
        this.label.style.pointerEvents = pointer;
        this._lastLabelPointer = pointer;
      }
      if (opacity <= .001) {
        if (this._lastLabelDisplay !== "none") {
          this.label.style.display = "none";
          this._lastLabelDisplay = "none";
        }
        return;
      }
      const distance = _labelWorld.distanceTo(cameraPosition);
      _labelWorld.project(camera);
      if (Math.abs(_labelWorld.x) > 1.15 || Math.abs(_labelWorld.y) > 1.15 || _labelWorld.z > 1) {
        if (this._lastLabelDisplay !== "none") {
          this.label.style.display = "none";
          this._lastLabelDisplay = "none";
        }
        return;
      }
      if (!selected && this.parentBody.outerMoonLabelBudget > 0) {
        this.parentBody.outerMoonLabelBudget--;
      }
      if (this._lastLabelDisplay !== "block") {
        this.label.style.display = "block";
        this._lastLabelDisplay = "block";
      }
      const opStr = String(opacity);
      if (this._lastLabelOpacity !== opStr) {
        this.label.style.opacity = opStr;
        this._lastLabelOpacity = opStr;
      }
      const recordVersion = state.showRecords ? recordLayer.version : -1;
      if (wanted && recordVersion !== this.recordVersion) {
        this.recordVersion = recordVersion;
        renderRecordBadge(this.recordBadge, this.data.displayName || this.data.name,
          recordVersion < 0 ? null : recordLayer.byId.get(`sol:${this.data.name}`));
      }
      const tx = Math.round((_labelWorld.x * width) / 2 + width / 2);
      const ty = Math.round((-_labelWorld.y * height) / 2 + height / 2);
      const transform = `translate3d(${tx}px,${ty}px,0)`;
      if (this._lastLabelTransform !== transform) {
        this.label.style.transform = transform;
        this._lastLabelTransform = transform;
      }
      const depth = Math.log1p(distance / camera.near) / Math.log1p(camera.far / camera.near);
      const zIndex = String(Math.round(500 * (1 - Math.min(1, depth))));
      if (this._lastLabelZIndex !== zIndex) {
        this.label.style.zIndex = zIndex;
        this._lastLabelZIndex = zIndex;
      }
      return;
    }
    if (this.labelSelected !== selected) {
      this.label.classList.toggle("selected-label", selected);
      this.labelSelected = selected;
    }
    this.cometTail?.update(camera, this.data, this.meanAnomaly, delta,
      state.actualScale, state.timeSpeedModifier > 0, this.root.visible && this.body.visible);
    this.updateDetailOpacity(camera, delta, state);
    this.updateOrbitVisibility(state);
    this.labelAnchor.getWorldPosition(_labelWorld);
    if (this.surfaceLabelContainer) {
      const showSurface = selected && this.root.visible && this.body.visible && state.showLabels;
      if (showSurface) this.surfaceLabels ??= new SurfaceLabels(this.surfaceLabelContainer, this.data.name, (place, label) => { focusBody(place.body, place, { smooth: true }); showPlaceCallout(place, label); });
      this.surfaceLabels?.update(this.mesh, this.data.radius, camera, cameraPosition, width, height, showSurface);
    }
    // 내적 <= 0이면 카메라 뒤편이므로 acos·벡터 할당 없이 즉시 가린다.
    const behind = _toBody.copy(_labelWorld).sub(cameraPosition).dot(cameraDirection) <= 0;
    const distance = _labelWorld.distanceTo(cameraPosition);
    // 우주선·소천체 LOD는 라벨 표시 여부와 무관하게 항상 갱신해 원거리/화면 밖 고폴리곤 메시가 full로 고착되지 않게 한다.
    if (this.spacecraftModel && this.body.visible) {
      if (behind) {
        this.spacecraftModel.updateLod(0);
      } else {
        const center = this.body.getWorldPosition(lodCenter);
        const radius = this.spacecraftModel.group.getWorldScale(lodScale).x * this.spacecraftModel.radiusFactor;
        const fov = camera.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) : 1;
        this.spacecraftModel.updateLod(radius / Math.max(1e-12, center.distanceTo(cameraPosition)) * height / 2 / fov);
      }
    }
    // 화면상 지름이 2.5px 미만인 원거리 행성 고리는 숨겨 드로콜·삼각형을 절약한다.
    if (this.planetaryRings && this.body.visible) {
      const ringOuterWorld = this.planetaryRings.geometry.boundingSphere.radius * this.data.radius;
      const ringPixelDiameter = projectedDiameterFraction(ringOuterWorld, distance, camera.fov) * height;
      this.planetaryRings.visible = selected || (!behind && ringPixelDiameter >= 2.5);
    }
    const wanted = this.wantsLabel(this.root.visible && this.body.visible && state.showLabels && !behind);
    const opacity = fadeLabelOpacity(this, wanted ? this.detailOpacity : 0, delta);
    const pointer = wanted && opacity > .2 ? "auto" : "none";
    if (this._lastLabelPointer !== pointer) {
      this.label.style.pointerEvents = pointer;
      this._lastLabelPointer = pointer;
    }
    // 숨겨진 라벨은 투영·transform·zIndex·배지 갱신을 건너뛰고 자식 순회로 바로 넘어간다.
    if (opacity <= .001) {
      if (this._lastLabelDisplay !== "none") {
        this.label.style.display = "none";
        this._lastLabelDisplay = "none";
      }
    } else {
      _labelWorld.project(camera);
      // 화면 밖 라벨은 DOM display:none 처리해 불필요한 브라우저 합성 레이어를 만들지 않는다.
      if (Math.abs(_labelWorld.x) > 1.15 || Math.abs(_labelWorld.y) > 1.15 || _labelWorld.z > 1) {
        if (this._lastLabelDisplay !== "none") {
          this.label.style.display = "none";
          this._lastLabelDisplay = "none";
        }
      } else {
        if (this._lastLabelDisplay !== "block") {
          this.label.style.display = "block";
          this._lastLabelDisplay = "block";
        }
        const opStr = String(opacity);
        if (this._lastLabelOpacity !== opStr) {
          this.label.style.opacity = opStr;
          this._lastLabelOpacity = opStr;
        }
        const recordVersion = state.showRecords ? recordLayer.version : -1;
        if (wanted && recordVersion !== this.recordVersion) {
          this.recordVersion = recordVersion;
          renderRecordBadge(this.recordBadge, this.data.displayName || this.data.name,
            recordVersion < 0 ? null : recordLayer.byId.get(`sol:${this.data.name}`));
        }
        const tx = Math.round((_labelWorld.x * width) / 2 + width / 2);
        const ty = Math.round((-_labelWorld.y * height) / 2 + height / 2);
        const transform = `translate3d(${tx}px,${ty}px,0)`;
        if (this._lastLabelTransform !== transform) {
          this.label.style.transform = transform;
          this._lastLabelTransform = transform;
        }
        const depth = Math.log1p(distance / camera.near) / Math.log1p(camera.far / camera.near);
        const zIndex = String(Math.round(500 * (1 - Math.min(1, depth))));
        if (this._lastLabelZIndex !== zIndex) {
          this.label.style.zIndex = zIndex;
          this._lastLabelZIndex = zIndex;
        }
      }
    }
    if (this.outerMoonBatch) this.outerMoonLabelBudget = 24;
    for (let i = 0; i < this.children.length; i++) {
      this.children[i].updateLabels(camera, width, height, delta, cameraPosition, cameraDirection, state);
    }
    this.outerMoonBatch?.syncOrbits(state.focusedBody, state.showOrbitPaths);
  }
  pickables() {
    if (!this.root.visible) return [];
    // 배치된 소위성은 개별 Mesh 대신 부모의 outerMoonBatch.mesh(InstancedMesh)가 한 번에 피킹한다.
    const ownPickables = this.batchedOuterMoon || !this.body.visible
      ? []
      : (this.spacecraftModel ? this.spacecraftModel.pickables() : [this.mesh]);
    const batchPickables = this.outerMoonBatch?.mesh.visible && this.outerMoonBatch.mesh.count > 0
      ? [this.outerMoonBatch.mesh]
      : [];
    return [
      ...ownPickables,
      ...(this.body.visible && this.ring ? [this.ring] : []),
      ...batchPickables,
      ...this.children.flatMap((child) => child.pickables()),
    ];
  }
  dispose() {
    this.label.remove();
    this.surfaceLabels?.dispose();
    this.outerMoonBatch?.dispose();
    this.children.forEach((child) => child.dispose());
    this.earthSurface?.dispose();
    this.spacecraftModel?.dispose();
    this.cometTail?.dispose();
    if (this.mesh.geometry !== sharedOuterMoonGeometry) this.mesh.geometry.dispose();
    if (this.mesh.material !== sharedOuterMoonMaterial) this.mesh.material.dispose();
    this.path?.geometry.dispose();
    this.path?.material.dispose();
    this.axes?.geometry.dispose();
    this.axes?.material.dispose();
    this.ring?.geometry.dispose();
    this.ring?.material.dispose();
    this.planetaryRings?.geometry.dispose();
    this.planetaryRings?.material.dispose();
    this.pointLight?.shadow.map?.dispose();
    this.directionalLight?.shadow.map?.dispose();
  }
}
