import {
  BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, MathUtils, OctahedronGeometry,
  MeshPhongMaterial, Object3D, Points, ShaderMaterial, Vector3,
} from "three";
import { focusBody, store } from "../data/store";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { fadeLabelOpacity } from "./detailVisibility";
import { isBodyVisible } from "../data/bodyCatalog";

// Deterministic visual population, not a catalog of actual asteroid positions.
function randomGenerator(seed = 73129) {
  let state = seed;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

function sampleOortCloud(random, { oortInnerAU: inner, oortOuterAU: outer }) {
  // Integrating an r^-3.5 spatial density over solid angle gives a radial PDF
  // proportional to r^-1.5. Taper the estimated edges to avoid artificial walls.
  const inverseInner = 1 / Math.sqrt(inner);
  const inverseOuter = 1 / Math.sqrt(outer);
  let au, taper;
  do {
    au = MathUtils.lerp(inverseInner, inverseOuter, random()) ** -2;
    taper = MathUtils.smoothstep(au, inner, inner * 2)
      * (1 - MathUtils.smoothstep(au, outer * .6, outer));
  } while (random() >= taper);

  // The exact inner structure is uncertain. Bias it toward the ecliptic,
  // then blend into isotropic directions across the transition region.
  const vertical = 2 * random() - 1;
  const thickness = MathUtils.lerp(.26, 1, MathUtils.smoothstep(Math.log(au), Math.log(4500), Math.log(20000)));
  const tilt = Math.atan2(vertical * thickness, Math.sqrt(1 - vertical * vertical));
  return { au, tilt, phase: random() * Math.PI * 2 };
}

function oortCloudPoints(records) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(records.length * 3), 3));
  geometry.setAttribute("strength", new BufferAttribute(Float32Array.from(records, record => record.shade), 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { pixelRatio: { value: 1 }, tint: { value: new Color(0xc0d5ed) } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float strength;
      uniform float pixelRatio;
      varying float opacity;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // A screen-space marker stays fine even inside the cloud.
        gl_PointSize = mix(1.25, 1.85, strength) * pixelRatio;
        opacity = strength * .77;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      varying float opacity;
      void main() {
        float coverage = 1.0 - smoothstep(.18, .5, length(gl_PointCoord - .5));
        if (coverage < .01) discard;
        gl_FragColor = vec4(tint, opacity * coverage);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.onBeforeRender = renderer => {
    material.uniforms.pixelRatio.value = Math.min(2, renderer.getPixelRatio());
  };
  return points;
}

const _beltToAnchor = new Vector3();

export class AsteroidBelt {
  root = new Group();
  elapsed = 0;
  localCamera = new Vector3();
  anchor = new Object3D();
  projected = new Vector3();
  cameraPosition = new Vector3();
  viewDirection = new Vector3();
  constructor(data, _textures, labels) {
    const random = randomGenerator(data.seed);
    this.isOortCloud = data.distribution === "oort-cloud";
    this._initialParticleRadius = data.particleRadius || 0;
    const baseCount = data.particleCount || 2000;
    // 초저사양(30%)·낮음(50%)에서는 소행성대·오르트구름 입자 수를 줄여 채우기 부하를 낮춘다.
    const ratio = isSuperLowQuality() ? 0.3 : isLowQuality() ? 0.5 : 1;
    const count = ratio < 1 ? Math.max(120, Math.round(baseCount * ratio)) : baseCount;
    this.records = Array.from({ length: count }, () => {
      if (this.isOortCloud) return { ...sampleOortCloud(random, data), shade: .28 + random() * .60 };
      const record = {
        radial: (random() + random()) * 0.5,
        phase: random() * Math.PI * 2,
        node: random() * Math.PI * 2,
        tilt: (random() - 0.5) * (data.thickness || 0.07),
        size: data.particleRadius ? data.particleRadius*(.3+Math.pow(random(),3)) : 500 + Math.pow(random(), 3) * 5800,
        shade: 0.45 + random() * 0.45,
      };
      const sinNode = Math.sin(record.node);
      const cosNode = Math.cos(record.node);
      const cosTilt = Math.cos(record.tilt);
      return { ...record, sinNode, cosNode, sinTilt: Math.sin(record.tilt),
        tiltSinNode: cosTilt * sinNode, tiltCosNode: cosTilt * cosNode,
        cosTilt,
        angularRate: 1 / (365.25 * (2.1 + 1.2 * record.radial) ** 1.5) };
    });
    if (this.isOortCloud) {
      this.mesh = oortCloudPoints(this.records);
    } else {
      // 20면 정이십면체: 근접 시 실루엣은 둥글게, 입자 수천 개라도 삼각형은 적게(구 8×6은 80면)
      this.detailGeometry = new IcosahedronGeometry(1, 0);
      this.overviewGeometry = new OctahedronGeometry(1);
      // 궤도 매개변수를 정적 InstancedBufferAttribute로 올려 매 프레임 CPU cos/sin·instanceMatrix 업로드를 제거한다.
      const orbitParams = new Float32Array(this.records.length * 4);
      const planeParams = new Float32Array(this.records.length * 4);
      for (let i = 0; i < this.records.length; i++) {
        const r = this.records[i];
        const o = i * 4;
        orbitParams[o] = r.radial;
        orbitParams[o + 1] = r.phase;
        orbitParams[o + 2] = r.angularRate;
        orbitParams[o + 3] = r.size;
        planeParams[o] = r.cosNode;
        planeParams[o + 1] = r.sinNode;
        planeParams[o + 2] = r.sinTilt;
        planeParams[o + 3] = r.cosTilt;
      }
      const orbitAttr = new InstancedBufferAttribute(orbitParams, 4);
      const planeAttr = new InstancedBufferAttribute(planeParams, 4);
      this.detailGeometry.setAttribute("aBeltOrbit", orbitAttr);
      this.detailGeometry.setAttribute("aBeltPlane", planeAttr);
      this.overviewGeometry.setAttribute("aBeltOrbit", orbitAttr);
      this.overviewGeometry.setAttribute("aBeltPlane", planeAttr);

      this.beltUniforms = {
        uBeltElapsed: { value: 0 },
        uBeltInner: { value: data.innerRadius },
        uBeltSpan: { value: data.outerRadius - data.innerRadius },
        uBeltScale: { value: data.particleScale },
      };
      const material = new MeshPhongMaterial({
        color: 0xffffff, emissive: 0x16120f, emissiveIntensity: 0.3, shininess: 3,
      });
      const beltUniforms = this.beltUniforms;
      material.customProgramCacheKey = () => "gpu-asteroid-belt";
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, beltUniforms);
        shader.vertexShader =
          "attribute vec4 aBeltOrbit;\nattribute vec4 aBeltPlane;\nuniform float uBeltElapsed;\nuniform float uBeltInner;\nuniform float uBeltSpan;\nuniform float uBeltScale;\n"
          + shader.vertexShader.replace(
            "#include <begin_vertex>",
            "float bRadius = uBeltInner + uBeltSpan * aBeltOrbit.x;\n"
            + "float bAngle = aBeltOrbit.y + uBeltElapsed * aBeltOrbit.z;\n"
            + "float bx = bRadius * cos(bAngle);\n"
            + "float bz = -bRadius * sin(bAngle);\n"
            + "vec3 bCenter = vec3(\n"
            + "  bx * aBeltPlane.x + bz * (aBeltPlane.w * aBeltPlane.y),\n"
            + "  -bz * aBeltPlane.z,\n"
            + "  -bx * aBeltPlane.y + bz * (aBeltPlane.w * aBeltPlane.x)\n"
            + ");\n"
            + "vec3 transformed = position * (aBeltOrbit.w * uBeltScale) + bCenter;",
          );
      };
      this.mesh = new InstancedMesh(this.overviewGeometry, material, this.records.length);
      this.instanceMatrices = this.mesh.instanceMatrix.array;
      for (let offset = 0; offset < this.instanceMatrices.length; offset += 16) {
        this.instanceMatrices[offset] = 1;
        this.instanceMatrices[offset + 5] = 1;
        this.instanceMatrices[offset + 10] = 1;
        this.instanceMatrices[offset + 15] = 1;
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      const color = new Color();
      this.records.forEach((record, index) => this.mesh.setColorAt(index,
        color.setRGB(record.shade, record.shade * 0.93, record.shade * 0.85)));
    }
    this.mesh.name = data.name + " population";
    // The population spans the region, not the unit mesh or last mode's bounds.
    this.mesh.frustumCulled = false;
    this.anchor.name = data.name;
    this.root.add(this.mesh, this.anchor);
    this.label = document.createElement("div");
    this.label.className = "canvas-body-object asteroid-belt-label";
    this.label.dataset.body = data.name;
    const center = document.createElement("div");
    center.style.transform = "translate(-50%, -50%)";
    this.labelText = document.createElement("p");
    this.labelText.textContent = data.displayName;
    this.labelText.title = data.referenceNote || "";
    this.labelText.addEventListener("click", () => focusBody(this.data.name, null, { showCallout: true }));
    center.append(this.labelText);
    this.label.append(center);
    labels.append(this.label);
    this.update(data);
  }
  update(data) {
    const previous = this.data;
    this.data = data;
    if (!this.isOortCloud && previous?.particleRadius && data.particleRadius) {
      this.records.forEach(record => { record.size *= data.particleRadius/previous.particleRadius; });
    }
    // Fixed location relative to the belt, never advanced by the particle clock.
    const angle = data.labelAngle ?? Math.PI * 0.72;
    const radius = data.innerRadius * 0.2 + data.outerRadius * 0.8;
    this.anchor.position.set(Math.cos(angle) * radius, radius * 0.045, -Math.sin(angle) * radius);
    this.updateInstances();
    this.updateVisibility();
  }
  updateInstances() {
    const data = this.data;
    if (this.isOortCloud) {
      const { oortInnerAU, oortOuterAU, innerRadius, outerRadius, compressedRadius } = data;
      const positions = this.mesh.geometry.getAttribute("position");
      const logSpan = Math.log(oortOuterAU / oortInnerAU);
      this.records.forEach(({ au, tilt, phase }, index) => {
        const relative = compressedRadius
          ? Math.log(au / oortInnerAU) / logSpan
          : (au - oortInnerAU) / (oortOuterAU - oortInnerAU);
        const radius = MathUtils.lerp(innerRadius, outerRadius, relative);
        const horizontal = radius * Math.cos(tilt);
        positions.setXYZ(index, horizontal * Math.cos(phase), radius * Math.sin(tilt), horizontal * Math.sin(phase));
      });
      positions.needsUpdate = true;
      return;
    }
    const radiusRatio = this._initialParticleRadius && data.particleRadius
      ? data.particleRadius / this._initialParticleRadius
      : 1;
    this.beltUniforms.uBeltInner.value = data.innerRadius;
    this.beltUniforms.uBeltSpan.value = data.outerRadius - data.innerRadius;
    this.beltUniforms.uBeltScale.value = data.particleScale * radiusRatio;
    this.beltUniforms.uBeltElapsed.value = this.elapsed;
  }
  updateVisibility(parentVisible = true) {
    const wasVisible = this.root.visible;
    this.root.visible = parentVisible && isBodyVisible(this.data, store.userSettings.categoryVisibility, store.userSettings.bodyVisibility);
    if (!wasVisible && this.root.visible) this.updateInstances();
  }
  updateParticleDetail(camera) {
    camera.getWorldPosition(this.localCamera);
    this.root.worldToLocal(this.localCamera);
    const { innerRadius, outerRadius, thickness = 0.07 } = this.data;
    if (this.isOortCloud) {
      // The seeded samples are spatially mixed, so a prefix still spans the cloud.
      const distance = this.localCamera.length();
      const overview = this.mesh.geometry.drawRange.count !== this.records.length;
      const count = distance < innerRadius * 0.5
        ? Math.ceil(this.records.length * (isLowQuality() ? 0.25 : 0.4))
        : distance > outerRadius * (overview ? 2.5 : 2.8)
          ? Math.ceil(this.records.length * 0.6)
          : this.records.length;
      this.mesh.geometry.setDrawRange(0, count);
      return;
    }
    const radial = Math.hypot(this.localCamera.x, this.localCamera.z);
    const distance = Math.hypot(Math.max(innerRadius - radial, radial - outerRadius, 0),
      Math.max(0, Math.abs(this.localCamera.y) - outerRadius * Math.sin(thickness / 2)));
    const detailed = this.mesh.geometry === this.detailGeometry;
    const largest = (this.data.particleRadius ? this.data.particleRadius * 1.3 : 6300) * this.data.particleScale;
    // Keep the original silhouette near the ring; hysteresis avoids repeated switches.
    const detailMult = isLowQuality() ? (detailed ? 55 : 40) : (detailed ? 125 : 100);
    const useDetail = distance < largest * detailMult;
    this.mesh.geometry = useDetail ? this.detailGeometry : this.overviewGeometry;
  }
  tick(camera, controls, delta = 1 / 60, _height = 0, frameState = null) {
    const timeSpeedModifier = frameState ? frameState.timeSpeedModifier : store.userSettings.timeSpeedModifier;
    const timeStep = frameState ? frameState.timeStep : store.appSettings.timeStep;
    const focusedBody = frameState ? frameState.focusedBody : store.userSettings.focusedBody;
    const focusingBody = frameState ? frameState.focusingBody : store.appSettings.focusingBody;
    if (!this.data.staticPopulation && timeSpeedModifier > 0) {
      this.elapsed += timeStep * Math.min(delta, 0.1) * 60;
      if (this.beltUniforms) this.beltUniforms.uBeltElapsed.value = this.elapsed;
    }
    if (focusedBody === this.data.name && focusingBody) {
      const center = this.root.getWorldPosition(new Vector3());
      controls.target.copy(center);
      const direction = this.isOortCloud ? new Vector3(1.55, .6, 1.75) : new Vector3(1.4, 1.9, 1.4);
      camera.position.copy(center).addScaledVector(direction, this.data.outerRadius);
      camera.near = 50;
      camera.updateProjectionMatrix();
      controls.minDistance = camera.near * 2;
      store.appSettings.focusingBody = false;
    }
    if (this.root.visible) this.updateParticleDetail(camera);
  }
  updateLabels(camera, width, height, delta = 1 / 60, cameraPosition = null, cameraDirection = null, frameState = null) {
    const focusedBody = frameState ? frameState.focusedBody : store.userSettings.focusedBody;
    const showLabels = frameState ? frameState.showLabels : store.userSettings.showLabels;
    const selected = focusedBody === this.data.name;
    if (this.labelSelected !== selected) {
      this.label.classList.toggle("selected-label", selected);
      this.labelSelected = selected;
    }
    this.anchor.getWorldPosition(this.projected);
    if (cameraPosition) this.cameraPosition.copy(cameraPosition);
    else camera.getWorldPosition(this.cameraPosition);
    if (cameraDirection) this.viewDirection.copy(cameraDirection);
    else camera.getWorldDirection(this.viewDirection);
    const distance = this.projected.distanceTo(this.cameraPosition);
    const behind = _beltToAnchor.subVectors(this.projected, this.cameraPosition).dot(this.viewDirection) <= 0;
    this.labelWanted = this.root.visible && showLabels && !behind;
    if (this.labelWanted) (this.labelPoint ??= this.projected.clone()).copy(this.projected);
    this.projected.project(camera);
    const wanted = this.labelWanted && !this.labelBlocked && Math.abs(this.projected.z) <= 1;
    const opacity = fadeLabelOpacity(this, Number(wanted), delta);
    const display = opacity > 0 ? "block" : "none";
    if (this._lastDisplay !== display) {
      this.label.style.display = display;
      this._lastDisplay = display;
    }
    const opStr = String(opacity);
    if (this._lastOpacity !== opStr) {
      this.label.style.opacity = opStr;
      this._lastOpacity = opStr;
    }
    const pointer = wanted && opacity > .2 ? "auto" : "none";
    if (this._lastPointer !== pointer) {
      this.label.style.pointerEvents = pointer;
      this._lastPointer = pointer;
    }
    if (wanted) {
      const tx = Math.round((this.projected.x + 1) * width / 2);
      const ty = Math.round((1 - this.projected.y) * height / 2);
      const transform = `translate3d(${tx}px,${ty}px,0)`;
      if (this._lastTransform !== transform) {
        this.label.style.transform = transform;
        this._lastTransform = transform;
      }
    }
    const depth = Math.log1p(distance / camera.near) / Math.log1p(camera.far / camera.near);
    const zIndex = String(Math.round(500 * (1 - Math.min(1, depth))));
    if (this._lastZIndex !== zIndex) {
      this.label.style.zIndex = zIndex;
      this._lastZIndex = zIndex;
    }
  }
  pickables() { return []; } // Avoid raycasting 2000 background rocks on every pointer move.
  dispose() {
    this.label.remove();
    if (this.isOortCloud) this.mesh.geometry.dispose();
    else {
      this.detailGeometry.dispose();
      this.overviewGeometry.dispose();
    }
    this.mesh.material.dispose();
    this.mesh.dispose?.();
  }
}
