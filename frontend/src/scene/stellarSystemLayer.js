import { assetUrl } from "../assetUrl";
import { resolveTexturePath } from "./textureBitmaps";
import { KERBOL_ID, KERBOL_RADIUS_KM, KERBOL_RENDER_KM, kerbolTextures } from "../data/kerbolSystem";
import { preferences } from "../data/preferences";
import {
  AdditiveBlending, AmbientLight, CanvasTexture, Color, Mesh, MeshBasicMaterial, MathUtils, PerspectiveCamera, Quaternion, Raycaster, Scene,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TextureLoader, Vector2, Vector3,
} from "three";
import { OrbitControls } from "three-stdlib";
import members from "../data/stellarMembers.json";
import { koreanStellarName } from "../data/stellarNames";
import { compactMemberType, equatorialPosition, nebulae, SOLAR_SYSTEM_ID } from "../data/universeCatalog";
import { buildPlanetOrbit, buildReferenceOrbit, buildStellarOrbits, updatePlanetOrbit, updateStellarOrbits } from "./stellarOrbits";
import { SpacecraftModel } from "./spacecraftModel";
import { createStellarCaption, setStellarCaption } from "./stellarCaption";
import { fadeLabelOpacity } from "./detailVisibility";
import { reducedMotion } from "./viewTransitions";
import { zoomDistance } from "./zoomScale";
import { createNebulaVolume, disposeNebulaVolume, setNebulaOpacity } from "./nebulaVolume";
import { createBakedCrabVolume, createBakedNebulaVolume, disposeBakedOrionVolume } from "./bakedOrionVolume";
import { compactStarAppearance, createMagnetosphere, createNeutronSurface, neutronStarStyle } from "./compactStarModel";

const NEBULA_UNITS_PER_PC = 90;
const CRAB_NEBULA_MODEL = "crab-nebula-blender";

function stellarNebulaContext(record) {
  if (record.contextNebula) return record.contextNebula;
  if (!record.boundNebulaId) return null;
  const localNebula = nebulae.find(nebula => nebula.parentId === record.id && (nebula.bakedVolume || nebula.model));
  const context = localNebula ?? nebulae.find(nebula => nebula.id === record.boundNebulaId);
  return context && (context.bakedVolume || context.model) ? context : null;
}

function positionStellarNebula(mesh, context, record) {
  if (!record.boundNebulaId) return;
  const frame = context.complexId === "nebula:carina"
    ? nebulae.find(nebula => nebula.id === context.complexId) : context;
  const towardEarth = new Vector3().fromArray(frame.positionPc).negate().normalize();
  const west = new Vector3(0, 1, 0).cross(towardEarth).normalize();
  const north = new Vector3().crossVectors(towardEarth, west);
  const offset = new Vector3().fromArray(context.positionPc).sub(new Vector3().fromArray(record.positionPc));
  mesh.position.set(offset.dot(west), offset.dot(north), offset.dot(towardEarth)).multiplyScalar(NEBULA_UNITS_PER_PC);
  mesh.rotateZ(MathUtils.degToRad(context.positionAngleDeg ?? 0));
}

function planetMaterial(color) {
  return new ShaderMaterial({
    uniforms: { planetColor: { value: color }, starDirection: { value: new Vector3() } },
    vertexShader: `
      varying vec3 surfaceNormal;
      void main() {
        surfaceNormal = mat3(modelMatrix) * position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 planetColor;
      uniform vec3 starDirection;
      varying vec3 surfaceNormal;
      void main() {
        float irradiance = max(0.0, dot(normalize(surfaceNormal), starDirection));
        gl_FragColor = vec4(planetColor * (0.18 + 0.82 * irradiance), 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }
    `,
  });
}

export const STELLAR_ENTRY_PC = 0.75;
export const canExploreStellarSystem = record => (record?.kind === "system" && record.id !== SOLAR_SYSTEM_ID) ||
  (record?.kind === "compact" && Boolean(compactStarAppearance[record.type]));

const appearance = {
  W: [0xaecbff, 3.1], O: [0xaecbff, 2.25], B: [0xc5d9ff, 1.8], A: [0xe6efff, 1.38], F: [0xfff1d0, 1.13],
  G: [0xffd58d, 0.98], K: [0xffae64, 0.79], M: [0xff7351, 0.58], L: [0xca684e, 0.37],
  D: [0xbad9ff, 0.27], T: [0xad6152, 0.22],
};

export function stellarComponents(record) {
  if (record.id === KERBOL_ID) return [{
    name: "Kerbol", displayName: "커볼", color: 0xffd58d,
    radius: KERBOL_RADIUS_KM / KERBOL_RENDER_KM, position: new Vector3(),
  }];
  const compact = record.kind === "compact" && compactStarAppearance[record.type];
  if (compact) return [{ ...compact, name: record.name, displayName: record.displayName, position: new Vector3() }];
  if (record.components) return record.components.map(([name, color, radius], index) => ({
    name, displayName: name, color, radius, position: new Vector3((index - 0.5) * 24, 0, 0),
  }));
  const source = members.systems[record.key] ??
    [[record.displayName, record.spectralType ?? "", record.raDeg, record.decDeg, ""]];
  const reference = source[0];
  const ra = reference[2] ?? 0;
  const dec = reference[3] ?? 0;
  const center = new Vector3(...equatorialPosition(ra, dec, 1));
  const east = new Vector3(...equatorialPosition(ra + 90, 0, 1));
  const north = new Vector3(...equatorialPosition(ra, dec + 90, 1));
  const known = source.map(([, , memberRa, memberDec]) => {
    if (!Number.isFinite(memberRa) || !Number.isFinite(memberDec)) return null;
    const vector = new Vector3(...equatorialPosition(memberRa, memberDec, 1)).sub(center);
    return new Vector2(vector.dot(east), vector.dot(north));
  });
  const separations = known.flatMap((first, i) => first ? known.slice(i + 1)
    .filter(Boolean).map(second => first.distanceTo(second)).filter(distance => distance > 1e-9) : []);
  const minimum = separations.length ? Math.min(...separations) : 1;
  return source.map(([name, spectral, , , category], index) => {
    const type = category === "WD" ? "D" : spectral[0];
    const [color, radius] = appearance[type] ?? (record.distant ? [0xffd6a0, 1.6]
      : record.bpRp > 2 ? appearance.M : record.bpRp > 0.8 ? appearance.K : appearance.F);
    const offset = known[index]?.clone() ?? new Vector2(0, index * minimum);
    const length = offset.length();
    if (index && length <= 1e-9) offset.set(index * 4, 0);
    else if (length > 0) offset.setLength(4.8 * (1 + Math.log10(Math.max(1, length / minimum))));
    const subclass = spectral.match(/^[OBAFGKMLD](\d(?:\.\d)?)/)?.[1];
    const cooler = appearance["OBAFGKML"["OBAFGKML".indexOf(type) + 1]]?.[0];
    const tint = new Color(color);
    if (subclass && cooler && type !== "D") tint.lerp(new Color(cooler), Number(subclass) / 10);
    else if (Number.isFinite(record.bpRp)) {
      tint.lerp(new Color(record.bpRp > 1 ? 0xff8058 : 0xd7e9ff), Math.min(0.45, Math.abs(record.bpRp - 0.7) * 0.22));
    }
    return {
      name, displayName: koreanStellarName(name), compactType: compactMemberType(category),
      color: tint.getHex(), radius, position: new Vector3(offset.x, offset.y, 0),
    };
  });
}

function createPhotosphere(color, luminosity, smooth) {
  return new ShaderMaterial({
    uniforms: {
      stellarColor: { value: color }, stellarPulse: { value: 0 }, luminosity: { value: luminosity },
      granulationStrength: { value: smooth ? 0 : 0.055 },
    },
    toneMapped: false,
    vertexShader: `
      varying vec3 surfacePoint;
      varying vec3 viewNormal;
      varying vec3 viewDirection;
      void main() {
        surfacePoint = position;
        viewNormal = normalize(normalMatrix * normal);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        viewDirection = -viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 stellarColor;
      uniform float stellarPulse, luminosity, granulationStrength;
      varying vec3 surfacePoint;
      varying vec3 viewNormal;
      varying vec3 viewDirection;
      void main() {
        float mu = max(0.0, dot(normalize(viewNormal), normalize(viewDirection)));
        vec3 samplePoint = normalize(surfacePoint);
        float granulation = sin(dot(samplePoint, vec3(67.0, 91.0, 51.0))) *
          sin(dot(samplePoint, vec3(-81.0, 37.0, 73.0)));
        float limb = 0.48 + 0.52 * pow(mu, 0.6);
        vec3 color = mix(stellarColor, vec3(1.0), (0.25 + 0.42 * mu + 0.08 * stellarPulse) * luminosity);
        gl_FragColor = vec4(color * limb * (0.97 + granulationStrength * granulation + 0.06 * stellarPulse), 1.0);
        #include <encodings_fragment>
      }
    `,
  });
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "rgba(255,255,255,0.93)");
  gradient.addColorStop(0.22, "rgba(255,255,255,0.88)");
  gradient.addColorStop(0.27, "rgba(255,255,255,0.69)");
  gradient.addColorStop(0.34, "rgba(255,255,255,0.32)");
  gradient.addColorStop(0.49, "rgba(255,255,255,0.12)");
  gradient.addColorStop(0.72, "rgba(255,255,255,0.035)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

const KERBOL_DISPLAY_RADIUS = 1.65;
const LABEL_GAP = 10;
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// Project the two tangent rays of the sphere onto one screen axis.
function sphereLimits(axis, depth, radius, focalLength, center) {
  const denominator = depth ** 2 - radius ** 2;
  const spread = radius * Math.sqrt(axis ** 2 + denominator);
  return [
    center + focalLength * (axis * depth - spread) / denominator,
    center + focalLength * (axis * depth + spread) / denominator,
  ];
}

export class StellarSystemLayer {
  camera = new PerspectiveCamera(50, 1, 0.015, 2000);
  scene = new Scene();
  geometry = new SphereGeometry(1, 48, 32);
  glow = glowTexture();
  raycaster = new Raycaster();
  pointer = new Vector2();
  offset = new Vector3();
  labelViewPosition = new Vector3();

  constructor(canvas, labels, record, onPick, modelTemplates) {
    this.onPick = onPick;
    this.isKerbol = record.id === KERBOL_ID;
    if (this.isKerbol) this.referenceTextures = new Map();
    if (this.isKerbol) this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.addEventListener("start", () => { this.referenceFocus = null; });
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.zoomSpeed = 0.8;
    const center = new Vector3();
    const components = stellarComponents(record);
    if (this.isKerbol) components[0].radius = KERBOL_DISPLAY_RADIUS;
    this.smoothPhotosphere = record.type === "brown-dwarf";
    if (record.type === "neutron-star") this.neutronStyle = neutronStarStyle(record);
    const context = stellarNebulaContext(record);
    if (context) {
      const isCrab = context.model === CRAB_NEBULA_MODEL;
      this.bakedContextNebula = isCrab || Boolean(context.bakedVolume);
      this.contextNebula = isCrab ? createBakedCrabVolume(NEBULA_UNITS_PER_PC)
        : context.bakedVolume ? createBakedNebulaVolume(context, NEBULA_UNITS_PER_PC) : createNebulaVolume(context);
      this.contextNebula.scale.fromArray(context.halfExtentPc).multiplyScalar(2 * NEBULA_UNITS_PER_PC);
      positionStellarNebula(this.contextNebula, context, record);
      this.contextNebula.renderOrder = -2;
      this.scene.add(this.contextNebula);
    }
    this.objects = components.map(component => {
      const color = this.neutronStyle?.color ?? new Color(component.color);
      const coreColor = color.clone().lerp(new Color(0xffffff), 0.73);
      if (this.isKerbol) coreColor.multiplyScalar(1.45);
      const isFieldStar = Boolean(record.catalog) && !record.clusterId;
      const sphere = new Mesh(this.geometry, this.neutronStyle ? createNeutronSurface(this.neutronStyle)
        : isFieldStar || record.kind === "compact" ? createPhotosphere(color, component.glow ?? 1, this.smoothPhotosphere)
        : new MeshBasicMaterial({ color: coreColor, toneMapped: false,
          map: this.isKerbol ? this.loadReferenceTexture(kerbolTextures.Kerbol) : null }));
      if (this.isKerbol) sphere.rotation.x = Math.PI / 2;
      sphere.scale.setScalar(component.radius);
      sphere.position.copy(component.position);
      const halo = new Sprite(new SpriteMaterial({
        map: this.glow, color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
      }));
      halo.scale.setScalar(component.radius * 8.2);
      halo.position.copy(component.position);
      this.scene.add(sphere, halo);
      if (this.isKerbol) {
        this.corona = new Sprite(halo.material.clone());
        this.corona.material.color.setHex(0xffbe70);
        this.scene.add(this.corona);
      }
      this.magnetosphere = createMagnetosphere(record, component.radius, this.neutronStyle);
      if (this.magnetosphere) this.scene.add(this.magnetosphere);
      center.add(component.position);
      const label = document.createElement("button");
      label.type = "button";
      label.addEventListener("click", event => {
        event.stopPropagation();
        this.focus(sphere, true);
      });
      label.className = "nearby-marker stellar-caption";
      const caption = createStellarCaption();
      const short = components.length === 1 ? record.labelName ?? component.displayName : component.displayName;
      const full = components.length === 1 ? record.fullLabel : undefined;
      setStellarCaption(label, caption, short, full);
      label.append(caption);
      labels.append(label);
      return { ...component, sphere, halo, label, caption };
    });
    center.divideScalar(components.length);
    this.orbits = buildStellarOrbits(record, this.objects, center, this.scene);
    this.hierarchical = record.key === 1 && this.orbits.length === 3;
    this.planets = this.isKerbol ? this.createReferenceBodies(record.bodies, modelTemplates) : (record.bodies ?? []).filter(body => body.kind === "exoplanet").map((planet, index) => {
      const source = members.systems[record.key];
      const direction = equatorialPosition(planet.hostRaDeg, planet.hostDecDeg, 1);
      let host = this.objects[0];
      let separation = Infinity;
      for (const [componentIndex, member] of (source ?? []).entries()) {
        const candidate = this.objects[componentIndex];
        if (!candidate || !Number.isFinite(member[2]) || !Number.isFinite(member[3])) continue;
        const position = equatorialPosition(member[2], member[3], 1);
        const distance = Math.hypot(...position.map((coordinate, axis) => coordinate - direction[axis]));
        if (distance < separation) {
          host = candidate;
          separation = distance;
        }
      }
      const hasRadius = planet.radiusEarth > 0;
      const radius = hasRadius ? Math.min(0.75, Math.max(0.12, 0.16 * Math.sqrt(planet.radiusEarth))) : 0.24;
      const color = new Color(planet.massEarth > 20 ? 0xc09572 : 0x80a8bf);
      this.planetGeometry ??= new SphereGeometry(1, 96, 64);
      const sphere = new Mesh(this.planetGeometry, planetMaterial(color));
      sphere.scale.setScalar(radius);
      const orbit = buildPlanetOrbit(planet, host, radius, index);
      this.scene.add(sphere, orbit.line);
      const label = document.createElement("button");
      label.type = "button";
      label.className = "nearby-marker stellar-caption stellar-planet-caption";
      label.title = [planet.name, hasRadius ? `반지름 ${planet.radiusEarth} R⊕` : "표시용 크기",
        orbit.confirmed ? "카탈로그 기반 궤도" : "궤도 데이터 부족 · 점선 원형"].join(" · ");
      label.addEventListener("click", event => {
        event.stopPropagation();
        this.focus(sphere, true);
      });
      const caption = createStellarCaption();
      setStellarCaption(label, caption, planet.displayName);
      label.append(caption);
      labels.append(label);
      return { id: planet.id, radius, sphere, label, caption, orbit };
    });
    this.stars = this.objects;
    this.objects = [...this.stars, ...this.planets];
    this.target = center.clone();
    this.periodDays = record.periodDays;
    this.meshes = this.objects.map(object => object.sphere);
    if (components.length === 1) this.selected = this.objects[0];
    const extent = Math.max(...components.map(component => component.position.distanceTo(center) + component.radius));
    const orbitExtent = this.orbits.reduce((maximum, orbit) => Math.max(maximum,
      orbit.base.distanceTo(center) + orbit.axis * (1 + orbit.e) + (orbit.parent?.axis ?? 0)), 0);
    this.controls.minDistance = components.length === 1 ? components[0].radius * 1.13 : 0.4;
    const planetExtent = this.planets.reduce((maximum, { orbit }) =>
      Math.max(maximum, orbit.axis * (1 + orbit.e)), 0);
    this.controls.maxDistance = Math.max(25, extent * 9, orbitExtent * 3, (orbitExtent + planetExtent) * 2.7);
    if (this.contextNebula) {
      const contextReach = this.contextNebula.position.length() + this.contextNebula.scale.length();
      this.controls.maxDistance = record.boundNebulaId
        ? Math.max(this.controls.maxDistance, contextReach * 1.5) : contextReach * 1.5;
    }
    this.camera.far = Math.max(this.camera.far, this.controls.maxDistance * 4);
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    // The reference orbits lie in the XY plane, so keep the entry view close to that plane.
    const entryDirection = this.isKerbol ? new Vector3(1, 3, 0.85) : new Vector3(0, 0.33, 3.2);
    this.camera.position.copy(center).add(entryDirection.setLength(this.contextNebula ? 18 : this.controls.maxDistance));
    this.controls.update();
    this.updateOrbits(0);
  }

  loadReferenceTexture(path) {
    if (!path) return null;
    if (!this.referenceTextures.has(path)) {
      // 저사양(1K)에서는 사전 압축된 1K WebP 경로로 변환해 불러온다.
      this.referenceTextures.set(path, new TextureLoader().load(assetUrl(resolveTexturePath(path))));
    }
    return this.referenceTextures.get(path);
  }

  createReferenceBodies(bodies, modelTemplates) {
    this.scene.add(new AmbientLight(0xffffff, 0.9));
    const parents = new Map([["Sun", this.objects[0]]]);
    const moonOuterEdges = new Map([["Kerbin", 0], ["Jool", 0]]);
    const models = bodies.map(body => {
      const host = parents.get(body.parent);
      const actualRadius = body.radiusKm / KERBOL_RENDER_KM;
      const actualAxis = body.axisKm / KERBOL_RENDER_KM;
      const isMoon = body.category === "moon";
      const radius = Math.max(actualRadius, (isMoon ? 0.045 : 0.18) * Math.sqrt(body.radiusKm / 200));
      const innerMoonEdge = moonOuterEdges.get(body.parent);
      const axis = Math.max(
        (isMoon ? 0.32 : 3) * Math.sqrt(actualAxis),
        (host.radius + radius) * 1.4 / (1 - body.eccentricity),
        (innerMoonEdge === undefined ? 0 : innerMoonEdge + radius + 0.01) / (1 - body.eccentricity),
      );
      // Process each system from its innermost orbit outward.
      if (innerMoonEdge !== undefined) {
        moonOuterEdges.set(body.parent, axis * (1 + body.eccentricity) + radius);
      }
      const template = modelTemplates?.get(body.modelSrc);
      const sphere = new Mesh(this.geometry, new MeshBasicMaterial({
        map: template ? null : this.loadReferenceTexture(body.textureSrc), color: 0xbebebe, visible: !template,
      }));
      const model = template ? new SpacecraftModel(template, body.name, { natural: true }) : null;
      if (model) sphere.add(model.group);
      // SphereGeometry is Y-up, while the reference system's poles point along +Z.
      sphere.rotation.x = Math.PI / 2;
      sphere.scale.setScalar(radius);
      const orbit = buildReferenceOrbit(body, host, axis);
      this.scene.add(sphere, orbit.line);
      const label = document.createElement("button");
      label.type = "button";
      label.className = "nearby-marker stellar-caption stellar-planet-caption";
      label.title = `${body.displayName} · 반경 ${body.radiusKm.toLocaleString()} km · 장반경 ${body.axisKm.toLocaleString()} km`;
      label.addEventListener("click", event => {
        event.stopPropagation();
        this.focusPlanet(body.id, true);
      });
      const caption = createStellarCaption();
      setStellarCaption(label, caption, body.displayName);
      label.append(caption);
      this.objects[0].label.parentElement.append(label);
      const object = { id: body.id, radius, sphere, label, caption, orbit, model,
        displayRadius: radius, displayAxis: axis, actualRadius, actualAxis };
      parents.set(body.name, object);
      return object;
    });
    // Leave room for each planet's full satellite system at every orbital phase.
    const star = this.objects[0];
    let outerEdge = star.radius;
    for (const planet of models.filter(body => body.orbit.host === star)) {
      const extent = models.filter(body => body.orbit.host === planet).reduce((edge, moon) =>
        Math.max(edge, moon.displayAxis * (1 + moon.orbit.e) + moon.radius * (moon.model?.radiusFactor ?? 1)),
      planet.radius);
      const axis = Math.max(planet.displayAxis, (outerEdge + extent + 0.5) / (1 - planet.orbit.e));
      const factor = axis / planet.displayAxis;
      planet.orbit.line.geometry.scale(factor, factor, factor);
      planet.displayAxis = planet.orbit.axis = axis;
      outerEdge = axis * (1 + planet.orbit.e) + extent;
    }
    return models;
  }

  setReferenceScale(actualScale) {
    if (!this.isKerbol || this.actualScale === actualScale) return;
    this.actualScale = actualScale;
    const star = this.stars[0];
    star.radius = actualScale ? KERBOL_RADIUS_KM / KERBOL_RENDER_KM : KERBOL_DISPLAY_RADIUS;
    star.sphere.scale.setScalar(star.radius);
    star.halo.scale.setScalar(star.radius * 8.2);
    for (const body of this.planets) {
      body.radius = actualScale ? body.actualRadius : body.displayRadius;
      body.sphere.scale.setScalar(body.radius);
      body.orbit.axis = actualScale ? body.actualAxis : body.displayAxis;
      body.orbit.line.scale.setScalar(body.orbit.axis / body.displayAxis);
    }
    this.lastElapsed = undefined;
    const previousMaximum = this.controls.maxDistance;
    const distance = this.controls.getDistance();
    const extent = Math.max(...this.planets.filter(body => body.orbit.host === this.stars[0])
      .map(body => body.orbit.axis * (1 + body.orbit.e)));
    this.controls.maxDistance = Math.max(25, extent * 2.7);
    if (this.selected) this.controls.minDistance = this.selected.radius * 1.13;
    this.setCameraDistance(Math.max(this.controls.minDistance, distance * this.controls.maxDistance / previousMaximum));
  }

  focus(sphere, showCallout = false) {
    const selected = this.objects.find(object => object.sphere === sphere);
    if (!selected) return;
    this.selected = selected;
    this.target.copy(sphere.position);
    this.controls.minDistance = selected.radius * 1.13;
    if (this.isKerbol) this.beginReferenceFocus(selected);
    if (showCallout) this.onPick?.(selected);
  }

  focusPlanet(id, showCallout) {
    const planet = this.planets.find(object => object.id === id);
    if (!planet) return;
    this.focus(planet.sphere, showCallout);
    if (!this.isKerbol) this.setCameraDistance(Math.max(2, planet.radius * 10));
  }

  beginReferenceFocus(body) {
    const startTarget = this.controls.target.clone();
    const startOffset = this.camera.position.clone().sub(startTarget);
    const startDistance = Math.max(0.000001, startOffset.length());
    const radius = body.radius * (body.model?.radiusFactor ?? 1);
    const endOffset = new Vector3(-4, -4, 1.25).multiplyScalar(radius);
    const endDistance = endOffset.length();
    const pan = startTarget.distanceTo(this.target) / Math.max(startDistance, endDistance);
    const zoom = Math.abs(Math.log(endDistance / startDistance));
    const duration = MathUtils.clamp(0.5 + 0.45 * Math.max(Math.log1p(pan), zoom), 0.5, 3);
    const direction = startOffset.normalize();
    const endDirection = endOffset.normalize();
    if (direction.lengthSq() === 0) direction.copy(endDirection);
    this.referenceFocus = {
      startTarget, startDistance, endDistance, direction, duration, elapsed: 0,
      rotation: new Quaternion().setFromUnitVectors(direction, endDirection), turn: new Quaternion(),
    };
    if (reducedMotion()) this.updateReferenceFocus(duration);
  }

  updateReferenceFocus(delta) {
    const focus = this.referenceFocus;
    focus.elapsed += delta;
    const t = MathUtils.smoothstep(focus.elapsed, 0, focus.duration);
    const distance = focus.startDistance * (focus.endDistance / focus.startDistance) ** t;
    this.controls.target.lerpVectors(focus.startTarget, this.target, t);
    this.camera.position.copy(focus.direction).applyQuaternion(focus.turn.identity().slerp(focus.rotation, t))
      .multiplyScalar(distance).add(this.controls.target);
    if (t === 1) this.referenceFocus = null;
  }

  pick(x, y, width, height) {
    this.pointer.set(x / width * 2 - 1, 1 - y / height * 2);
    this.scene.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.meshes, false)[0]?.object;
  }

  scrollZoom(delta) {
    if (!delta) return;
    const scale = 0.95 ** this.controls.zoomSpeed;
    this.setCameraDistance(this.controls.getDistance() * (delta < 0 ? scale : 1 / scale));
  }

  setZoom(position) {
    this.setCameraDistance(zoomDistance(position, this.controls.minDistance, this.controls.maxDistance));
  }

  setCameraDistance(distance) {
    this.referenceFocus = null;
    this.offset.subVectors(this.camera.position, this.controls.target).setLength(distance);
    this.camera.position.copy(this.controls.target).add(this.offset);
    this.controls.update();
  }

  updateOrbits(elapsedSeconds) {
    updateStellarOrbits(this.orbits, elapsedSeconds, this.hierarchical);
    for (const object of this.stars) object.halo.position.copy(object.sphere.position);
    for (const { orbit, sphere } of this.planets) {
      updatePlanetOrbit(orbit, elapsedSeconds, sphere.position);
      sphere.material.uniforms?.starDirection?.value.subVectors(orbit.host.sphere.position, sphere.position).normalize();
    }
  }

  update(delta, width, height, showLabels, elapsedSeconds = 0, showOrbits = true) {
    for (const orbit of this.orbits) orbit.line.visible = showOrbits;
    for (const { orbit } of this.planets) orbit.line.visible = showOrbits;
    if (this.magnetosphere) {
      this.magnetosphere.userData.effectPhase.value = preferences.reduceMotion ? 0
        : (elapsedSeconds * (0.95 + this.neutronStyle.spin * 0.45)) % (2 * Math.PI);
    }
    if (elapsedSeconds !== this.lastElapsed) {
      this.lastElapsed = elapsedSeconds;
      if (this.magnetosphere) {
        this.magnetosphere.rotation.y = elapsedSeconds * this.neutronStyle.spin;
        const surface = this.stars[0].sphere;
        surface.quaternion.copy(this.magnetosphere.quaternion);
        surface.material.uniforms.time.value = elapsedSeconds * this.neutronStyle.spin;
      }
      this.updateOrbits(elapsedSeconds);
      const pulse = this.periodDays > 0 ? Math.sin(elapsedSeconds * Math.PI * 8 / this.periodDays) : 0;
      for (const object of this.stars) {
        object.sphere.scale.setScalar(object.radius * (1 + 0.045 * pulse));
        object.halo.scale.setScalar(object.radius * (8.2 + 0.55 * pulse));
        object.halo.material.opacity = (object.glow ?? 1) * (0.92 + 0.08 * pulse) * preferences.bloom / 100;
        const pulseUniform = object.sphere.material.uniforms?.stellarPulse;
        if (pulseUniform) pulseUniform.value = pulse;
      }
      if (this.selected) {
        const motion = this.offset.subVectors(this.selected.sphere.position, this.target);
        if (!this.referenceFocus) {
          this.camera.position.add(motion);
          this.controls.target.add(motion);
        }
        this.target.copy(this.selected.sphere.position);
      }
    }
    if (this.corona) {
      const star = this.stars[0];
      const strength = preferences.bloom / 100;
      star.halo.material.opacity = Math.min(1, strength * 1.15);
      this.corona.material.opacity = Math.min(1, strength * 0.82);
      this.corona.scale.setScalar(star.radius * 4.4);
      this.corona.position.copy(star.sphere.position);
    }
    if (this.referenceFocus) this.updateReferenceFocus(delta);
    else {
      const drift = this.offset.subVectors(this.target, this.controls.target).multiplyScalar(1 - Math.exp(-8 * delta));
      this.camera.position.add(drift);
      this.controls.target.add(drift);
    }
    if (this.camera.aspect !== width / height) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    if (this.isKerbol) {
      const near = Math.max(0.000001, this.controls.getDistance() * 0.001);
      if (this.camera.near !== near) {
        this.camera.near = near;
        this.camera.updateProjectionMatrix();
      }
    }
    this.camera.updateMatrixWorld();
    if (this.contextNebula) {
      const { uniforms } = this.contextNebula.material;
      // super-low에서는 배경 성운 볼륨 레이마칭 샘플을 14단계로 낮춘다.
      uniforms.uSampleCount.value = { "super-low": 14, low: 24, medium: 48, high: 64 }[preferences.nebula] ?? 48;
      this.contextNebula.worldToLocal(uniforms.uCamera.value.copy(this.camera.position));
      const localDistance = uniforms.uCamera.value.length();
      setNebulaOpacity(this.contextNebula, 0.41 + 0.47 * Math.min(1, localDistance * 1.7));
    }
    this.updateLabels(width, height, showLabels, delta);
  }

  updateLabels(width, height, showLabels, delta = 1 / 60) {
    const placed = new Set();
    const visible = [];
    const disks = [];
    const focalLength = this.camera.projectionMatrix.elements[5] * height / 2;
    const tanHalfFov = height / (2 * focalLength);
    const horizontalSlope = tanHalfFov * width / height;
    for (const object of this.objects) {
      const { x, y, z } = this.labelViewPosition.copy(object.sphere.position)
        .applyMatrix4(this.camera.matrixWorldInverse);
      const depth = -z;
      const radius = object.sphere.scale.x;
      const selected = object === this.selected;
      object.label.classList.toggle("is-selected", selected);
      object.caption.hidden = false;
      if (depth + radius < this.camera.near || depth - radius > this.camera.far ||
          Math.abs(x) - depth * horizontalSlope > radius * Math.hypot(1, horizontalSlope) ||
          Math.abs(y) - depth * tanHalfFov > radius * Math.hypot(1, tanHalfFov)) {
        continue;
      }
      if (depth <= radius) {
        disks.push({ left: 0, right: width, top: 0, bottom: height });
        continue;
      }
      const [left, right] = sphereLimits(x, depth, radius, focalLength, width / 2);
      const [top, bottom] = sphereLimits(-y, depth, radius, focalLength, height / 2);
      const disk = { left, right, top, bottom };
      const onScreen = overlaps(disk, { left: 0, right: width, top: 0, bottom: height });
      if (onScreen) disks.push(disk);
      if (onScreen && (showLabels || selected)) visible.push({ object, disk });
    }

    const occupied = [...disks];
    visible.sort((a, b) => Number(b.object === this.selected) - Number(a.object === this.selected));
    for (const { object, disk } of visible) {
      const { label } = object;
      if (!object.labelSize) {
        label.hidden = false;
        object.labelSize = { width: label.offsetWidth, height: label.offsetHeight };
      }
      const { width: w, height: h } = object.labelSize;
      const centerX = (disk.left + disk.right - w) / 2;
      const centerY = (disk.top + disk.bottom - h) / 2;
      const x = Math.max(0, Math.min(centerX, width - w));
      const y = Math.max(0, Math.min(centerY, height - h));
      const positions = [
        [x, disk.top - LABEL_GAP - h],
        [disk.right + LABEL_GAP, y],
        [disk.left - LABEL_GAP - w, y],
        [x, disk.bottom + LABEL_GAP],
      ];
      const position = positions.find(([left, top]) => left >= 0 && top >= 0 &&
        left + w <= width && top + h <= height &&
        !occupied.some(bounds => overlaps(bounds, {
          left: left - 2, top: top - 2, right: left + w + 2, bottom: top + h + 2,
        })));
      if (position) {
        placed.add(object);
        const [left, top] = position;
        label.style.transform = `translate(${left}px, ${top}px)`;
        occupied.push({ left, top, right: left + w, bottom: top + h });
      }
    }
    for (const object of this.objects) {
      const { label } = object;
      const wanted = placed.has(object);
      const opacity = fadeLabelOpacity(object, Number(wanted), delta);
      label.hidden = opacity === 0;
      label.style.opacity = String(opacity);
      label.inert = !wanted || opacity < 0.2;
    }
  }

  dispose() {
    this.controls.dispose();
    this.geometry.dispose();
    this.planetGeometry?.dispose();
    this.referenceTextures?.forEach(texture => texture.dispose());
    this.corona?.material.dispose();
    this.glow.dispose();
    if (this.contextNebula) {
      if (this.bakedContextNebula) disposeBakedOrionVolume(this.contextNebula);
      else disposeNebulaVolume(this.contextNebula);
    }
    if (this.magnetosphere) {
      const geometries = new Set();
      const materials = new Set();
      for (const object of this.magnetosphere.children) {
        geometries.add(object.geometry);
        materials.add(object.material);
      }
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    }
    for (const { line } of this.orbits) {
      line.geometry.dispose();
      line.material.dispose();
    }
    for (const { orbit } of this.planets) {
      orbit.line.geometry.dispose();
      orbit.line.material.dispose();
    }
    for (const { sphere, halo, label, model } of this.objects) {
      model?.dispose();
      sphere.material.dispose();
      halo?.material.dispose();
      label.remove();
    }
  }
}
